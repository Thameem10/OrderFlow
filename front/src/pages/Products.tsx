import { useState, useMemo, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Layout } from '../components/Layout';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { ProductFormModal } from '../components/ProductFormModal';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useSettings } from '../context/SettingsContext';
import { formatCurrency, getImageUrl } from '../utils/format';
import {
  Plus, Package, Download, ChevronUp, ChevronDown, ChevronsUpDown,
  ChevronLeft, ChevronRight, Search, Pencil, Trash2, Database,
} from 'lucide-react';
import { Product } from '../types';

type SortField = 'name' | 'sku' | 'categoryId' | 'brandId' | 'basePrice' | 'weight';
type SortDir = 'asc' | 'desc';

// ─── Helpers (module-level — no focus-loss issues) ─────────────────────────────
function sortIcon(field: SortField, active: SortField, dir: SortDir) {
  if (field !== active) return <ChevronsUpDown className="h-4 w-4 text-gray-400" />;
  return dir === 'asc'
    ? <ChevronUp className="h-4 w-4 text-blue-600" />
    : <ChevronDown className="h-4 w-4 text-blue-600" />;
}

// ─── Main Page ──────────────────────────────────────────────────────────────────
export function Products() {
  const { hasPermission } = useAuth();
  const { success, error: toastError } = useToast();
  const { autoGenProductCode, advancedStockManagement } = useSettings();
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const itemsPerPage = 15;

  // Data
  const [productsList, setProductsList] = useState<Product[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string; status?: string }[]>([]);
  const [brands, setBrands] = useState<{ id: string; name: string; status?: string }[]>([]);
  const [locations, setLocations] = useState<{ id: number; name: string }[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [loading, setLoading] = useState(true);

  // Modals
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [stockViewTarget, setStockViewTarget] = useState<Product | null>(null);


  // ── Fetch ──────────────────────────────────────────────────────────────────
  function fetchAll() {
    setLoading(true);
    // Fetch locations separately so the form can show them even while products still load
    setLocationsLoading(true);
    api.locations.list().then((locs) => {
      setLocations((locs as { id: number; name: string }[]).map(l => ({ id: Number(l.id), name: String(l.name) })));
    }).catch(() => {/* locations failure is non-fatal */ }).finally(() => setLocationsLoading(false));

    Promise.all([
      api.products.list({
        page: currentPage,
        limit: itemsPerPage,
        search: searchQuery,
        categoryId: categoryFilter === 'all' ? undefined : Number(categoryFilter),
        brandId: brandFilter === 'all' ? undefined : Number(brandFilter),
        status: statusFilter === 'all' ? undefined : statusFilter
      }),
      api.categories.list(),
      api.brands.list()
    ])
      .then(([prodsRes, cats, brds]) => {
        setCategories((cats.data as Record<string, unknown>[]).map((c) => ({
          id: String(c.id), name: String(c.name), status: String(c.status ?? 'ACTIVE'),
        })));
        setBrands((brds.data as Record<string, unknown>[]).map((b) => ({
          id: String(b.id), name: String(b.name), status: String(b.status ?? 'ACTIVE'),
        })));
        setProductsList((prodsRes.data as Record<string, unknown>[]).map((p) => ({
          id: String(p.id),
          name: String(p.name),
          sku: String(p.sku),
          categoryId: String(p.categoryId),
          brandId: String(p.brandId),
          weight: Number(p.weight),
          basePrice: Number(p.basePrice),
          promoPrice: p.promoPrice != null ? Number(p.promoPrice) : undefined,
          hotSelling: Boolean(p.hotSelling),
          status: (p.status as Product['status']) ?? 'ACTIVE',
          imageUrl: p.imageUrl ? String(p.imageUrl) : undefined,
          stock: (p.stock as Record<string, number>) ?? {},
          quantity: Number(p.quantity || 0),
          productUoms: p.productUoms as any,
        })));
        setTotalItems(prodsRes.total);
      })
      .catch(() => toastError('Failed to load products.'))
      .finally(() => setLoading(false));
  }

  useEffect(() => { fetchAll(); }, [currentPage, searchQuery, categoryFilter, brandFilter, statusFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const getCategoryName = (id: string) => categories.find((c) => c.id === id)?.name || '';
  const getBrandName = (id: string) => brands.find((b) => b.id === id)?.name || '';

  // ── Derived list ────────────────────────────────────────────────────────────
  const sortedProducts = useMemo(() => {
    return [...productsList].sort((a, b) => {
      let av: string | number;
      let bv: string | number;
      if (sortField === 'categoryId') {
        av = getCategoryName(a.categoryId).toLowerCase();
        bv = getCategoryName(b.categoryId).toLowerCase();
      } else if (sortField === 'brandId') {
        av = getBrandName(a.brandId).toLowerCase();
        bv = getBrandName(b.brandId).toLowerCase();
      } else if (sortField === 'basePrice' || sortField === 'weight') {
        av = Number(a[sortField]);
        bv = Number(b[sortField]);
      } else {
        av = String(a[sortField]).toLowerCase();
        bv = String(b[sortField]).toLowerCase();
      }
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [productsList, sortField, sortDir]); // eslint-disable-line react-hooks/exhaustive-deps

  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const effectivePage = Math.min(currentPage, totalPages);

  // ── Handlers ────────────────────────────────────────────────────────────────
  function handleSort(field: SortField) {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortField(field); setSortDir('asc'); }
    setCurrentPage(1);
  }

  function openCreate() {
    setEditingProduct(undefined);
    setIsFormOpen(true);
  }

  function openEdit(product: Product) {
    setEditingProduct(product);
    setIsFormOpen(true);
  }

  function closeForm() {
    setIsFormOpen(false);
    setEditingProduct(undefined);
  }

  async function handleFormSubmit(productData: Omit<Product, 'id'>) {
    try {
      const payload = {
        ...productData,
        categoryId: Number(productData.categoryId),
        brandId: Number(productData.brandId),
      };
      if (editingProduct) {
        await api.products.update(Number(editingProduct.id), payload);
        success('Product updated successfully.');
      } else {
        await api.products.create(payload);
        success('Product created successfully.');
      }
      closeForm();
      fetchAll();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Failed to save product.');
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await api.products.delete(Number(deleteTarget.id));
      success(`"${deleteTarget.name}" deleted.`);
      setDeleteTarget(null);
      fetchAll();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Failed to delete product.');
    }
  }

  function handleExport() {
    const headers = ['Product Name', 'SKU', 'Category', 'Brand', 'Weight (kg)', 'Base Price', 'Promo Price', 'Hot Selling', 'Status'];
    const rows = sortedProducts.map((p) => [
      p.name, p.sku,
      getCategoryName(p.categoryId), getBrandName(p.brandId),
      p.weight, p.basePrice,
      p.promoPrice ?? 'N/A',
      p.hotSelling ? 'Yes' : 'No',
      p.status,
    ]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${v}"`).join(',')).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    link.download = `products_${new Date().toISOString().split('T')[0]}.csv`;
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  const isFiltered = categoryFilter !== 'all' || brandFilter !== 'all' || statusFilter !== 'all' || searchQuery !== '';

  const COLS: { field: SortField; label: string }[] = [
    { field: 'name', label: 'Product' },
    { field: 'sku', label: 'SKU' },
    { field: 'categoryId', label: 'Category' },
    { field: 'brandId', label: 'Brand' },
    { field: 'weight', label: 'Weight (kg)' },
    { field: 'basePrice', label: 'Base Price' },
  ];

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <Layout title="Products">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Products">
      <div className="space-y-4">

        {/* Toolbar */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex gap-3 items-center flex-wrap">
          <select
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); setCurrentPage(1); }}
          >
            <option value="all">All Categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>

          <select
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={brandFilter}
            onChange={(e) => { setBrandFilter(e.target.value); setCurrentPage(1); }}
          >
            <option value="all">All Brands</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>

          <select
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
          >
            <option value="all">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>

          <div className="flex-1 min-w-[200px] relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search products…"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {isFiltered && (
            <button
              onClick={() => { setCategoryFilter('all'); setBrandFilter('all'); setStatusFilter('all'); setSearchQuery(''); setCurrentPage(1); }}
              className="px-3 py-2 text-sm text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
            >
              Clear
            </button>
          )}
          {hasPermission('products_view') && (
            <button
              onClick={handleExport}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors flex items-center gap-2"
            >
              <Download className="h-4 w-4" />
              Export
            </button>
          )}
          {hasPermission('products_create') && (
            <button
              onClick={openCreate}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg shadow-sm text-sm font-medium hover:bg-blue-700 transition-colors flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Add Product
            </button>
          )}
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  {COLS.map(({ field, label }) => (
                    <th
                      key={field}
                      onClick={() => handleSort(field)}
                      className={`px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap cursor-pointer select-none transition-colors ${sortField === field ? 'text-blue-600 bg-blue-50/50' : 'text-gray-500 hover:bg-gray-100'
                        }`}
                    >
                      <div className="flex items-center gap-1">
                        {label}
                        {sortIcon(field, sortField, sortDir)}
                      </div>
                    </th>
                  ))}
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Promo Price</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Hot</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Status</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {sortedProducts.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-5 py-12 text-center text-sm text-gray-400">
                      No products found.
                    </td>
                  </tr>
                ) : (
                  sortedProducts.map((product) => (
                    <tr key={product.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
                            {product.imageUrl
                              ? <img src={getImageUrl(product.imageUrl)} alt={product.name} className="h-9 w-9 rounded-lg object-cover" />
                              : <Package className="h-4 w-4 text-gray-400" />}
                          </div>
                          <span className="text-sm font-medium text-gray-900">{product.name}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-500 font-mono">{product.sku}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{getCategoryName(product.categoryId)}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{getBrandName(product.brandId)}</td>
                      <td className="px-12 py-3.5 whitespace-nowrap text-sm text-gray-600">{product.weight}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-900">{formatCurrency(product.basePrice)}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{product.promoPrice ? formatCurrency(product.promoPrice) : '—'}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        {product.hotSelling
                          ? <span className="text-xs px-2 py-0.5 bg-red-100 text-red-700 rounded font-medium">HOT</span>
                          : <span className="text-sm text-gray-400">—</span>}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap"><Badge status={product.status} /></td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setStockViewTarget(product)}
                            title="Stock"
                            className="inline-flex items-center justify-center text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 p-2 rounded-lg transition-colors"
                          >
                            <Database className="h-4 w-4" />
                          </button>
                          {hasPermission('products_update') && (
                            <button
                              onClick={() => openEdit(product)}
                              title="Edit"
                              className="inline-flex items-center justify-center text-blue-600 hover:text-blue-700 hover:bg-blue-50 p-2 rounded-lg transition-colors"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          {hasPermission('products_delete') && (
                            <button
                              onClick={() => setDeleteTarget(product)}
                              title="Delete"
                              className="inline-flex items-center justify-center text-red-600 hover:text-red-700 hover:bg-red-50 p-2 rounded-lg transition-colors"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="px-5 py-3.5 border-t border-gray-100 flex items-center justify-between bg-gray-50/50">
            <div className="text-sm text-gray-500">
              {totalItems === 0
                ? 'No results'
                : `Showing ${(effectivePage - 1) * itemsPerPage + 1}–${Math.min(effectivePage * itemsPerPage, totalItems)} of ${totalItems}`}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-1">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let p: number;
                  if (totalPages <= 5) p = i + 1;
                  else if (currentPage <= 3) p = i + 1;
                  else if (currentPage >= totalPages - 2) p = totalPages - 4 + i;
                  else p = currentPage - 2 + i;
                  return (
                    <button
                      key={p}
                      onClick={() => setCurrentPage(p)}
                      className={`w-8 h-8 rounded-lg text-sm font-medium transition-colors ${currentPage === p
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-gray-700 hover:bg-gray-100'
                        }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      <ProductFormModal
        isOpen={isFormOpen}
        onClose={closeForm}
        onSubmit={handleFormSubmit}
        product={editingProduct}
        categories={categories}
        brands={brands}
        locations={locations}
        locationsLoading={locationsLoading}
        nextProductSku={(() => {
          if (!autoGenProductCode) return undefined;
          let max = 100000;
          for (const p of productsList) {
            const num = parseInt(p.sku, 10);
            if (!isNaN(num) && num > max) max = num;
          }
          return String(max + 1).padStart(6, '0');
        })()}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete Product"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Are you sure you want to delete{' '}
            <span className="font-semibold text-gray-900">"{deleteTarget?.name}"</span>?
            <span className="block mt-1 text-amber-600 text-xs">This will also remove all linked stock records.</span>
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

      {/* Stock Level View Modal */}
      <Modal
        isOpen={!!stockViewTarget}
        onClose={() => setStockViewTarget(null)}
        title={`Stock Levels — ${stockViewTarget?.name}`}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-500">
            {advancedStockManagement
              ? 'Current stock quantities across all warehouse locations.'
              : 'Current global stock quantity for this product.'}
          </p>
          <div className="space-y-3">
            {advancedStockManagement ? (
              locations.map((loc) => (
                <div key={loc.id} className="space-y-1">
                  <label className="text-xs font-medium text-gray-500">{loc.name}</label>
                  <div className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-900 font-medium">
                    {stockViewTarget?.stock?.[loc.name] || 0}
                  </div>
                </div>
              ))
            ) : (
              <div className="space-y-1">
                <label className="text-xs font-medium text-gray-500">Total Quantity</label>
                <div className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-900 font-medium">
                  {stockViewTarget?.quantity || 0}
                </div>
              </div>
            )}
          </div>

        </div>
      </Modal>
    </Layout>
  );
}
