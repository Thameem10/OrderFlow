import { useState, useEffect, useCallback } from 'react';
import { Plus, Search, Edit2, Trash2, Calendar, Tag, TrendingUp, Gift, Loader2, ChevronLeft, ChevronRight } from 'lucide-react';
import { Layout } from '../components/Layout';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { PromotionFormModal } from '../components/PromotionFormModal';
import { Promotion, PromotionStatus, PromotionType } from '../types';
import { formatCurrency } from '../utils/format';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useSettings } from '../context/SettingsContext';

// Shape returned by the API (numeric id, nested join tables)
interface ApiPromotion {
  id: number;
  code: string;
  name: string;
  description?: string;
  type: PromotionType;
  status: PromotionStatus;
  applicability: string;
  discountValue?: number;
  minOrderAmount?: number;
  maxDiscountAmount?: number;
  validFrom: string;
  validUntil: string;
  usageLimit?: number;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
  products: { product: { id: number; name: string } }[];
  categories: { category: { id: number; name: string } }[];
  brands: { brand: { id: number; name: string } }[];
}

function apiToPromotion(p: ApiPromotion): Promotion {
  return {
    id: String(p.id),
    code: p.code,
    name: p.name,
    description: p.description ?? '',
    type: p.type,
    status: p.status,
    applicability: p.applicability as Promotion['applicability'],
    discountValue: p.discountValue,
    minOrderAmount: p.minOrderAmount,
    maxDiscountAmount: p.maxDiscountAmount,
    applicableProductIds: p.products.map((r) => String(r.product.id)),
    applicableCategoryIds: p.categories.map((r) => String(r.category.id)),
    applicableBrandIds: p.brands.map((r) => String(r.brand.id)),
    validFrom: p.validFrom,
    validUntil: p.validUntil,
    usageLimit: p.usageLimit,
    usageCount: p.usageCount,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export function Promotions() {
  const { success, error: toastError } = useToast();
  const { autoGenPromotionCode } = useSettings();
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<PromotionStatus | 'ALL'>('ALL');
  const [filterType, setFilterType] = useState<PromotionType | 'ALL'>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const itemsPerPage = 15;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPromotion, setEditingPromotion] = useState<Promotion | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<Promotion | null>(null);

  const fetchPromotions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.promotions.list({
        page: currentPage,
        limit: itemsPerPage,
        search: searchTerm,
        status: filterStatus === 'ALL' ? undefined : filterStatus,
        type: filterType === 'ALL' ? undefined : filterType
      });
      setPromotions((res.data as ApiPromotion[]).map(apiToPromotion));
      setTotalItems(res.total);
    } catch (e) {
      setError((e as Error).message ?? 'Failed to load promotions');
    } finally {
      setLoading(false);
    }
  }, [currentPage, searchTerm, filterStatus]);

  useEffect(() => {
    fetchPromotions();
  }, [fetchPromotions]);

  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const effectivePage = Math.min(currentPage, totalPages);
  // data is already paginated from server

  const handleSavePromotion = async (promotionData: Partial<Promotion>) => {
    setSaving(true);
    try {
      const payload = {
        code: promotionData.code,
        name: promotionData.name,
        description: promotionData.description,
        type: promotionData.type,
        status: promotionData.status,
        applicability: promotionData.applicability,
        discountValue: promotionData.discountValue,
        minOrderAmount: promotionData.minOrderAmount,
        maxDiscountAmount: promotionData.maxDiscountAmount,
        validFrom: promotionData.validFrom,
        validUntil: promotionData.validUntil,
        usageLimit: promotionData.usageLimit,
        // Convert string IDs back to numbers for the API
        applicableProductIds: (promotionData.applicableProductIds ?? []).map(Number),
        applicableCategoryIds: (promotionData.applicableCategoryIds ?? []).map(Number),
        applicableBrandIds: (promotionData.applicableBrandIds ?? []).map(Number),
      };

      if (editingPromotion) {
        const updated = await api.promotions.update(Number(editingPromotion.id), payload) as ApiPromotion;
        setPromotions((prev) =>
          prev.map((p) => (p.id === editingPromotion.id ? apiToPromotion(updated) : p))
        );
        success('Promotion updated successfully.');
      } else {
        const created = await api.promotions.create(payload) as ApiPromotion;
        setPromotions((prev) => [apiToPromotion(created), ...prev]);
        success('Promotion created successfully.');
      }

      fetchPromotions();
      setIsModalOpen(false);
      setEditingPromotion(undefined);
    } catch (e) {
      toastError((e as Error).message ?? 'Failed to save promotion');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (promotion: Promotion) => {
    setEditingPromotion(promotion);
    setIsModalOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.promotions.delete(Number(deleteTarget.id));
      setPromotions((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      success('Promotion deleted.');
      setDeleteTarget(null);
    } catch (e) {
      toastError((e as Error).message ?? 'Failed to delete promotion');
    }
  };

  const handleAddNew = () => {
    setEditingPromotion(undefined);
    setIsModalOpen(true);
  };

  const getStatusColor = (status: PromotionStatus) => {
    switch (status) {
      case 'ACTIVE': return 'green';
      case 'INACTIVE': return 'gray';
      case 'SCHEDULED': return 'blue';
      case 'EXPIRED': return 'red';
      default: return 'gray';
    }
  };

  const getTypeIcon = (type: PromotionType) => {
    switch (type) {
      case 'BOGO': return <Gift className="w-4 h-4" />;
      case 'PERCENTAGE_DISCOUNT': return <TrendingUp className="w-4 h-4" />;
      case 'FIXED_DISCOUNT': return <Tag className="w-4 h-4" />;
      case 'FREE_DELIVERY': return <Calendar className="w-4 h-4" />;
    }
  };

  const getTypeLabel = (type: PromotionType) => {
    switch (type) {
      case 'BOGO': return 'BOGO';
      case 'PERCENTAGE_DISCOUNT': return 'Percentage Off';
      case 'FIXED_DISCOUNT': return 'Fixed Amount Off';
      case 'FREE_DELIVERY': return 'Free Delivery';
    }
  };

  const activePromotions = promotions.filter((p) => p.status === 'ACTIVE').length;
  const scheduledPromotions = promotions.filter((p) => p.status === 'SCHEDULED').length;
  const totalUsage = promotions.reduce((sum, p) => sum + p.usageCount, 0);

  return (
    <Layout title="Promotions">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Promotions</h1>
            <p className="text-gray-600 mt-1">Manage promotional offers and discounts</p>
          </div>
          <button
            onClick={handleAddNew}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg shadow-sm text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-5 h-5" />
            Add Promotion
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-green-100 rounded-lg">
                <Tag className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Active Promotions</p>
                <p className="text-2xl font-bold text-gray-900">{activePromotions}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-100 rounded-lg">
                <Calendar className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Scheduled</p>
                <p className="text-2xl font-bold text-gray-900">{scheduledPromotions}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-orange-100 rounded-lg">
                <TrendingUp className="w-6 h-6 text-orange-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Total Usage</p>
                <p className="text-2xl font-bold text-gray-900">{totalUsage.toLocaleString()}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="bg-white rounded-xl border-b border-gray-100 p-4">
            <div className="flex flex-col lg:flex-row gap-4">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search promotions..."
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                  className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <select
                value={filterStatus}
                onChange={(e) => { setFilterStatus(e.target.value as PromotionStatus | 'ALL'); setCurrentPage(1); }}
                className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">All Status</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="SCHEDULED">Scheduled</option>
                <option value="EXPIRED">Expired</option>
              </select>
              <select
                value={filterType}
                onChange={(e) => { setFilterType(e.target.value as PromotionType | 'ALL'); setCurrentPage(1); }}
                className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">All Types</option>
                <option value="BOGO">BOGO</option>
                <option value="PERCENTAGE_DISCOUNT">Percentage Discount</option>
                <option value="FIXED_DISCOUNT">Fixed Discount</option>
                <option value="FREE_DELIVERY">Free Delivery</option>
              </select>
            </div>
          </div>

          {/* Loading state */}
          {loading && (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
            </div>
          )}

          {/* Error state */}
          {!loading && error && (
            <div className="text-center py-12">
              <p className="text-red-500 mb-3">{error}</p>
              <button
                onClick={fetchPromotions}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition-colors"
              >
                Retry
              </button>
            </div>
          )}

          {/* Table */}
          {!loading && !error && (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                      Code
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                      Promotion
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                      Type
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                      Status
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                      Validity Period
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                      Usage
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                      Discount
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {promotions.map((promotion) => (
                    <tr key={promotion.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="text-sm font-medium text-gray-900">{promotion.code}</div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div>
                          <div className="font-medium text-gray-900">{promotion.name}</div>
                          <div className="text-sm text-gray-500 line-clamp-1">{promotion.description}</div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          {getTypeIcon(promotion.type)}
                          <span className="text-sm text-gray-600">{getTypeLabel(promotion.type)}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge color={getStatusColor(promotion.status)}>
                          {promotion.status}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="text-sm">
                          <div className="text-gray-900">
                            {new Date(promotion.validFrom).toLocaleDateString()}
                          </div>
                          <div className="text-gray-500">
                            to {new Date(promotion.validUntil).toLocaleDateString()}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="text-sm">
                          <div className="text-gray-900 font-medium">
                            {promotion.usageCount.toLocaleString()}
                          </div>
                          {promotion.usageLimit && (
                            <div className="text-gray-500">
                              of {promotion.usageLimit.toLocaleString()}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        {promotion.type === 'BOGO' && (
                          <div className="text-sm text-gray-900 font-medium">Buy 1 Get 1</div>
                        )}
                        {promotion.type === 'PERCENTAGE_DISCOUNT' && (
                          <div className="text-sm text-gray-900 font-medium">{promotion.discountValue}%</div>
                        )}
                        {promotion.type === 'FIXED_DISCOUNT' && (
                          <div className="text-sm">
                            <div className="text-gray-900 font-medium">{formatCurrency(promotion.discountValue || 0)}</div>
                            {promotion.maxDiscountAmount && promotion.maxDiscountAmount > 0 && (
                              <div className="text-xs text-gray-500">Max: {formatCurrency(promotion.maxDiscountAmount)}</div>
                            )}
                          </div>
                        )}
                        {promotion.type === 'FREE_DELIVERY' && (
                          <div className="text-sm">
                            <div className="text-gray-900 font-medium">Free Delivery</div>
                            {promotion.minOrderAmount && promotion.minOrderAmount > 0 && (
                              <div className="text-xs text-gray-500">Min: {formatCurrency(promotion.minOrderAmount)}</div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-start gap-2">
                          <button
                            onClick={() => handleEdit(promotion)}
                            className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 px-2 py-1 rounded-lg transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(promotion)}
                            className="text-xs font-medium text-red-600 hover:text-red-700 hover:bg-red-50 px-2 py-1 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {totalItems === 0 && (
                <div className="text-center py-12">
                  <Tag className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                  <p className="text-gray-500">No promotions found</p>
                </div>
              )}

              <div className="px-5 py-3.5 border-t border-gray-100 flex items-center justify-between bg-gray-50/50">
                <div className="text-sm text-gray-500">
                  {totalItems === 0
                    ? 'No results'
                    : `Showing ${(effectivePage - 1) * itemsPerPage + 1}–${Math.min(effectivePage * itemsPerPage, totalItems)} of ${totalItems}`}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={effectivePage === 1}
                    className="p-1.5 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      let p: number;
                      if (totalPages <= 5) p = i + 1;
                      else if (effectivePage <= 3) p = i + 1;
                      else if (effectivePage >= totalPages - 2) p = totalPages - 4 + i;
                      else p = effectivePage - 2 + i;
                      return (
                        <button
                          key={p}
                          onClick={() => setCurrentPage(p)}
                          className={`w-8 h-8 rounded-lg text-sm font-medium transition-colors ${effectivePage === p ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-700 hover:bg-gray-100'
                            }`}
                        >
                          {p}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={effectivePage === totalPages}
                    className="p-1.5 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <PromotionFormModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingPromotion(undefined);
        }}
        onSave={handleSavePromotion}
        promotion={editingPromotion}
        saving={saving}
        nextPromoCode={(() => {
          if (!autoGenPromotionCode) return undefined;
          let max = 100000; // Start before 100001
          for (const promo of promotions) {
            const num = parseInt(promo.code, 10);
            if (!isNaN(num) && num > max) max = num;
          }
          return String(max + 1).padStart(6, '0');
        })()}
      />

      {/* Delete Confirmation Modal */}
      <Modal isOpen={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Delete Promotion">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Are you sure you want to delete <span className="font-semibold text-gray-900">"{deleteTarget?.name}"</span>?
            This action cannot be undone.
          </p>
          <div className="flex gap-3 pt-2">
            <button
              onClick={() => setDeleteTarget(null)}
              className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleDelete}
              className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors"
            >
              Delete
            </button>
          </div>
        </div>
      </Modal>
    </Layout>
  );
}
