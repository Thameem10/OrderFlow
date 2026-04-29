import axios from 'axios';
import { env } from '../config/env.js';
import { prisma } from './config.js';

export const generatePaymentQRForOrder = async (orderId: number) => {
    try {
        // 1. Fetch order with items and customer details
        const order = await prisma.order.findUnique({
            where: { id: orderId },
            include: {
                items: {
                    include: {
                        product: true
                    }
                },
                customer: true
            }
        });

        if (!order) {
            throw new Error(`Order #${orderId} not found`);
        }

        // 2. Prepare payment payload
        const paymentPayload = {
            amount: order.grandTotal,
            currency: 'SGD',
            merchant_order_id: `ORDER_${order.id}_${Date.now()}`,
            order_id: `ORDER_${order.id}_${Date.now()}`,
            customer: {
                first_name: order.customerName.split(' ')[0],
                last_name: order.customerName.split(' ').slice(1).join(' '),
                email: order.customer?.email,
                phone_number: order.whatsappNo
            },
            order: {
                products: order.items.map(item => ({
                    name: item.productName,
                    sku: item.product?.sku || `SKU-${item.productId}`,
                    price: item.unitPrice,
                    quantity: item.quantity
                }))
            }
        };

        const apiKeyBase64 = Buffer.from(env.QR_API_KEY).toString('base64');
        // 3. Call Airwallex PayNow API
        const response = await axios.post(
            `${env.QR_API_BASE_URL}/payment/paynow`,
            paymentPayload,
            {
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKeyBase64}`
                }
            }
        );

        if (response.data && response.data.data && response.data.data.qrcode_data_url) {
            const paymentIntentId = response.data.data.id;

            // Save paymentIntentId to DB for persistence and restart recovery
            await prisma.order.update({
                where: { id: orderId },
                data: { paymentIntentId }
            });

            return {
                success: true,
                qrCodeUrl: response.data.data.qrcode_data_url,
                paymentIntentId: paymentIntentId,
                payload: paymentPayload
            };
        } else {
            console.error('Unexpected API response format:', response.data);
            return { success: false, error: 'Invalid response from payment gateway' };
        }
    } catch (error: any) {
        console.error('Error generating PayNow QR:', error.response?.data || error.message);
        return { success: false, error: error.message };
    }
};

export const checkPaymentStatus = async (paymentIntentId: string) => {
    try {
        const apiKeyBase64 = Buffer.from(env.QR_API_KEY).toString('base64');
        const response = await axios.get(
            `${env.QR_API_BASE_URL}/payment/${paymentIntentId}`,
            {
                headers: {
                    'Authorization': `Bearer ${apiKeyBase64}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        if (response.data && response.data.data) {
            return {
                success: true,
                status: response.data.data.status, // e.g. "SUCCEEDED", "PENDING"
                data: response.data.data
            };
        }
        return { success: false, error: 'Invalid response from status check' };
    } catch (error: any) {
        console.error('Error checking payment status:', error.response?.data || error.message);
        return { success: false, error: error.message };
    }
};