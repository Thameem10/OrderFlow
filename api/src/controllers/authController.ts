import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { JwtPayload } from '../middleware/auth.js';
import { twoFactorService } from '../utils/two-factor.js';

function signAccess(payload: JwtPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: 15 * 60 }); // 15m
}

function signRefresh(userId: number): string {
  return jwt.sign({ userId }, env.JWT_REFRESH_SECRET, { expiresIn: 7 * 24 * 60 * 60 }); // 7d
}

export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password required' });
      return;
    }
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: {
                permission: true
              }
            }
          }
        },
        location: true
      },
    });
    if (!user || user.status !== 'ACTIVE') {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    if (user.twoFactorEnabled) {
      res.json({
        twoFactorRequired: true,
        userId: user.id,
        email: user.email,
        message: '2FA code required to complete login'
      });
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    const accessToken = signAccess({ userId: user.id, email: user.email, roleId: user.roleId });
    const refreshToken = signRefresh(user.id);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);
    await prisma.refreshToken.create({
      data: { userId: user.id, token: refreshToken, expiresAt },
    });

    const permissions = user.role.rolePermissions.map(rp => rp.permission.name);

    res.json({
      accessToken,
      refreshToken,
      expiresIn: env.ACCESS_EXPIRY,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role.name,
        roleId: user.roleId,
        locationId: user.locationId,
        location: user.location?.name,
        twoFactorEnabled: user.twoFactorEnabled,
        permissions
      },
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Login failed' });
  }
};
export const refresh = async (req: Request, res: Response) => {
  try {
    const { refreshToken } = req.body as { refreshToken?: string };
    if (!refreshToken) {
      res.status(400).json({ error: 'Refresh token required' });
      return;
    }
    const stored = await prisma.refreshToken.findFirst({
      where: { token: refreshToken },
      include: {
        user: {
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: {
                    permission: true
                  }
                }
              }
            }
          }
        }
      },
    });
    if (!stored || stored.expiresAt < new Date()) {
      if (stored) await prisma.refreshToken.deleteMany({ where: { id: stored.id } });
      res.status(401).json({ error: 'Invalid or expired refresh token' });
      return;
    }
    const accessToken = signAccess({ userId: stored.user.id, email: stored.user.email, roleId: stored.user.roleId });
    await prisma.refreshToken.deleteMany({ where: { id: stored.id } });
    const newRefresh = signRefresh(stored.user.id);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);
    await prisma.refreshToken.create({
      data: { userId: stored.user.id, token: newRefresh, expiresAt },
    });

    const permissions = stored.user.role.rolePermissions.map(rp => rp.permission.name);

    res.json({
      accessToken,
      refreshToken: newRefresh,
      expiresIn: env.ACCESS_EXPIRY,
      user: {
        id: stored.user.id,
        name: stored.user.name,
        email: stored.user.email,
        role: stored.user.role.name,
        roleId: stored.user.roleId,
        locationId: stored.user.locationId,
        permissions
      },
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Refresh failed' });
  }
};
export const logout = async (req: Request, res: Response) => {
  try {
    const { refreshToken } = req.body as { refreshToken?: string };
    if (refreshToken) {
      await prisma.refreshToken.deleteMany({ where: { token: refreshToken } });
    }
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Logout failed' });
  }
};
export const getProfile = async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: {
                permission: true
              }
            }
          }
        },
        location: true
      },
    });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const permissions = user.role.rolePermissions.map(rp => rp.permission.name);

    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role.name,
      roleId: user.roleId,
      locationId: user.locationId,
      location: user.location?.name,
      phone: user.phone,
      bio: user.bio,
      avatarUrl: user.avatarUrl,
      settings: user.settings,
      language: user.language,
      timezone: user.timezone,
      dateFormat: user.dateFormat,
      currency: user.currency,
      permissions,
      createdAt: user.createdAt,
      twoFactorEnabled: user.twoFactorEnabled,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to get profile' });
  }
};
export const updateProfile = async (req: Request, res: Response) => {
  try {
    const { name, phone, bio, avatarUrl, locationId } = req.body;
    const updated = await prisma.user.update({
      where: { id: req.user!.userId },
      data: {
        name,
        phone,
        bio,
        avatarUrl,
        locationId: locationId ? Number(locationId) : undefined
      },
      include: {
        role: true,
        location: true
      }
    });
    res.json(updated);
  } catch (e: any) {
    console.error(e);
    if (e.code === 'P2002' && e.meta?.target?.includes('phone')) {
      res.status(400).json({ error: 'This phone number is already registered by another user' });
      return;
    }
    res.status(500).json({ error: 'Failed to update profile' });
  }
};
export const updateSettings = async (req: Request, res: Response) => {
  try {
    const { settings, language, timezone, dateFormat, currency } = req.body;
    const updated = await prisma.user.update({
      where: { id: req.user!.userId },
      data: { settings, language, timezone, dateFormat, currency },
    });
    res.json(updated);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update settings' });
  }
};
export const changePassword = async (req: Request, res: Response) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Current and new password required' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid current password' });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    res.json({ message: 'Password changed successfully' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to change password' });
  }
};
export const setup2FA = async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const setupData = await twoFactorService.setup(user.id.toString(), user.email);
    res.json(setupData);
  } catch (e: any) {
    if (e.message && e.message.includes('USER_ALREADY_ENABLED')) {
      res.json({ success: false, alreadyEnabled: true });
      return;
    }
    console.error(e);
    res.status(500).json({ error: 'Failed to initiate 2FA setup' });
  }
};
export const verifySetup2FA = async (req: Request, res: Response) => {
  try {
    const { code } = req.body;
    if (!code) {
      res.status(400).json({ error: '2FA code required' });
      return;
    }

    const valid = await twoFactorService.verify(req.user!.userId.toString(), code);
    if (!valid) {
      res.status(401).json({ error: 'Invalid 2FA code' });
      return;
    }

    await prisma.user.update({
      where: { id: req.user!.userId },
      data: { twoFactorEnabled: true },
    });

    res.json({ message: '2FA enabled successfully' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to verify 2FA setup' });
  }
};
export const verifyLogin2FA = async (req: Request, res: Response) => {
  try {
    const { userId, code } = req.body;
    if (!userId || !code) {
      res.status(400).json({ error: 'User ID and 2FA code required' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: Number(userId) },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: {
                permission: true
              }
            }
          }
        },
        location: true
      },
    });

    if (!user || !user.twoFactorEnabled) {
      res.status(400).json({ error: '2FA not enabled for this user' });
      return;
    }

    const valid = await twoFactorService.verify(user.id.toString(), code);
    if (!valid) {
      res.status(401).json({ error: 'Invalid 2FA code' });
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const accessToken = signAccess({ userId: user.id, email: user.email, roleId: user.roleId });
    const refreshToken = signRefresh(user.id);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);
    await prisma.refreshToken.create({
      data: { userId: user.id, token: refreshToken, expiresAt },
    });

    const permissions = user.role.rolePermissions.map(rp => rp.permission.name);

    res.json({
      accessToken,
      refreshToken,
      expiresIn: env.ACCESS_EXPIRY,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role.name,
        roleId: user.roleId,
        locationId: user.locationId,
        location: user.location?.name,
        twoFactorEnabled: user.twoFactorEnabled,
        permissions
      },
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to verify 2FA login' });
  }
};
export const disable2FA = async (req: Request, res: Response) => {
  try {
    const { code } = req.body;
    if (!code) {
      res.status(400).json({ error: '2FA code required to disable' });
      return;
    }

    const valid = await twoFactorService.verify(req.user!.userId.toString(), code);
    if (!valid) {
      res.status(401).json({ error: 'Invalid 2FA code' });
      return;
    }

    await twoFactorService.disable(req.user!.userId.toString());
    await prisma.user.update({
      where: { id: req.user!.userId },
      data: { twoFactorEnabled: false },
    });

    res.json({ message: '2FA disabled successfully' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to disable 2FA' });
  }
};