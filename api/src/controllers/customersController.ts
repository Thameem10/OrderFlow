import { Request, Response } from 'express';
import { prisma } from '../config/db.js';
import { createAuditLog } from '../utils/audit.js';

export const getCustomers = async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 15;
    const { search, locationId, sortBy, sortDir } = req.query;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (locationId) where.preferredLocationId = parseInt(String(locationId), 10);
    if (search) {
      where.OR = [
        { name: { contains: String(search), mode: 'insensitive' } },
        { whatsappNo: { contains: String(search), mode: 'insensitive' } },
        { email: { contains: String(search), mode: 'insensitive' } },
      ];
    }

    // Default sorting
    let orderBy: any = { name: 'asc' };
    if (sortBy === 'name' || sortBy === 'whatsappNo') {
      orderBy = { [String(sortBy)]: sortDir === 'desc' ? 'desc' : 'asc' };
    }

    // If sorting by calculated fields (ordersCount, totalSpend), we need to fetch all matching first or use raw query.
    // For simplicity and to maintain current structure, we'll fetch all if sorting by these fields,
    // otherwise we use pagination at the DB level.
    const isCalculatedSort = sortBy === 'ordersCount' || sortBy === 'totalSpend';

    let list;
    let total;

    if (isCalculatedSort) {
      // Fetch all matching customers to calculate and sort in memory
      total = await prisma.customer.count({ where });
      list = await prisma.customer.findMany({
        where,
        include: { preferredLocation: true },
        orderBy: { name: 'asc' }, // base order
      });
    } else {
      [total, list] = await Promise.all([
        prisma.customer.count({ where }),
        prisma.customer.findMany({
          where,
          include: { preferredLocation: true },
          orderBy,
          skip,
          take: limit,
        }),
      ]);
    }

    let withCounts = await Promise.all(
      list.map(async (c) => {
        const [ordersCount, orders, spendAgg] = await Promise.all([
          prisma.order.count({ where: { customerId: c.id } }),
          prisma.order.findMany({ where: { customerId: c.id }, orderBy: { createdAt: 'desc' }, take: 1 }),
          prisma.order.aggregate({
            where: {
              customerId: c.id,
              state: { notIn: ['CANCELLED', 'DECLINED'] }
            },
            _sum: { grandTotal: true },
          }),
        ]);
        return {
          ...c,
          ordersCount,
          totalSpend: spendAgg._sum.grandTotal ?? 0,
          lastOrderDate: orders[0]?.createdAt?.toISOString(),
        };
      })
    );

    if (isCalculatedSort) {
      const dir = sortDir === 'desc' ? -1 : 1;
      withCounts.sort((a, b) => {
        const valA = (a as any)[String(sortBy)] || 0;
        const valB = (b as any)[String(sortBy)] || 0;
        return (valA - valB) * dir;
      });
      // apply pagination after sorting
      withCounts = withCounts.slice(skip, skip + limit);
    }

    res.json({
      data: withCounts,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch customers' });
  }
};

export const getCustomerById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const customer = await prisma.customer.findUnique({
      where: { id },
      include: { preferredLocation: true },
    });
    if (!customer) {
      res.status(404).json({ error: 'Customer not found' });
      return;
    }
    const [ordersCount, lastOrder, spendAgg] = await Promise.all([
      prisma.order.count({ where: { customerId: id } }),
      prisma.order.findFirst({ where: { customerId: id }, orderBy: { createdAt: 'desc' } }),
      prisma.order.aggregate({
        where: {
          customerId: id,
          state: { notIn: ['CANCELLED', 'DECLINED'] }
        },
        _sum: { grandTotal: true }
      }),
    ]);
    res.json({
      ...customer,
      ordersCount,
      totalSpend: spendAgg._sum.grandTotal ?? 0,
      lastOrderDate: lastOrder?.createdAt?.toISOString(),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch customer' });
  }
};

export const createOrSyncCustomer = async (req: Request, res: Response) => {
  try {
    const { name, whatsappNo, email, address, preferredLocationId } = req.body;
    if (!whatsappNo) {
      res.status(400).json({ error: 'whatsappNo required' });
      return;
    }

    // Check if customer exists by phone number
    const existing = await prisma.customer.findUnique({
      where: { whatsappNo } as any,
      include: { preferredLocation: true }
    });

    if (existing) {
      // If name is provided, update if current is default or different
      const isDefaultName = (n: string) => {
        const low = n.toLowerCase();
        return low === 'whatsapp user' || low === 'bulk import customer' || low === 'unknown' || low === '';
      };

      const shouldUpdateName = name && name.trim() !== "" && existing.name !== name;
      
      if (shouldUpdateName || email !== undefined || address !== undefined || preferredLocationId !== undefined) {
        const updateData: any = {};
        if (shouldUpdateName) updateData.name = name;
        if (email !== undefined) updateData.email = email;
        if (address !== undefined) updateData.address = address;
        if (preferredLocationId !== undefined) updateData.preferredLocationId = Number(preferredLocationId);

        const updated = await prisma.customer.update({
          where: { id: existing.id },
          data: updateData,
          include: { preferredLocation: true }
        });

        await createAuditLog({
          userId: req.user!.userId,
          actionType: 'UPDATE_CUSTOMER',
          entityId: updated.id,
          details: `Updated customer ${updated.name} from sync/creation`,
          ipAddress: req.ip || 'unknown',
        });

        res.json(updated);
        return;
      }
      res.json(existing);
      return;
    }

    // Create new customer
    const finalName = (name && name.trim() !== "") ? name : "WhatsApp User";
    const created = await prisma.customer.create({
      data: {
        name: finalName,
        whatsappNo,
        email: email ?? null,
        address: address ?? 'Unknown',
        preferredLocationId: preferredLocationId ? Number(preferredLocationId) : null
      },
      include: { preferredLocation: true },
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'CREATE_CUSTOMER',
      entityId: created.id,
      details: `Created customer ${created.name}`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(201).json(created);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create/sync customer' });
  }
};

export const updateCustomer = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const { name, whatsappNo, email, address, preferredLocationId } = req.body;
    const data: Record<string, unknown> = {};
    if (name !== undefined) data.name = name;
    if (whatsappNo !== undefined) data.whatsappNo = whatsappNo;
    if (email !== undefined) data.email = email;
    if (address !== undefined) data.address = address;
    if (preferredLocationId !== undefined) data.preferredLocationId = preferredLocationId;
    const updated = await prisma.customer.update({
      where: { id },
      data,
      include: { preferredLocation: true },
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'UPDATE_CUSTOMER',
      entityId: updated.id,
      details: `Updated customer ${updated.name}`,
      ipAddress: req.ip || 'unknown',
    });

    res.json(updated);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update customer' });
  }
};

export const deleteCustomer = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    await prisma.customer.delete({ where: { id } });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'DELETE_CUSTOMER',
      entityId: id,
      details: `Deleted customer with ID ${id}`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(204).send();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to delete customer' });
  }
};

