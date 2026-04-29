import 'dotenv/config';
import { parseDuration } from '../utils/whatsapp/parseDuration.js';

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  PORT: parseInt(process.env.PORT ?? '3001', 10),
  DATABASE_URL: process.env.DATABASE_URL ?? '',
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret',
  ACCESS_EXPIRY: process.env.ACCESS_EXPIRY ?? '15m',
  REFRESH_EXPIRY: process.env.REFRESH_EXPIRY ?? '7d',
  TWO_FACTOR_API_KEY: process.env.TWO_FACTOR_API_KEY ?? '',
  TWO_FACTOR_API_SECRET: process.env.TWO_FACTOR_API_SECRET ?? '',
  TWO_FACTOR_SAAS_BASE_URL: process.env.TWO_FACTOR_SAAS_BASE_URL ?? 'https://2fa-saas-api.oclocksoftware.info',
  WHATSAPP_TOKEN: process.env.WHATSAPP_TOKEN ?? '',
  WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID ?? '',
  WEBHOOK_VERIFY_TOKEN: process.env.WEBHOOK_VERIFY_TOKEN ?? '',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY ?? '',
  QR_API_KEY: process.env.QR_API_KEY ?? '',
  QR_API_BASE_URL: process.env.QR_API_BASE_URL ?? '',
  PAYMENT_POLLING_INTERVAL_MS: parseDuration(process.env.PAYMENT_POLLING_INTERVAL, 10000),
  PAYMENT_POLLING_TIMEOUT_MS: parseDuration(process.env.PAYMENT_POLLING_TIMEOUT, 600000),
  PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL ?? '',
  META_CATALOG_ID: process.env.META_CATALOG_ID ?? '',
  ONEMAP_API_EMAIL: process.env.ONEMAP_API_EMAIL ?? '',
  ONEMAP_API_PASSWORD: process.env.ONEMAP_API_PASSWORD ?? '',
  ONEMAP_BASE_URL: process.env.ONEMAP_BASE_URL ?? 'https://www.onemap.gov.sg',
};
