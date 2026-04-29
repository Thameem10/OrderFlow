export type OrderState =
  | 'CREATED'
  | 'PAYMENT_CONFIRMED'
  | 'CONFIRMED'
  | 'ACCEPTED'
  | 'PACKER_ASSIGNED'
  | 'PACKING_IN_PROGRESS'
  | 'PREPARING'
  | 'PACKED'
  | 'READY'
  | 'DELIVERY_REQUESTED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'SETTLED'
  | 'DECLINED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'DELIVERY_FAILED';

export type PaymentMode = 'PAYNOW' | 'CARD' | 'CASH';
export type PaymentStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED';
export type DeliveryStatus = 'PENDING' | 'ASSIGNED' | 'PICKED_UP' | 'IN_TRANSIT' | 'DELIVERED' | 'FAILED';
export type PackerStatus = 'AVAILABLE' | 'BUSY' | 'OFFLINE' | 'DISABLED';
/** Role is now dynamic (from API). Use string for role name. */
export type UserRole = string;
export type RefundType = 'AUTO' | 'MANUAL';
export type RefundStatus = 'PENDING' | 'APPROVED' | 'COMPLETED' | 'REJECTED';
export type LocationName = string;

export interface OrderItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface Order {
  id: string;
  customerId: string;
  customerName: string;
  whatsappNo: string;
  location: LocationName;
  items: OrderItem[];
  totalWeight: number;
  subtotal: number;
  deliveryFee: number;
  grandTotal: number;
  paymentMode: PaymentMode;
  state: OrderState;
  createdAt: string;
  updatedAt: string;
  stateHistory: StateHistoryEntry[];
  deliveryAddress: string;
  packerName?: string;
  packerId?: string;
}

export interface StateHistoryEntry {
  state: OrderState;
  timestamp: string;
  actor?: string;
}

export interface Customer {
  id: string;
  name: string;
  whatsappNo: string;
  email?: string;
  ordersCount: number;
  totalSpend: number;
  lastOrderDate?: string;
  preferredLocation: LocationName;
  address: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  categoryId: string;
  brandId: string;
  weight: number;
  basePrice: number;
  promoPrice?: number;
  stock: Record<LocationName, number>;
  hotSelling: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  imageUrl?: string;
  quantity?: number;
  // Wholesale fields
  uom?: UOM;
  uomType?: UOMType;
  wholesaleSellingPrice?: number;
  wholesaleQuantity?: number;
  wholesaleLocation?: string;
  productUoms?: { id?: number; uom: UOM; uomType: UOMType }[];
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  productCount: number;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface Brand {
  id: string;
  name: string;
  productCount: number;
  status: 'ACTIVE' | 'INACTIVE';
  logoUrl?: string;
}

export interface Packer {
  id: string;
  name: string;
  mobile: string;
  email: string;
  location: LocationName;
  status: PackerStatus;
  ordersToday: number;
  currentOrderId?: string;
  avatar?: string;
}

export interface Location {
  id: string;
  name: LocationName;
  type: string;
  code: string;
  pincodes: string[];
  cutoffTime: string;
  deliveryWindow: string;
  deliveryCharges: { minWeight: number; maxWeight: number; charge: number }[];
}

export interface DeliveryJob {
  id: string;
  orderId: string;
  provider: string;
  externalId: string;
  trackingId: string;
  status: DeliveryStatus;
  fee: number;
  createdAt: string;
  updatedAt: string;
  requestPayload?: object;
  responsePayload?: object;
}

export interface WebhookLog {
  id: string;
  timestamp: string;
  orderId: string;
  providerStatus: string;
  mappedState: OrderState;
  processTime: number;
  signatureValid: boolean;
  isDuplicate: boolean;
}

export interface Payment {
  id: string;
  orderId: string;
  customerId: string;
  customerName: string;
  amount: number;
  mode: PaymentMode;
  transactionId: string;
  status: PaymentStatus;
  settledAt?: string;
  createdAt: string;
}

export interface Settlement {
  date: string;
  ordersCount: number;
  grossAmount: number;
  fees: number;
  netAmount: number;
  status: 'PENDING' | 'COMPLETED';
}

export interface Refund {
  id: string;
  orderId: string;
  customerId: string;
  customerName: string;
  amount: number;
  reason: string;
  type: RefundType;
  status: RefundStatus;
  initiatedBy: string;
  createdAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  location?: LocationName;
  status: 'ACTIVE' | 'INACTIVE';
  lastLogin?: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  role: string;
  roleName?: string;
  actionType: string;
  entityId: string;
  details: string;
  ipAddress: string;
}

export interface Permission {
  id: string;
  module: string;
  action: string;
  name: string;
  description: string;
  created_at: string;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  is_system: boolean;
  created_at: string;
  updated_at: string;
  permissions?: Permission[];
}

export interface RolePermission {
  id: string;
  role_id: string;
  permission_id: string;
  created_at: string;
}

export type PromotionType = 'BOGO' | 'PERCENTAGE_DISCOUNT' | 'FIXED_DISCOUNT' | 'FREE_DELIVERY';
export type PromotionStatus = 'ACTIVE' | 'INACTIVE' | 'SCHEDULED' | 'EXPIRED';
export type PromotionApplicability = 'SPECIFIC_PRODUCTS' | 'CATEGORY' | 'BRAND' | 'ALL_PRODUCTS' | 'ORDER_TOTAL';

export interface Promotion {
  id: string;
  code: string;
  name: string;
  description: string;
  type: PromotionType;
  status: PromotionStatus;
  applicability: PromotionApplicability;
  discountValue?: number;
  minOrderAmount?: number;
  maxDiscountAmount?: number;
  applicableProductIds?: string[];
  applicableCategoryIds?: string[];
  applicableBrandIds?: string[];
  locationIds?: string[];
  validFrom: string;
  validUntil: string;
  usageLimit?: number;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

// Purchase Order types
export type UOM = 'KG' | 'G' | 'PCS' | 'PKT' | 'BOX' | 'CTN' | 'SET';
export type UOMType = 'ONE_X_ONE' | 'ONE_X_FIVE' | 'ONE_X_TEN' | 'ONE_X_TWELVE' | 'ONE_X_TWENTY' | 'ONE_X_TWENTY_FOUR' | 'ONE_X_THIRTY' | 'ONE_X_FIFTY';

export interface PurchaseOrderItem {
  sku: string;
  productName: string;
  description?: string;
  uom: string;
  uomType: UOMType;
  quantity: number;
  focQuantity: number;
  unitCost: number;
  discount: number;
  sellingPrice: number;
  qoh: number;
  netPrice: number;
  total: number;
}

export interface Vendor {
  id: string;
  code: string;
  name: string;
  phone: string;
  address: string;
  remarks?: string;
}

export interface PurchaseOrder {
  id: string;
  tranNo: string;
  tranDate: string;
  deliveryDate: string;
  referenceNo?: string;
  currencyCode: string;
  conversionRate: number;
  taxClass: string;
  vendorCode: string;
  vendorName: string;
  vendorPhone: string;
  vendorAddress: string;
  vendorRemarks?: string;
  location: LocationName;
  deliveryLocation: LocationName;
  items: PurchaseOrderItem[];
  createdAt: string;
  updatedAt: string;
}
