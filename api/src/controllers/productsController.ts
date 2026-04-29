import { Request, Response } from 'express';
import { prisma } from '../config/db.js';
import { createAuditLog } from '../utils/audit.js';
import { parseUOMType, formatUOMType } from '../utils/uom-mapping.js';

export const getSalesReport = async (req: Request, res: Response) => {
  try {
    const { startDate, endDate, locationId } = req.query;

    const where: any = {
      state: { notIn: ['CANCELLED', 'DECLINED'] }
    };

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(String(startDate));
      if (endDate) {
        const endDay = new Date(String(endDate));
        endDay.setHours(23, 59, 59, 999);
        where.createdAt.lte = endDay;
      }
    }

    if (locationId && locationId !== 'all') {
      where.locationId = parseInt(String(locationId), 10);
    }

    const orderItems = await prisma.orderItem.findMany({
      where: {
        order: where
      },
      include: {
        product: {
          include: {
            category: true,
            brand: true
          }
        }
      }
    });

    const reportMap = new Map<number, any>();

    for (const item of orderItems) {
      if (!reportMap.has(item.productId)) {
        reportMap.set(item.productId, {
          productId: item.productId,
          productName: item.productName,
          sku: item.product.sku,
          category: item.product.category.name,
          brand: item.product.brand.name,
          totalQuantity: 0,
          totalRevenue: 0,
          orderCountSet: new Set<number>()
        });
      }

      const p = reportMap.get(item.productId)!;
      p.totalQuantity += item.quantity;
      p.totalRevenue += item.subtotal;
      p.orderCountSet.add(item.orderId);
    }

    const reportData = Array.from(reportMap.values()).map(p => ({
      ...p,
      orderCount: p.orderCountSet.size,
      avgOrderValue: p.orderCountSet.size > 0 ? p.totalRevenue / p.orderCountSet.size : 0,
      orderCountSet: undefined // remove Set from response
    }));

    res.json(reportData);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch sales report data' });
  }
};

export const getStockReport = async (_req: Request, res: Response) => {
  try {
    const list = await prisma.product.findMany({
      include: {
        category: true,
        brand: true,
        productStocks: { include: { location: true } }
      },
      orderBy: { name: 'asc' },
    });

    const withStockMap = list.map((p) => {
      const stock: Record<string, number> = {};
      for (const ps of p.productStocks) {
        stock[ps.location.name] = ps.quantity;
      }
      const { productStocks, ...rest } = p;
      return { ...rest, stock: productStocks.length ? stock : {} };
    });

    res.json(withStockMap);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch stock report data' });
  }
};

export const getProducts = async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 15;
    const search = req.query.search as string;
    const { categoryId, brandId, status } = req.query;

    const where: any = {};
    if (categoryId) where.categoryId = parseInt(String(categoryId), 10);
    if (brandId) where.brandId = parseInt(String(brandId), 10);
    if (status && status !== 'ALL' && status !== 'all') where.status = status;

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } }
      ];
    }

    const [total, list] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        include: { category: true, brand: true, productStocks: { include: { location: true } }, productUoms: true },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' },
      })
    ]);

    const withStockMap = list.map((p) => {
      const stock: Record<string, number> = {};
      for (const ps of p.productStocks) {
        stock[ps.location.name] = ps.quantity;
      }
      const { productStocks, ...rest } = p;
      return { ...rest, stock: productStocks.length ? stock : {} };
    });

    res.json({
      data: withStockMap,
      total,
      page,
      totalPages: Math.ceil(total / limit)
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
};

export const getProductById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        brand: true,
        productStocks: { include: { location: true } },
        productUoms: true
      },
    });
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }

    // Fetch wholesale prices separately as they are not explicitly related in Prisma schema (missing @relation)
    const wholesalePrices = await prisma.wholesalePrice.findMany({
      where: { productId: product.id }
    });

    const stock: Record<string, number> = {};
    for (const ps of product.productStocks) {
      stock[ps.location.name] = ps.quantity;
    }
    const { productStocks, ...rest } = product;

    res.json({ 
      ...rest, 
      stock, 
      wholesalePrices: wholesalePrices.map(wp => ({ 
        ...wp, 
        uomType: formatUOMType(wp.uomType as any) 
      })) 
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch product' });
  }
};

export const createProduct = async (req: Request, res: Response) => {
  try {
    const { name, sku, categoryId, brandId, weight, basePrice, promoPrice, hotSelling, status, imageUrl, stock, productUoms, quantity, imageUploads } = req.body;
    const genSettings = await prisma.generalSetting.findFirst();

    const createdProduct = await prisma.$transaction(async (tx) => {
      // Auto-generate SKU if not provided or already exists
      let finalSku = sku;
      if (genSettings?.autoGenProductCode) {
        const checkExists = async (code: string) => !!(await tx.product.findFirst({ where: { sku: code } }));
        if (!finalSku || await checkExists(finalSku)) {
          const lastProduct = await tx.product.findFirst({
            orderBy: { sku: 'desc' },
          });

          let nextNum = 100001;
          if (lastProduct && lastProduct.sku && !isNaN(parseInt(lastProduct.sku, 10))) {
            nextNum = parseInt(lastProduct.sku, 10) + 1;
          }
          finalSku = String(nextNum).padStart(6, '0');

          while (await checkExists(finalSku)) {
            nextNum++;
            finalSku = String(nextNum).padStart(6, '0');
          }
        }
      } else if (!finalSku) {
        throw new Error('sku is required');
      }

      const product = await tx.product.create({
        data: {
          name,
          sku: finalSku,
          categoryId: Number(categoryId),
          brandId: Number(brandId),
          weight: Number(weight),
          basePrice: Number(basePrice),
          promoPrice: promoPrice != null ? Number(promoPrice) : undefined,
          hotSelling: Boolean(hotSelling),
          status: status ?? 'ACTIVE',
          imageUrl: imageUrl ?? undefined,
          quantity: (genSettings as any)?.inventorySimpleMode ? 1000 : (Number(quantity) || 0),
        } as any,
        include: { category: true, brand: true, productUoms: true },
      });

      // Handle stock based on Simple Mode or explicit stock
      const locations = await tx.location.findMany();
      const isSimpleMode = (genSettings as any)?.inventorySimpleMode;

      if (isSimpleMode || (genSettings as any)?.advancedStockManagement) {
        for (const loc of locations) {
          let qty = 0;
          if (isSimpleMode) {
            qty = 1000;
          } else if (stock && typeof stock === 'object' && stock[loc.name] !== undefined) {
            qty = Number(stock[loc.name]);
          }

          if (qty > 0 || isSimpleMode) {
            await tx.productStock.upsert({
              where: { productId_locationId: { productId: product.id, locationId: loc.id } },
              update: { quantity: qty },
              create: { productId: product.id, locationId: loc.id, quantity: qty },
            });
          }
        }
      }

      // Handle Product UOMs and Wholesale Prices Sync
      if (productUoms && Array.isArray(productUoms)) {
        for (let i = 0; i < productUoms.length; i++) {
          const u = productUoms[i];
          if (u.uom && u.uomType) {
            await tx.productUom.create({
              data: {
                productId: product.id,
                uom: u.uom,
                uomType: parseUOMType(u.uomType)
              }
            });
            
            await tx.wholesalePrice.create({
              data: {
                productId: product.id,
                sku: product.sku,
                location: u.wholesaleLocation || 'N/A',
                uom: u.uom,
                uomType: parseUOMType(u.uomType),
                quantity: Number(u.quantity) || 0,
                sellingPrice: Number(u.sellingPrice) || 0,
                createdBy: req.user!.userId,
                updatedBy: req.user!.userId,
                isDefault: i === 0
              }
            });
          }
        }
      }

      if (imageUploads && typeof imageUploads === 'object') {
        const imageUploadPromises = Object.entries(imageUploads).map(([sizeType, path]) => 
          tx.imageUpload.create({
            data: {
              type: 'product',
              referenceId: product.id,
              path: String(path),
              sizeType
            }
          })
        );
        await Promise.all(imageUploadPromises);
      }

      return product;
    });

    const withStocks = await prisma.product.findUnique({
      where: { id: createdProduct.id },
      include: { category: true, brand: true, productStocks: { include: { location: true } }, productUoms: true },
    });
    const stockMap: Record<string, number> = {};
    for (const ps of withStocks!.productStocks) {
      stockMap[ps.location.name] = ps.quantity;
    }

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'CREATE_PRODUCT',
      entityId: createdProduct.id,
      details: `Created product ${createdProduct.name} (SKU: ${createdProduct.sku})`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(201).json({ ...withStocks, stock: stockMap });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create product' });
  }
};

export const updateProduct = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const {
      stock,
      sku,
      uom,
      uomType,
      wholesaleSellingPrice,
      wholesaleQuantity,
      wholesaleLocation,
      productUoms,
      quantity,
      imageUploads,
      ...rest
    } = req.body;

    if (sku) {
      const existingSku = await prisma.product.findUnique({ where: { sku } });
      if (existingSku && existingSku.id !== id) {
        res.status(400).json({ error: 'Product SKU must be unique' });
        return;
      }
    }

    const data: Record<string, unknown> = { ...rest };
    if (sku) data.sku = sku;
    if (quantity !== undefined) {
      const genSettings = await prisma.generalSetting.findFirst();
      if (!(genSettings as any)?.advancedStockManagement) {
        data.quantity = Number(quantity) || 0;
      }
    }

    if (stock && typeof stock === 'object') {
      const genSettings = await prisma.generalSetting.findFirst();
      if ((genSettings as any)?.advancedStockManagement) {
        const locations = await prisma.location.findMany();
        for (const loc of locations) {
          const qty = stock[loc.name];
          if (qty !== undefined) {
            await prisma.productStock.upsert({
              where: { productId_locationId: { productId: id, locationId: loc.id } },
              update: { quantity: Number(qty) },
              create: { productId: id, locationId: loc.id, quantity: Number(qty) },
            });
          }
        }
      }
    }

    // Handle Product UOMs and Wholesale Prices Sync
    if (productUoms && Array.isArray(productUoms)) {
      // 1. Delete existing UOMs and Wholesale Prices for this product
      await prisma.productUom.deleteMany({ where: { productId: id } });
      await prisma.wholesalePrice.deleteMany({ where: { productId: id } });
      
      // 2. Recreate them
      for (let i = 0; i < productUoms.length; i++) {
        const u = productUoms[i];
        if (u.uom && u.uomType) {
          await prisma.productUom.create({
            data: {
              productId: id,
              uom: u.uom,
              uomType: parseUOMType(u.uomType)
            }
          });
          
          await prisma.wholesalePrice.create({
            data: {
              productId: id,
              sku: sku ?? (await prisma.product.findUnique({ where: { id } }))?.sku ?? '',
              location: u.wholesaleLocation || 'N/A',
              uom: u.uom,
              uomType: parseUOMType(u.uomType),
              quantity: Number(u.quantity) || 0,
              sellingPrice: Number(u.sellingPrice) || 0,
              createdBy: req.user!.userId,
              updatedBy: req.user!.userId,
              isDefault: i === 0
            }
          });
        }
      }
    }

    if (imageUploads && typeof imageUploads === 'object') {
      await prisma.imageUpload.deleteMany({ where: { referenceId: id, type: 'product' } });
      const imageUploadPromises = Object.entries(imageUploads).map(([sizeType, path]) => 
        prisma.imageUpload.create({
          data: {
            type: 'product',
            referenceId: id,
            path: String(path),
            sizeType
          }
        })
      );
      await Promise.all(imageUploadPromises);
    }

    const updated = await prisma.product.update({
      where: { id },
      data,
      include: { category: true, brand: true, productStocks: { include: { location: true } }, productUoms: true },
    });
    const stockMap: Record<string, number> = {};
    for (const ps of updated.productStocks) {
      stockMap[ps.location.name] = ps.quantity;
    }

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'UPDATE_PRODUCT',
      entityId: id,
      details: `Updated product ${updated.name}`,
      ipAddress: req.ip || 'unknown',
    });

    res.json({ ...updated, stock: stockMap });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update product' });
  }
};

export const deleteProduct = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    await prisma.product.delete({ where: { id } });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'DELETE_PRODUCT',
      entityId: id,
      details: `Deleted product with ID ${id}`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(204).send();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to delete product' });
  }
};

