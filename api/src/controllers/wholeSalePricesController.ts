import { Request, Response } from 'express';
import { prisma } from '../config/db.js';
import { UOM, UOMType } from '@prisma/client';
import { formatUOMType } from '../utils/uom-mapping.js';

// Get default wholesale price for a product
export const getDefaultWholesalePrice = async (req: Request, res: Response) => {
    try {
        const productId = parseInt(req.params.productId, 10);
        if (isNaN(productId)) {
            res.status(400).json({ error: 'Invalid product id' });
            return;
        }

        const wholesalePrice = await prisma.wholesalePrice.findFirst({
            where: { productId, isDefault: true }
        });

        if (!wholesalePrice) {
            res.status(404).json({ error: 'Wholesale price not found' });
            return;
        }

        res.json({
            ...wholesalePrice,
            uomType: formatUOMType(wholesalePrice.uomType as UOMType)
        });
    } catch (e) {
        res.status(500).json({ error: 'Failed to fetch wholesale price' });
    }
};


// Get all wholesale prices for a product
export const getWholesalePricesByProduct = async (req: Request, res: Response) => {
    try {
        const productId = parseInt(req.params.productId, 10);
        if (isNaN(productId)) {
            res.status(400).json({ error: 'Invalid product id' });
            return;
        }

        const wholesalePrices = await prisma.wholesalePrice.findMany({
            where: { productId }
        });

        res.json(wholesalePrices.map(wp => ({
            ...wp,
            uomType: formatUOMType(wp.uomType as UOMType)
        })));
    } catch (e) {
        res.status(500).json({ error: 'Failed to fetch wholesale prices' });
    }
};

export const getWholesalePriceEnums = async (_req: Request, res: Response) => {
    try {
        res.json({
            uom: Object.values(UOM),
            uomType: Object.values(UOMType).map(formatUOMType)
        });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch enums' });
    }
};
