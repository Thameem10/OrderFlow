import { Request, Response } from 'express';
import { prisma } from '../config/db.js';
import { createAuditLog } from '../utils/audit.js';
import { notifyOrderUpdate } from '../whatsapp/orderNotifications.js';

const VISIBLE_STATES = ['CREATED', 'PAYMENT_CONFIRMED', 'CONFIRMED', 'ACCEPTED', 'PREPARING', 'READY', 'DELIVERY_REQUESTED', 'DELIVERED', 'COMPLETED'] as const;

export const getOrders = async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 15;
    const { state, locationId, customerId, search, paymentMode, sortBy, sortDir } = req.query;

    const where: any = {};
    if (state && state !== 'all') where.state = state;
    if (locationId) where.locationId = parseInt(String(locationId), 10);
    if (customerId) where.customerId = parseInt(String(customerId), 10);
    if (paymentMode && paymentMode !== 'all') where.paymentMode = paymentMode;
    if (search) {
      const searchStr = String(search);
      where.OR = [
        { customerName: { contains: searchStr, mode: 'insensitive' } },
        { whatsappNo: { contains: searchStr, mode: 'insensitive' } },
      ];

      const searchInt = parseInt(searchStr, 10);
      if (!isNaN(searchInt)) {
        where.OR.push({ id: searchInt });
      }
    }

    let orderBy: any = { createdAt: 'desc' };
    if (sortBy) {
      const dir = (sortDir as string)?.toLowerCase() === 'desc' ? 'desc' : 'asc';
      switch (sortBy) {
        case 'id': orderBy = { id: dir }; break;
        case 'customerName': orderBy = { customerName: dir }; break;
        case 'location': orderBy = { location: { name: dir } }; break;
        case 'grandTotal': orderBy = { grandTotal: dir }; break;
        case 'createdAt': orderBy = { createdAt: dir }; break;
        default: orderBy = { createdAt: dir };
      }
    }

    const [total, list] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        include: {
          customer: true,
          location: true,
          items: { include: { product: true } },
          stateHistory: { orderBy: { timestamp: 'asc' } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy,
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
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
};

export const getOrderById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        customer: true,
        location: true,
        items: { include: { product: true } },
        stateHistory: { orderBy: { timestamp: 'asc' } },
      },
    });
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    const stateHistoryVisible = order.stateHistory.filter((h) => VISIBLE_STATES.includes(h.state as typeof VISIBLE_STATES[number]));
    res.json({ ...order, stateHistory: stateHistoryVisible });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch order' });
  }
};

export const createOrder = async (req: Request, res: Response) => {
  try {
    const { customerId, locationId, deliveryAddress, customerName, whatsappNo, email, totalWeight, subtotal, deliveryFee, grandTotal, paymentMode, state, items } = req.body;
    if (!customerId || !locationId || !deliveryAddress || !customerName || !whatsappNo || totalWeight == null || subtotal == null || deliveryFee == null || grandTotal == null || !paymentMode || !state || !Array.isArray(items)) {
      res.status(400).json({ error: 'Missing required fields or items' });
      return;
    }

    // Sync customer data from order info
    const customer = await prisma.customer.findUnique({ where: { id: Number(customerId) } });
    const customerUpdateData: any = {};

    if (customer) {
      // Update name if current is 'WhatsApp User' or 'Bulk Import Customer' or different from provided name
      const isDefaultName = customer.name === 'WhatsApp User' || customer.name === 'Bulk Import Customer';
      if (customerName && (isDefaultName || (customerName !== customer.name && customerName.trim() !== ""))) {
        customerUpdateData.name = customerName;
      }
      if (whatsappNo && whatsappNo !== customer.whatsappNo && whatsappNo !== '88888888') {
        customerUpdateData.whatsappNo = whatsappNo;
      }
      if (deliveryAddress && deliveryAddress.toLowerCase() !== 'unknown' && deliveryAddress !== customer.address) {
        customerUpdateData.address = deliveryAddress;
      }
      if (email && email !== customer.email) {
        customerUpdateData.email = email;
      }
      if (locationId && Number(locationId) !== 1 && Number(locationId) !== customer.preferredLocationId) {
        customerUpdateData.preferredLocationId = Number(locationId);
      }

      if (Object.keys(customerUpdateData).length > 0) {
        await prisma.customer.update({
          where: { id: Number(customerId) },
          data: customerUpdateData
        }).catch(err => console.error('Failed to sync customer data on order creation:', err));
      }
    }
    const order = await prisma.order.create({
      data: {
        customerId: Number(customerId),
        locationId: Number(locationId),
        deliveryAddress,
        customerName,
        whatsappNo,
        totalWeight: Number(totalWeight),
        subtotal: Number(subtotal),
        deliveryFee: Number(deliveryFee),
        grandTotal: Number(grandTotal),
        paymentMode,
        state,
        items: {
          create: items.map((i: { productId: number; productName: string; quantity: number; unitPrice: number; subtotal: number }) => ({
            productId: Number(i.productId),
            productName: i.productName,
            quantity: Number(i.quantity),
            unitPrice: Number(i.unitPrice),
            subtotal: Number(i.subtotal),
          })),
        },
        stateHistory: {
          create: [{ state, timestamp: new Date(), actor: 'System' }],
        },
      },
      include: { items: true, stateHistory: true, customer: true, location: true },
    });
    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'CREATE_ORDER',
      entityId: order.id,
      details: `Created order for customer ${order.customerName} (Total: ${order.grandTotal})`,
      ipAddress: req.ip || 'unknown',
    });

    // Stock Management: Reserve stock and log movement
    const { getGeneralSettings } = await import('../whatsapp/productCatalog.js');
    const settings = await getGeneralSettings();
    const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

    for (const item of order.items) {
      const { updateProductStock } = await import('../whatsapp/productCatalog.js');
      const product = await prisma.product.findUnique({ where: { id: item.productId } });

      const locId = isAdvanced ? order.locationId : null;
      await updateProductStock(item.productId, -item.quantity, locId);

      let currentPhysical = 0;
      let currentReserved = 0;

      if (isAdvanced && locId) {
        const productStock = await prisma.productStock.findUnique({
          where: { productId_locationId: { productId: item.productId, locationId: locId } }
        });
        currentPhysical = Number(productStock?.quantity || 0);
        currentReserved = Number(productStock?.transQuantity || 0);
      } else {
        currentPhysical = Number(product?.quantity || 0);
        currentReserved = Number((product as any)?.transQuantity || 0);
      }

      await prisma.stockMovement.create({
        data: {
          sku: product?.sku || 'UNKNOWN',
          locationId: locId, // Now nullable
          qoh: currentPhysical,
          reserveQty: item.quantity,
          phisicalQty: currentPhysical - currentReserved,
          productId: item.productId,
          type: 'SC',
          createdBy: req.user!.userId
        } as any // Cast for locationId null
      });
    }

    res.status(201).json(order);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create order' });
  }
};

export const createBulkOrders = async (req: Request, res: Response) => {
  try {
    const orders = req.body;
    if (!Array.isArray(orders)) {
      res.status(400).json({ error: 'Expected an array of orders in the request body' });
      return;
    }

    // Ensure default required entities exist for fallback
    let loc = await prisma.location.findFirst();
    if (!loc) loc = await prisma.location.create({ data: { name: 'Main Location', type: 'WAREHOUSE', code: 'MAIN', pincodes: [123456], cutoffTime: '18:00', deliveryWindow: 'Morning', deliveryCharges: { standard: 5.0 } } });

    let cat = await prisma.category.findFirst();
    if (!cat) cat = await prisma.category.create({ data: { name: 'General', slug: 'general-bulk' } });

    let brand = await prisma.brand.findFirst();
    if (!brand) brand = await prisma.brand.create({ data: { name: 'Generic', slug: 'generic-bulk' } });

    let prod = await prisma.product.findFirst();
    if (!prod) prod = await prisma.product.create({ data: { name: 'Bulk Item', sku: 'BULK-001', categoryId: cat.id, brandId: brand.id, weight: 1.0, basePrice: 10.0 } });

    const results = [];
    for (const data of orders) {
      const { customerId, locationId, deliveryAddress, customerName, whatsappNo, email, totalWeight, subtotal, deliveryFee, grandTotal, paymentMode, state, items } = data;

      let validLocId = loc.id;
      if (locationId) {
        const l = await prisma.location.findUnique({ where: { id: Number(locationId) } });
        if (l) validLocId = l.id;
      }

      let validCustId;
      if (customerId) {
        const c = await prisma.customer.findUnique({ where: { id: Number(customerId) } });
        if (c) {
          validCustId = c.id;
          // Sync existing customer
          const updateData: any = {};
          const isDefaultName = c.name === 'WhatsApp User' || c.name === 'Bulk Import Customer';
          if (customerName && (isDefaultName || (customerName !== c.name && customerName.trim() !== ""))) {
            updateData.name = customerName;
          }
          if (whatsappNo && whatsappNo !== c.whatsappNo && whatsappNo !== '88888888') {
            updateData.whatsappNo = whatsappNo;
          }
          if (deliveryAddress && deliveryAddress.toLowerCase() !== 'unknown' && deliveryAddress !== c.address) {
            updateData.address = deliveryAddress;
          }
          if (email && email !== c.email) {
            updateData.email = email;
          }
          if (validLocId && Number(validLocId) !== 1 && Number(validLocId) !== c.preferredLocationId) {
            updateData.preferredLocationId = validLocId;
          }

          if (Object.keys(updateData).length > 0) {
            await prisma.customer.update({ where: { id: c.id }, data: updateData });
          }
        } else {
          // Create missing customer using payload details
          const newCust = await prisma.customer.create({
            data: {
              name: customerName || 'WhatsApp User',
              whatsappNo: whatsappNo || '00000000',
              address: deliveryAddress || 'Unknown',
              email: email,
              preferredLocationId: validLocId
            }
          });
          validCustId = newCust.id;
        }
      } else if (customerName) {
        const newCust = await prisma.customer.create({
          data: {
            name: customerName,
            whatsappNo: whatsappNo || '00000000',
            address: deliveryAddress || 'Unknown',
            email: email,
            preferredLocationId: validLocId
          }
        });
        validCustId = newCust.id;
      } else {
        // Fallback to first existing customer if no identifying info provided
        const fallback = await prisma.customer.findFirst();
        validCustId = fallback?.id;
      }

      if (!validCustId) {
        console.warn(`Skipping bulk order for ${customerName || 'unknown'} due to missing customer information.`);
        continue;
      }

      const order = await prisma.order.create({
        data: {
          customerId: validCustId,
          locationId: validLocId,
          deliveryAddress: deliveryAddress || 'Default Bulk Address',
          customerName: customerName || 'Unknown Bulk Customer',
          whatsappNo: whatsappNo || '00000000',
          totalWeight: Number(totalWeight || 0),
          subtotal: Number(subtotal || 0),
          deliveryFee: Number(deliveryFee || 0),
          grandTotal: Number(grandTotal || 0),
          paymentMode: paymentMode || 'CASH',
          state: state || 'CREATED',
          items: items && Array.isArray(items) ? {
            create: items.map((i: any) => ({
              productId: i.productId ? Number(i.productId) : prod.id,
              productName: i.productName || 'Bulk Item',
              quantity: Number(i.quantity || 1),
              unitPrice: Number(i.unitPrice || 0),
              subtotal: Number(i.subtotal || 0),
            })),
          } : undefined,
          stateHistory: {
            create: [{ state: state || 'CREATED', timestamp: new Date(), actor: 'System Bulk Import' }],
          },
        },
      });
      results.push(order);

      // Bulk Order Stock Management
      if (items && Array.isArray(items)) {
        const { updateProductStock, getGeneralSettings } = await import('../whatsapp/productCatalog.js');
        const settings = await getGeneralSettings();
        const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

        for (const item of items) {
          const pId = item.productId ? Number(item.productId) : prod.id;
          const qty = Number(item.quantity || 1);

          const locId = isAdvanced ? validLocId : null;
          await updateProductStock(pId, -qty, locId);

          const pDetails = await prisma.product.findUnique({ where: { id: pId } });
          let bulkPhysical = 0;
          let bulkReserved = 0;

          if (isAdvanced && locId) {
            const pStock = await prisma.productStock.findUnique({
              where: { productId_locationId: { productId: pId, locationId: locId } }
            });
            bulkPhysical = Number(pStock?.quantity || 0);
            bulkReserved = Number(pStock?.transQuantity || 0);
          } else {
            bulkPhysical = Number(pDetails?.quantity || 0);
            bulkReserved = Number((pDetails as any)?.transQuantity || 0);
          }

          await prisma.stockMovement.create({
            data: {
              sku: pDetails?.sku || 'UNKNOWN',
              locationId: locId,
              qoh: bulkPhysical,
              reserveQty: qty,
              phisicalQty: bulkPhysical - bulkReserved,
              productId: pId,
              type: 'SC',
              createdBy: (req as any).user?.userId
            } as any
          });
        }
      }
    }
    res.status(201).json({ message: `Successfully created ${results.length} orders`, count: results.length });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create bulk orders' });
  }
};

export const updateOrder = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const { state, actor, notify = true, ...rest } = req.body;
    const data: Record<string, unknown> = { ...rest };
    if (state) {
      data.state = state;
      data.stateHistory = {
        create: { state, timestamp: new Date(), actor: actor ?? 'System' },
      };

      // If payment is successful, reduce physical quantity
      if (state === 'PAYMENT_CONFIRMED' || state === 'CONFIRMED') {
        const order = await prisma.order.findUnique({
          where: { id: id },
          include: { items: true }
        });

        if (order) {
          const { commitStockDeduction, getGeneralSettings } = await import('../whatsapp/productCatalog.js');
          const settings = await getGeneralSettings();
          const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

          for (const item of order.items) {
            const locId = isAdvanced ? (order.locationId || undefined) : undefined;
            await commitStockDeduction(item.productId, item.quantity, locId);

            // Log final movement (Release reservation, decrease physical)
            const product = await prisma.product.findUnique({ where: { id: item.productId } });
            let payPhysical = 0;
            let payReserved = 0;

            if (isAdvanced && order.locationId) {
              const pStock = await prisma.productStock.findUnique({
                where: { productId_locationId: { productId: item.productId, locationId: order.locationId } }
              });
              payPhysical = Number(pStock?.quantity || 0);
              payReserved = Number(pStock?.transQuantity || 0);
            } else {
              payPhysical = Number(product?.quantity || 0);
              payReserved = Number((product as any)?.transQuantity || 0);
            }

            await prisma.stockMovement.create({
              data: {
                sku: product?.sku || 'UNKNOWN',
                locationId: isAdvanced ? order.locationId : null,
                qoh: payPhysical,
                reserveQty: item.quantity, // Releasing reservation
                phisicalQty: payPhysical - payReserved,
                productId: item.productId,
                type: 'SI',
                createdBy: (req as any).user?.userId
              } as any
            });
          }
        }
      }

      // If order is cancelled or declined, replenish stock
      if (state === 'CANCELLED' || state === 'DECLINED') {
        const order = await prisma.order.findUnique({
          where: { id: id },
          include: { items: true, stateHistory: true }
        });

        if (order) {
          const { updateProductStock, getGeneralSettings } = await import('../whatsapp/productCatalog.js');
          const settings = await getGeneralSettings();
          const isAdvanced = (settings as any)?.advancedStockManagement ?? true;
          const wasPaid = order.stateHistory.some(h => h.state === 'PAYMENT_CONFIRMED' || h.state === 'CONFIRMED');

          for (const item of order.items) {
            const product = await prisma.product.findUnique({ where: { id: item.productId } });
            const locId = isAdvanced ? order.locationId : null;

            if (wasPaid) {
              // Revert physical stock deduction
              if (isAdvanced && locId) {
                await prisma.productStock.update({
                  where: { productId_locationId: { productId: item.productId, locationId: locId } },
                  data: { quantity: { increment: item.quantity } }
                });
              } else {
                await prisma.product.update({
                  where: { id: item.productId },
                  data: { quantity: { increment: item.quantity } }
                });
              }

              let cancelPhysical = 0;
              let cancelReserved = 0;

              if (isAdvanced && locId) {
                const pStock = await prisma.productStock.findUnique({
                  where: { productId_locationId: { productId: item.productId, locationId: locId } }
                });
                cancelPhysical = Number(pStock?.quantity || 0);
                cancelReserved = Number(pStock?.transQuantity || 0);
              } else {
                const p = await prisma.product.findUnique({ where: { id: item.productId } });
                cancelPhysical = Number(p?.quantity || 0);
                cancelReserved = Number((p as any)?.transQuantity || 0);
              }

              await prisma.stockMovement.create({
                data: {
                  sku: product?.sku || 'UNKNOWN',
                  locationId: locId,
                  qoh: cancelPhysical,
                  reserveQty: 0,
                  phisicalQty: cancelPhysical - cancelReserved,
                  productId: item.productId,
                  type: 'SR',
                  createdBy: (req as any).user?.userId
                } as any
              });
            } else {
              // Revert reservation
              await updateProductStock(item.productId, item.quantity, locId);

              let unpayPhysical = 0;
              let unpayReserved = 0;

              if (isAdvanced && locId) {
                const pStock = await prisma.productStock.findUnique({
                  where: { productId_locationId: { productId: item.productId, locationId: locId } }
                });
                unpayPhysical = Number(pStock?.quantity || 0);
                unpayReserved = Number(pStock?.transQuantity || 0);
              } else {
                const p = await prisma.product.findUnique({ where: { id: item.productId } });
                unpayPhysical = Number(p?.quantity || 0);
                unpayReserved = Number((p as any)?.transQuantity || 0);
              }

              await prisma.stockMovement.create({
                data: {
                  sku: product?.sku || 'UNKNOWN',
                  locationId: locId,
                  qoh: unpayPhysical,
                  reserveQty: item.quantity,
                  phisicalQty: unpayPhysical - unpayReserved,
                  productId: item.productId,
                  type: 'SR',
                  createdBy: (req as any).user?.userId
                } as any
              });
            }
          }
        }
      }
    }
    const updated = await prisma.order.update({
      where: { id },
      data,
      include: { items: true, stateHistory: true, customer: true, location: true },
    });
    const stateHistoryVisible = updated.stateHistory.filter((h) => VISIBLE_STATES.includes(h.state as typeof VISIBLE_STATES[number]));

    if (state) {
      await createAuditLog({
        userId: req.user!.userId,
        actionType: 'UPDATE_ORDER_STATE',
        entityId: id,
        details: `Updated order state to ${state}`,
        ipAddress: req.ip || 'unknown',
      });

      // Trigger automated WhatsApp notification
      if (notify !== false) {
        await notifyOrderUpdate(id, state).catch(err => console.error('Failed to send status notification:', err));
      }
    }

    res.json({ ...updated, stateHistory: stateHistoryVisible });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update order' });
  }
};

