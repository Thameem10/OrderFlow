import axios from 'axios';
import { env } from '../../config/env.js';

// Simple in-memory cache for the token
let cachedToken: string | null = null;
let tokenExpiry: number = 0;

/**
 * Fetches or refreshes the OneMap access token using credentials from env.
 */
async function getAccessToken(): Promise<string | null> {
    try {
        // If we have a valid cached token, return it
        const now = Date.now();
        if (cachedToken && now < tokenExpiry) {
            return cachedToken;
        }

        console.log('[OneMap] Refreshing access token...');
        
        if (!env.ONEMAP_API_EMAIL || !env.ONEMAP_API_PASSWORD) {
            console.warn('[OneMap] Missing API credentials in environment.');
            return null;
        }

        const response = await axios.post(`${env.ONEMAP_BASE_URL}/api/auth/post/getToken`, {
            email: env.ONEMAP_API_EMAIL,
            password: env.ONEMAP_API_PASSWORD,
        }, { timeout: 10000 });

        if (response.data && response.data.access_token) {
            cachedToken = response.data.access_token;
            // Token usually valid for 3 days, but we'll set a conservative expiry (e.g., 2.5 days)
            // or use the server provided expiry if available.
            tokenExpiry = now + (2.5 * 24 * 60 * 60 * 1000); 
            console.log('[OneMap] Token refreshed successfully.');
            return cachedToken;
        }

        console.error('[OneMap] Failed to obtain access token:', response.data);
        return null;
    } catch (error: any) {
        console.error('[OneMap] Error refreshing token:', error.response?.data || error.message);
        return null;
    }
}

/**
 * Resolves a Singapore pincode into a full address using the OneMap API.
 * @param pincode 6-digit Singapore postal code
 * @returns The full address string or null if not found/error
 */
export async function resolveAddressFromPincode(pincode: string): Promise<string | null> {
    try {
        console.log(`[OneMap] Resolving address for pincode: ${pincode}`);
        
        const token = await getAccessToken();
        
        // Even without a token, the common/elastic/search might work (publicly), 
        // but using a token is preferred for quota and reliability.
        const headers: any = {};
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        const url = `${env.ONEMAP_BASE_URL}/api/common/elastic/search?searchVal=${pincode}&returnGeom=Y&getAddrDetails=Y`;
        const response = await axios.get(url, { 
            headers,
            timeout: 10000 
        });

        if (response.data && response.data.results && response.data.results.length > 0) {
            const primaryResult = response.data.results[0];
            const fullAddress = primaryResult.ADDRESS;
            console.log(`[OneMap] Successfully resolved: ${fullAddress}`);
            return fullAddress;
        }

        console.warn(`[OneMap] No results found for pincode: ${pincode}`);
        return null;
    } catch (error: any) {
        console.error(`[OneMap] API Error: ${error.message}`);
        return null;
    }
}
