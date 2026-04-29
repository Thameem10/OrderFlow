import { useState, useEffect, useCallback } from 'react';

import { Layout } from '../components/Layout';
import { Modal } from '../components/Modal';
import { PurchaseOrderFormModal } from '../components/PurchaseOrderFormModal';
import { formatCurrency, formatDate } from '../utils/format';
import { api } from '../services/api';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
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
  FileSpreadsheet,
} from 'lucide-react';

/* ─── domain types ─── */
export interface ApiVendor {
  id: number;
  code: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  country: string;
  zipCode: string;
  gstType: 'INCLUSIVE' | 'EXCLUSIVE' | 'NONE';
  status: 'ACTIVE' | 'INACTIVE';
  remarks?: string;
}

export interface ApiLocation {
  id: number;
  name: string;
}

export interface ApiPOItem {
  id?: number;
  sku: string;
  productName: string;
  description?: string;
  uom: string;
  uomType: string;
  quantity: number;
  focQuantity: number;
  unitCost: number;
  discount: number;
  sellingPrice: number;
  qoh: number;
  netPrice: number;
  total: number;
}

export interface ApiPO {
  id: number;
  tranNo: string;
  tranDate: string;
  deliveryDate: string;
  referenceNo?: string;
  currencyCode: string;
  conversionRate: number;
  taxClass: string;
  vendorId: number;
  locationId: number;
  deliveryLocationId: number;
  status: 'OPEN' | 'HOLD';
  vendor: ApiVendor;
  location: ApiLocation;
  deliveryLocation: ApiLocation;
  items: ApiPOItem[];
  totalAmount?: number;
  createdAt: string;
  updatedAt: string;
}

type SortField = 'tranNo' | 'tranDate' | 'deliveryDate' | 'vendor' | 'location' | 'total';
type SortDir = 'asc' | 'desc';

function getTotal(po: ApiPO) {
  return po.totalAmount !== undefined ? po.totalAmount : po.items.reduce((s, i) => s + (i.total || 0), 0);
}

export function PurchaseOrders() {
  const { autoGenPOCode } = useSettings();
  const { user } = useAuth();
  const { success, error: toastError } = useToast();
  const [poList, setPOList] = useState<ApiPO[]>([]);
  const [vendors, setVendors] = useState<ApiVendor[]>([]);
  const [locations, setLocations] = useState<ApiLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPO, setEditingPO] = useState<ApiPO | null>(null);
  const [viewingPO, setViewingPO] = useState<ApiPO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApiPO | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [vendorFilter, setVendorFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'OPEN' | 'HOLD' | 'all'>('all');
  const [locationFilter, setLocationFilter] = useState<number | 'all'>('all');
  const [sortField, setSortField] = useState<SortField>('tranNo');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const itemsPerPage = 15;

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [{ data: pos, total: poTotal }, vensData, locs] = await Promise.all([
        api.purchaseOrders.list({
          page: currentPage,
          limit: itemsPerPage,
          search: searchQuery,
          vendorId: vendorFilter === 'all' ? undefined : vendorFilter,
          status: statusFilter === 'all' ? undefined : statusFilter,
          locationId: locationFilter === 'all' ? undefined : locationFilter,
          sortBy: sortField,
          sortDir: sortDir
        }),
        api.vendors.list({ limit: 1000 }), // for dropdowns
        api.locations.list(),
      ]);
      setPOList(pos);
      setTotalItems(poTotal);
      setVendors(vensData.data || vensData); // handle both paginated and non-paginated vendor responses if necessary
      setLocations(locs as ApiLocation[]);
    } catch (e) {
      setError((e as Error).message ?? 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [currentPage, searchQuery, vendorFilter, statusFilter, locationFilter, sortField, sortDir]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  /* ─── filtering & sorting ─── */
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = poList; // already paginated from server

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

  /* ─── CRUD ─── */
  const handleSubmitPO = async (payload: Record<string, unknown>) => {
    setSaving(true);
    try {
      if (editingPO) {
        const updated = await api.purchaseOrders.update(editingPO.id, payload) as ApiPO;
        setPOList(prev => prev.map(p => p.id === editingPO.id ? updated : p));
        success('Purchase order updated successfully.');
      } else {
        const created = await api.purchaseOrders.create(payload) as ApiPO;
        setPOList(prev => [created, ...prev]);
        success('Purchase order created successfully.');
      }
      setIsFormOpen(false);
      setEditingPO(null);
    } catch (e) {
      toastError((e as Error).message ?? 'Failed to save purchase order');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePO = async () => {
    if (!deleteTarget) return;
    try {
      await api.purchaseOrders.delete(deleteTarget.id);
      setPOList(prev => prev.filter(p => p.id !== deleteTarget.id));
      success('Purchase order deleted successfully.');
      setDeleteTarget(null);
    } catch (e) {
      toastError((e as Error).message ?? 'Failed to delete purchase order');
    }
  };

  const openCreate = () => { setEditingPO(null); setViewingPO(null); setIsFormOpen(true); };
  const openEdit = async (po: ApiPO) => {
    setLoading(true);
    try {
      const full = await api.purchaseOrders.get(po.id) as ApiPO;
      setEditingPO(full);
      setViewingPO(null);
      setIsFormOpen(true);
    } catch (e) {
      toastError('Failed to fetch PO details');
    } finally {
      setLoading(false);
    }
  };
  const openView = async (po: ApiPO) => {
    setLoading(true);
    try {
      const full = await api.purchaseOrders.get(po.id) as ApiPO;
      setViewingPO(full);
      setEditingPO(null);
    } catch (e) {
      toastError('Failed to fetch PO details');
    } finally {
      setLoading(false);
    }
  };
  const closeView = () => setViewingPO(null);

  const handleExportCSV = () => {
    const headers = ['Tran No', 'Date', 'Vendor', 'Location', 'Status', 'Total'];
    const data = poList.map(po => [
      po.tranNo,
      formatDate(po.tranDate),
      po.vendor?.name || '—',
      po.location?.name || 'N/A',
      po.status,
      getTotal(po).toFixed(2)
    ]);

    const csvContent = [
      headers.join(','),
      ...data.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `purchase_orders_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <Layout title="Purchase Orders">
      <div className="space-y-4">
        {/* Filters */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
          <div className="flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-3.5 w-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search PO number, vendor, reference..."
                value={searchQuery}
                onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <select
              value={vendorFilter}
              onChange={e => { setVendorFilter(e.target.value === 'all' ? 'all' : Number(e.target.value)); setCurrentPage(1); }}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Vendors</option>
              {vendors.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
            <select
              value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value as any); setCurrentPage(1); }}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Status</option>
              <option value="OPEN">OPEN</option>
              <option value="HOLD">HOLD</option>
            </select>
            <select
              value={locationFilter}
              onChange={e => { setLocationFilter(e.target.value === 'all' ? 'all' : Number(e.target.value)); setCurrentPage(1); }}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Locations</option>
              {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
            <div className="flex gap-2 ml-auto">
              <button
                onClick={handleExportCSV}
                className="flex items-center gap-2 px-4 py-2 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
                title="Export current view to CSV"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Export CSV
              </button>
              <button
                onClick={openCreate}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
              >
                <Plus className="h-4 w-4" />
                New Purchase Order
              </button>
            </div>
          </div>
          {(vendorFilter !== 'all' || statusFilter !== 'all' || locationFilter !== 'all' || searchQuery) && (
            <p className="mt-3 pt-3 border-t border-gray-100 text-xs text-gray-500">
              <span className="font-medium text-blue-600">{totalItems}</span> PO(s) match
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
                        ['deliveryDate', 'Delivery Date', 'left'],
                        ['vendor', 'Vendor', 'left'],
                        ['location', 'Location', 'left'],
                        ['status', 'Status', 'left'],
                        ['total', 'Total', 'left'],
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
                    {paginated.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-5 py-12 text-center text-gray-500 text-sm">
                          No purchase orders found.
                        </td>
                      </tr>
                    ) : paginated.map(po => (
                      <tr key={po.id} className="hover:bg-blue-50/30 transition-colors">
                        <td className="px-5 py-3 whitespace-nowrap">
                          <span className="text-sm font-semibold text-blue-600">{po.tranNo}</span>
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap text-sm text-gray-700">{formatDate(po.tranDate)}</td>
                        <td className="px-5 py-3 whitespace-nowrap text-sm text-gray-700">{formatDate(po.deliveryDate)}</td>
                        <td className="px-5 py-3 whitespace-nowrap text-sm text-gray-800">{po.vendor?.name ?? '—'}</td>
                        <td className="px-5 py-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                            <MapPin className="h-3 w-3" />{po.location?.name ?? 'N/A'}
                          </span>
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${po.status === 'HOLD' ? 'bg-orange-100 text-orange-700' : 'bg-green-100 text-green-700'}`}>
                            {po.status}
                          </span>
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap text-left text-sm font-semibold text-gray-900">
                          {formatCurrency(getTotal(po))}
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap text-left">
                          <div className="flex items-center justify-start gap-1">
                            <button
                              onClick={() => openView(po)}
                              title="View"
                              className="inline-flex items-center justify-center p-1.5 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {po.status === 'HOLD' && (
                              <button
                                onClick={() => openEdit(po)}
                                title="Edit"
                                className="inline-flex items-center justify-center p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              onClick={() => setDeleteTarget(po)}
                              title="Delete"
                              className="inline-flex items-center justify-center p-1.5 text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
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

      <PurchaseOrderFormModal
        isOpen={isFormOpen}
        onClose={() => { setIsFormOpen(false); setEditingPO(null); }}
        onSubmit={handleSubmitPO}
        purchaseOrder={editingPO}
        vendors={vendors}
        locations={locations}
        saving={saving}
        nextPoCode={(() => {
          if (!autoGenPOCode) return undefined;

          const now = new Date();
          const yearMonth = now.getFullYear().toString() + (now.getMonth() + 1).toString().padStart(2, '0');
          const location = user?.location || '';
          const prefix = `PO${location}${yearMonth}`;

          let maxSeq = 100000;
          for (const p of poList) {
            if (p.tranNo && p.tranNo.startsWith(prefix)) {
              const seqStr = p.tranNo.substring(prefix.length);
              const seq = parseInt(seqStr, 10);
              if (!isNaN(seq) && seq > maxSeq) {
                maxSeq = seq;
              }
            }
          }
          return `${prefix}${maxSeq + 1}`;
        })()}
      />

      {/* Delete Confirmation Modal */}
      <Modal isOpen={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Delete Purchase Order">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Are you sure you want to delete Purchase Order <span className="font-semibold text-gray-900">{deleteTarget?.tranNo}</span>?
            <span className="block mt-2 text-amber-600 text-xs">
              This will also revert stock updates if applicable. This action cannot be undone.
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
              onClick={handleDeletePO}
              className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors"
            >
              Delete
            </button>
          </div>
        </div>
      </Modal>

      {/* View-only modal */}
      {viewingPO && (
        <Modal isOpen onClose={closeView} title={`Purchase Order ${viewingPO.tranNo}`} maxWidth="max-w-4xl">
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div><p className="text-xs text-gray-500">Tran Date</p><p className="font-medium">{formatDate(viewingPO.tranDate)}</p></div>
              <div><p className="text-xs text-gray-500">Delivery Date</p><p className="font-medium">{formatDate(viewingPO.deliveryDate)}</p></div>
              <div><p className="text-xs text-gray-500">Vendor</p><p className="font-medium">{viewingPO.vendor?.name}</p></div>
              <div><p className="text-xs text-gray-500">Location</p><p className="font-medium">{viewingPO.location?.name ?? 'N/A'} → {viewingPO.deliveryLocation?.name ?? 'N/A'}</p></div>
              <div><p className="text-xs text-gray-500">Status</p><p className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${viewingPO.status === 'HOLD' ? 'bg-orange-100 text-orange-700' : 'bg-green-100 text-green-700'}`}>{viewingPO.status}</p></div>
              <div><p className="text-xs text-gray-500">Currency</p><p className="font-medium">{viewingPO.currencyCode} (×{viewingPO.conversionRate})</p></div>
              <div><p className="text-xs text-gray-500">Tax Class</p><p className="font-medium">{viewingPO.taxClass}</p></div>
              {viewingPO.referenceNo && <div><p className="text-xs text-gray-500">Reference</p><p className="font-medium">{viewingPO.referenceNo}</p></div>}
            </div>
            <div>
              <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Items</h4>
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500">SKU</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500">Product</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500">Qty</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500">Unit Cost</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500">Disc %</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {viewingPO.items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 text-gray-700">{item.sku}</td>
                        <td className="px-3 py-2 text-gray-800">{item.productName}</td>
                        <td className="px-3 py-2">{item.quantity + item.focQuantity}</td>
                        <td className="px-3 py-2">{formatCurrency(item.unitCost)}</td>
                        <td className="px-3 py-2">{item.discount > 0 ? `${item.discount}%` : 'N/A'}</td>
                        <td className="px-3 py-2 font-medium">{formatCurrency(item.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-right mt-2 text-sm font-semibold text-gray-900">Grand Total: {formatCurrency(getTotal(viewingPO))}</p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={closeView} className="px-4 py-2 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50">Close</button>
              {viewingPO.status === 'HOLD' && (
                <button onClick={() => { closeView(); openEdit(viewingPO); }} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700">Edit</button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </Layout>
  );
}
