import { Request, Response } from 'express';
import { prisma } from '../config/db.js';

export const getPermissions = async (_req: Request, res: Response) => {
  try {
    const list = await prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { action: 'asc' }] });
    res.json(list);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch permissions' });
  }
};

export const createPermission = async (req: Request, res: Response) => {
  try {
    const { module, action, name, description } = req.body;
    if (!module || !action || !name) {
      res.status(400).json({ error: 'module, action, and name required' });
      return;
    }
    const permission = await prisma.permission.create({
      data: {
        module: String(module).trim(),
        action: String(action).trim(),
        name: String(name).trim(),
        description: description != null ? String(description) : undefined,
      },
    });
    res.status(201).json(permission);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create permission' });
  }
};

export const updatePermission = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const { module, action, name, description } = req.body;
    const data: Record<string, unknown> = {};
    if (module !== undefined) data.module = String(module).trim();
    if (action !== undefined) data.action = String(action).trim();
    if (name !== undefined) data.name = String(name).trim();
    if (description !== undefined) data.description = description ? String(description) : null;
    const updated = await prisma.permission.update({ where: { id }, data });
    res.json(updated);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update permission' });
  }
};

export const deletePermission = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    await prisma.permission.delete({ where: { id } });
    res.status(204).send();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to delete permission' });
  }
};

