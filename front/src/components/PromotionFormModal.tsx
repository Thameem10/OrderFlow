import { useState, useEffect } from 'react';
import { X, Loader2 } from 'lucide-react';
import { Promotion, PromotionType, PromotionStatus, PromotionApplicability } from '../types';
import { api } from '../services/api';
import { useSettings } from '../context/SettingsContext';

interface ApiItem { id: number; name: string }

interface PromotionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (promotion: Partial<Promotion>) => void;
  promotion?: Promotion;
  saving?: boolean;
  nextPromoCode?: string;
}

const EMPTY_FORM: Partial<Promotion> = {
  code: '',
  name: '',
  description: '',
  type: 'PERCENTAGE_DISCOUNT',
  status: 'INACTIVE',
  applicability: 'ALL_PRODUCTS',
  discountValue: 0,
  minOrderAmount: 0,
  maxDiscountAmount: 0,
  applicableProductIds: [],
  applicableCategoryIds: [],
  applicableBrandIds: [],
  locationIds: [],
  validFrom: '',
  validUntil: '',
  usageLimit: undefined,
  usageCount: 0,
};

export function PromotionFormModal({ isOpen, onClose, onSave, promotion, saving, nextPromoCode }: PromotionFormModalProps) {
  const { autoGenPromotionCode, advancedStockManagement } = useSettings();
  const [formData, setFormData] = useState<Partial<Promotion>>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const setField = (field: keyof Promotion, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field as string]) {
      setErrors((prev) => {
        const n = { ...prev };
        delete n[field as string];
        return n;
      });
    }
  };

  // Live reference data from API
  const [products, setProducts] = useState<ApiItem[]>([]);
  const [categories, setCategories] = useState<ApiItem[]>([]);
  const [brands, setBrands] = useState<ApiItem[]>([]);
  const [locations, setLocations] = useState<ApiItem[]>([]);
  const [refLoading, setRefLoading] = useState(false);

  // Reset form whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    if (promotion) {
      setFormData(promotion);
    } else {
      setFormData({
        ...EMPTY_FORM,
        code: nextPromoCode ?? '',
      });
    }
    setErrors({});
  }, [promotion, isOpen, nextPromoCode]);

  // Fetch reference data once when the modal opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setRefLoading(true);
    const params = { limit: 1000 };
    Promise.all([
      api.products.list(params) as Promise<{ data: ApiItem[] }>,
      api.categories.list(params) as Promise<{ data: ApiItem[] }>,
      api.brands.list(params) as Promise<{ data: ApiItem[] }>,
      api.locations.list() as Promise<ApiItem[]>, // Locations might not be paginated yet, check api.ts
    ])
      .then(([p, c, b, l]) => {
        if (cancelled) return;
        setProducts(p.data || []);
        setCategories(c.data || []);
        setBrands(b.data || []);
        setLocations(Array.isArray(l) ? l : (l as any).data || []);
      })
      .catch(() => { /* ignore – fall back to empty lists */ })
      .finally(() => { if (!cancelled) setRefLoading(false); });
    return () => { cancelled = true; };
  }, [isOpen]);

  if (!isOpen) return null;

  const showDiscountValue = formData.type !== 'FREE_DELIVERY';
  const showMinOrderAmount = formData.type === 'FREE_DELIVERY' || formData.applicability === 'ORDER_TOTAL';
  const showMaxDiscountAmount = formData.type === 'PERCENTAGE_DISCOUNT' || formData.type === 'FIXED_DISCOUNT';

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!formData.code?.trim() && !(!promotion && autoGenPromotionCode)) {
      newErrors.code = 'Promotion Code is required';
    }
    if (!formData.name?.trim()) newErrors.name = 'Promotion Name is required';
    if (!formData.description?.trim()) newErrors.description = 'Description is required';
    if (!formData.validFrom) newErrors.validFrom = 'Valid From is required';
    if (!formData.validUntil) newErrors.validUntil = 'Valid Until is required';
    if (showDiscountValue && (formData.discountValue === undefined || formData.discountValue === null || isNaN(formData.discountValue))) {
      newErrors.discountValue = 'Discount Value is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    onSave(formData);
  };

  const handleTypeChange = (type: PromotionType) => {
    setFormData({
      ...formData,
      type,
      discountValue: type === 'FREE_DELIVERY' ? undefined : formData.discountValue,
    });
  };

  const handleApplicabilityChange = (applicability: PromotionApplicability) => {
    setFormData({
      ...formData,
      applicability,
      applicableProductIds: [],
      applicableCategoryIds: [],
      applicableBrandIds: [],
    });
  };

  const toggleId = (
    field: 'applicableProductIds' | 'applicableCategoryIds' | 'applicableBrandIds' | 'locationIds',
    id: string
  ) => {
    const current = (formData[field] ?? []) as string[];
    setFormData({
      ...formData,
      [field]: current.includes(id)
        ? current.filter((x) => x !== id)
        : [...current, id],
    });
  };

  // We lifted showDiscountValue etc., and validate logic above

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-900">
            {promotion ? 'Edit Promotion' : 'Create New Promotion'}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6">
          <div className="space-y-6">
            {/* Code & Name */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Promotion Code <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  value={formData.code ?? ''}
                  maxLength={50}
                  onChange={(e) => setField('code', e.target.value)}
                  disabled={!!(!promotion && autoGenPromotionCode)}
                  className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${!promotion && autoGenPromotionCode
                    ? 'bg-gray-100 cursor-not-allowed text-gray-500 border-gray-300'
                    : errors.code ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder={autoGenPromotionCode ? 'Auto-generated' : 'e.g., 100001'}
                  readOnly={autoGenPromotionCode}
                />
                {errors.code && <p className="mt-1 text-sm text-red-500">{errors.code}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Promotion Name <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  value={formData.name ?? ''}
                  maxLength={100}
                  onChange={(e) => setField('name', e.target.value)}
                  className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${errors.name ? 'border-red-500' : 'border-gray-300'}`}
                />
                {errors.name && <p className="mt-1 text-sm text-red-500">{errors.name}</p>}
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Description <span className="text-red-500">*</span></label>
              <textarea
                value={formData.description ?? ''}
                maxLength={1000}
                onChange={(e) => setField('description', e.target.value)}
                rows={3}
                className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${errors.description ? 'border-red-500' : 'border-gray-300'}`}
              />
              {errors.description && <p className="mt-1 text-sm text-red-500">{errors.description}</p>}
            </div>

            {/* Type & Status */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Promotion Type</label>
                <select
                  required
                  value={formData.type}
                  onChange={(e) => handleTypeChange(e.target.value as PromotionType)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="BOGO">Buy One Get One</option>
                  <option value="PERCENTAGE_DISCOUNT">Percentage Discount</option>
                  <option value="FIXED_DISCOUNT">Fixed Amount Discount</option>
                  <option value="FREE_DELIVERY">Free Delivery</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
                <select
                  required
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as PromotionStatus })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="SCHEDULED">Scheduled</option>
                  <option value="EXPIRED">Expired</option>
                </select>
              </div>
            </div>

            {/* Applicability */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Applicability</label>
              <select
                required
                value={formData.applicability}
                onChange={(e) => handleApplicabilityChange(e.target.value as PromotionApplicability)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="ALL_PRODUCTS">All Products</option>
                <option value="SPECIFIC_PRODUCTS">Specific Products</option>
                {/* <option value="CATEGORY">Category</option>
                <option value="BRAND">Brand</option> */}
                <option value="ORDER_TOTAL">Order Total</option>
              </select>
            </div>

            {/* Specific Products */}
            {formData.applicability === 'SPECIFIC_PRODUCTS' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Select Products</label>
                <div className="border border-gray-300 rounded-lg p-4 max-h-48 overflow-y-auto">
                  {refLoading ? (
                    <div className="flex justify-center py-4">
                      <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {products.map((product) => (
                        <label key={product.id} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={(formData.applicableProductIds ?? []).includes(String(product.id))}
                            onChange={() => toggleId('applicableProductIds', String(product.id))}
                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-sm text-gray-700">{product.name}</span>
                        </label>
                      ))}
                      {products.length === 0 && (
                        <p className="text-sm text-gray-400">No products available</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Categories */}
            {formData.applicability === 'CATEGORY' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Select Categories</label>
                <div className="border border-gray-300 rounded-lg p-4 max-h-48 overflow-y-auto">
                  {refLoading ? (
                    <div className="flex justify-center py-4">
                      <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {categories.map((category) => (
                        <label key={category.id} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={(formData.applicableCategoryIds ?? []).includes(String(category.id))}
                            onChange={() => toggleId('applicableCategoryIds', String(category.id))}
                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-sm text-gray-700">{category.name}</span>
                        </label>
                      ))}
                      {categories.length === 0 && (
                        <p className="text-sm text-gray-400">No categories available</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Brands */}
            {formData.applicability === 'BRAND' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Select Brands</label>
                <div className="border border-gray-300 rounded-lg p-4 max-h-48 overflow-y-auto">
                  {refLoading ? (
                    <div className="flex justify-center py-4">
                      <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {brands.map((brand) => (
                        <label key={brand.id} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={(formData.applicableBrandIds ?? []).includes(String(brand.id))}
                            onChange={() => toggleId('applicableBrandIds', String(brand.id))}
                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-sm text-gray-700">{brand.name}</span>
                        </label>
                      ))}
                      {brands.length === 0 && (
                        <p className="text-sm text-gray-400">No brands available</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Applicable Locations */}
            {advancedStockManagement && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Applicable Locations (All if empty)</label>
                <div className="border border-gray-300 rounded-lg p-4 max-h-48 overflow-y-auto">
                  {refLoading ? (
                    <div className="flex justify-center py-4">
                      <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {locations.map((loc) => (
                        <label key={loc.id} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={(formData.locationIds ?? []).includes(String(loc.id))}
                            onChange={() => toggleId('locationIds', String(loc.id))}
                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-sm text-gray-700">{loc.name}</span>
                        </label>
                      ))}
                      {locations.length === 0 && (
                        <p className="text-sm text-gray-400">No locations available</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Discount / amounts */}
            <div className="grid grid-cols-2 gap-4">
              {showDiscountValue && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Discount Value {formData.type === 'PERCENTAGE_DISCOUNT' ? '(%)' : '($)'} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    maxLength={10}
                    value={formData.discountValue ?? ''}
                    onChange={(e) => {
                      if (e.target.value.length <= 10) setField('discountValue', parseFloat(e.target.value));
                    }}
                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${errors.discountValue ? 'border-red-500' : 'border-gray-300'}`}
                  />
                  {errors.discountValue && <p className="mt-1 text-sm text-red-500">{errors.discountValue}</p>}
                </div>
              )}

              {showMinOrderAmount && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Minimum Order Amount ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    maxLength={10}
                    value={formData.minOrderAmount ?? ''}
                    onChange={(e) => {
                      if (e.target.value.length <= 10) setFormData({ ...formData, minOrderAmount: parseFloat(e.target.value) });
                    }}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
              )}

              {showMaxDiscountAmount && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Maximum Discount Amount ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    maxLength={10}
                    value={formData.maxDiscountAmount ?? ''}
                    onChange={(e) => {
                      if (e.target.value.length <= 10) setFormData({ ...formData, maxDiscountAmount: parseFloat(e.target.value) });
                    }}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
              )}
            </div>

            {/* Validity dates */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Valid From <span className="text-red-500">*</span></label>
                <input
                  type="datetime-local"
                  value={formData.validFrom ? new Date(formData.validFrom).toISOString().slice(0, 16) : ''}
                  onChange={(e) => setField('validFrom', new Date(e.target.value).toISOString())}
                  className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${errors.validFrom ? 'border-red-500' : 'border-gray-300'}`}
                />
                {errors.validFrom && <p className="mt-1 text-sm text-red-500">{errors.validFrom}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Valid Until <span className="text-red-500">*</span></label>
                <input
                  type="datetime-local"
                  value={formData.validUntil ? new Date(formData.validUntil).toISOString().slice(0, 16) : ''}
                  onChange={(e) => setField('validUntil', new Date(e.target.value).toISOString())}
                  className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${errors.validUntil ? 'border-red-500' : 'border-gray-300'}`}
                />
                {errors.validUntil && <p className="mt-1 text-sm text-red-500">{errors.validUntil}</p>}
              </div>
            </div>

            {/* Usage limit */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Usage Limit (Optional)</label>
              <input
                type="number"
                min="0"
                maxLength={10}
                value={formData.usageLimit ?? ''}
                onChange={(e) => {
                  if (e.target.value.length <= 10) setFormData({ ...formData, usageLimit: e.target.value ? parseInt(e.target.value) : undefined });
                }}
                placeholder="Leave empty for unlimited"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>

          {/* Footer buttons */}
          <div className="flex gap-3 mt-6 pt-6 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {promotion ? 'Update Promotion' : 'Create Promotion'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
