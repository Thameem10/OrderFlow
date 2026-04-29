import { useState, useMemo, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useSettings } from '../context/SettingsContext';
import { getImageUrl } from '../utils/format';
import {
  Tag, Download, ChevronUp, ChevronDown, ChevronsUpDown,
  ChevronLeft, ChevronRight, Plus, Search, Pencil, Trash2,
} from 'lucide-react';

// ─── Types ─────────────────────────────────────────────────────────────────────
type SortField = 'name' | 'productCount';
type SortDir = 'asc' | 'desc';

interface Brand {
  id: number;
  name: string;
  logoUrl?: string;
  status: string;
  productCount: number;
}

interface FormData {
  name: string;
  slug: string;
  status: 'ACTIVE' | 'INACTIVE';
}

const DEFAULT_FORM: FormData = { name: '', slug: '', status: 'ACTIVE' };

// ─── Helpers (module-level) ────────────────────────────────────────────────────
function toSlug(name: string) {
  return name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
}

function sortIcon(field: SortField, active: SortField, dir: SortDir) {
  if (field !== active) return <ChevronsUpDown className="h-4 w-4 text-gray-400" />;
  return dir === 'asc'
    ? <ChevronUp className="h-4 w-4 text-blue-600" />
    : <ChevronDown className="h-4 w-4 text-blue-600" />;
}

// ─── BrandForm — module-level (stable type identity, no focus loss) ────────────
interface BrandFormProps {
  formData: FormData;
  onChange: (next: FormData) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
  error: string;
  errors?: Record<string, string>;
  setErrors?: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  submitLabel: string;
  autoGenBrandCode: boolean;
}

function BrandForm({ formData, onChange, onSubmit, onCancel, error, errors = {}, setErrors, submitLabel, autoGenBrandCode }: BrandFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-sm">{error}</div>
      )}

      <div>
        <label htmlFor="brand-name" className="block text-sm font-medium text-gray-700 mb-1">
          Brand Name <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          id="brand-name"
          maxLength={100}
          autoFocus
          value={formData.name}
          onChange={(e) => {
            const newName = e.target.value;
            const updates: Partial<FormData> = { name: newName };
            if (autoGenBrandCode) {
              updates.slug = toSlug(newName);
            }
            onChange({ ...formData, ...updates });
            if (setErrors && errors.name) setErrors(prev => { const n = { ...prev }; delete n.name; return n; });
          }}
          className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.name ? 'border-red-500' : 'border-gray-300'}`}
          placeholder="e.g., Nike, Coca-Cola"
        />
        {errors.name && <p className="mt-1 text-sm text-red-500">{errors.name}</p>}
      </div>

      <div>
        <label htmlFor="brand-slug" className="block text-sm font-medium text-gray-700 mb-1">
          Slug <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          id="brand-slug"
          maxLength={100}
          disabled={autoGenBrandCode}
          value={formData.slug}
          onChange={(e) => {
            onChange({ ...formData, slug: e.target.value });
            if (setErrors && errors.slug) setErrors(prev => { const n = { ...prev }; delete n.slug; return n; });
          }}
          className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:text-gray-500 ${errors.slug ? 'border-red-500' : 'border-gray-300'}`}
          placeholder={autoGenBrandCode ? "Auto-generated" : "e.g., nike"}
        />
        {errors.slug ? <p className="mt-1 text-sm text-red-500">{errors.slug}</p> : <p className="text-xs text-gray-500 mt-1">URL-friendly version of the name</p>}
      </div>

      <div>
        <label htmlFor="brand-status" className="block text-sm font-medium text-gray-700 mb-1">
          Status
        </label>
        <select
          id="brand-status"
          value={formData.status}
          onChange={(e) => onChange({ ...formData, status: e.target.value as 'ACTIVE' | 'INACTIVE' })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      <div className="flex gap-3 pt-4">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

// ─── Main Page ──────────────────────────────────────────────────────────────────
export function Brands() {
  const { success, error: toastError } = useToast();
  const { autoGenBrandCode } = useSettings();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const itemsPerPage = 15;

  // Data
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [formError, setFormError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Modals
  const [showAdd, setShowAdd] = useState(false);
  const [editTarget, setEditTarget] = useState<Brand | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Brand | null>(null);
  const [formData, setFormData] = useState<FormData>(DEFAULT_FORM);

  // ── Fetch ──────────────────────────────────────────────────────────────────
  function fetchBrands() {
    setLoading(true);
    api.brands
      .list({
        page: currentPage,
        limit: itemsPerPage,
        search: searchQuery,
        status: statusFilter
      })
      .then((res) => {
        setBrands(
          (res.data as Record<string, unknown>[]).map((b) => ({
            id: Number(b.id),
            name: String(b.name),
            slug: String(b.slug || b.name),
            logoUrl: b.logoUrl ? String(b.logoUrl) : undefined,
            status: String(b.status ?? 'ACTIVE'),
            productCount: b.productCount != null ? Number(b.productCount) : 0,
          }))
        );
        setTotalItems(res.total);
      })
      .catch(() => toastError('Failed to load brands.'))
      .finally(() => setLoading(false));
  }

  useEffect(() => { fetchBrands(); }, [currentPage, searchQuery, statusFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Derived list ────────────────────────────────────────────────────────────
  const sortedBrands = useMemo(() => {
    return [...brands].sort((a, b) => {
      let av: string | number;
      let bv: string | number;
      if (sortField === 'productCount') {
        av = Number(a.productCount);
        bv = Number(b.productCount);
      } else {
        // Case-insensitive string sort
        av = a[sortField].toLowerCase();
        bv = b[sortField].toLowerCase();
      }
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [brands, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const effectivePage = Math.min(currentPage, totalPages);

  // ── Handlers ────────────────────────────────────────────────────────────────
  function handleSort(field: SortField) {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortField(field); setSortDir('asc'); }
    setCurrentPage(1);
  }

  function openAdd() {
    setFormData(DEFAULT_FORM);
    setFormError('');
    setShowAdd(true);
  }

  function openEdit(brand: Brand) {
    setFormData({ name: brand.name, slug: (brand as any).slug || '', status: brand.status as 'ACTIVE' | 'INACTIVE' });
    setFormError('');
    setEditTarget(brand);
  }

  function closeAll() {
    setShowAdd(false);
    setEditTarget(null);
    setDeleteTarget(null);
    setFormData(DEFAULT_FORM);
    setFormError('');
    setErrors({});
  }

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!formData.name.trim()) newErrors.name = 'Brand Name is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setFormError('');
    try {
      await api.brands.create(formData);
      success('Brand created successfully.');
      closeAll();
      fetchBrands();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create brand.';
      setFormError(msg);
      toastError(msg);
    }
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    if (!validate()) return;
    setFormError('');
    try {
      await api.brands.update(editTarget.id, formData);
      success('Brand updated successfully.');
      closeAll();
      fetchBrands();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update brand.';
      setFormError(msg);
      toastError(msg);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await api.brands.delete(deleteTarget.id);
      success(`"${deleteTarget.name}" deleted.`);
      closeAll();
      fetchBrands();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Failed to delete brand.');
    }
  }

  function handleExport() {
    const headers = ['Brand Name', 'Slug', 'Product Count', 'Status'];
    const rows = sortedBrands.map((b) => [b.name, (b as any).slug || '', b.productCount, b.status]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${v}"`).join(',')).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    link.download = `brands_${new Date().toISOString().split('T')[0]}.csv`;
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  const isFiltered = statusFilter !== 'all' || searchQuery !== '';

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <Layout title="Brands">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  const COLS: { field: SortField | 'slug'; label: string }[] = [
    { field: 'name', label: 'Brand' },
    { field: 'slug', label: 'Slug' },
    { field: 'productCount', label: 'Products' },
  ];

  return (
    <Layout title="Brands">
      <div className="space-y-4">

        {/* Toolbar */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex gap-3 items-center flex-wrap">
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
              placeholder="Search brands…"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {isFiltered && (
            <button
              onClick={() => { setStatusFilter('all'); setSearchQuery(''); setCurrentPage(1); }}
              className="px-3 py-2 text-sm text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
            >
              Clear
            </button>
          )}

          <button
            onClick={handleExport}
            className="px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors flex items-center gap-2"
          >
            <Download className="h-4 w-4" /> Export
          </button>

          <button
            onClick={openAdd}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg shadow-sm text-sm font-medium hover:bg-blue-700 transition-colors flex items-center gap-2"
          >
            <Plus className="h-4 w-4" /> Add Brand
          </button>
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
                      onClick={() => field !== 'slug' && handleSort(field as SortField)}
                      className={`px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap ${field !== 'slug' ? 'cursor-pointer select-none transition-colors' : ''} ${sortField === field ? 'text-blue-600 bg-blue-50/50' : 'text-gray-500 hover:bg-gray-100'
                        }`}
                    >
                      <div className="flex items-center gap-1">
                        {label}
                        {field !== 'slug' && sortIcon(field as SortField, sortField, sortDir)}
                      </div>
                    </th>
                  ))}
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Status</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {sortedBrands.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-12 text-center text-sm text-gray-400">
                      No brands found.
                    </td>
                  </tr>
                ) : sortedBrands.map((brand) => (
                  <tr key={brand.id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                          {brand.logoUrl
                            ? <img src={getImageUrl(brand.logoUrl)} alt={brand.name} className="h-9 w-9 rounded-full object-cover" />
                            : <Tag className="h-4 w-4 text-gray-400" />}
                        </div>
                        <span className="text-sm font-medium text-gray-900">{brand.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-500 font-mono">{(brand as any).slug}</td>
                    <td className="px-12 py-3.5 whitespace-nowrap text-sm text-gray-600">{brand.productCount}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap"><Badge status={brand.status as 'ACTIVE' | 'INACTIVE'} /></td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEdit(brand)}
                          title="Edit"
                          className="inline-flex items-center justify-center text-blue-600 hover:text-blue-700 hover:bg-blue-50 p-2 rounded-lg transition-colors"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => { setDeleteTarget(brand); }}
                          title="Delete"
                          className="inline-flex items-center justify-center text-red-600 hover:text-red-700 hover:bg-red-50 p-2 rounded-lg transition-colors"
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
                      className={`w-8 h-8 rounded-lg text-sm font-medium transition-colors ${currentPage === p ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-700 hover:bg-gray-100'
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

      {/* Add Modal */}
      <Modal isOpen={showAdd} onClose={closeAll} title="Add New Brand">
        <BrandForm
          formData={formData}
          onChange={setFormData}
          onSubmit={handleCreate}
          onCancel={closeAll}
          error={formError}
          errors={errors}
          setErrors={setErrors}
          submitLabel="Create Brand"
          autoGenBrandCode={autoGenBrandCode}
        />
      </Modal>

      {/* Edit Modal */}
      <Modal isOpen={!!editTarget} onClose={closeAll} title="Edit Brand">
        <BrandForm
          formData={formData}
          onChange={setFormData}
          onSubmit={handleUpdate}
          onCancel={closeAll}
          error={formError}
          errors={errors}
          setErrors={setErrors}
          submitLabel="Save Changes"
          autoGenBrandCode={autoGenBrandCode}
        />
      </Modal>

      <Modal isOpen={!!deleteTarget} onClose={closeAll} title="Delete Brand">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Are you sure you want to delete{' '}
            <span className="font-semibold text-gray-900">"{deleteTarget?.name}"</span>?
            {(deleteTarget?.productCount ?? 0) > 0 && (
              <span className="block mt-1 text-amber-600">
                This brand has {deleteTarget?.productCount} linked product(s) — the delete may be rejected by the server.
              </span>
            )}
          </p>
          <div className="flex gap-3 pt-2">
            <button onClick={closeAll} className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors">Cancel</button>
            <button onClick={handleDelete} className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors">Delete</button>
          </div>
        </div>
      </Modal>
    </Layout>
  );
}
