import { Request, Response } from 'express';
import { prisma } from '../config/db.js';
import { createAuditLog } from '../utils/audit.js';

// GET /categories — list all with product count
export const getCategories = async (req: Request, res: Response) => {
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
      prisma.category.count({ where }),
      prisma.category.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' },
      })
    ]);

    const withCounts = await Promise.all(
      list.map(async (c) => ({
        ...c,
        productCount: await prisma.product.count({ where: { categoryId: c.id } }),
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
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
};
// GET /categories/:id
export const getCategoryById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) { res.status(400).json({ error: 'Invalid id' }); return; }
    const cat = await prisma.category.findUnique({ where: { id } });
    if (!cat) { res.status(404).json({ error: 'Category not found' }); return; }
    const productCount = await prisma.product.count({ where: { categoryId: id } });
    res.json({ ...cat, productCount });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch category' });
  }
};
// POST /categories
export const createCategory = async (req: Request, res: Response) => {
  try {
    const { name, slug, status } = req.body;
    const genSettings = await prisma.generalSetting.findFirst();
    let finalSlug = slug;

    if (!finalSlug) {
      if (genSettings?.autoGenCategoryCode) {
        finalSlug = name.toLowerCase().replace(/ /g, '-').replace(/[^\w-]+/g, '');

        // Ensure uniqueness for generated slug
        let count = 1;
        let tempSlug = finalSlug;
        while (await prisma.category.findUnique({ where: { slug: tempSlug } })) {
          tempSlug = `${finalSlug}-${count}`;
          count++;
        }
        finalSlug = tempSlug;
      } else {
        res.status(400).json({ error: 'name and slug are required' });
        return;
      }
    }

    // Check slug uniqueness (if provided manually or generated)
    const existing = await prisma.category.findUnique({ where: { slug: finalSlug } });
    if (existing) { res.status(409).json({ error: `Slug "${finalSlug}" is already in use` }); return; }

    const created = await prisma.category.create({
      data: { name, slug: finalSlug, status: status ?? 'ACTIVE' },
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'CREATE_CATEGORY',
      entityId: created.id,
      details: `Created category ${created.name}`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(201).json(created);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create category' });
  }
};
// PATCH /categories/:id
export const updateCategory = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) { res.status(400).json({ error: 'Invalid id' }); return; }

    const { name, slug, status } = req.body;

    // If slug is changing, check uniqueness
    if (slug) {
      const existing = await prisma.category.findFirst({ where: { slug, NOT: { id } } });
      if (existing) { res.status(409).json({ error: `Slug "${slug}" is already in use` }); return; }
    }

    const updated = await prisma.category.update({
      where: { id },
      data: { ...(name && { name }), ...(slug && { slug }), ...(status && { status }) },
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'UPDATE_CATEGORY',
      entityId: updated.id,
      details: `Updated category ${updated.name}`,
      ipAddress: req.ip || 'unknown',
    });

    res.json(updated);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update category' });
  }
};
// DELETE /categories/:id
export const deleteCategory = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) { res.status(400).json({ error: 'Invalid id' }); return; }

    // Prevent delete if products are linked
    const productCount = await prisma.product.count({ where: { categoryId: id } });
    if (productCount > 0) {
      res.status(409).json({ error: `Cannot delete: ${productCount} product(s) are linked to this category` });
      return;
    }

    await prisma.category.delete({ where: { id } });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'DELETE_CATEGORY',
      entityId: id,
      details: `Deleted category with ID ${id}`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(204).send();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to delete category' });
  }
};