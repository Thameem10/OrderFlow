import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { cleanupExpiredCarts } from './whatsapp/cartManager.js';
import { verifyWebhook, handleIncomingMessage } from './whatsapp/webhookHandler.js';
import { auditRoutes, authRoutes, categoryRoutes, brandRoutes, dashboardRoutes, companySettingsRoutes, customerRoutes, deliveryProviderRoutes, generalSettingsRoutes, locationRoutes, orderRoutes, paymentRoutes, permissionRoutes, productRoutes, promotionRoutes, purchaseOrderRoutes, refundRoutes, roleRoutes, settlementRoutes, vendorRoutes, userRoutes, stockAdjustmentRoutes, wholesalePriceRoutes, deliveryChargesRoutes, pickupSlotsRoutes } from './routes/api.js';
import uploadRoutes from './routes/uploadRoutes.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.set('trust proxy', 1); // Trust first proxy (e.g. ngrok, nginx)
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(
  cors({
    origin: ['http://localhost:5173', 'https://orderflow.oclocksoftware.info', 'https://orderflow.juzapps.com']
  })
);

app.use(express.json());

// Serve static files from uploads directory
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// API Router
const apiRouter = express.Router();

// Rate limiter for WhatsApp Webhook
const limiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.',
});

// WhatsApp Webhook routes
apiRouter.get('/webhook', verifyWebhook);
apiRouter.post('/webhook', limiter, handleIncomingMessage);

// Health check and API status
apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true });
});

apiRouter.get('/status', (_req, res) => {
  res.json({
    status: 'online',
    service: 'OrderFlow API',
    version: '1.0.0',
  });
});

// API Module routes
apiRouter.use('/auth', authRoutes);
apiRouter.use('/dashboard', dashboardRoutes);
apiRouter.use('/locations', locationRoutes);
apiRouter.use('/customers', customerRoutes);
apiRouter.use('/orders', orderRoutes);
apiRouter.use('/products', productRoutes);
apiRouter.use('/categories', categoryRoutes);
apiRouter.use('/brands', brandRoutes);
apiRouter.use('/payments', paymentRoutes);
apiRouter.use('/settlements', settlementRoutes);
apiRouter.use('/refunds', refundRoutes);
apiRouter.use('/promotions', promotionRoutes);
apiRouter.use('/vendors', vendorRoutes);
apiRouter.use('/purchase-orders', purchaseOrderRoutes);
apiRouter.use('/stock-adjustments', stockAdjustmentRoutes);
apiRouter.use('/users', userRoutes);
apiRouter.use('/roles', roleRoutes);
apiRouter.use('/permissions', permissionRoutes);
apiRouter.use('/audit-logs', auditRoutes);
apiRouter.use('/company-settings', companySettingsRoutes);
apiRouter.use('/delivery-providers', deliveryProviderRoutes);
apiRouter.use('/delivery-charges', deliveryChargesRoutes);
apiRouter.use('/pickup-slots', pickupSlotsRoutes);
apiRouter.use('/wholesale-prices', wholesalePriceRoutes);
apiRouter.use('/general-settings', generalSettingsRoutes);
apiRouter.use('/upload', uploadRoutes);

apiRouter.get('/', (_req, res) => {
  res.json({ message: 'OrderFlow API' });
});

// Mount all routes
app.use('/api', apiRouter);

import { paymentPollingService } from './whatsapp/paymentPollingService.js';

app.listen(env.PORT, async () => {
  console.log(`API listening on http://localhost:${env.PORT}`);
  console.log(`Webhook URL: http://localhost:${env.PORT}/api/webhook`);
  console.log('Waiting for incoming WhatsApp messages...');
  
  // Resume pending payment polls
  try {
    await paymentPollingService.init();
  } catch (error: any) {
    console.error('Error initializing payment polling service:', error.message);
  }
});

// WhatsApp Cart Cleanup - every hour
setInterval(async () => {
  try {
    await cleanupExpiredCarts();
  } catch (error: any) {
    console.error('Error in cart cleanup interval:', error.message);
  }
}, 60 * 60 * 1000);

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});