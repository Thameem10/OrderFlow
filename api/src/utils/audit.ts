import { prisma } from '../config/db.js';

export async function createAuditLog(params: {
    userId: number;
    actionType: string;
    entityId: number;
    details: string;
    ipAddress: string;
}) {
    // console.log('--- createAuditLog called ---', params);
    try {
        const uid = Number(params.userId);
        if (isNaN(uid)) {
            console.error('Invalid userId in createAuditLog:', params.userId);
            return;
        }

        const user = await prisma.user.findUnique({
            where: { id: uid },
            include: { role: true },
        });

        if (!user) {
            console.error('User not found in createAuditLog:', uid);
            return;
        }

        await prisma.auditLog.create({
            data: {
                actorId: user.id,
                actorName: user.name,
                roleName: user.role?.name || 'Unknown',
                actionType: params.actionType,
                entityId: Number(params.entityId),
                details: params.details,
                ipAddress: params.ipAddress,
            },
        });
    } catch (error) {
        console.error('Failed to create audit log Error details:', error);
    }
}
