import { Request, Response } from 'express';
import { prisma } from '../config/db.js';
import { createAuditLog } from '../utils/audit.js';

export const getRoles = async (_req: Request, res: Response) => {
  try {
    const list = await prisma.role.findMany({
      include: { rolePermissions: { include: { permission: true } } },
      orderBy: { name: 'asc' },
    });
    res.json(list.map((r) => ({
      ...r,
      permissions: r.rolePermissions.map((rp) => rp.permission),
    })));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
};

export const getRoleById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const role = await prisma.role.findUnique({
      where: { id },
      include: { rolePermissions: { include: { permission: true } } },
    });
    if (!role) {
      res.status(404).json({ error: 'Role not found' });
      return;
    }
    res.json({
      ...role,
      permissions: role.rolePermissions.map((rp) => rp.permission),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch role' });
  }
};

export const createRole = async (req: Request, res: Response) => {
  try {
    const { name, description, isSystem, permissionIds } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'name required' });
      return;
    }
    const role = await prisma.role.create({
      data: {
        name: name.trim(),
        description: description != null ? String(description) : undefined,
        isSystem: Boolean(isSystem),
      },
    });
    if (Array.isArray(permissionIds) && permissionIds.length > 0) {
      await prisma.rolePermission.createMany({
        data: permissionIds.map((pid: number) => ({ roleId: role.id, permissionId: Number(pid) })),
        skipDuplicates: true,
      });
    }
    const full = await prisma.role.findUnique({
      where: { id: role.id },
      include: { rolePermissions: { include: { permission: true } } },
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'CREATE_ROLE',
      entityId: role.id,
      details: `Created role ${role.name}`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(201).json({ ...full, permissions: full!.rolePermissions.map((rp) => rp.permission) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create role' });
  }
};

export const updateRole = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const { name, description, isSystem, permissionIds } = req.body;
    const data: Record<string, unknown> = {};
    if (name !== undefined) data.name = String(name).trim();
    if (description !== undefined) data.description = description ? String(description) : null;
    if (isSystem !== undefined) data.isSystem = Boolean(isSystem);
    const updated = await prisma.role.update({
      where: { id },
      data,
    });
    if (Array.isArray(permissionIds)) {
      await prisma.rolePermission.deleteMany({ where: { roleId: id } });
      if (permissionIds.length > 0) {
        await prisma.rolePermission.createMany({
          data: permissionIds.map((pid: number) => ({ roleId: id, permissionId: Number(pid) })),
          skipDuplicates: true,
        });
      }
    }
    const full = await prisma.role.findUnique({
      where: { id },
      include: { rolePermissions: { include: { permission: true } } },
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'UPDATE_ROLE',
      entityId: id,
      details: `Updated role ${full?.name}`,
      ipAddress: req.ip || 'unknown',
    });

    res.json({ ...full, permissions: full!.rolePermissions.map((rp) => rp.permission) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update role' });
  }
};

export const deleteRole = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const role = await prisma.role.findFirst({ where: { id }, include: { _count: { select: { users: true } } } });
    if (!role) {
      res.status(404).json({ error: 'Role not found' });
      return;
    }
    if (role._count.users > 0) {
      res.status(400).json({ error: 'Cannot delete role that has users assigned' });
      return;
    }
    await prisma.role.delete({ where: { id } });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'DELETE_ROLE',
      entityId: id,
      details: `Deleted role ${role.name} (ID: ${role.id})`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(204).send();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to delete role' });
  }
};

