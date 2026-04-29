import { useState, useEffect, useCallback } from 'react';
import { Plus, Search, Edit2, Trash2, Building2, Loader2, Phone, Mail, MapPin, ChevronLeft, ChevronRight } from 'lucide-react';
import { Layout } from '../components/Layout';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { VendorFormModal } from '../components/VendorFormModal';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';

export interface Vendor {
    id: number;
    code: string;
    name: string;
    phone: string;
    email?: string;
    address: string;
    country?: string;
    zipCode?: string;
    gstType?: 'INCLUSIVE' | 'EXCLUSIVE' | 'NONE';
    status: 'ACTIVE' | 'INACTIVE';
    remarks?: string;
    createdAt: string;
    updatedAt: string;
}

export function Vendors() {
    const { success, error: toastError } = useToast();
    const { hasPermission } = useAuth();
    const { autoGenVendorCode } = useSettings();
    const [vendors, setVendors] = useState<Vendor[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const [searchTerm, setSearchTerm] = useState('');
    const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
    const [currentPage, setCurrentPage] = useState(1);
    const [totalItems, setTotalItems] = useState(0);
    const itemsPerPage = 15;
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingVendor, setEditingVendor] = useState<Vendor | undefined>();
    const [deleteTarget, setDeleteTarget] = useState<Vendor | null>(null);

    const fetchVendors = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await api.vendors.list({
                page: currentPage,
                limit: itemsPerPage,
                search: searchTerm,
                status: filterStatus === 'ALL' ? undefined : filterStatus
            });
            setVendors(res.data);
            setTotalItems(res.total);
        } catch (e) {
            setError((e as Error).message ?? 'Failed to load vendors');
        } finally {
            setLoading(false);
        }
    }, [currentPage, searchTerm, filterStatus]);

    useEffect(() => { fetchVendors(); }, [fetchVendors]);

    const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
    const effectivePage = Math.min(currentPage, totalPages);
    const paginatedVendors = vendors; // already paginated from server

    const handleSave = async (data: Partial<Vendor>) => {
        setSaving(true);
        try {
            if (editingVendor) {
                const updated = await api.vendors.update(editingVendor.id, data) as Vendor;
                setVendors((prev) => prev.map((v) => (v.id === editingVendor.id ? updated : v)));
                success('Vendor updated successfully.');
            } else {
                const created = await api.vendors.create(data) as Vendor;
                setVendors((prev) => [created, ...prev]);
                success('Vendor created successfully.');
            }
            fetchVendors();
            setIsModalOpen(false);
            setEditingVendor(undefined);
        } catch (e) {
            toastError((e as Error).message ?? 'Failed to save vendor');
        } finally {
            setSaving(false);
        }
    };

    const handleEdit = (vendor: Vendor) => {
        setEditingVendor(vendor);
        setIsModalOpen(true);
    };

    const handleDelete = async () => {
        if (!deleteTarget) return;
        try {
            await api.vendors.delete(deleteTarget.id);
            setVendors((prev) => prev.filter((v) => v.id !== deleteTarget.id));
            success('Vendor deleted.');
            setDeleteTarget(null);
        } catch (e) {
            toastError((e as Error).message ?? 'Failed to delete vendor');
        }
    };

    const activeCount = vendors.filter((v) => v.status === 'ACTIVE').length; // Note: this is only for current page
    const totalCount = totalItems;

    return (
        <Layout title="Vendors">
            <div className="space-y-6">
                {/* Header */}
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">Vendors</h1>
                        <p className="text-gray-600 mt-1">Manage supplier and vendor information</p>
                    </div>
                    {hasPermission('vendors.create') && (<button
                        onClick={() => { setEditingVendor(undefined); setIsModalOpen(true); }}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg shadow-sm text-sm font-medium hover:bg-blue-700 transition-colors"
                    >
                        <Plus className="w-5 h-5" />
                        Add Vendor
                    </button>)}
                </div>

                {/* Stats */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
                        <div className="flex items-center gap-3">
                            <div className="p-3 bg-blue-100 rounded-lg">
                                <Building2 className="w-6 h-6 text-blue-600" />
                            </div>
                            <div>
                                <p className="text-sm text-gray-600">Total Vendors</p>
                                <p className="text-2xl font-bold text-gray-900">{totalCount}</p>
                            </div>
                        </div>
                    </div>
                    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
                        <div className="flex items-center gap-3">
                            <div className="p-3 bg-green-100 rounded-lg">
                                <Building2 className="w-6 h-6 text-green-600" />
                            </div>
                            <div>
                                <p className="text-sm text-gray-600">Active Vendors</p>
                                <p className="text-2xl font-bold text-gray-900">{activeCount}</p>
                            </div>
                        </div>
                    </div>
                    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
                        <div className="flex items-center gap-3">
                            <div className="p-3 bg-gray-100 rounded-lg">
                                <Building2 className="w-6 h-6 text-gray-500" />
                            </div>
                            <div>
                                <p className="text-sm text-gray-600">Inactive Vendors</p>
                                <p className="text-2xl font-bold text-gray-900">{totalCount - activeCount}</p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Table card */}
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                    {/* Filters */}
                    <div className="border-b border-gray-100 p-4">
                        <div className="flex flex-col lg:flex-row gap-4">
                            <div className="flex-1 relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                <input
                                    type="text"
                                    placeholder="Search vendors..."
                                    value={searchTerm}
                                    onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                                    className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                            <select
                                value={filterStatus}
                                onChange={(e) => { setFilterStatus(e.target.value as typeof filterStatus); setCurrentPage(1); }}
                                className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                            >
                                <option value="ALL">All Status</option>
                                <option value="ACTIVE">Active</option>
                                <option value="INACTIVE">Inactive</option>
                            </select>
                        </div>
                    </div>

                    {/* Loading */}
                    {loading && (
                        <div className="flex items-center justify-center py-16">
                            <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
                        </div>
                    )}

                    {/* Error */}
                    {!loading && error && (
                        <div className="text-center py-12">
                            <p className="text-red-500 mb-3">{error}</p>
                            <button
                                onClick={fetchVendors}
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
                                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Vendor</th>
                                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Contact</th>
                                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Location</th>
                                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">GST</th>
                                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Status</th>
                                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-50">
                                    {paginatedVendors.map((vendor) => (
                                        <tr key={vendor.id} className="hover:bg-blue-50/30 transition-colors">
                                            {/* Vendor name + code */}
                                            <td className="px-5 py-3.5">
                                                <div className="flex items-center gap-3">
                                                    <div className="p-2 bg-blue-50 rounded-lg flex-shrink-0">
                                                        <Building2 className="w-5 h-5 text-blue-600" />
                                                    </div>
                                                    <div>
                                                        <div className="font-medium text-gray-900">{vendor.name}</div>
                                                        <div className="text-xs text-gray-500 font-mono">{vendor.code}</div>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Contact */}
                                            <td className="px-5 py-3.5">
                                                <div className="space-y-1">
                                                    <div className="flex items-center gap-1.5 text-sm text-gray-700">
                                                        <Phone className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                                                        {vendor.phone}
                                                    </div>
                                                    {vendor.email && (
                                                        <div className="flex items-center gap-1.5 text-sm text-gray-500">
                                                            <Mail className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                                                            {vendor.email}
                                                        </div>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Location */}
                                            <td className="px-5 py-3.5">
                                                <div className="flex items-start gap-1.5 text-sm text-gray-700">
                                                    <MapPin className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                                                    <div>
                                                        <div>{vendor.address}</div>
                                                        {(vendor.country || vendor.zipCode) && (
                                                            <div className="text-xs text-gray-500">
                                                                {[vendor.country, vendor.zipCode].filter(Boolean).join(' · ')}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            {/* GST Type */}
                                            <td className="px-5 py-3.5">
                                                {vendor.gstType ? (
                                                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${vendor.gstType === 'INCLUSIVE'
                                                        ? 'bg-purple-100 text-purple-700'
                                                        : 'bg-orange-100 text-orange-700'
                                                        }`}>
                                                        {vendor.gstType}
                                                    </span>
                                                ) : (
                                                    <span className="text-xs text-gray-400">—</span>
                                                )}
                                            </td>

                                            {/* Status */}
                                            <td className="px-5 py-3.5">
                                                <Badge color={vendor.status === 'ACTIVE' ? 'green' : 'gray'}>
                                                    {vendor.status}
                                                </Badge>
                                            </td>

                                            {/* Actions */}
                                            <td className="px-5 py-3.5">
                                                <div className="flex items-center justify-start gap-2">
                                                    {hasPermission('vendors.update') && (<button
                                                        onClick={() => handleEdit(vendor)}
                                                        title="Edit"
                                                        className="inline-flex items-center justify-center p-1.5 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                                                    >
                                                        <Edit2 className="w-4 h-4" />
                                                    </button>)}
                                                    {hasPermission('vendors.delete') && (<button
                                                        onClick={() => setDeleteTarget(vendor)}
                                                        title="Delete"
                                                        className="inline-flex items-center justify-center p-1.5 text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>)}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            {totalItems === 0 && (
                                <div className="text-center py-12">
                                    <Building2 className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                                    <p className="text-gray-500">No vendors found</p>
                                </div>
                            )}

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

            <VendorFormModal
                isOpen={isModalOpen}
                onClose={() => { setIsModalOpen(false); setEditingVendor(undefined); }}
                onSave={handleSave}
                vendor={editingVendor}
                saving={saving}
                nextVendorCode={(() => {
                    if (!autoGenVendorCode) return undefined;
                    let max = 0;
                    for (const v of vendors) {
                        if (v.code && v.code.startsWith('VND-')) {
                            const num = parseInt(v.code.replace('VND-', ''), 10);
                            if (!isNaN(num) && num > max) max = num;
                        }
                    }
                    return `VND-${String(max + 1).padStart(3, '0')}`;
                })()}
            />

            {/* Delete Confirmation Modal */}
            <Modal isOpen={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Delete Vendor">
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
