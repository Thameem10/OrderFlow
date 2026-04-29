import { Request, Response } from 'express';
import { prisma } from '../config/db.js';
import { createAuditLog } from '../utils/audit.js';
import { parseUOMType, formatUOMType } from '../utils/uom-mapping.js';
import { UOMType } from '@prisma/client';

export const getPurchaseOrders = async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 15;
    const { search, vendorId, locationId, status, sortBy, sortDir } = req.query;

    const where: any = {};
    if (vendorId) where.vendorId = parseInt(String(vendorId), 10);
    if (locationId) where.locationId = parseInt(String(locationId), 10);
    if (status && status !== 'all') where.status = String(status);
    if (search) {
      const searchStr = String(search);
      where.OR = [
        { tranNo: { contains: searchStr, mode: 'insensitive' } },
        { referenceNo: { contains: searchStr, mode: 'insensitive' } },
        { vendor: { name: { contains: searchStr, mode: 'insensitive' } } },
      ];
    }

    let orderBy: any = { createdAt: 'desc' };
    if (sortBy) {
      const dir = (sortDir as string)?.toLowerCase() === 'desc' ? 'desc' : 'asc';
      switch (sortBy) {
        case 'tranNo': orderBy = { tranNo: dir }; break;
        case 'tranDate': orderBy = { tranDate: dir }; break;
        case 'deliveryDate': orderBy = { deliveryDate: dir }; break;
        case 'vendor': orderBy = { vendor: { name: dir } }; break;
        case 'location': orderBy = { location: { name: dir } }; break;
        case 'status': orderBy = { status: dir }; break;
        // Sorting by total (calculated field) is not directly possible in findMany
        default: orderBy = { createdAt: dir };
      }
    }

    const [total, list] = await Promise.all([
      prisma.purchaseOrder.count({ where }),
      prisma.purchaseOrder.findMany({
        where,
        include: {
          vendor: true,
          location: true,
          deliveryLocation: true,
          _count: { select: { items: true } }
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy,
      }),
    ]);

    // Calculate totals without fetching all item details
    const listWithTotals = await Promise.all(list.map(async (po) => {
      const aggregate = await prisma.purchaseOrderItem.aggregate({
        where: { purchaseOrderId: po.id },
        _sum: { total: true }
      });
      return {
        ...po,
        totalAmount: aggregate._sum.total || 0,
        items: [] // Empty items for list to reduce load
      };
    }));

    res.json({
      data: listWithTotals,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch purchase orders' });
  }
};

export const getPurchaseOrderById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { vendor: true, location: true, deliveryLocation: true, items: true },
    });
    if (!po) {
      res.status(404).json({ error: 'Purchase order not found' });
      return;
    }
    const formattedPo = {
      ...po,
      items: po.items.map(item => ({
        ...item,
        uomType: formatUOMType(item.uomType as UOMType)
      }))
    };
    res.json(formattedPo);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch purchase order' });
  }
};

export const createPurchaseOrder = async (req: Request, res: Response) => {
  try {
    const { tranNo, tranDate, deliveryDate, referenceNo, currencyCode, conversionRate, taxClass, vendorId, locationId, deliveryLocationId, items, status } = req.body;
    const genSettings = await prisma.generalSetting.findFirst();
    const useLocation = genSettings?.advancedStockManagement;
    if (!tranDate || !deliveryDate || !currencyCode || conversionRate == null || !taxClass || !vendorId || (useLocation && (!locationId || !deliveryLocationId)) || !Array.isArray(items)) {
      res.status(400).json({ error: 'Missing required fields or items' });
      return;
    }

    const created = await prisma.$transaction(async (tx) => {
      let finalTranNo = tranNo;

      // 1. Generate safe tranNo inside transaction
      if (genSettings?.autoGenPOCode) {
        const checkExists = async (code: string) => {
          return !!(await tx.purchaseOrder.findFirst({ where: { tranNo: code } }));
        };

        if (!finalTranNo || await checkExists(finalTranNo)) {
          const lastPO = await tx.purchaseOrder.findFirst({
            where: { tranNo: { startsWith: 'PO-' } },
            orderBy: { tranNo: 'desc' },
          });

          let nextNum = 1;
          if (lastPO && lastPO.tranNo) {
            const lastNumber = parseInt(lastPO.tranNo.replace('PO-', ''), 10);
            if (!isNaN(lastNumber)) {
              nextNum = lastNumber + 1;
            }
          }
          finalTranNo = `PO-${String(nextNum).padStart(3, '0')}`;

          // Safety loop to ensure uniqueness even if another concurrent transaction is calculating
          while (await checkExists(finalTranNo)) {
            nextNum++;
            finalTranNo = `PO-${String(nextNum).padStart(3, '0')}`;
          }
        }
      } else if (!finalTranNo) {
        throw new Error('tranNo is required');
      }

      // 2. Create the Purchase Order
      const po = await tx.purchaseOrder.create({
        data: {
          tranNo: finalTranNo,
          tranDate: new Date(tranDate),
          deliveryDate: new Date(deliveryDate),
          referenceNo: referenceNo ?? undefined,
          currencyCode,
          conversionRate: Number(conversionRate),
          taxClass,
          vendorId: Number(vendorId),
          locationId: useLocation ? Number(locationId) : null,
          deliveryLocationId: useLocation ? Number(deliveryLocationId) : null,
          status: (status || 'OPEN') as any,
          items: {
            create: items.map((i: Record<string, unknown>) => ({
              sku: String(i.sku),
              productName: String(i.productName),
              description: i.description ? String(i.description) : undefined,
              uom: String(i.uom),
              uomType: parseUOMType(String(i.uomType || '1x1')),
              quantity: Number(i.quantity),
              focQuantity: Number(i.focQuantity ?? 0),
              unitCost: Number(i.unitCost),
              discount: Number(i.discount ?? 0),
              sellingPrice: Number(i.sellingPrice),
              qoh: Number(i.qoh),
              netPrice: Number(i.netPrice),
              total: Number(i.total),
            })),
          },
        } as any,
        include: { vendor: true, location: true, deliveryLocation: true, items: true },
      });

      // 2. Update Stock Levels (ONLY if status is OPEN)
      if ((status || 'OPEN') === 'OPEN') {
        const useLocation = genSettings?.advancedStockManagement;
        for (const item of items) {
          const product = await tx.product.findUnique({
            where: { sku: String(item.sku) }
          });

          if (product) {
            const totalQty = Number(item.quantity) + Number(item.focQuantity ?? 0);
            
            if (!useLocation) {
              // Global stock logic (when advanced stock management is DISABLED)
              await tx.product.update({
                where: { id: product.id },
                data: { quantity: { increment: totalQty } }
              });

              await tx.stockMovement.create({
                data: {
                  sku: product.sku,
                  locationId: null, // No specific location for global update
                  qoh: product.quantity + totalQty,
                  reserveQty: 0,
                  phisicalQty: product.quantity + totalQty - product.transQuantity,
                  productId: product.id,
                  type: 'PI',
                  createdBy: req.user?.userId
                }
              });
            } else {
              // Per-location stock logic (when advanced stock management is ENABLED)
              if (!locationId) throw new Error('Location is required for advanced stock management');
              await tx.productStock.upsert({
                where: {
                  productId_locationId: {
                    productId: product.id,
                    locationId: Number(locationId),
                  }
                },
                update: {
                  quantity: { increment: totalQty }
                },
                create: {
                  productId: product.id,
                  locationId: Number(locationId),
                  quantity: totalQty
                }
              });

              const pStock = await tx.productStock.findUnique({
                where: { productId_locationId: { productId: product.id, locationId: Number(locationId) } }
              });
              const poPhysical = Number(pStock?.quantity || 0);
              const poReserved = Number(pStock?.transQuantity || 0);

              await tx.stockMovement.create({
                data: {
                  sku: product.sku,
                  locationId: Number(locationId),
                  qoh: poPhysical,
                  reserveQty: 0,
                  phisicalQty: poPhysical - poReserved,
                  productId: product.id,
                  type: 'PI',
                  createdBy: req.user?.userId
                }
              });
            }
          }
        }
      }

      await createAuditLog({
        userId: req.user!.userId,
        actionType: 'CREATE_PURCHASE_ORDER',
        entityId: po.id,
        details: `Created PO ${po.tranNo} for vendor ${(po as any).vendor.name}`,
        ipAddress: req.ip || 'unknown',
      });

      return po;
    });

    res.status(201).json(created);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create purchase order' });
  }
};

export const updatePurchaseOrder = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const { items, tranDate, deliveryDate, referenceNo, currencyCode, conversionRate, taxClass, vendorId, locationId, deliveryLocationId, status, ...rest } = req.body;
    const data: Record<string, unknown> = { ...rest };
    if (tranDate != null) data.tranDate = new Date(tranDate);
    if (deliveryDate != null) data.deliveryDate = new Date(deliveryDate);
    if (referenceNo !== undefined) data.referenceNo = referenceNo;
    if (currencyCode !== undefined) data.currencyCode = currencyCode;
    if (conversionRate != null) data.conversionRate = Number(conversionRate);
    if (taxClass !== undefined) data.taxClass = taxClass;
    if (vendorId != null) data.vendorId = Number(vendorId);
    if (locationId != null) data.locationId = Number(locationId);
    if (deliveryLocationId != null) data.deliveryLocationId = Number(deliveryLocationId);
    if (status !== undefined) data.status = status;

    const updated = await prisma.$transaction(async (tx) => {
      const oldPO = await tx.purchaseOrder.findUnique({
        where: { id },
        include: { items: true }
      });
      if (!oldPO) throw new Error('Purchase order not found');

      // Update PO and items
      if (Array.isArray(items)) {
        await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });
        for (const i of items) {
          await tx.purchaseOrderItem.create({
            data: {
              purchaseOrderId: id,
              sku: i.sku,
              productName: i.productName,
              description: i.description,
              uom: i.uom,
              uomType: parseUOMType(String(i.uomType || '1x1')),
              quantity: i.quantity,
              focQuantity: i.focQuantity ?? 0,
              unitCost: i.unitCost,
              discount: i.discount ?? 0,
              sellingPrice: i.sellingPrice,
              qoh: i.qoh,
              netPrice: i.netPrice,
              total: i.total,
            },
          });
        }
      }

      const up = await tx.purchaseOrder.update({
        where: { id },
        data,
        include: { vendor: true, location: true, deliveryLocation: true, items: true },
      });

      const genSettings = await tx.generalSetting.findFirst();
      const useLocation = genSettings?.advancedStockManagement;

      // Handle Stock Transitions
      if ((oldPO as any).status === 'HOLD' && (up as any).status === 'OPEN') {
        // Increment stock for all items
        for (const item of up.items) {
          const product = await tx.product.findUnique({ where: { sku: item.sku } });
          if (product) {
            const totalQty = item.quantity + item.focQuantity;
            
            if (!useLocation) {
              await tx.product.update({
                where: { id: product.id },
                data: { quantity: { increment: totalQty } }
              });

              await tx.stockMovement.create({
                data: {
                  sku: product.sku,
                  locationId: null,
                  qoh: product.quantity + totalQty,
                  reserveQty: 0,
                  phisicalQty: product.quantity + totalQty - product.transQuantity,
                  productId: product.id,
                  type: 'PI',
                  createdBy: req.user?.userId
                }
              });
            } else {
              if (!up.locationId) throw new Error('Location required for advanced stock management');
              await tx.productStock.upsert({
                where: { productId_locationId: { productId: product.id, locationId: up.locationId } },
                update: { quantity: { increment: totalQty } },
                create: { productId: product.id, locationId: up.locationId, quantity: totalQty }
              });

              const pStock = await tx.productStock.findUnique({
                where: { productId_locationId: { productId: product.id, locationId: up.locationId } }
              });
              const openPhysical = Number(pStock?.quantity || 0);
              const openReserved = Number(pStock?.transQuantity || 0);

              await tx.stockMovement.create({
                data: {
                  sku: product.sku,
                  locationId: up.locationId,
                  qoh: openPhysical,
                  reserveQty: 0,
                  phisicalQty: openPhysical - openReserved,
                  productId: product.id,
                  type: 'PI',
                  createdBy: req.user?.userId
                }
              });
            }
          }
        }
      } else if ((oldPO as any).status === 'OPEN' && (up as any).status === 'HOLD') {
        // Decrement stock for all OLD items
        for (const item of oldPO.items) {
          const product = await tx.product.findUnique({ where: { sku: item.sku } });
          if (product) {
            const totalQty = item.quantity + item.focQuantity;
            
            if (!useLocation) {
              await tx.product.update({
                where: { id: product.id },
                data: { quantity: { decrement: totalQty } }
              });

              await tx.stockMovement.create({
                data: {
                  sku: product.sku,
                  locationId: null,
                  qoh: product.quantity - totalQty,
                  reserveQty: 0,
                  phisicalQty: product.quantity - totalQty - product.transQuantity,
                  productId: product.id,
                  type: 'SR', 
                  createdBy: req.user?.userId
                }
              });
            } else {
              if (!oldPO.locationId) throw new Error('Location required for advanced stock management');
              await tx.productStock.upsert({
                where: { productId_locationId: { productId: product.id, locationId: oldPO.locationId } },
                update: { quantity: { decrement: totalQty } },
                create: { productId: product.id, locationId: oldPO.locationId, quantity: -totalQty }
              });

              const pStock = await tx.productStock.findUnique({
                where: { productId_locationId: { productId: product.id, locationId: oldPO.locationId } }
              });
              const holdPhysical = Number(pStock?.quantity || 0);
              const holdReserved = Number(pStock?.transQuantity || 0);

              await tx.stockMovement.create({
                data: {
                  sku: product.sku,
                  locationId: oldPO.locationId,
                  qoh: holdPhysical,
                  reserveQty: 0,
                  phisicalQty: holdPhysical - holdReserved,
                  productId: product.id,
                  type: 'SR', 
                  createdBy: req.user?.userId
                }
              });
            }
          }
        }
      } else if ((oldPO as any).status === 'OPEN' && (up as any).status === 'OPEN' && Array.isArray(items)) {
        // Reconcile stock
        for (const item of oldPO.items) {
          const product = await tx.product.findUnique({ where: { sku: item.sku } });
          if (product) {
            const totalQty = item.quantity + item.focQuantity;
            if (!useLocation) {
              await tx.product.update({
                where: { id: product.id },
                data: { quantity: { decrement: totalQty } }
              });

              await tx.stockMovement.create({
                data: {
                  sku: product.sku,
                  locationId: null,
                  qoh: product.quantity - totalQty,
                  reserveQty: 0,
                  phisicalQty: product.quantity - totalQty - product.transQuantity,
                  productId: product.id,
                  type: 'SR',
                  createdBy: req.user?.userId
                }
              });
            } else {
              if (!oldPO.locationId) throw new Error('Location required for advanced stock management');
              await tx.productStock.update({
                where: { productId_locationId: { productId: product.id, locationId: oldPO.locationId } },
                data: { quantity: { decrement: totalQty } }
              });

              const pStock = await tx.productStock.findUnique({
                where: { productId_locationId: { productId: product.id, locationId: oldPO.locationId } }
              });
              const reconcileOldPhysical = Number(pStock?.quantity || 0);
              const reconcileOldReserved = Number(pStock?.transQuantity || 0);

              await tx.stockMovement.create({
                data: {
                  sku: product.sku,
                  locationId: oldPO.locationId,
                  qoh: reconcileOldPhysical,
                  reserveQty: 0,
                  phisicalQty: reconcileOldPhysical - reconcileOldReserved,
                  productId: product.id,
                  type: 'SR',
                  createdBy: req.user?.userId
                }
              });
            }
          }
        }
        for (const item of up.items) {
          const product = await tx.product.findUnique({ where: { sku: item.sku } });
          if (product) {
            const totalQty = item.quantity + item.focQuantity;
            if (!useLocation) {
              await tx.product.update({
                where: { id: product.id },
                data: { quantity: { increment: totalQty } }
              });

              await tx.stockMovement.create({
                data: {
                  sku: product.sku,
                  locationId: null,
                  qoh: product.quantity + totalQty,
                  reserveQty: 0,
                  phisicalQty: product.quantity + totalQty - product.transQuantity,
                  productId: product.id,
                  type: 'PI',
                  createdBy: req.user?.userId
                }
              });
            } else {
              if (!up.locationId) throw new Error('Location required for advanced stock management');
              await tx.productStock.upsert({
                where: { productId_locationId: { productId: product.id, locationId: up.locationId } },
                update: { quantity: { increment: totalQty } },
                create: { productId: product.id, locationId: up.locationId, quantity: totalQty }
              });

              const pStock = await tx.productStock.findUnique({
                where: { productId_locationId: { productId: product.id, locationId: up.locationId } }
              });
              const reconcileNewPhysical = Number(pStock?.quantity || 0);
              const reconcileNewReserved = Number(pStock?.transQuantity || 0);

              await tx.stockMovement.create({
                data: {
                  sku: product.sku,
                  locationId: up.locationId,
                  qoh: reconcileNewPhysical,
                  reserveQty: 0,
                  phisicalQty: reconcileNewPhysical - reconcileNewReserved,
                  productId: product.id,
                  type: 'PI',
                  createdBy: req.user?.userId
                }
              });
            }
          }
        }
      }

      return up;
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'UPDATE_PURCHASE_ORDER',
      entityId: id,
      details: `Updated PO ${updated.tranNo}`,
      ipAddress: req.ip || 'unknown',
    });

    res.json(updated);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update purchase order' });
  }
};

export const deletePurchaseOrder = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      // 1. Fetch PO with items to know what to revert
      const po = await tx.purchaseOrder.findUnique({
        where: { id },
        include: { items: true },
      });

      if (!po) throw new Error('Purchase order not found');

      const genSettings = await tx.generalSetting.findFirst();
      const useLocation = genSettings?.advancedStockManagement;

      // 2. Revert Stock (ONLY if status was OPEN)
      if ((po as any).status === 'OPEN') {
        for (const item of po.items) {
          const product = await tx.product.findUnique({
            where: { sku: item.sku }
          });

          if (product) {
            const totalQty = item.quantity + item.focQuantity;
            
            if (!useLocation) {
              await tx.product.update({
                where: { id: product.id },
                data: { quantity: { decrement: totalQty } }
              });

              await tx.stockMovement.create({
                data: {
                  sku: product.sku,
                  locationId: null,
                  qoh: product.quantity - totalQty,
                  reserveQty: 0,
                  phisicalQty: product.quantity - totalQty - product.transQuantity,
                  productId: product.id,
                  type: 'SR',
                  createdBy: req.user?.userId
                }
              });
            } else {
              if (!po.locationId) throw new Error('Location required for advanced stock management');
              await tx.productStock.upsert({
                where: {
                  productId_locationId: {
                    productId: product.id,
                    locationId: po.locationId,
                  }
                },
                update: {
                  quantity: { decrement: totalQty }
                },
                create: {
                  productId: product.id,
                  locationId: po.locationId,
                  quantity: -totalQty
                }
              });

              const pStock = await tx.productStock.findUnique({
                where: { productId_locationId: { productId: product.id, locationId: po.locationId } }
              });
              const deletePhysical = Number(pStock?.quantity || 0);
              const deleteReserved = Number(pStock?.transQuantity || 0);

              await tx.stockMovement.create({
                data: {
                  sku: product.sku,
                  locationId: po.locationId,
                  qoh: deletePhysical,
                  reserveQty: 0,
                  phisicalQty: deletePhysical - deleteReserved,
                  productId: product.id,
                  type: 'SR',
                  createdBy: req.user?.userId
                }
              });
            }
          }
        }
      }

      // 3. Create Audit Log
      await createAuditLog({
        userId: req.user!.userId,
        actionType: 'DELETE_PURCHASE_ORDER',
        entityId: id,
        details: `Deleted PO ${po.tranNo} with ID ${id}`,
        ipAddress: req.ip || 'unknown',
      });

      // 4. Delete PO (cascade will handle items)
      await tx.purchaseOrder.delete({ where: { id } });
    });

    res.status(204).send();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: (e as Error).message ?? 'Failed to delete purchase order' });
  }
};

