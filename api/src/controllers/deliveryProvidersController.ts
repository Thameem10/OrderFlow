import { Request, Response } from 'express';
import { prisma } from '../config/db.js';
import { createAuditLog } from '../utils/audit.js';

export const getDeliveryProviders = async (_req: Request, res: Response) => {
    try {
        const providers = await prisma.deliveryProvider.findMany({
            orderBy: { id: 'asc' }
        });
        res.json(providers);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch delivery providers' });
    }
};

export const getDeliveryProviderById = async (req: Request, res: Response) => {
    try {
        const provider = await prisma.deliveryProvider.findUnique({
            where: { id: parseInt(req.params.id) }
        });
        if (!provider) {
            res.status(404).json({ error: 'Provider not found' });
            return;
        }
        res.json(provider);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch provider' });
    }
};

export const createDeliveryProvider = async (req: Request, res: Response) => {
    try {
        const data = req.body;
        const provider = await prisma.deliveryProvider.create({
            data: {
                name: data.name,
                displayName: data.display_name,
                type: data.type,
                apiKey: data.api_key,
                enabled: data.enabled ?? false,
                settings: data.settings || {},
            }
        });

        await createAuditLog({
            userId: req.user!.userId,
            actionType: 'CREATE_DELIVERY_PROVIDER',
            entityId: provider.id,
            details: `Created delivery provider ${provider.name}`,
            ipAddress: req.ip || 'unknown',
        });

        res.status(201).json(provider);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to create provider' });
    }
};

export const updateDeliveryProvider = async (req: Request, res: Response) => {
    try {
        const id = parseInt(req.params.id);
        const data = req.body;

        const updateData: any = {};
        if (data.name !== undefined) updateData.name = data.name;
        if (data.display_name !== undefined) updateData.displayName = data.display_name;
        if (data.type !== undefined) updateData.type = data.type;
        if (data.api_key !== undefined) updateData.apiKey = data.api_key;
        if (data.enabled !== undefined) updateData.enabled = data.enabled;
        if (data.settings !== undefined) updateData.settings = data.settings;

        const provider = await prisma.deliveryProvider.update({
            where: { id },
            data: updateData
        });

        await createAuditLog({
            userId: req.user!.userId,
            actionType: 'UPDATE_DELIVERY_PROVIDER',
            entityId: provider.id,
            details: `Updated delivery provider ${provider.name}`,
            ipAddress: req.ip || 'unknown',
        });

        res.json(provider);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to update provider' });
    }
};

export const deleteDeliveryProvider = async (req: Request, res: Response) => {
    try {
        const id = parseInt(req.params.id);
        const provider = await prisma.deliveryProvider.delete({
            where: { id }
        });

        await createAuditLog({
            userId: req.user!.userId,
            actionType: 'DELETE_DELIVERY_PROVIDER',
            entityId: provider.id,
            details: `Deleted delivery provider ${provider.name}`,
            ipAddress: req.ip || 'unknown',
        });

        res.status(204).send();
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to delete provider' });
    }
};

