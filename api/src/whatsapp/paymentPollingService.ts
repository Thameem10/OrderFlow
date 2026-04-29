import { env } from '../config/env.js';
import { prisma } from './config.js';
import { sendMessage } from './whatsappClient.js';
import { checkPaymentStatus } from './PaymentQRGeneration.js';

class PaymentPollingService {
    private activePolls: Map<number, NodeJS.Timeout> = new Map();

    /**
     * Resumes polling for all pending orders on server startup.
     */
    async init() {
        console.log(`[${new Date().toISOString()}] 💳 [Payment Polling Service] Initializing...`);
        
        const pendingOrders = await prisma.order.findMany({
            where: {
                state: 'CREATED',
                paymentIntentId: { not: null }
            },
            include: { customer: true }
        });

        console.log(`[${new Date().toISOString()}] 💳 [Payment Polling Service] Found ${pendingOrders.length} pending orders to resume.`);

        for (const order of pendingOrders) {
            this.startPolling(order.id, order.paymentIntentId!, order.whatsappNo);
        }
    }

    /**
     * Starts polling for a specific order.
     */
    startPolling(orderId: number, paymentIntentId: string, userPhone: string) {
        // Prevent duplicate polling if already active
        if (this.activePolls.has(orderId)) {
            console.log(`[${new Date().toISOString()}] 💳 [Payment Polling] Already active for Order #${orderId}`);
            return;
        }

        const interval = env.PAYMENT_POLLING_INTERVAL_MS;
        const timeout = env.PAYMENT_POLLING_TIMEOUT_MS;
        let elapsed = 0;

        console.log(`[${new Date().toISOString()}] 💳 [Payment Polling] STARTING for Order #${orderId}`);

        const intervalId = setInterval(async () => {
            elapsed += interval;
            
            if (elapsed >= timeout) {
                this.stopPolling(orderId);
                console.log(`[${new Date().toISOString()}] ⚠️ [Payment Polling] TIMEOUT for Order #${orderId} after ${elapsed / 1000}s`);
                return;
            }

            try {
                const result = await checkPaymentStatus(paymentIntentId);
                
                if (result.success) {
                    if (result.status === 'SUCCEEDED') {
                        console.log(`[${new Date().toISOString()}] ✅ [Payment Polling] Order #${orderId} PAID SUCCESSFULLY!`);
                        this.stopPolling(orderId);

                        // Update order status in DB
                        await prisma.order.update({
                            where: { id: orderId },
                            data: { 
                                state: 'PAYMENT_CONFIRMED',
                                stateHistory: {
                                    create: {
                                        state: 'PAYMENT_CONFIRMED',
                                        actor: 'System (Polling)',
                                        timestamp: new Date()
                                    }
                                }
                            }
                        });

                        // Notify user
                        await sendMessage(userPhone, `✅ *Payment Confirmed!* \n\nThank you! Your payment for order #${orderId} has been received. We are now processing your order.`);
                    } else {
                        console.log(`[${new Date().toISOString()}] ⏳ [Payment Polling] Order #${orderId} status: ${result.status} (${elapsed / 1000}s elapsed)`);
                    }
                } else {
                    console.log(`[${new Date().toISOString()}] ❌ [Payment Polling] API Request failed for Order #${orderId}: ${result.error}`);
                }
            } catch (error: any) {
                console.error(`[${new Date().toISOString()}] ❌ [Payment Polling] Fatal Error for Order #${orderId}:`, error.message);
            }
        }, interval);

        this.activePolls.set(orderId, intervalId);
    }

    /**
     * Safely stops a polling interval.
     */
    stopPolling(orderId: number) {
        const intervalId = this.activePolls.get(orderId);
        if (intervalId) {
            clearInterval(intervalId);
            this.activePolls.delete(orderId);
        }
    }
}

export const paymentPollingService = new PaymentPollingService();
