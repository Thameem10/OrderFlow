import { Request, Response } from 'express';
import { prisma } from '../config/db.js';
import { createAuditLog } from '../utils/audit.js';

export const getBrands = async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 15;
    const search = req.query.search as string;
    const status = req.query.status as string;

    const where: any = {};
    if (status && status !== 'all') {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { slug: { contains: search } }
      ];
    }

    const [total, list] = await Promise.all([
      prisma.brand.count({ where }),
      prisma.brand.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' },
      })
    ]);

    const withCounts = await Promise.all(
      list.map(async (b) => ({
        ...b,
        productCount: await prisma.product.count({ where: { brandId: b.id } }),
      }))
    );

    res.json({
      data: withCounts,
      total,
      page,
      totalPages: Math.ceil(total / limit)
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch brands' });
  }
};
export const getBrandById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const brand = await prisma.brand.findUnique({ where: { id } });
    if (!brand) {
      res.status(404).json({ error: 'Brand not found' });
      return;
    }
    const productCount = await prisma.product.count({ where: { brandId: id } });
    res.json({ ...brand, productCount });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch brand' });
  }
};
export const createBrand = async (req: Request, res: Response) => {
  try {
    const { name, slug, logoUrl, status } = req.body;
    const genSettings = await prisma.generalSetting.findFirst();
    let finalSlug = slug;

    if (!finalSlug) {
      if (genSettings?.autoGenBrandCode) {
        finalSlug = name.toLowerCase().replace(/ /g, '-').replace(/[^\w-]+/g, '');

        // Ensure uniqueness for generated slug
        let count = 1;
        let tempSlug = finalSlug;
        while (await prisma.brand.findUnique({ where: { slug: tempSlug } })) {
          tempSlug = `${finalSlug}-${count}`;
          count++;
        }
        finalSlug = tempSlug;
      } else {
        res.status(400).json({ error: 'name and slug required' });
        return;
      }
    }

    const existing = await prisma.brand.findUnique({ where: { slug: finalSlug } });
    if (existing) {
      res.status(400).json({ error: 'slug must be unique' });
      return;
    }
    const created = await prisma.brand.create({
      data: { name, slug: finalSlug, logoUrl: logoUrl ?? undefined, status: status ?? 'ACTIVE' },
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'CREATE_BRAND',
      entityId: created.id,
      details: `Created brand ${created.name}`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(201).json(created);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create brand' });
  }
};
export const updateBrand = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const { slug } = req.body;
    if (slug) {
      const existing = await prisma.brand.findUnique({ where: { slug } });
      if (existing && existing.id !== id) {
        res.status(400).json({ error: 'slug must be unique' });
        return;
      }
    }
    const updated = await prisma.brand.update({
      where: { id },
      data: req.body,
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'UPDATE_BRAND',
      entityId: updated.id,
      details: `Updated brand ${updated.name}`,
      ipAddress: req.ip || 'unknown',
    });

    res.json(updated);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update brand' });
  }
};
export const deleteBrand = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    await prisma.brand.delete({ where: { id } });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'DELETE_BRAND',
      entityId: id,
      details: `Deleted brand with ID ${id}`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(204).send();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to delete brand' });
  }
};