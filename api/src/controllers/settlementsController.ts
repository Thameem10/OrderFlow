import { Request, Response } from 'express';
import { prisma } from '../config/db.js';

export const getSettlements = async (req: Request, res: Response) => {
  try {
    const list = await prisma.settlement.findMany({
      orderBy: { date: 'desc' },
    });
    res.json(list);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch settlements' });
  }
};
