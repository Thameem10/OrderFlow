import { Request, Response } from 'express';
import { prisma } from '../config/db.js';
import { createAuditLog } from '../utils/audit.js';

export const getVendors = async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 15;
    const { search, status } = req.query;

    const where: any = {};
    if (status && status !== 'ALL' && status !== 'all') {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { name: { contains: String(search) } },
        { code: { contains: String(search) } },
        { email: { contains: String(search) } },
      ];
    }

    const [total, list] = await Promise.all([
      prisma.vendor.count({ where }),
      prisma.vendor.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' },
      }),
    ]);

    res.json({
      data: list,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch vendors' });
  }
};

export const getVendorById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const vendor = await prisma.vendor.findUnique({ where: { id } });
    if (!vendor) {
      res.status(404).json({ error: 'Vendor not found' });
      return;
    }
    res.json(vendor);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch vendor' });
  }
};

export const createVendor = async (req: Request, res: Response) => {
  try {
    const {
      code, name, phone, email,
      address, country, zipCode,
      gstType, status, remarks,
    } = req.body;

    if (!name || !phone || !email || !address || !country || !zipCode) {
      res.status(400).json({ error: 'name, phone, email, address, country, zipCode are required' });
      return;
    }

    let finalCode = code;
    
    if (!finalCode && !(await prisma.generalSetting.findFirst() as any)?.autoGenVendorCode) {
      res.status(400).json({ error: 'code is required' });
      return;
    }

    const created = await prisma.$transaction(async (tx) => {
      if (!finalCode) {
        const genSettings = await tx.generalSetting.findFirst();
        if ((genSettings as any)?.autoGenVendorCode) {
          const checkExists = async (c: string) => !!(await tx.vendor.findFirst({ where: { code: c } }));

          const lastVendor = await tx.vendor.findFirst({
            where: { code: { startsWith: 'VND-' } },
            orderBy: { code: 'desc' },
          });

          let nextNumber = 1;
          if (lastVendor && lastVendor.code) {
            const lastSeq = parseInt(lastVendor.code.replace('VND-', ''), 10);
            if (!isNaN(lastSeq)) {
              nextNumber = lastSeq + 1;
            }
          }
          
          finalCode = `VND-${String(nextNumber).padStart(3, '0')}`;

          while (await checkExists(finalCode)) {
            nextNumber++;
            finalCode = `VND-${String(nextNumber).padStart(3, '0')}`;
          }
        }
      }

      if (!finalCode) {
        throw new Error('code is required');
      }

      return await tx.vendor.create({
        data: {
          code: finalCode,
          name,
          phone,
          email,
          address,
          country,
          zipCode,
          gstType,
          status: status ?? 'ACTIVE',
          remarks: remarks ?? undefined,
        },
      });
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'CREATE_VENDOR',
      entityId: created.id,
      details: `Created vendor ${created.name} (Code: ${created.code})`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(201).json(created);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create vendor' });
  }
};

export const updateVendor = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }

    const {
      code, name, phone, email,
      address, country, zipCode,
      gstType, status, remarks,
    } = req.body;

    const data: Record<string, unknown> = {
      code, name, phone, email,
      address, country, zipCode,
      gstType, status, remarks,
    };

    const updated = await prisma.vendor.update({
      where: { id },
      data: Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)),
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'UPDATE_VENDOR',
      entityId: updated.id,
      details: `Updated vendor ${updated.name}`,
      ipAddress: req.ip || 'unknown',
    });

    res.json(updated);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update vendor' });
  }
};

export const deleteVendor = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    await prisma.vendor.delete({ where: { id } });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'DELETE_VENDOR',
      entityId: id,
      details: `Deleted vendor with ID ${id}`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(204).send();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to delete vendor' });
  }
};
