import { prisma } from '../config/db.js';
import { sendInteractiveButtons } from './whatsappClient.js';
import { OrderState } from '@prisma/client';

const statusMessageMap: Partial<Record<OrderState, string>> = {
    PAYMENT_CONFIRMED: "\n\n Payment Confirmed! We've received your payment and are starting to prepare your order #[ORDER_ID].",
    CONFIRMED: "\n\n Order #[ORDER_ID] has been confirmed! We are starting to prepare your items.",
    ACCEPTED: "\n\n Order #[ORDER_ID] has been accepted! Our team is gathering your items.",
    PREPARING: "\n\n Order #[ORDER_ID] is now being prepared! Our team is carefully packing your items.",
    READY: "\n\n Great news! Your order #[ORDER_ID] is ready and packed.",
    PACKED: "\n\n Great news! Your order #[ORDER_ID] is packed and ready for dispatch.",
    DELIVERY_REQUESTED: "\n\n Delivery has been requested for your order #[ORDER_ID]. We'll notify you when it's on the way.",
    OUT_FOR_DELIVERY: "\n\n Order #[ORDER_ID] is now out for delivery! Our rider will reach you shortly.",
    DELIVERED: "\n\n Your order #[ORDER_ID] has been delivered. Thank you for shopping with us!",
    COMPLETED: "\n\n Your order #[ORDER_ID] has been completed successfully. Thank you for choosing us!",
    SETTLED: "\n\n Your order #[ORDER_ID] has been marked as settled. Thank you!",
    CANCELLED: "\n\n Order #[ORDER_ID] has been cancelled. If you have questions, please contact support.",
    DECLINED: "\n\n Order #[ORDER_ID] has been declined. Please contact our store for more details.",
    REFUNDED: "\n\n A refund has been processed for your order #[ORDER_ID].",
};

export async function notifyOrderUpdate(orderId: number, newState: OrderState) {
    try {
        // Skip notification for the initial CREATED state as per requirement
        if (newState === 'CREATED') return;

        const order = await prisma.order.findUnique({
            where: { id: orderId },
            include: { customer: true }
        });

        if (!order || !order.whatsappNo) {
            console.warn(`Could not send notification for order ${orderId}: Order or phone number not found.`);
            return;
        }

        const template = statusMessageMap[newState];
        if (!template) {
            console.info(`No WhatsApp notification template defined for status: ${newState}`);
            return;
        }

        const bodyText = template.replace('[ORDER_ID]', orderId.toString());
        const userPhone = order.whatsappNo;

        const buttons = [
            { id: `view_order_${orderId}`, title: '👁️ View Order' },
            { id: 'help', title: '❓ Need Help' },
        ];

        console.log(`Sending order update notification to ${userPhone} for state ${newState}...`);
        await sendInteractiveButtons(userPhone, bodyText, buttons, 'Order Update');

    } catch (error: any) {
        console.error('Error sending order status notification:', error.message);
    }
}
