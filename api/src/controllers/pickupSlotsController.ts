import { Request, Response } from 'express';
import { prisma } from '../config/db.js';

export const getPickupSlots = async (_req: Request, res: Response) => {
  try {
    const slots = await prisma.pickupSlot.findMany({
      orderBy: { createdAt: 'desc' }
    });
    res.json(slots);
  } catch (error) {
    console.error('Error fetching pickup slots:', error);
    res.status(500).json({ error: 'Failed to fetch pickup slots' });
  }
};

export const createPickupSlot = async (req: Request, res: Response) => {
  try {
    const { slot, isActive } = req.body;
    
    if (!slot) {
      return res.status(400).json({ error: 'Slot field is mandatory.' });
    }

    const newSlot = await prisma.pickupSlot.create({
      data: {
        slot,
        isActive: isActive !== undefined ? Boolean(isActive) : true
      }
    });

    res.status(201).json(newSlot);
  } catch (error) {
    console.error('Error creating pickup slot:', error);
    res.status(500).json({ error: 'Failed to create pickup slot' });
  }
};

export const updatePickupSlot = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { slot, isActive } = req.body;

    const data: any = {};
    if (slot !== undefined) data.slot = slot;
    if (isActive !== undefined) data.isActive = Boolean(isActive);

    const updatedSlot = await prisma.pickupSlot.update({
      where: { id: Number(id) },
      data
    });

    res.json(updatedSlot);
  } catch (error) {
    console.error('Error updating pickup slot:', error);
    res.status(500).json({ error: 'Failed to update pickup slot' });
  }
};

export const deletePickupSlot = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await prisma.pickupSlot.delete({
      where: { id: Number(id) }
    });
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting pickup slot:', error);
    res.status(500).json({ error: 'Failed to delete pickup slot' });
  }
};
