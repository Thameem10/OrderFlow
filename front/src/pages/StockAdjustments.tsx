import { useState, useEffect, useCallback } from 'react';
import { Layout } from '../components/Layout';
import { Modal } from '../components/Modal';
import { StockAdjustmentFormModal } from '../components/StockAdjustmentFormModal';
import { formatDate } from '../utils/format';
import { api } from '../services/api';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import {
  Plus,
  Search,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Loader2,
  Trash2,
  Eye,
  Pencil,
} from 'lucide-react';

/* ─── domain types ─── */
export interface ApiLocation {
  id: number;
  name: string;
}

export interface ApiSAItem {
  id?: number;
  sku: string;
  productName: string;
  quantity: number;
  qoh: number;
}

export interface ApiSA {
  id: number;
  tranNo: string;
  tranDate: string;
  type: 'ADD' | 'DEDUCT';
  locationId?: number;
  status: 'OPEN' | 'HOLD' | 'COMPLETED' | 'CANCELLED';
  location?: ApiLocation;
  items: ApiSAItem[];
  createdAt: string;
  updatedAt: string;
  _count?: { items: number };
}

type SortField = 'tranNo' | 'tranDate' | 'status' | 'type';
type SortDir = 'asc' | 'desc';

export function StockAdjustments() {
  const { autoGenSACode, advancedStockManagement } = useSettings();
  const { success, error: toastError } = useToast();
  const [saList, setSAList] = useState<ApiSA[]>([]);
  const [locations, setLocations] = useState<ApiLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSA, setEditingSA] = useState<ApiSA | null>(null);
  const [viewingSA, setViewingSA] = useState<ApiSA | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApiSA | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ApiSA['status'] | 'all'>('all');
  const [sortField, setSortField] = useState<SortField>('tranNo');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const itemsPerPage = 15;

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [{ data: sas, total: saTotal }, locs] = await Promise.all([
        api.stockAdjustments.list({
          page: currentPage,
          limit: itemsPerPage,
          search: searchQuery,
          locationId: advancedStockManagement && locationFilter !== 'all' ? (locationFilter as number) : undefined,
          status: statusFilter === 'all' ? undefined : statusFilter,
          sortBy: sortField,
          sortDir: sortDir
        }),
        api.locations.list(),
      ]);
      setSAList(sas);
      setTotalItems(saTotal);
      setLocations(locs as ApiLocation[]);
    } catch (e) {
      setError((e as Error).message ?? 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [currentPage, searchQuery, locationFilter, statusFilter, sortField, sortDir, advancedStockManagement]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);

  const handleSort = (field: SortField) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('asc'); }
    setCurrentPage(1);
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ChevronsUpDown className="h-3.5 w-3.5 text-gray-300" />;
    return sortDir === 'asc'
      ? <ChevronUp className="h-3.5 w-3.5 text-blue-500" />
      : <ChevronDown className="h-3.5 w-3.5 text-blue-500" />;
  };

  const handleSubmitSA = async (payload: Record<string, unknown>) => {
    setSaving(true);
    try {
      if (editingSA) {
        const updated = await api.stockAdjustments.update(editingSA.id, payload) as ApiSA;
        setSAList(prev => prev.map(s => s.id === editingSA.id ? updated : s));
        success('Stock adjustment updated successfully.');
      } else {
        const created = await api.stockAdjustments.create(payload) as ApiSA;
        setSAList(prev => [created, ...prev]);
        success('Stock adjustment created successfully.');
      }
      setIsFormOpen(false);
      setEditingSA(null);
    } catch (e) {
      toastError((e as Error).message ?? 'Failed to save stock adjustment');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSA = async () => {
    if (!deleteTarget) return;
    try {
      await api.stockAdjustments.delete(deleteTarget.id);
      setSAList(prev => prev.filter(s => s.id !== deleteTarget.id));
      success('Stock adjustment deleted successfully.');
      setDeleteTarget(null);
    } catch (e) {
      toastError((e as Error).message ?? 'Failed to delete stock adjustment');
    }
  };

  const openCreate = () => { setEditingSA(null); setViewingSA(null); setIsFormOpen(true); };
  const openEdit = async (sa: ApiSA) => {
    setLoading(true);
    try {
      const full = await api.stockAdjustments.get(sa.id) as ApiSA;
      setEditingSA(full);
      setViewingSA(null);
      setIsFormOpen(true);
    } catch (e) {
      toastError('Failed to fetch SA details');
    } finally {
      setLoading(false);
    }
  };
  const openView = async (sa: ApiSA) => {
    setLoading(true);
    try {
      const full = await api.stockAdjustments.get(sa.id) as ApiSA;
      setViewingSA(full);
      setEditingSA(null);
    } catch (e) {
      toastError('Failed to fetch SA details');
    } finally {
      setLoading(false);
    }
  };
  const closeView = () => setViewingSA(null);

  return (
    <Layout title="Stock Adjustments">
      <div className="space-y-4">
        {/* Filters */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
          <div className="flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-3.5 w-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search Tran No..."
                value={searchQuery}
                onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            {advancedStockManagement && (
              <select
                value={locationFilter}
                onChange={e => { setLocationFilter(e.target.value === 'all' ? 'all' : Number(e.target.value)); setCurrentPage(1); }}
                className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Locations</option>
                {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            )}
            <select
              value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value as any); setCurrentPage(1); }}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Status</option>
              <option value="OPEN">OPEN</option>
              <option value="HOLD">HOLD</option>
            </select>
            <button
              onClick={openCreate}
              className="ml-auto flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              <Plus className="h-4 w-4" />
              New Stock Adjustment
            </button>
          </div>
          {(locationFilter !== 'all' || statusFilter !== 'all' || searchQuery) && (
            <p className="mt-3 pt-3 border-t border-gray-100 text-xs text-gray-500">
              <span className="font-medium text-blue-600">{totalItems}</span> SA(s) match
            </p>
          )}
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          {loading && (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
            </div>
          )}
          {!loading && error && (
            <div className="text-center py-12">
              <p className="text-red-500 mb-3">{error}</p>
              <button onClick={fetchAll} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">Retry</button>
            </div>
          )}
          {!loading && !error && (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-100">
                      {([
                        ['tranNo', 'Tran No', 'left'],
                        ['tranDate', 'Tran Date', 'left'],
                        ['type', 'Type', 'left'],
                        ...(advancedStockManagement ? [['location', 'Location', 'left']] : []),
                        ['status', 'Status', 'left'],
                      ] as [SortField, string, string][]).map(([field, label, align]) => (
                        <th
                          key={field}
                          className={`px-5 py-3 text-${align} text-xs font-semibold text-gray-500 uppercase tracking-wider cursor-pointer`}
                          onClick={() => handleSort(field)}
                        >
                          <div className={`flex items-center gap-1.5 ${align === 'right' ? 'justify-end' : ''}`}>
                            {label}<SortIcon field={field} />
                          </div>
                        </th>
                      ))}
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-24">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {saList.length === 0 ? (
                      <tr>
                        <td colSpan={advancedStockManagement ? 6 : 5} className="px-5 py-12 text-center text-gray-500 text-sm">
                          No stock adjustments found.
                        </td>
                      </tr>
                    ) : saList.map(sa => (
                      <tr key={sa.id} className="hover:bg-blue-50/30 transition-colors">
                        <td className="px-5 py-3 whitespace-nowrap">
                          <span className="text-sm font-semibold text-blue-600">{sa.tranNo}</span>
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap text-sm text-gray-700">{formatDate(sa.tranDate)}</td>
                        <td className="px-5 py-3 whitespace-nowrap">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${sa.type === 'ADD' ? 'bg-green-50 text-green-700 border border-green-100' : 'bg-red-50 text-red-700 border border-red-100'}`}>
                            {sa.type}
                          </span>
                        </td>
                        {advancedStockManagement && (
                          <td className="px-5 py-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 text-xs bg-gray-100 text-gray-600 px-2.5 py-0.5 rounded-full">
                              <MapPin className="h-3.5 w-3.5" />{sa.location?.name ?? 'N/A'}
                            </span>
                          </td>
                        )}
                        <td className="px-5 py-3 whitespace-nowrap">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold uppercase ${sa.status === 'HOLD' ? 'bg-orange-50 text-orange-700 border border-orange-100' : (sa.status === 'OPEN' || sa.status === 'COMPLETED') ? 'bg-green-50 text-green-700 border border-green-100' : 'bg-gray-50 text-gray-600 border border-gray-200'}`}>
                            {sa.status}
                          </span>
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap text-left">
                          <div className="flex items-center justify-start gap-1">
                            <button
                              onClick={() => openView(sa)}
                              title="View"
                              className="inline-flex items-center justify-center p-1.5 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {sa.status === 'HOLD' && (
                              <button
                                onClick={() => openEdit(sa)}
                                title="Edit"
                                className="inline-flex items-center justify-center p-1.5 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}
                            {sa.status === 'HOLD' && (
                              <button
                                onClick={() => setDeleteTarget(sa)}
                                title="Delete"
                                className="inline-flex items-center justify-center p-1.5 text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="px-5 py-3.5 border-t border-gray-100 flex items-center justify-between bg-gray-50/50">
                <p className="text-xs text-gray-500">
                  Showing <span className="font-semibold text-gray-700">{(safePage - 1) * itemsPerPage + 1}–{Math.min(safePage * itemsPerPage, totalItems)}</span> of <span className="font-semibold text-gray-700">{totalItems}</span>
                </p>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={safePage === 1} className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed">
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    const n = totalPages <= 5 ? i + 1 : safePage <= 3 ? i + 1 : safePage >= totalPages - 2 ? totalPages - 4 + i : safePage - 2 + i;
                    return (
                      <button key={n} onClick={() => setCurrentPage(n)} className={`w-8 h-8 rounded-lg text-xs font-semibold ${safePage === n ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-white hover:border border-gray-200'}`}>{n}</button>
                    );
                  })}
                  <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={safePage === totalPages} className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed">
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <StockAdjustmentFormModal
        isOpen={isFormOpen}
        onClose={() => { setIsFormOpen(false); setEditingSA(null); }}
        onSubmit={handleSubmitSA}
        stockAdjustment={editingSA}
        locations={locations}
        saving={saving}
        nextSaCode={(() => {
          if (!autoGenSACode) return undefined;

          const now = new Date();
          const yearMonth = now.getFullYear().toString() + (now.getMonth() + 1).toString().padStart(2, '0');
          const prefix = `SA${yearMonth}`;

          let maxSeq = 1000;
          for (const s of saList) {
            if (s.tranNo && s.tranNo.startsWith(prefix)) {
              const seqStr = s.tranNo.substring(prefix.length);
              const seq = parseInt(seqStr, 10);
              if (!isNaN(seq) && seq > maxSeq) {
                maxSeq = seq;
              }
            }
          }
          return `${prefix}${(maxSeq + 1).toString().padStart(4, '0')}`;
        })()}
      />

      {/* Delete Confirmation Modal */}
      <Modal isOpen={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Delete Stock Adjustment">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Are you sure you want to delete Stock Adjustment <span className="font-semibold text-gray-900">{deleteTarget?.tranNo}</span>?
            <span className="block mt-2 text-red-600 text-xs">
              This action cannot be undone.
            </span>
          </p>
          <div className="flex gap-3 pt-2">
            <button
              onClick={() => setDeleteTarget(null)}
              className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleDeleteSA}
              className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors"
            >
              Delete
            </button>
          </div>
        </div>
      </Modal>

      {/* View-only modal */}
      {viewingSA && (
        <Modal isOpen onClose={closeView} title={`Stock Adjustment ${viewingSA.tranNo}`} maxWidth="max-w-3xl">
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div><p className="text-xs text-gray-500">Tran Date</p><p className="font-medium">{formatDate(viewingSA.tranDate)}</p></div>
              <div><p className="text-xs text-gray-500">Type</p>
                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold uppercase ${viewingSA.type === 'ADD' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                  {viewingSA.type}
                </span>
              </div>
              {advancedStockManagement && <div><p className="text-xs text-gray-500">Location</p><p className="font-medium">{viewingSA.location?.name ?? 'N/A'}</p></div>}
              <div><p className="text-xs text-gray-500 uppercase font-bold mb-1">Status</p>
                <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase ${viewingSA.status === 'HOLD' ? 'bg-orange-50 text-orange-700 border border-orange-100' : (viewingSA.status === 'OPEN' || viewingSA.status === 'COMPLETED') ? 'bg-green-50 text-green-700 border border-green-100' : 'bg-gray-50 text-gray-600 border border-gray-200'}`}>
                  {viewingSA.status}
                </span>
              </div>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Items</h4>
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500">SKU</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500">Product</th>
                      <th className="px-3 py-2 text-right text-xs font-semibold text-gray-500">QoH</th>
                      <th className="px-3 py-2 text-right text-xs font-semibold text-gray-500">Adjust Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {viewingSA.items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 text-gray-700">{item.sku}</td>
                        <td className="px-3 py-2 text-gray-800">{item.productName}</td>
                        <td className="px-3 py-2 text-right">{item.qoh}</td>
                        <td className="px-3 py-2 text-right font-medium">{item.quantity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </Layout>
  );
}
