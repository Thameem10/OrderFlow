import { Request, Response } from 'express';
import { prisma } from '../config/db.js';

export const getDashboardSummary = async (_req: Request, res: Response) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const [todayOrders, yesterdayOrders, allOrders, payments, settlements] = await Promise.all([
      prisma.order.count({ where: { createdAt: { gte: today, lt: tomorrow } } }),
      prisma.order.count({ where: { createdAt: { gte: yesterday, lt: today } } }),
      prisma.order.findMany({ select: { id: true, state: true, grandTotal: true, createdAt: true }, orderBy: { createdAt: 'desc' } }),
      prisma.payment.findMany({ where: { status: 'COMPLETED' }, select: { amount: true } }),
      prisma.settlement.findMany({ where: { status: 'PENDING' } }),
    ]);

    const todayRevenue = allOrders
      .filter((o) => o.createdAt >= today && o.createdAt < tomorrow)
      .reduce((s, o) => s + Number(o.grandTotal), 0);
    const yesterdayRevenue = allOrders
      .filter((o) => o.createdAt >= yesterday && o.createdAt < today)
      .reduce((s, o) => s + Number(o.grandTotal), 0);
    const totalRevenue = payments.reduce((s, p) => s + Number(p.amount), 0);
    const pendingAssignment = allOrders.filter((o) => o.state === 'ACCEPTED').length;
    const deliveredOrders = allOrders.filter((o) => ['DELIVERED', 'COMPLETED', 'SETTLED'].includes(o.state)).length;

    res.json({
      todayOrders,
      yesterdayOrders,
      todayRevenue,
      yesterdayRevenue,
      totalRevenue,
      pendingAssignment,
      deliveredOrders,
      pendingSettlements: settlements.length,
      orderDelta: yesterdayOrders > 0 ? Math.round(((todayOrders - yesterdayOrders) / yesterdayOrders) * 100) : 0,
      revenueDelta: yesterdayRevenue > 0 ? Math.round(((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100) : 0,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch dashboard summary' });
  }
};
