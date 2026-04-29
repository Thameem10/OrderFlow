import { useState, useMemo, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useSettings } from '../context/SettingsContext';
import {
  Download, ChevronUp, ChevronDown, ChevronsUpDown,
  ChevronLeft, ChevronRight, Plus, Search, Pencil, Trash2,
} from 'lucide-react';

// ─── Types ─────────────────────────────────────────────────────────────────────
type SortField = 'name' | 'slug' | 'productCount';
type SortDir = 'asc' | 'desc';

interface Category {
  id: number;
  name: string;
  slug: string;
  status: string;
  productCount?: number;
}

interface FormData {
  name: string;
  slug: string;
  status: 'ACTIVE' | 'INACTIVE';
}

const DEFAULT_FORM: FormData = { name: '', slug: '', status: 'ACTIVE' };

// ─── Helpers (module-level — NOT inside any component) ─────────────────────────
function toSlug(name: string) {
  return name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
}

/** Plain function that returns JSX — avoids React treating it as a component. */
function sortIcon(field: SortField, active: SortField, dir: SortDir) {
  if (field !== active) return <ChevronsUpDown className="h-4 w-4 text-gray-400" />;
  return dir === 'asc'
    ? <ChevronUp className="h-4 w-4 text-blue-600" />
    : <ChevronDown className="h-4 w-4 text-blue-600" />;
}

// ─── CategoryForm — module-level component (stable type identity) ───────────────
interface CategoryFormProps {
  formData: FormData;
  onChange: (next: FormData) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
  error: string;
  errors?: Record<string, string>;
  setErrors?: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  submitLabel: string;
  autoGenCategoryCode: boolean;
}

function CategoryForm({ formData, onChange, onSubmit, onCancel, error, errors = {}, setErrors, submitLabel, autoGenCategoryCode }: CategoryFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-sm">{error}</div>
      )}

      <div>
        <label htmlFor="cat-name" className="block text-sm font-medium text-gray-700 mb-1">
          Category Name <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          id="cat-name"
          maxLength={100}
          autoFocus
          value={formData.name}
          onChange={(e) => {
            const newName = e.target.value;
            const updates: Partial<FormData> = { name: newName };
            if (autoGenCategoryCode) {
              updates.slug = toSlug(newName);
            }
            onChange({ ...formData, ...updates });
            if (setErrors && errors.name) setErrors(prev => { const n = { ...prev }; delete n.name; return n; });
          }}
          className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.name ? 'border-red-500' : 'border-gray-300'}`}
          placeholder="e.g., Fresh Produce"
        />
        {errors.name && <p className="mt-1 text-sm text-red-500">{errors.name}</p>}
      </div>

      <div>
        <label htmlFor="cat-slug" className="block text-sm font-medium text-gray-700 mb-1">
          Slug <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          id="cat-slug"
          maxLength={100}
          disabled={autoGenCategoryCode}
          value={formData.slug}
          onChange={(e) => {
            onChange({ ...formData, slug: e.target.value });
            if (setErrors && errors.slug) setErrors(prev => { const n = { ...prev }; delete n.slug; return n; });
          }}
          className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${autoGenCategoryCode ? 'bg-gray-100 text-gray-500' : 'bg-white'} ${errors.slug ? 'border-red-500' : 'border-gray-300'}`}
          placeholder={autoGenCategoryCode ? "Auto-generated" : "e.g., fresh-produce"}
        />
        {errors.slug ? <p className="mt-1 text-sm text-red-500">{errors.slug}</p> : <p className="text-xs text-gray-500 mt-1">URL-friendly version of the name</p>}
      </div>

      <div>
        <label htmlFor="cat-status" className="block text-sm font-medium text-gray-700 mb-1">
          Status
        </label>
        <select
          id="cat-status"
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
export function Categories() {
  const { success, error: toastError } = useToast();
  const { autoGenCategoryCode } = useSettings();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const itemsPerPage = 15;

  // Data
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [showAdd, setShowAdd] = useState(false);
  const [editTarget, setEditTarget] = useState<Category | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [formData, setFormData] = useState<FormData>(DEFAULT_FORM);
  const [formError, setFormError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  // ── Fetch ──────────────────────────────────────────────────────────────────
  function fetchCategories() {
    setLoading(true);
    api.categories
      .list({
        page: currentPage,
        limit: itemsPerPage,
        search: searchQuery,
        status: statusFilter
      })
      .then((res) => {
        setCategories(
          (res.data as Record<string, unknown>[]).map((c) => ({
            id: Number(c.id),
            name: String(c.name),
            slug: String(c.slug),
            status: String(c.status ?? 'ACTIVE'),
            productCount: c.productCount != null ? Number(c.productCount) : 0,
          }))
        );
        setTotalItems(res.total);
      })
      .catch(() => toastError('Failed to load categories.'))
      .finally(() => setLoading(false));
  }

  useEffect(() => { fetchCategories(); }, [currentPage, searchQuery, statusFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Derived list ────────────────────────────────────────────────────────────
  const sortedCategories = useMemo(() => {
    return [...categories].sort((a, b) => {
      let av: string | number;
      let bv: string | number;
      if (sortField === 'productCount') {
        av = Number(a.productCount ?? 0);
        bv = Number(b.productCount ?? 0);
      } else {
        // Case-insensitive string sort
        av = a[sortField].toLowerCase();
        bv = b[sortField].toLowerCase();
      }
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [categories, sortField, sortDir]);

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

  function openEdit(cat: Category) {
    setFormData({ name: cat.name, slug: cat.slug, status: cat.status as 'ACTIVE' | 'INACTIVE' });
    setFormError('');
    setEditTarget(cat);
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
    if (!formData.name.trim()) newErrors.name = 'Category Name is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setFormError('');
    try {
      await api.categories.create(formData);
      success('Category created successfully.');
      closeAll();
      fetchCategories();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create category.';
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
      await api.categories.update(editTarget.id, formData);
      success('Category updated successfully.');
      closeAll();
      fetchCategories();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update category.';
      setFormError(msg);
      toastError(msg);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await api.categories.delete(deleteTarget.id);
      success(`"${deleteTarget.name}" deleted.`);
      closeAll();
      fetchCategories();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Failed to delete category.');
    }
  }

  function handleExport() {
    const headers = ['Name', 'Slug', 'Product Count', 'Status'];
    const rows = sortedCategories.map((c) => [c.name, c.slug, c.productCount, c.status]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${v}"`).join(',')).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    link.download = `categories_${new Date().toISOString().split('T')[0]}.csv`;
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  const isFiltered = statusFilter !== 'all' || searchQuery !== '';

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <Layout title="Categories">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  const COLS: { field: SortField; label: string }[] = [
    { field: 'name', label: 'Name' },
    { field: 'slug', label: 'Slug' },
    { field: 'productCount', label: 'Products' },
  ];

  return (
    <Layout title="Categories">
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
              placeholder="Search categories…"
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
            <Plus className="h-4 w-4" /> Add Category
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
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Status</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {sortedCategories.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-sm text-gray-400">
                      No categories found.
                    </td>
                  </tr>
                ) : sortedCategories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm font-medium text-gray-900">{cat.name}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-500 font-mono">{cat.slug}</td>
                    <td className="px-12 py-3.5 whitespace-nowrap text-sm text-gray-600">{cat.productCount}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap"><Badge status={cat.status as 'ACTIVE' | 'INACTIVE'} /></td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEdit(cat)}
                          title="Edit"
                          className="inline-flex items-center justify-center text-blue-600 hover:text-blue-700 hover:bg-blue-50 p-2 rounded-lg transition-colors"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => { setDeleteTarget(cat); }}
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
      <Modal isOpen={showAdd} onClose={closeAll} title="Add New Category">
        <CategoryForm
          formData={formData}
          onChange={setFormData}
          onSubmit={handleCreate}
          onCancel={closeAll}
          error={formError}
          errors={errors}
          setErrors={setErrors}
          submitLabel="Create Category"
          autoGenCategoryCode={autoGenCategoryCode}
        />
      </Modal>

      {/* Edit Modal */}
      <Modal isOpen={!!editTarget} onClose={closeAll} title="Edit Category">
        <CategoryForm
          formData={formData}
          onChange={setFormData}
          onSubmit={handleUpdate}
          onCancel={closeAll}
          error={formError}
          errors={errors}
          setErrors={setErrors}
          submitLabel="Save Changes"
          autoGenCategoryCode={autoGenCategoryCode}
        />
      </Modal>

      {/* Delete Modal */}
      <Modal isOpen={!!deleteTarget} onClose={closeAll} title="Delete Category">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Are you sure you want to delete{' '}
            <span className="font-semibold text-gray-900">"{deleteTarget?.name}"</span>?
            {(deleteTarget?.productCount ?? 0) > 0 && (
              <span className="block mt-1 text-amber-600">
                This category has {deleteTarget?.productCount} linked product(s) — the delete will be rejected by the server.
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
