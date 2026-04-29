import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import * as auditController from '../controllers/auditLogsController.js';
import * as brandController from '../controllers/brandsController.js';
import * as categoryController from '../controllers/categoriesController.js';
import * as authController from '../controllers/authController.js';
import * as dashboardController from '../controllers/dashboardController.js';
import * as companySettingsController from '../controllers/companySettingsController.js';
import * as customerController from '../controllers/customersController.js';
import * as deliveryProviderController from '../controllers/deliveryProvidersController.js';
import * as deliveryChargesController from '../controllers/deliveryChargesController.js';
import * as generalSettingsController from '../controllers/generalSettingsController.js';
import * as locationController from '../controllers/locationsController.js';
import * as orderController from '../controllers/ordersController.js';
import * as paymentController from '../controllers/paymentsController.js';
import * as permissionController from '../controllers/permissionsController.js';
import * as productController from '../controllers/productsController.js';
import * as promotionController from '../controllers/promotionsController.js';
import * as purchaseOrderController from '../controllers/purchaseOrdersController.js';
import * as refundController from '../controllers/refundsController.js';
import * as roleController from '../controllers/rolesController.js';
import * as settlementController from '../controllers/settlementsController.js';
import * as stockAdjustmentController from '../controllers/stock-adjustmentsController.js';
import * as userController from '../controllers/usersController.js';
import * as vendorController from '../controllers/vendorsController.js';
import * as wholesalePriceController from '../controllers/wholeSalePricesController.js';
import * as pickupSlotsController from '../controllers/pickupSlotsController.js';

export const apiRoutes = Router();

// --- Audit Logs ---
export const auditRoutes = Router();
auditRoutes.use(authMiddleware);
auditRoutes.get('/', auditController.getAuditLogs);

// --- Brands ---
export const brandRoutes = Router();
brandRoutes.use(authMiddleware);
brandRoutes.get('/', brandController.getBrands);
brandRoutes.get('/:id', brandController.getBrandById);
brandRoutes.post('/', brandController.createBrand);
brandRoutes.patch('/:id', brandController.updateBrand);
brandRoutes.delete('/:id', brandController.deleteBrand);

// --- Categories ---
export const categoryRoutes = Router();
categoryRoutes.use(authMiddleware);
categoryRoutes.get('/', categoryController.getCategories);
categoryRoutes.get('/:id', categoryController.getCategoryById);
categoryRoutes.post('/', categoryController.createCategory);
categoryRoutes.patch('/:id', categoryController.updateCategory);
categoryRoutes.delete('/:id', categoryController.deleteCategory);

// --- Auth ---
export const authRoutes = Router();
authRoutes.post('/login', authController.login);
authRoutes.post('/refresh', authController.refresh);
authRoutes.post('/logout', authMiddleware, authController.logout);
authRoutes.get('/me', authMiddleware, authController.getProfile);
authRoutes.patch('/me', authMiddleware, authController.updateProfile);
authRoutes.patch('/me/settings', authMiddleware, authController.updateSettings);
authRoutes.post('/me/change-password', authMiddleware, authController.changePassword);
authRoutes.post('/2fa/setup', authMiddleware, authController.setup2FA);
authRoutes.post('/2fa/verify-setup', authMiddleware, authController.verifySetup2FA);
authRoutes.post('/2fa/verify-login', authController.verifyLogin2FA);
authRoutes.post('/2fa/disable', authMiddleware, authController.disable2FA);

// --- Dashboard ---
export const dashboardRoutes = Router();
dashboardRoutes.use(authMiddleware);
dashboardRoutes.get('/summary', dashboardController.getDashboardSummary);

// --- Company Settings ---
export const companySettingsRoutes = Router();
companySettingsRoutes.use(authMiddleware);
companySettingsRoutes.get('/', companySettingsController.getCompanySettings);
companySettingsRoutes.patch('/', companySettingsController.updateCompanySettings);

// --- Customers ---
export const customerRoutes = Router();
customerRoutes.use(authMiddleware);
customerRoutes.get('/', customerController.getCustomers);
customerRoutes.get('/:id', customerController.getCustomerById);
customerRoutes.post('/', customerController.createOrSyncCustomer);
customerRoutes.patch('/:id', customerController.updateCustomer);
customerRoutes.delete('/:id', customerController.deleteCustomer);

// --- Delivery Providers ---
export const deliveryProviderRoutes = Router();
deliveryProviderRoutes.use(authMiddleware);
deliveryProviderRoutes.get('/', deliveryProviderController.getDeliveryProviders);
deliveryProviderRoutes.get('/:id', deliveryProviderController.getDeliveryProviderById);
deliveryProviderRoutes.post('/', deliveryProviderController.createDeliveryProvider);
deliveryProviderRoutes.patch('/:id', deliveryProviderController.updateDeliveryProvider);
deliveryProviderRoutes.delete('/:id', deliveryProviderController.deleteDeliveryProvider);

// --- Delivery Charges ---
export const deliveryChargesRoutes = Router();
deliveryChargesRoutes.use(authMiddleware);
deliveryChargesRoutes.get('/', deliveryChargesController.getDeliveryCharges);
deliveryChargesRoutes.post('/', deliveryChargesController.createDeliveryCharge);
deliveryChargesRoutes.patch('/:id', deliveryChargesController.updateDeliveryCharge);
deliveryChargesRoutes.delete('/:id', deliveryChargesController.deleteDeliveryCharge);

// --- Pickup Slots ---
export const pickupSlotsRoutes = Router();
pickupSlotsRoutes.use(authMiddleware);
pickupSlotsRoutes.get('/', pickupSlotsController.getPickupSlots);
pickupSlotsRoutes.post('/', pickupSlotsController.createPickupSlot);
pickupSlotsRoutes.patch('/:id', pickupSlotsController.updatePickupSlot);
pickupSlotsRoutes.delete('/:id', pickupSlotsController.deletePickupSlot);

// --- General Settings ---
export const generalSettingsRoutes = Router();
generalSettingsRoutes.use(authMiddleware);
generalSettingsRoutes.get('/', generalSettingsController.getGeneralSettings);
generalSettingsRoutes.patch('/', generalSettingsController.updateGeneralSettings);

// --- Locations ---
export const locationRoutes = Router();
locationRoutes.use(authMiddleware);
locationRoutes.get('/report', locationController.getLocationReport);
locationRoutes.get('/', locationController.getLocations);
locationRoutes.get('/:id', locationController.getLocationById);
locationRoutes.post('/', locationController.createLocation);
locationRoutes.patch('/:id', locationController.updateLocation);
locationRoutes.delete('/:id', locationController.deleteLocation);

// --- Orders ---
export const orderRoutes = Router();
orderRoutes.use(authMiddleware);
orderRoutes.get('/', orderController.getOrders);
orderRoutes.get('/:id', orderController.getOrderById);
orderRoutes.post('/', orderController.createOrder);
orderRoutes.post('/bulk', orderController.createBulkOrders);
orderRoutes.patch('/:id', orderController.updateOrder);

// --- Payments ---
export const paymentRoutes = Router();
paymentRoutes.use(authMiddleware);
paymentRoutes.get('/report', paymentController.getPaymentReport);
paymentRoutes.get('/disputes', paymentController.getDisputePayments);
paymentRoutes.get('/', paymentController.getPayments);
paymentRoutes.get('/:id', paymentController.getPaymentById);

// --- Permissions ---
export const permissionRoutes = Router();
permissionRoutes.use(authMiddleware);
permissionRoutes.get('/', permissionController.getPermissions);
permissionRoutes.post('/', permissionController.createPermission);
permissionRoutes.patch('/:id', permissionController.updatePermission);
permissionRoutes.delete('/:id', permissionController.deletePermission);

// --- Products ---
export const productRoutes = Router();
productRoutes.use(authMiddleware);
productRoutes.get('/sales-report', productController.getSalesReport);
productRoutes.get('/report', productController.getStockReport);
productRoutes.get('/', productController.getProducts);
productRoutes.get('/:id', productController.getProductById);
productRoutes.post('/', productController.createProduct);
productRoutes.patch('/:id', productController.updateProduct);
productRoutes.delete('/:id', productController.deleteProduct);

// --- Promotions ---
export const promotionRoutes = Router();
promotionRoutes.get('/active', promotionController.getActivePromotions); // public, no auth needed
promotionRoutes.use(authMiddleware);
promotionRoutes.get('/', promotionController.getPromotions);
promotionRoutes.get('/:id', promotionController.getPromotionById);
promotionRoutes.post('/', promotionController.createPromotion);
promotionRoutes.patch('/:id', promotionController.updatePromotion);
promotionRoutes.delete('/:id', promotionController.deletePromotion);

// --- Purchase Orders ---
export const purchaseOrderRoutes = Router();
purchaseOrderRoutes.use(authMiddleware);
purchaseOrderRoutes.get('/', purchaseOrderController.getPurchaseOrders);
purchaseOrderRoutes.get('/:id', purchaseOrderController.getPurchaseOrderById);
purchaseOrderRoutes.post('/', purchaseOrderController.createPurchaseOrder);
purchaseOrderRoutes.patch('/:id', purchaseOrderController.updatePurchaseOrder);
purchaseOrderRoutes.delete('/:id', purchaseOrderController.deletePurchaseOrder);

// --- Refunds ---
export const refundRoutes = Router();
refundRoutes.use(authMiddleware);
refundRoutes.get('/', refundController.getRefunds);
refundRoutes.get('/:id', refundController.getRefundById);

// --- Roles ---
export const roleRoutes = Router();
roleRoutes.use(authMiddleware);
roleRoutes.get('/', roleController.getRoles);
roleRoutes.get('/:id', roleController.getRoleById);
roleRoutes.post('/', roleController.createRole);
roleRoutes.patch('/:id', roleController.updateRole);
roleRoutes.delete('/:id', roleController.deleteRole);

// --- Settlements ---
export const settlementRoutes = Router();
settlementRoutes.use(authMiddleware);
settlementRoutes.get('/', settlementController.getSettlements);

// --- Stock Adjustments ---
export const stockAdjustmentRoutes = Router();
stockAdjustmentRoutes.use(authMiddleware);
stockAdjustmentRoutes.get('/', stockAdjustmentController.getStockAdjustments);
stockAdjustmentRoutes.get('/:id', stockAdjustmentController.getStockAdjustmentById);
stockAdjustmentRoutes.post('/', stockAdjustmentController.createStockAdjustment);
stockAdjustmentRoutes.patch('/:id', stockAdjustmentController.updateStockAdjustment);
stockAdjustmentRoutes.delete('/:id', stockAdjustmentController.deleteStockAdjustment);

// --- Users ---
export const userRoutes = Router();
userRoutes.use(authMiddleware);
userRoutes.get('/', userController.getUsers);
userRoutes.get('/:id', userController.getUserById);
userRoutes.post('/', userController.createUser);
userRoutes.patch('/:id', userController.updateUser);
userRoutes.delete('/:id', userController.deleteUser);

// --- Vendors ---
export const vendorRoutes = Router();
vendorRoutes.use(authMiddleware);
vendorRoutes.get('/', vendorController.getVendors);
vendorRoutes.get('/:id', vendorController.getVendorById);
vendorRoutes.post('/', vendorController.createVendor);
vendorRoutes.patch('/:id', vendorController.updateVendor);
vendorRoutes.delete('/:id', vendorController.deleteVendor);

// --- Wholesale Prices ---
export const wholesalePriceRoutes = Router();
wholesalePriceRoutes.use(authMiddleware);
wholesalePriceRoutes.get('/config/enums', wholesalePriceController.getWholesalePriceEnums);
wholesalePriceRoutes.get('/product/:productId', wholesalePriceController.getWholesalePricesByProduct);
wholesalePriceRoutes.get('/:productId', wholesalePriceController.getDefaultWholesalePrice);
