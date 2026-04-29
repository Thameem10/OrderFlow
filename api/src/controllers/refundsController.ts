import { Request, Response } from 'express';
import { prisma } from '../config/db.js';

export const getRefunds = async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 15;
    const { customerId } = req.query;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (customerId) where.customerId = parseInt(String(customerId), 10);

    const [total, list] = await Promise.all([
      prisma.refund.count({ where }),
      prisma.refund.findMany({
        where,
        include: { order: true, customer: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    res.json({
      data: list,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch refunds' });
  }
};

export const getRefundById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const refund = await prisma.refund.findUnique({
      where: { id },
      include: { order: true, customer: true },
    });
    if (!refund) {
      res.status(404).json({ error: 'Refund not found' });
      return;
    }
    res.json(refund);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch refund' });
  }
};

