import { Request, Response } from 'express';
import { prisma } from '../config/db.js';
import { createAuditLog } from '../utils/audit.js';

// Helper to update stock levels when an adjustment is COMPLETED
async function updateStockLevels(tx: any, sa: any, items: any[], userId: number) {
  console.log(`[updateStockLevels] Starting for SA ${sa.tranNo}, items: ${items?.length}, userId: ${userId}`);
  if (!items || items.length === 0) {
    console.warn(`[updateStockLevels] No items provided for SA ${sa.tranNo}`);
    return;
  }

  for (const item of items) {
    console.log(`[updateStockLevels] Processing SKU: ${item.sku}, Qty: ${item.quantity}`);
    const product = await tx.product.findUnique({ where: { sku: item.sku } });
    if (!product) {
      console.warn(`[updateStockLevels] Product not found for SKU: ${item.sku}`);
      continue;
    }

    const diff = (sa.type === 'ADD' ? 1 : -1) * item.quantity;
    console.log(`Diff calculated: ${diff} (Type: ${sa.type})`);

    if (!sa.locationId) {
      console.log(`Updating global stock for product ${product.id}`);
      // Simple Mode: Update global product quantity
      const updatedProduct = await tx.product.update({
        where: { id: product.id },
        data: { quantity: { increment: diff } }
      });

      // Record Stock Movement
      await tx.stockMovement.create({
        data: {
          sku: item.sku,
          productId: product.id,
          locationId: null,
          type: 'SA',
          phisicalQty: diff,
          qoh: updatedProduct.quantity,
          createdBy: userId
        }
      });
    } else {
      console.log(`Updating location stock for product ${product.id}, location ${sa.locationId}`);
      // Advanced Mode: Update per-location product stock
      const updatedStock = await tx.productStock.upsert({
        where: { productId_locationId: { productId: product.id, locationId: sa.locationId } },
        update: { quantity: { increment: diff } },
        create: { productId: product.id, locationId: sa.locationId, quantity: diff }
      });

      // Record Stock Movement
      await tx.stockMovement.create({
        data: {
          sku: item.sku,
          productId: product.id,
          locationId: sa.locationId,
          type: 'SA',
          phisicalQty: diff,
          qoh: updatedStock.quantity,
          createdBy: userId
        }
      });
    }
  }
}

// Get all Stock Adjustments
export const getStockAdjustments = async (req: Request, res: Response) => {
  try {
    const { page = 1, limit = 10, search = '', locationId, status, sortBy = 'createdAt', sortDir = 'desc' } = req.query;
    const skip = (Number(page) - 1) * Number(limit);
    const take = Number(limit);

    const where: any = {};
    if (search) {
      const searchStr = String(search);
      where.OR = [
        { tranNo: { contains: searchStr, mode: 'insensitive' } },
      ];
    }
    if (locationId) {
      where.locationId = Number(locationId);
    }
    if (status && status !== 'all') {
      where.status = status;
    }

    let orderBy: any = {};
    switch (sortBy) {
      case 'tranNo': orderBy = { tranNo: sortDir }; break;
      case 'tranDate': orderBy = { tranDate: sortDir }; break;
      case 'status': orderBy = { status: sortDir }; break;
      default: orderBy = { createdAt: sortDir }; break;
    }

    const [data, total] = await Promise.all([
      prisma.stockAdjustment.findMany({
        where,
        skip,
        take,
        orderBy,
        include: {
          location: true,
          _count: { select: { items: true } }
        }
      }),
      prisma.stockAdjustment.count({ where })
    ]);

    res.json({
      data,
      total,
      page: Number(page),
      totalPages: Math.ceil(total / Number(limit))
    });
  } catch (error) {
    console.error('Error fetching stock adjustments:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get single Stock Adjustment
export const getStockAdjustmentById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const data = await prisma.stockAdjustment.findUnique({
      where: { id: Number(id) },
      include: {
        location: true,
        items: true
      }
    });

    if (!data) return res.status(404).json({ error: 'Stock adjustment not found' });
    res.json(data);
  } catch (error) {
    console.error('Error fetching stock adjustment:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Create Stock Adjustment
export const createStockAdjustment = async (req: Request, res: Response) => {
  try {
    const { tranNo, tranDate, type, locationId, items, status } = req.body;
    const userId = req.user!.userId;
    
    let finalTranNo = tranNo;

    if (!finalTranNo && !(await prisma.generalSetting.findFirst() as any)?.autoGenSACode) {
      res.status(400).json({ error: 'tranNo is required' });
      return;
    }

    const sa = await prisma.$transaction(async (tx) => {
      // Auto-generate tranNo if not provided and setting is enabled
      const settings = await tx.generalSetting.findFirst();
      if (!finalTranNo && (settings as any)?.autoGenSACode) {
        const today = new Date();
        const dateStr = today.toISOString().split('T')[0].replace(/-/g, ''); // YYYYMMDD
        const prefix = `SA${dateStr}`;
        
        const checkExists = async (code: string) => !!(await tx.stockAdjustment.findFirst({ where: { tranNo: code } }));

        const lastSA = await tx.stockAdjustment.findFirst({
          where: { tranNo: { startsWith: prefix } },
          orderBy: { tranNo: 'desc' },
        });

        let nextNumber = 1;
        if (lastSA && lastSA.tranNo) {
          const lastSeq = parseInt(lastSA.tranNo.substring(prefix.length), 10);
          if (!isNaN(lastSeq)) {
            nextNumber = lastSeq + 1;
          }
        }
        
        finalTranNo = `${prefix}${String(nextNumber).padStart(4, '0')}`;

        while (await checkExists(finalTranNo)) {
          nextNumber++;
          finalTranNo = `${prefix}${String(nextNumber).padStart(4, '0')}`;
        }
      }

      if (!finalTranNo) {
        throw new Error('tranNo is required');
      }

      const created = await tx.stockAdjustment.create({
        data: {
          tranNo: finalTranNo,
          tranDate: tranDate ? new Date(tranDate) : new Date(),
          type,
          locationId: locationId ? Number(locationId) : null,
          status: status || 'OPEN',
          items: {
            create: items.map((item: any) => ({
              sku: item.sku,
              productName: item.productName,
              quantity: Number(item.quantity),
              qoh: Number(item.qoh || 0)
            }))
          }
        },
        include: { location: true, items: true }
      });

      if (created.status === 'OPEN') {
        try {
          await updateStockLevels(tx, created, created.items, userId);
        } catch (err) {
          console.error(`[POST /stock-adjustments] Failed to update stock levels:`, err);
          throw err; // Re-throw to roll back transaction
        }
      }

      return created;
    });

    await createAuditLog({
      userId,
      actionType: 'CREATE_STOCK_ADJUSTMENT',
      entityId: sa.id,
      details: `Created Stock Adjustment ${sa.tranNo} (${sa.status})`,
      ipAddress: req.ip || 'unknown'
    });

    res.status(201).json(sa);
  } catch (error) {
    console.error('Error creating stock adjustment:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Update Stock Adjustment
export const updateStockAdjustment = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { tranDate, type, locationId, status, items } = req.body;
    const userId = req.user!.userId;

    const existing = await prisma.stockAdjustment.findUnique({
      where: { id: Number(id) },
      include: { items: true }
    });

    if (!existing) return res.status(404).json({ error: 'Stock adjustment not found' });
    if (existing.status !== 'OPEN' && (existing.status as string) !== 'HOLD') return res.status(400).json({ error: 'Cannot update non-open or non-hold adjustment' });

    const updated = await prisma.$transaction(async (tx) => {
      // If items are provided, replace them
      if (items) {
        await tx.stockAdjustmentItem.deleteMany({ where: { stockAdjustmentId: Number(id) } });
      }

      const result = await tx.stockAdjustment.update({
        where: { id: Number(id) },
        data: {
          tranDate: tranDate ? new Date(tranDate) : existing.tranDate,
          type: type || existing.type,
          locationId: locationId !== undefined ? (locationId ? Number(locationId) : null) : existing.locationId,
          status: status || existing.status,
          items: items ? {
            create: items.map((item: any) => ({
              sku: item.sku,
              productName: item.productName,
              quantity: Number(item.quantity),
              qoh: Number(item.qoh || 0)
            }))
          } : undefined
        },
        include: { location: true, items: true }
      });

      if (result.status === 'OPEN' && existing.status !== 'OPEN') {
        try {
          await updateStockLevels(tx, result, result.items, userId);
        } catch (err) {
          console.error(`[PATCH /stock-adjustments/:id] Failed to update stock levels:`, err);
          throw err; // Re-throw to roll back transaction
        }
      }

      return result;
    });

    await createAuditLog({
      userId,
      actionType: 'UPDATE_STOCK_ADJUSTMENT',
      entityId: updated.id,
      details: `Updated Stock Adjustment ${updated.tranNo} (${updated.status})`,
      ipAddress: req.ip || 'unknown'
    });

    res.json(updated);
  } catch (error) {
    console.error('Error updating stock adjustment:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Delete Stock Adjustment
export const deleteStockAdjustment = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const existing = await prisma.stockAdjustment.findUnique({ where: { id: Number(id) } });

    if (!existing) return res.status(404).json({ error: 'Stock adjustment not found' });
    if (existing.status !== 'HOLD') return res.status(400).json({ error: 'Only hold adjustments can be deleted' });

    await prisma.stockAdjustment.delete({ where: { id: Number(id) } });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'DELETE_STOCK_ADJUSTMENT',
      entityId: Number(id),
      details: `Deleted Stock Adjustment ${existing.tranNo}`,
      ipAddress: req.ip || 'unknown'
    });

    res.status(204).send();
  } catch (error) {
    console.error('Error deleting stock adjustment:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

