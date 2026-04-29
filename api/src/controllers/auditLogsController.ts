import { Request, Response } from 'express';
import { prisma } from '../config/db.js';

export const getAuditLogs = async (req: Request, res: Response) => {
  try {
    const { actorId, entityId, actionType } = req.query;
    const where: Record<string, unknown> = {};
    if (actorId) where.actorId = parseInt(String(actorId), 10);
    if (entityId) where.entityId = parseInt(String(entityId), 10);
    if (actionType) where.actionType = actionType;
    const list = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json(list.map((log) => ({ ...log, role: log.roleName, timestamp: log.createdAt })));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
};
