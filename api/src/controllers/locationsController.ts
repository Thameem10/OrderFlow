import { Request, Response } from 'express';
import { prisma } from '../config/db.js';
import { createAuditLog } from '../utils/audit.js';

export const getLocationReport = async (req: Request, res: Response) => {
  try {
    const { startDate, endDate } = req.query;
    const where: any = {};
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate as string);
      if (endDate) {
        const end = new Date(endDate as string);
        end.setHours(23, 59, 59, 999);
        where.createdAt.lte = end;
      }
    }

    const locations = await prisma.location.findMany();
    const orders = await prisma.order.findMany({
      where,
      select: {
        locationId: true,
        grandTotal: true,
        state: true,
      },
    });

    const report = locations.map((loc) => {
      const locOrders = orders.filter((o) => o.locationId === loc.id);
      const completed = locOrders.filter((o) => ['DELIVERED', 'COMPLETED', 'SETTLED'].includes(o.state));
      const totalRevenue = locOrders.reduce((sum, o) => sum + Number(o.grandTotal), 0);

      return {
        locationId: loc.id,
        locationName: loc.name,
        totalOrders: locOrders.length,
        completedOrders: completed.length,
        totalRevenue,
        avgOrderValue: locOrders.length > 0 ? totalRevenue / locOrders.length : 0,
        fulfillmentRate: locOrders.length > 0 ? (completed.length / locOrders.length) * 100 : 0,
      };
    });

    res.json(report);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to generate location report' });
  }
};

export const getLocations = async (_req: Request, res: Response) => {
  try {
    const list = await prisma.location.findMany({ orderBy: { name: 'asc' } });
    res.json(list);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch locations' });
  }
};

export const getLocationById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const loc = await prisma.location.findUnique({ where: { id } });
    if (!loc) {
      res.status(404).json({ error: 'Location not found' });
      return;
    }
    res.json(loc);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch location' });
  }
};

export const createLocation = async (req: Request, res: Response) => {
  try {
    const { name, type, code, pincodes, cutoffTime, deliveryWindow, deliveryCharges } = req.body;
    if (!name || !type || !cutoffTime || !deliveryWindow || !Array.isArray(pincodes) || !Array.isArray(deliveryCharges)) {
      res.status(400).json({ error: 'name, type, pincodes, cutoffTime, deliveryWindow, deliveryCharges required' });
      return;
    }

    const genSettings = await prisma.generalSetting.findFirst();

    const created = await prisma.$transaction(async (tx) => {
      let finalCode = code;

      // Auto-generate code if not provided or already exists
      const checkExists = async (c: string) => !!(await tx.location.findFirst({ where: { code: c } }));

      if (!finalCode || await checkExists(finalCode)) {
        if ((genSettings as any)?.autoGenLocationCode || true) { // Fallback to generation even if false
          const lastLocation = await tx.location.findFirst({
            where: { code: { startsWith: 'LOC' } },
            orderBy: { code: 'desc' },
          });

          let nextNumber = 1;
          if (lastLocation && lastLocation.code) {
            const lastSeq = parseInt(lastLocation.code.replace('LOC', ''), 10);
            if (!isNaN(lastSeq)) {
              nextNumber = lastSeq + 1;
            }
          }
          
          finalCode = `LOC${String(nextNumber).padStart(3, '0')}`;

          while (await checkExists(finalCode)) {
            nextNumber++;
            finalCode = `LOC${String(nextNumber).padStart(3, '0')}`;
          }
        }
      }

      if (!finalCode) {
        throw new Error('code is required');
      }

      const newLocation = await tx.location.create({
        data: { name, type, code: finalCode, pincodes, cutoffTime, deliveryWindow, deliveryCharges } as any,
      });

      // START DEFAULT STOCK MODIFICATION (1000 for all products in this new location)
      const allProducts = await tx.product.findMany({ select: { id: true } });
      if (allProducts.length > 0) {
        await tx.productStock.createMany({
          data: allProducts.map(p => ({
            productId: p.id,
            locationId: newLocation.id,
            quantity: 1000 // Hardcoded default as requested
          })),
          skipDuplicates: true
        });
      }
      // END DEFAULT STOCK MODIFICATION

      // Simple Mode Automation
      if ((genSettings as any)?.inventorySimpleMode) {
        const products = await tx.product.findMany();
        if (products.length > 0) {
          await tx.productStock.createMany({
            data: products.map(p => ({
              productId: p.id,
              locationId: newLocation.id,
              quantity: 1000
            })),
            skipDuplicates: true
          });
        }
      }

      return newLocation;
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'CREATE_LOCATION',
      entityId: created.id,
      details: `Created location ${created.name}`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(201).json(created);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create location' });
  }
};

export const updateLocation = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const { name, type, code, pincodes, cutoffTime, deliveryWindow, deliveryCharges } = req.body;
    const data: Record<string, unknown> = {};
    if (name !== undefined) data.name = name;
    if (type !== undefined) data.type = type;
    if (code !== undefined) data.code = code;
    if (pincodes !== undefined) data.pincodes = pincodes;
    if (cutoffTime !== undefined) data.cutoffTime = cutoffTime;
    if (deliveryWindow !== undefined) data.deliveryWindow = deliveryWindow;
    if (deliveryCharges !== undefined) data.deliveryCharges = deliveryCharges;
    const updated = await prisma.location.update({
      where: { id },
      data,
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'UPDATE_LOCATION',
      entityId: updated.id,
      details: `Updated location ${updated.name}`,
      ipAddress: req.ip || 'unknown',
    });

    res.json(updated);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update location' });
  }
};

export const deleteLocation = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    await prisma.location.delete({ where: { id } });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'DELETE_LOCATION',
      entityId: id,
      details: `Deleted location with ID ${id}`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(204).send();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to delete location' });
  }
};

