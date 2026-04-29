import { Request, Response } from 'express';
import { prisma } from '../config/db.js';
import { createAuditLog } from '../utils/audit.js';

export const getPromotions = async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 15;
    const { search, status, type } = req.query;

    const where: any = {};
    if (status && status !== 'ALL' && status !== 'all') {
      where.status = status;
    }
    if (type && type !== 'ALL' && type !== 'all') {
      where.type = type;
    }
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { code: { contains: search } }
      ];
    }

    const [total, list] = await Promise.all([
      prisma.promotion.count({ where }),
      prisma.promotion.findMany({
        where,
        include: {
          products: { include: { product: true } },
          categories: { include: { category: true } },
          brands: { include: { brand: true } },
          locations: { include: { location: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      })
    ]);

    res.json({
      data: list,
      total,
      page,
      totalPages: Math.ceil(total / limit)
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch promotions' });
  }
};

export const getPromotionById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const promo = await prisma.promotion.findUnique({
      where: { id },
      include: {
        products: { include: { product: true } },
        categories: { include: { category: true } },
        brands: { include: { brand: true } },
        locations: { include: { location: true } },
      },
    });
    if (!promo) {
      res.status(404).json({ error: 'Promotion not found' });
      return;
    }
    res.json(promo);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch promotion' });
  }
};

export const createPromotion = async (req: Request, res: Response) => {
  try {
    const {
      name, description, type, status, applicability,
      discountValue, minOrderAmount, maxDiscountAmount,
      validFrom, validUntil, usageLimit, usageCount,
      applicableProductIds, applicableCategoryIds, applicableBrandIds,
      locationIds, code,
    } = req.body;

    const genSettings = await prisma.generalSetting.findFirst();
    const promotion = await prisma.$transaction(async (tx) => {
      let finalCode = code;
      if (genSettings?.autoGenPromotionCode) {
        const checkExists = async (c: string) => !!(await tx.promotion.findFirst({ where: { code: c } }));
        if (!finalCode || await checkExists(finalCode)) {
          const lastPromo = await tx.promotion.findFirst({
            orderBy: { code: 'desc' },
          });

          let nextNum = 100001;
          if (lastPromo && lastPromo.code && !isNaN(parseInt(lastPromo.code, 10))) {
            const lastNumber = parseInt(lastPromo.code, 10);
            nextNum = lastNumber + 1;
          }
          finalCode = String(nextNum).padStart(6, '0');

          while (await checkExists(finalCode)) {
            nextNum++;
            finalCode = String(nextNum).padStart(6, '0');
          }
        }
      } else if (!finalCode) {
        throw new Error('code is required');
      }

      const existingName = await tx.promotion.findFirst({ where: { name } });
      if (existingName) {
        throw new Error('Promotion name must be unique');
      }

      const created = await tx.promotion.create({
        data: {
          code: finalCode,
          name,
          description: description ?? undefined,
          type,
          status: status ?? 'ACTIVE',
          applicability,
          discountValue: discountValue != null ? Number(discountValue) : undefined,
          minOrderAmount: minOrderAmount != null ? Number(minOrderAmount) : undefined,
          maxDiscountAmount: maxDiscountAmount != null ? Number(maxDiscountAmount) : undefined,
          validFrom: new Date(validFrom),
          validUntil: new Date(validUntil),
          usageLimit: usageLimit != null ? Number(usageLimit) : undefined,
          usageCount: Number(usageCount ?? 0),
        },
      });

      if (Array.isArray(applicableProductIds) && applicableProductIds.length > 0) {
        await tx.promotionProduct.createMany({
          data: applicableProductIds.map((pid: number) => ({ promotionId: created.id, productId: Number(pid) })),
          skipDuplicates: true,
        });
      }
      if (Array.isArray(applicableCategoryIds) && applicableCategoryIds.length > 0) {
        await tx.promotionCategory.createMany({
          data: applicableCategoryIds.map((cid: number) => ({ promotionId: created.id, categoryId: Number(cid) })),
          skipDuplicates: true,
        });
      }
      if (Array.isArray(applicableBrandIds) && applicableBrandIds.length > 0) {
        await tx.promotionBrand.createMany({
          data: applicableBrandIds.map((bid: number) => ({ promotionId: created.id, brandId: Number(bid) })),
          skipDuplicates: true,
        });
      }
      if (Array.isArray(locationIds) && locationIds.length > 0) {
        await tx.promotionLocation.createMany({
          data: locationIds.map((lid: number) => ({ promotionId: created.id, locationId: Number(lid) })),
          skipDuplicates: true,
        });
      }

      return created;
    });

    const full = await prisma.promotion.findUnique({
      where: { id: promotion.id },
      include: {
        products: { include: { product: true } },
        categories: { include: { category: true } },
        brands: { include: { brand: true } },
        locations: { include: { location: true } },
      },
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'CREATE_PROMOTION',
      entityId: promotion.id,
      details: `Created promotion ${promotion.name}`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(201).json(full);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create promotion' });
  }
};

export const updatePromotion = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const {
      name, description, type, status, applicability,
      discountValue, minOrderAmount, maxDiscountAmount,
      validFrom, validUntil, usageLimit, usageCount,
      applicableProductIds, applicableCategoryIds, applicableBrandIds,
      locationIds, code,
    } = req.body;

    if (code) {
      const existingCode = await prisma.promotion.findUnique({ where: { code } });
      if (existingCode && existingCode.id !== id) {
        res.status(400).json({ error: 'Promotion code must be unique' });
        return;
      }
    }
    if (name) {
      const existingName = await prisma.promotion.findFirst({ where: { name } });
      if (existingName && existingName.id !== id) {
        res.status(400).json({ error: 'Promotion name must be unique' });
        return;
      }
    }

    const data: Record<string, unknown> = {
      code, name, description, type, status, applicability,
      discountValue, minOrderAmount, maxDiscountAmount,
      validFrom: validFrom ? new Date(validFrom) : undefined,
      validUntil: validUntil ? new Date(validUntil) : undefined,
      usageLimit, usageCount,
    };
    const updated = await prisma.promotion.update({
      where: { id },
      data: Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)),
    });
    if (Array.isArray(applicableProductIds)) {
      await prisma.promotionProduct.deleteMany({ where: { promotionId: id } });
      if (applicableProductIds.length > 0) {
        await prisma.promotionProduct.createMany({
          data: applicableProductIds.map((pid: number) => ({ promotionId: id, productId: Number(pid) })),
          skipDuplicates: true,
        });
      }
    }
    if (Array.isArray(applicableCategoryIds)) {
      await prisma.promotionCategory.deleteMany({ where: { promotionId: id } });
      if (applicableCategoryIds.length > 0) {
        await prisma.promotionCategory.createMany({
          data: applicableCategoryIds.map((cid: number) => ({ promotionId: id, categoryId: Number(cid) })),
          skipDuplicates: true,
        });
      }
    }
    if (Array.isArray(applicableBrandIds)) {
      await prisma.promotionBrand.deleteMany({ where: { promotionId: id } });
      if (applicableBrandIds.length > 0) {
        await prisma.promotionBrand.createMany({
          data: applicableBrandIds.map((bid: number) => ({ promotionId: id, brandId: Number(bid) })),
          skipDuplicates: true,
        });
      }
    }
    if (Array.isArray(locationIds)) {
      await prisma.promotionLocation.deleteMany({ where: { promotionId: id } });
      if (locationIds.length > 0) {
        await prisma.promotionLocation.createMany({
          data: locationIds.map((lid: number) => ({ promotionId: id, locationId: Number(lid) })),
          skipDuplicates: true,
        });
      }
    }
    const full = await prisma.promotion.findUnique({
      where: { id },
      include: {
        products: { include: { product: true } },
        categories: { include: { category: true } },
        brands: { include: { brand: true } },
        locations: { include: { location: true } },
      },
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'UPDATE_PROMOTION',
      entityId: id,
      details: `Updated promotion ${full?.name}`,
      ipAddress: req.ip || 'unknown',
    });

    res.json(full);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update promotion' });
  }
};

export const deletePromotion = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    await prisma.promotion.delete({ where: { id } });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'DELETE_PROMOTION',
      entityId: id,
      details: `Deleted promotion with ID ${id}`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(204).send();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to delete promotion' });
  }
};
export const getActivePromotions = async (req: Request, res: Response) => {
  try {
    const now = new Date();
    const promos = await prisma.promotion.findMany({
      where: {
        status: 'ACTIVE',
        validFrom: { lte: now },
        validUntil: { gte: now },
      },
      include: {
        products: { include: { product: { select: { id: true, name: true } } } },
        categories: { include: { category: { select: { id: true, name: true } } } },
        brands: { include: { brand: { select: { id: true, name: true } } } },
      },
      orderBy: { discountValue: 'desc' },
    });
    res.json(promos);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch active promotions' });
  }
};
