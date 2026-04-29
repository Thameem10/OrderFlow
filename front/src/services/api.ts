/**
 * API client with token and refresh handling.
 * Base URL from VITE_API_BASE_URL; 401 triggers refresh then retry.
 */

const BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3071/api';

let accessToken: string | null = null;
let refreshToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;

export function setTokens(access: string | null, refresh: string | null) {
  accessToken = access;
  refreshToken = refresh;
  if (refresh) {
    try {
      localStorage.setItem('refreshToken', refresh);
    } catch {
      // ignore
    }
  } else {
    try {
      localStorage.removeItem('refreshToken');
    } catch {
      // ignore
    }
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getRefreshToken(): string | null {
  if (refreshToken) return refreshToken;
  try {
    return localStorage.getItem('refreshToken');
  } catch {
    return null;
  }
}

export type OnRefreshFailed = () => void;
let onRefreshFailed: OnRefreshFailed = () => { };

export function setOnRefreshFailed(fn: OnRefreshFailed) {
  onRefreshFailed = fn;
}

async function doRefresh(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const ref = getRefreshToken();
    if (!ref) return false;
    try {
      const res = await fetch(`${BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: ref }),
      });
      if (!res.ok) {
        onRefreshFailed();
        return false;
      }
      const data = await res.json();
      accessToken = data.accessToken;
      refreshToken = data.refreshToken ?? ref;
      if (data.refreshToken) {
        try {
          localStorage.setItem('refreshToken', data.refreshToken);
        } catch {
          // ignore
        }
      }
      return true;
    } catch {
      onRefreshFailed();
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function request<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {}
): Promise<T> {
  const { skipAuth, ...init } = options;
  const url = path.startsWith('http') ? path : `${BASE}${path.startsWith('/') ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string>),
  };
  if (!skipAuth && accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  let res = await fetch(url, { ...init, headers });
  if (res.status === 401 && !skipAuth && getRefreshToken()) {
    const refreshed = await doRefresh();
    if (refreshed && accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
      res = await fetch(url, { ...init, headers });
    }
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error((err as { error?: string }).error ?? `Request failed ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<{ accessToken?: string; refreshToken?: string; user?: Record<string, unknown>; twoFactorRequired?: boolean; userId?: number; email?: string }>(
        '/auth/login',
        { method: 'POST', body: JSON.stringify({ email, password }), skipAuth: true }
      ),
    refresh: () =>
      request<{ accessToken: string; refreshToken?: string; user?: Record<string, unknown> }>(
        '/auth/refresh',
        { method: 'POST', body: JSON.stringify({ refreshToken: getRefreshToken() }), skipAuth: true }
      ),
    logout: () =>
      request<{ ok: boolean }>('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: getRefreshToken() }),
      }),
    me: () => request<Record<string, unknown>>('/auth/me'),
    updateProfile: (body: unknown) => request<unknown>('/auth/me', { method: 'PATCH', body: JSON.stringify(body) }),
    updateSettings: (body: unknown) => request<unknown>('/auth/me/settings', { method: 'PATCH', body: JSON.stringify(body) }),
    changePassword: (body: unknown) => request<{ message: string }>('/auth/me/change-password', { method: 'POST', body: JSON.stringify(body) }),
    twoFactorSetup: (body: unknown) => request<{ success: boolean; data: { qrCode: string; secret: string; backupCodes: string[] }; alreadyEnabled?: boolean }>('/auth/2fa/setup', { method: 'POST', body: JSON.stringify(body) }),
    twoFactorVerifySetup: (body: unknown) => request<{ message: string }>('/auth/2fa/verify-setup', { method: 'POST', body: JSON.stringify(body) }),
    twoFactorVerifyLogin: (userId: number, code: string) => request<{ accessToken: string; refreshToken: string; user: Record<string, unknown> }>('/auth/2fa/verify-login', { method: 'POST', body: JSON.stringify({ userId, code }), skipAuth: true }),
    twoFactorDisable: (code: string) => request<{ message: string }>('/auth/2fa/disable', { method: 'POST', body: JSON.stringify({ code }) }),
  },
  dashboard: {
    summary: () => request<Record<string, unknown>>('/dashboard/summary'),
  },
  locations: {
    list: () => request<unknown[]>('/locations'),
    get: (id: number) => request<unknown>(`/locations/${id}`),
    report: (params: { startDate?: string; endDate?: string }) => {
      const q = new URLSearchParams();
      if (params.startDate) q.set('startDate', params.startDate);
      if (params.endDate) q.set('endDate', params.endDate);
      return request<any[]>(`/locations/report?${q.toString()}`);
    },
    create: (body: unknown) => request<unknown>('/locations', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/locations/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: number) => request<void>(`/locations/${id}`, { method: 'DELETE' }),
  },
  customers: {
    list: (params?: { page?: number; limit?: number; search?: string; locationId?: number; sortBy?: string; sortDir?: string }) => {
      const q = new URLSearchParams();
      if (params?.page != null) q.set('page', String(params.page));
      if (params?.limit != null) q.set('limit', String(params.limit));
      if (params?.search) q.set('search', params.search);
      if (params?.locationId != null) q.set('locationId', String(params.locationId));
      if (params?.sortBy) q.set('sortBy', params.sortBy);
      if (params?.sortDir) q.set('sortDir', params.sortDir);
      const query = q.toString();
      return request<{ data: any[]; total: number; page: number; totalPages: number }>(`/customers${query ? `?${query}` : ''}`);
    },
    get: (id: number) => request<unknown>(`/customers/${id}`),
    create: (body: unknown) => request<unknown>('/customers', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/customers/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: number) => request<void>(`/customers/${id}`, { method: 'DELETE' }),
  },
  orders: {
    list: (params?: { page?: number; limit?: number; search?: string; state?: string; locationId?: number; customerId?: number; paymentMode?: string; sortBy?: string; sortDir?: string }) => {
      const q = new URLSearchParams();
      if (params?.page != null) q.set('page', String(params.page));
      if (params?.limit != null) q.set('limit', String(params.limit));
      if (params?.search) q.set('search', params.search);
      if (params?.state) q.set('state', params.state);
      if (params?.locationId != null) q.set('locationId', String(params.locationId));
      if (params?.customerId != null) q.set('customerId', String(params.customerId));
      if (params?.paymentMode) q.set('paymentMode', params.paymentMode);
      if (params?.sortBy) q.set('sortBy', params.sortBy);
      if (params?.sortDir) q.set('sortDir', params.sortDir);
      const query = q.toString();
      return request<{ data: any[]; total: number; page: number; totalPages: number }>(`/orders${query ? `?${query}` : ''}`);
    },
    get: (id: number) => request<unknown>(`/orders/${id}`),
    create: (body: unknown) => request<unknown>('/orders', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/orders/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  },
  products: {
    list: (params?: { page?: number; limit?: number; search?: string; categoryId?: number; brandId?: number; status?: string }) => {
      const q = new URLSearchParams();
      if (params?.page != null) q.set('page', String(params.page));
      if (params?.limit != null) q.set('limit', String(params.limit));
      if (params?.search) q.set('search', params.search);
      if (params?.categoryId != null) q.set('categoryId', String(params.categoryId));
      if (params?.brandId != null) q.set('brandId', String(params.brandId));
      if (params?.status) q.set('status', params.status);
      const query = q.toString();
      return request<{ data: any[]; total: number; page: number; totalPages: number }>(`/products${query ? `?${query}` : ''}`);
    },
    report: () => request<any[]>('/products/report'),
    salesReport: (params: { startDate?: string; endDate?: string; locationId?: string }) => {
      const q = new URLSearchParams();
      if (params.startDate) q.set('startDate', params.startDate);
      if (params.endDate) q.set('endDate', params.endDate);
      if (params.locationId && params.locationId !== 'all') q.set('locationId', params.locationId);
      return request<any[]>(`/products/sales-report?${q.toString()}`);
    },
    get: (id: number) => request<unknown>(`/products/${id}`),
    create: (body: unknown) => request<unknown>('/products', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/products/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: number) => request<void>(`/products/${id}`, { method: 'DELETE' }),
  },
  categories: {
    list: (params?: { page?: number; limit?: number; search?: string; status?: string }) => {
      const q = new URLSearchParams();
      if (params?.page != null) q.set('page', String(params.page));
      if (params?.limit != null) q.set('limit', String(params.limit));
      if (params?.search) q.set('search', params.search);
      if (params?.status) q.set('status', params.status);
      const query = q.toString();
      return request<{ data: any[]; total: number; page: number; totalPages: number }>(`/categories${query ? `?${query}` : ''}`);
    },
    get: (id: number) => request<unknown>(`/categories/${id}`),
    create: (body: unknown) => request<unknown>('/categories', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/categories/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: number) => request<void>(`/categories/${id}`, { method: 'DELETE' }),
  },
  brands: {
    list: (params?: { page?: number; limit?: number; search?: string; status?: string }) => {
      const q = new URLSearchParams();
      if (params?.page != null) q.set('page', String(params.page));
      if (params?.limit != null) q.set('limit', String(params.limit));
      if (params?.search) q.set('search', params.search);
      if (params?.status) q.set('status', params.status);
      const query = q.toString();
      return request<{ data: any[]; total: number; page: number; totalPages: number }>(`/brands${query ? `?${query}` : ''}`);
    },
    get: (id: number) => request<unknown>(`/brands/${id}`),
    create: (body: unknown) => request<unknown>('/brands', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/brands/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: number) => request<void>(`/brands/${id}`, { method: 'DELETE' }),
  },
  payments: {
    report: (params: { startDate?: string; endDate?: string }) => {
      const q = new URLSearchParams();
      if (params.startDate) q.set('startDate', params.startDate);
      if (params.endDate) q.set('endDate', params.endDate);
      return request<any[]>(`/payments/report?${q.toString()}`);
    },
    list: (params?: { orderId?: number; customerId?: number; status?: string }) => {
      const q = new URLSearchParams();
      if (params?.orderId != null) q.set('orderId', String(params.orderId));
      if (params?.customerId != null) q.set('customerId', String(params.customerId));
      if (params?.status) q.set('status', params.status);
      const query = q.toString();
      return request<unknown[]>(`/payments${query ? `?${query}` : ''}`);
    },
    get: (id: number) => request<unknown>(`/payments/${id}`),
    getDisputes: (params?: { startDate?: string; endDate?: string }) => {
      const q = new URLSearchParams();
      if (params?.startDate) q.set('startDate', params.startDate);
      if (params?.endDate) q.set('endDate', params.endDate);
      const query = q.toString();
      return request<any[]>(`/payments/disputes${query ? `?${query}` : ''}`);
    },
  },
  settlements: {
    list: () => request<unknown[]>('/settlements'),
  },
  refunds: {
    list: (params?: { page?: number; limit?: number; customerId?: number }) => {
      const q = new URLSearchParams();
      if (params?.page != null) q.set('page', String(params.page));
      if (params?.limit != null) q.set('limit', String(params.limit));
      if (params?.customerId != null) q.set('customerId', String(params.customerId));
      const query = q.toString();
      return request<{ data: any[]; total: number; page: number; totalPages: number }>(`/refunds${query ? `?${query}` : ''}`);
    },
    get: (id: number) => request<unknown>(`/refunds/${id}`),
  },
  promotions: {
    list: (params?: { page?: number; limit?: number; search?: string; status?: string; type?: string }) => {
      const q = new URLSearchParams();
      if (params?.page != null) q.set('page', String(params.page));
      if (params?.limit != null) q.set('limit', String(params.limit));
      if (params?.search) q.set('search', params.search);
      if (params?.status) q.set('status', params.status);
      if (params?.type) q.set('type', params.type);
      const query = q.toString();
      return request<{ data: any[]; total: number; page: number; totalPages: number }>(`/promotions${query ? `?${query}` : ''}`);
    },
    get: (id: number) => request<unknown>(`/promotions/${id}`),
    create: (body: unknown) => request<unknown>('/promotions', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/promotions/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: number) => request<void>(`/promotions/${id}`, { method: 'DELETE' }),
  },
  vendors: {
    list: (params?: { page?: number; limit?: number; search?: string; status?: string }) => {
      const q = new URLSearchParams();
      if (params?.page != null) q.set('page', String(params.page));
      if (params?.limit != null) q.set('limit', String(params.limit));
      if (params?.search) q.set('search', params.search);
      if (params?.status) q.set('status', params.status);
      const query = q.toString();
      return request<{ data: any[]; total: number; page: number; totalPages: number }>(`/vendors${query ? `?${query}` : ''}`);
    },
    get: (id: number) => request<unknown>(`/vendors/${id}`),
    create: (body: unknown) => request<unknown>('/vendors', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/vendors/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: number) => request<void>(`/vendors/${id}`, { method: 'DELETE' }),
  },
  purchaseOrders: {
    list: (params?: { page?: number; limit?: number; search?: string; vendorId?: number; status?: string; locationId?: number; sortBy?: string; sortDir?: string }) => {
      const q = new URLSearchParams();
      if (params?.page != null) q.set('page', String(params.page));
      if (params?.limit != null) q.set('limit', String(params.limit));
      if (params?.search) q.set('search', params.search);
      if (params?.vendorId != null) q.set('vendorId', String(params.vendorId));
      if (params?.status) q.set('status', params.status);
      if (params?.locationId != null) q.set('locationId', String(params.locationId));
      if (params?.sortBy) q.set('sortBy', params.sortBy);
      if (params?.sortDir) q.set('sortDir', params.sortDir);
      const query = q.toString();
      return request<{ data: any[]; total: number; page: number; totalPages: number }>(`/purchase-orders${query ? `?${query}` : ''}`);
    },
    get: (id: number) => request<unknown>(`/purchase-orders/${id}`),
    create: (body: unknown) => request<unknown>('/purchase-orders', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/purchase-orders/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: number) => request<void>(`/purchase-orders/${id}`, { method: 'DELETE' }),
  },
  stockAdjustments: {
    list: (params?: { page?: number; limit?: number; search?: string; locationId?: number; status?: string; sortBy?: string; sortDir?: string }) => {
      const q = new URLSearchParams();
      if (params?.page != null) q.set('page', String(params.page));
      if (params?.limit != null) q.set('limit', String(params.limit));
      if (params?.search) q.set('search', params.search);
      if (params?.locationId != null) q.set('locationId', String(params.locationId));
      if (params?.status) q.set('status', params.status);
      if (params?.sortBy) q.set('sortBy', params.sortBy);
      if (params?.sortDir) q.set('sortDir', params.sortDir);
      const query = q.toString();
      return request<{ data: any[]; total: number; page: number; totalPages: number }>(`/stock-adjustments${query ? `?${query}` : ''}`);
    },
    get: (id: number) => request<unknown>(`/stock-adjustments/${id}`),
    create: (body: unknown) => request<unknown>('/stock-adjustments', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/stock-adjustments/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: number) => request<void>(`/stock-adjustments/${id}`, { method: 'DELETE' }),
  },
  users: {
    list: () => request<unknown[]>('/users'),
    get: (id: number) => request<unknown>(`/users/${id}`),
    create: (body: unknown) => request<unknown>('/users', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: number) => request<void>(`/users/${id}`, { method: 'DELETE' }),
  },
  roles: {
    list: () => request<unknown[]>('/roles'),
    get: (id: number) => request<unknown>(`/roles/${id}`),
    create: (body: unknown) => request<unknown>('/roles', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/roles/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: number) => request<void>(`/roles/${id}`, { method: 'DELETE' }),
  },
  permissions: {
    list: () => request<unknown[]>('/permissions'),
    create: (body: unknown) => request<unknown>('/permissions', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/permissions/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: number) => request<void>(`/permissions/${id}`, { method: 'DELETE' }),
  },
  auditLogs: {
    list: (params?: { actorId?: number; entityId?: number; actionType?: string }) => {
      const q = new URLSearchParams();
      if (params?.actorId != null) q.set('actorId', String(params.actorId));
      if (params?.entityId != null) q.set('entityId', String(params.entityId));
      if (params?.actionType) q.set('actionType', params.actionType);
      const query = q.toString();
      return request<unknown[]>(`/audit-logs${query ? `?${query}` : ''}`);
    },
  },
  companySettings: {
    get: () => request<unknown>('/company-settings'),
    update: (body: unknown) => request<unknown>('/company-settings', { method: 'PATCH', body: JSON.stringify(body) }),
  },
  deliveryProviders: {
    list: () => request<unknown[]>('/delivery-providers'),
    get: (id: number) => request<unknown>(`/delivery-providers/${id}`),
    create: (body: unknown) => request<unknown>('/delivery-providers', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/delivery-providers/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: number) => request<void>(`/delivery-providers/${id}`, { method: 'DELETE' }),
  },
  wholesalePrices: {
    getForProduct: (productId: number) => request<any>(`/wholesale-prices/${productId}`),
    getForProductAll: (productId: number) => request<any[]>(`/wholesale-prices/product/${productId}`),
    getEnums: () => request<{ uom: string[], uomType: string[] }>(`/wholesale-prices/config/enums`),
  },
  generalSettings: {
    get: () => request<{ 
      inventory_simple_mode: boolean; 
      advanced_stock_management: boolean;
      auto_gen_category_code: boolean;
      auto_gen_brand_code: boolean;
      auto_gen_product_code: boolean;
      auto_gen_promotion_code: boolean;
      auto_gen_vendor_code: boolean;
      auto_gen_po_code: boolean;
      auto_gen_location_code: boolean;
      auto_gen_sa_code: boolean;
      enable_order_status_change: boolean;
      updated_at: string 
    }>('/general-settings'),
    update: (body: { 
      inventory_simple_mode?: boolean;
      advanced_stock_management?: boolean;
      auto_gen_category_code?: boolean;
      auto_gen_brand_code?: boolean;
      auto_gen_product_code?: boolean;
      auto_gen_promotion_code?: boolean;
      auto_gen_vendor_code?: boolean;
      auto_gen_po_code?: boolean;
      auto_gen_location_code?: boolean;
      auto_gen_sa_code?: boolean;
      enable_order_status_change?: boolean;
    }) => request<any>('/general-settings', { method: 'PATCH', body: JSON.stringify(body) }),
  },
  deliveryCharges: {
    list: () => request<unknown[]>('/delivery-charges'),
    create: (body: unknown) => request<unknown>('/delivery-charges', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/delivery-charges/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: number) => request<void>(`/delivery-charges/${id}`, { method: 'DELETE' }),
  },
  pickupSlots: {
    list: () => request<unknown[]>('/pickup-slots'),
    create: (body: unknown) => request<unknown>('/pickup-slots', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: number, body: unknown) => request<unknown>(`/pickup-slots/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: number) => request<void>(`/pickup-slots/${id}`, { method: 'DELETE' }),
  },
  upload: {
    company: (file: File) => {
      const formData = new FormData();
      formData.append('image', file);
      // We don't want to use standard request because it sets Content-Type to application/json
      const headers: Record<string, string> = {};
      if (getAccessToken()) headers.Authorization = `Bearer ${getAccessToken()}`;
      return fetch(`${BASE}/upload/company`, { method: 'POST', body: formData, headers })
        .then(res => {
          if (!res.ok) throw new Error('Upload failed');
          return res.json() as Promise<{ path: string }>;
        });
    },
    product: (file: File) => {
      const formData = new FormData();
      formData.append('image', file);
      const headers: Record<string, string> = {};
      if (getAccessToken()) headers.Authorization = `Bearer ${getAccessToken()}`;
      return fetch(`${BASE}/upload/product`, { method: 'POST', body: formData, headers })
        .then(res => {
          if (!res.ok) throw new Error('Upload failed');
          return res.json() as Promise<Record<string, string>>;
        });
    }
  }
};
