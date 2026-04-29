import crypto from 'crypto';
import { env } from '../config/env.js';

interface TwoFactorSetupResponse {
    success: boolean;
    data: {
        qrCode: string;
        secret: string;
        backupCodes: string[];
    };
}

interface TwoFactorVerifyResponse {
    success: boolean;
    data: {
        verified: boolean, message: string, enabled: boolean
    }
}

const SAAS_BASE_URL = env.TWO_FACTOR_SAAS_BASE_URL;

async function generateSignature(method: string, path: string, timestamp: string, body: any, secret: string): Promise<string> {
    const payload = method + path + timestamp + JSON.stringify(body);
    return crypto.createHmac('sha256', secret).update(payload).digest('base64');
}

export const twoFactorService = {
    async setup(userId: string, userEmail: string): Promise<TwoFactorSetupResponse> {
        const path = '/api/v1/2fa/setup';
        const body = { user_id: userId, user_email: userEmail };
        const timestamp = Date.now().toString();
        const signature = await generateSignature('POST', path, timestamp, body, env.TWO_FACTOR_API_SECRET);

        const response = await fetch(`${SAAS_BASE_URL}${path}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': env.TWO_FACTOR_API_KEY,
                'x-api-secret': signature,
                'x-timestamp': timestamp,
            },
            body: JSON.stringify(body),
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`2FA SaaS setup failed: ${error}`);
        }
        return await response.json() as TwoFactorSetupResponse;
    },

    async verify(userId: string, code: string): Promise<boolean> {
        try {
            const path = '/api/v1/2fa/verify';
            const body = { user_id: userId, code };
            const timestamp = Date.now().toString();
            const signature = await generateSignature('POST', path, timestamp, body, env.TWO_FACTOR_API_SECRET);

            const response = await fetch(`${SAAS_BASE_URL}${path}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': env.TWO_FACTOR_API_KEY,
                    'x-api-secret': signature,
                    'x-timestamp': timestamp,
                },
                body: JSON.stringify(body),
            });

            if (!response.ok) {
                return false;
            }
            const data = await response.json() as TwoFactorVerifyResponse;
            return data.success === true && data.data && data.data.verified === true;
        } catch (err) {
            console.error('2FA SaaS verify error:', err);
            return false;
        }
    },

    async disable(userId: string): Promise<boolean> {
        const path = '/api/v1/2fa/disable';
        const body = { user_id: userId };
        const timestamp = Date.now().toString();
        const signature = await generateSignature('POST', path, timestamp, body, env.TWO_FACTOR_API_SECRET);

        const response = await fetch(`${SAAS_BASE_URL}${path}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': env.TWO_FACTOR_API_KEY,
                'x-api-secret': signature,
                'x-timestamp': timestamp,
            },
            body: JSON.stringify(body),
        });
        console.log(await response.json())
        if (!response.ok) {
            const error = await response.text();
            throw new Error(`2FA SaaS disable failed: ${error}`);
        }

        return true;
    }
};
