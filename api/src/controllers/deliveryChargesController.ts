import { Request, Response } from 'express';
import { prisma } from '../config/db.js';

const validatePincodes = async (pincodesStr: string, excludeId?: number) => {
  if (!pincodesStr) {
    return { valid: false, error: 'Pincode field is mandatory.' };
  }

  // Trim spaces and split by comma
  const rawPincodes = pincodesStr.split(',').map(p => p.trim()).filter(p => p !== '');
  
  if (rawPincodes.length === 0) {
     return { valid: false, error: 'Pincode must contain comma-separated numeric values.' };
  }

  const pincodes: string[] = [];
  const duplicateCheck = new Set<string>();

  for (const p of rawPincodes) {
    if (!/^\d{2}$/.test(p)) {
      return { valid: false, error: `Invalid pincode '${p}'. Each pincode must be exactly 2 digits and contain only numbers.` };
    }
    if (duplicateCheck.has(p)) {
      return { valid: false, error: `Duplicate pincode '${p}' found in the input.` };
    }
    duplicateCheck.add(p);
    pincodes.push(p);
  }

  // System-wide duplicate check
  const existingCharges = await prisma.deliveryCharge.findMany({
    where: excludeId ? { id: { not: excludeId } } : undefined
  });

  const allExistingPincodes = new Set<string>();
  for (const charge of existingCharges) {
    const chargePincodes = charge.pincodes.split(',').map(p => p.trim());
    for (const cp of chargePincodes) {
      allExistingPincodes.add(cp);
    }
  }

  for (const p of pincodes) {
    if (allExistingPincodes.has(p)) {
      return { valid: false, error: `Pincode '${p}' is already mapped to another delivery charge.` };
    }
  }

  return { valid: true, error: null, formattedPincodes: pincodes.join(',') };
};

export const getDeliveryCharges = async (_req: Request, res: Response) => {
  try {
    const charges = await prisma.deliveryCharge.findMany({
      orderBy: { createdAt: 'desc' }
    });
    res.json(charges);
  } catch (error) {
    console.error('Error fetching delivery charges:', error);
    res.status(500).json({ error: 'Failed to fetch delivery charges' });
  }
};

export const createDeliveryCharge = async (req: Request, res: Response) => {
  try {
    const { pincodes, amount } = req.body;
    
    if (amount === undefined || amount === null) {
      return res.status(400).json({ error: 'Amount field is mandatory.' });
    }

    if (isNaN(Number(amount))) {
      return res.status(400).json({ error: 'Amount must be a valid number.' });
    }

    const validation = await validatePincodes(pincodes);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const charge = await prisma.deliveryCharge.create({
      data: {
        pincodes: validation.formattedPincodes!,
        amount: Number(amount)
      }
    });

    res.status(201).json(charge);
  } catch (error) {
    console.error('Error creating delivery charge:', error);
    res.status(500).json({ error: 'Failed to create delivery charge' });
  }
};

export const updateDeliveryCharge = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { pincodes, amount } = req.body;

    if (amount === undefined || amount === null) {
      return res.status(400).json({ error: 'Amount field is mandatory.' });
    }

    if (isNaN(Number(amount))) {
      return res.status(400).json({ error: 'Amount must be a valid number.' });
    }

    const validation = await validatePincodes(pincodes, Number(id));
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const charge = await prisma.deliveryCharge.update({
      where: { id: Number(id) },
      data: {
        pincodes: validation.formattedPincodes!,
        amount: Number(amount)
      }
    });

    res.json(charge);
  } catch (error) {
    console.error('Error updating delivery charge:', error);
    res.status(500).json({ error: 'Failed to update delivery charge' });
  }
};

export const deleteDeliveryCharge = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await prisma.deliveryCharge.delete({
      where: { id: Number(id) }
    });
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting delivery charge:', error);
    res.status(500).json({ error: 'Failed to delete delivery charge' });
  }
};
