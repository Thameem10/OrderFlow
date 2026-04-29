import { Request, Response } from 'express';
import { prisma } from '../config/db.js';

export const getPaymentReport = async (req: Request, res: Response) => {
  try {
    const { startDate, endDate } = req.query;
    const where: any = {};

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(String(startDate));
      if (endDate) {
        const endDay = new Date(String(endDate));
        endDay.setHours(23, 59, 59, 999);
        where.createdAt.lte = endDay;
      }
    }

    const payments = await prisma.payment.findMany({
      where,
      orderBy: { mode: 'asc' }
    });

    const reportMap = new Map<string, any>();

    for (const p of payments) {
      if (!reportMap.has(p.mode)) {
        reportMap.set(p.mode, {
          method: p.mode,
          count: 0,
          totalAmount: 0,
          successfulAmount: 0,
          failedAmount: 0,
          successCount: 0,
          failedCount: 0
        });
      }

      const m = reportMap.get(p.mode)!;
      m.count++;
      m.totalAmount += p.amount;

      if (p.status === 'COMPLETED') {
        m.successfulAmount += p.amount;
        m.successCount++;
      } else if (p.status === 'FAILED') {
        m.failedAmount += p.amount;
        m.failedCount++;
      }
    }

    const reportData = Array.from(reportMap.values());
    res.json(reportData);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch payment report data' });
  }
};

export const getDisputePayments = async (req: Request, res: Response) => {
  try {
    const { startDate, endDate } = req.query;
    const where: any = {
      status: { in: ['FAILED', 'PENDING'] }
    };

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(String(startDate));
      if (endDate) {
        const endDay = new Date(String(endDate));
        endDay.setHours(23, 59, 59, 999);
        where.createdAt.lte = endDay;
      }
    }

    const list = await prisma.payment.findMany({
      where,
      include: {
        order: true,
        customer: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(list);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch dispute payments' });
  }
};

export const getPayments = async (req: Request, res: Response) => {
  try {
    const { orderId, customerId, status } = req.query;
    const where: Record<string, unknown> = {};
    if (orderId) where.orderId = parseInt(String(orderId), 10);
    if (customerId) where.customerId = parseInt(String(customerId), 10);
    if (status) where.status = status;
    const list = await prisma.payment.findMany({
      where,
      include: { order: true, customer: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json(list);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch payments' });
  }
};

export const getPaymentById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const payment = await prisma.payment.findUnique({
      where: { id },
      include: { order: true, customer: true },
    });
    if (!payment) {
      res.status(404).json({ error: 'Payment not found' });
      return;
    }
    res.json(payment);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch payment' });
  }
};

