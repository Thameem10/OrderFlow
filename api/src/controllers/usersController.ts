import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../config/db.js';
import { createAuditLog } from '../utils/audit.js';

export const getUsers = async (_req: Request, res: Response) => {
  try {
    const list = await prisma.user.findMany({
      include: { role: true, location: true },
      orderBy: { name: 'asc' },
    });
    res.json(list.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role.name,
      roleId: u.roleId,
      locationId: u.locationId,
      location: u.location?.name,
      status: u.status,
      lastLoginAt: u.lastLoginAt?.toISOString(),
    })));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
};

export const getUserById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const user = await prisma.user.findUnique({
      where: { id },
      include: { role: true, location: true },
    });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role.name,
      roleId: user.roleId,
      locationId: user.locationId,
      location: user.location?.name,
      status: user.status,
      lastLoginAt: user.lastLoginAt?.toISOString(),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch user' });
  }
};

export const createUser = async (req: Request, res: Response) => {
  try {
    const { email, password, name, roleId, locationId, status } = req.body;
    if (!email || !password || !name || roleId == null) {
      res.status(400).json({ error: 'email, password, name, roleId required' });
      return;
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const created = await prisma.user.create({
      data: {
        email: String(email).toLowerCase(),
        passwordHash,
        name,
        roleId: Number(roleId),
        locationId: locationId != null ? Number(locationId) : undefined,
        status: status ?? 'ACTIVE',
      },
      include: { role: true, location: true },
    });
    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'CREATE_USER',
      entityId: created.id,
      details: `Created user ${created.email} with role ${created.role.name}`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(201).json({
      id: created.id,
      name: created.name,
      email: created.email,
      role: created.role.name,
      roleId: created.roleId,
      locationId: created.locationId,
      location: created.location?.name,
      status: created.status,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create user' });
  }
};

export const updateUser = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const { password, ...rest } = req.body;
    const data: Record<string, unknown> = { ...rest };
    if (password) {
      data.passwordHash = await bcrypt.hash(password, 10);
    }
    const updated = await prisma.user.update({
      where: { id },
      data,
      include: { role: true, location: true },
    });
    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'UPDATE_USER',
      entityId: updated.id,
      details: `Updated user ${updated.email}`,
      ipAddress: req.ip || 'unknown',
    });

    res.json({
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role.name,
      roleId: updated.roleId,
      locationId: updated.locationId,
      location: updated.location?.name,
      status: updated.status,
      lastLoginAt: updated.lastLoginAt?.toISOString(),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update user' });
  }
};

export const deleteUser = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    await prisma.user.delete({ where: { id } });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'DELETE_USER',
      entityId: id,
      details: `Deleted user with ID ${id}`,
      ipAddress: req.ip || 'unknown',
    });

    res.status(204).send();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to delete user' });
  }
};
