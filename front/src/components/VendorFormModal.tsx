import { useState, useEffect } from 'react';
import { X, Loader2 } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { Vendor } from '../pages/Vendors';

interface VendorFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (data: Partial<Vendor>) => void;
    vendor?: Vendor;
    saving?: boolean;
    nextVendorCode?: string;
}

const EMPTY: Partial<Vendor> = {
    code: '',
    name: '',
    phone: '',
    email: '',
    address: '',
    country: '',
    zipCode: '',
    gstType: 'INCLUSIVE',
    status: 'ACTIVE',
    remarks: '',
};

export function VendorFormModal({ isOpen, onClose, onSave, vendor, saving, nextVendorCode }: VendorFormModalProps) {
    const { autoGenVendorCode } = useSettings();
    const [form, setForm] = useState<Partial<Vendor>>(EMPTY);
    const [isGstRegistered, setIsGstRegistered] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        if (!isOpen) return;
        setForm({
            ...(vendor ?? EMPTY),
            code: vendor ? vendor.code : (nextVendorCode ?? '')
        });
        setIsGstRegistered(!!vendor?.gstType && vendor.gstType !== 'NONE');
    }, [vendor, isOpen, nextVendorCode]);

    if (!isOpen) return null;

    const set = (field: keyof Vendor, value: unknown) => {
        setForm((prev) => ({ ...prev, [field]: value }));
        if (errors[field as string]) setErrors(prev => { const n = { ...prev }; delete n[field as string]; return n; });
    };

    const validate = () => {
        const newErrors: Record<string, string> = {};
        if (!form.code?.trim() && !(!vendor && autoGenVendorCode)) {
            newErrors.code = 'Vendor Code is required';
        }
        if (!form.name?.trim()) newErrors.name = 'Vendor Name is required';
        if (!form.phone?.trim()) newErrors.phone = 'Phone is required';
        if (!form.email?.trim()) newErrors.email = 'Email is required';
        if (!form.address?.trim()) newErrors.address = 'Address is required';
        if (!form.country?.trim()) newErrors.country = 'Country is required';
        if (!form.zipCode?.trim()) newErrors.zipCode = 'Zip Code is required';

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!validate()) return;
        const payload: Partial<Vendor> = {
            ...form,
            gstType: isGstRegistered 
                ? (form.gstType && form.gstType !== 'NONE' ? form.gstType : 'INCLUSIVE') 
                : 'NONE',
            remarks: form.remarks || undefined,
        };
        onSave(payload);
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-gray-200">
                    <h2 className="text-xl font-semibold text-gray-900">
                        {vendor ? 'Edit Vendor' : 'Add New Vendor'}
                    </h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
                        <X className="w-6 h-6" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6">
                    <div className="space-y-5">

                        {/* Code + Name */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                                    Vendor Code <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    disabled={!vendor && autoGenVendorCode}
                                    value={form.code ?? ''}
                                    maxLength={50}
                                    onChange={(e) => set('code', e.target.value)}
                                    placeholder={(!vendor && autoGenVendorCode) ? "Auto-generated" : "e.g. VND-001"}
                                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm disabled:bg-gray-100 disabled:text-gray-500 ${errors.code ? 'border-red-500' : 'border-gray-300'}`}
                                    readOnly={autoGenVendorCode}
                                />
                                {errors.code && <p className="mt-1 text-sm text-red-500">{errors.code}</p>}
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                                    Vendor Name <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={form.name ?? ''}
                                    maxLength={100}
                                    onChange={(e) => set('name', e.target.value)}
                                    placeholder="Company name"
                                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm ${errors.name ? 'border-red-500' : 'border-gray-300'}`}
                                />
                                {errors.name && <p className="mt-1 text-sm text-red-500">{errors.name}</p>}
                            </div>
                        </div>

                        {/* Phone + Email */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                                    Phone <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="tel"
                                    inputMode="numeric"
                                    value={form.phone ?? ''}
                                    maxLength={50}
                                    onChange={(e) => set('phone', e.target.value.replace(/[^0-9+\-\s()]/g, ''))}
                                    placeholder="e.g. 91234567"
                                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm ${errors.phone ? 'border-red-500' : 'border-gray-300'}`}
                                />
                                {errors.phone && <p className="mt-1 text-sm text-red-500">{errors.phone}</p>}
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                                    Email <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="email"
                                    value={form.email ?? ''}
                                    maxLength={255}
                                    onChange={(e) => set('email', e.target.value)}
                                    placeholder="vendor@example.com"
                                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm ${errors.email ? 'border-red-500' : 'border-gray-300'}`}
                                />
                                {errors.email && <p className="mt-1 text-sm text-red-500">{errors.email}</p>}
                            </div>
                        </div>

                        {/* Address */}
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1.5">
                                Address <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="text"
                                value={form.address ?? ''}
                                maxLength={300}
                                onChange={(e) => set('address', e.target.value)}
                                placeholder="Street address"
                                className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm ${errors.address ? 'border-red-500' : 'border-gray-300'}`}
                            />
                            {errors.address && <p className="mt-1 text-sm text-red-500">{errors.address}</p>}
                        </div>

                        {/* Country + Zip */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                                    Country <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={form.country ?? ''}
                                    maxLength={100}
                                    onChange={(e) => set('country', e.target.value)}
                                    placeholder="e.g. Singapore"
                                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm ${errors.country ? 'border-red-500' : 'border-gray-300'}`}
                                />
                                {errors.country && <p className="mt-1 text-sm text-red-500">{errors.country}</p>}
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                                    Zip / Postal Code <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    value={form.zipCode ?? ''}
                                    maxLength={20}
                                    onChange={(e) => set('zipCode', e.target.value.replace(/\D/g, ''))}
                                    placeholder="e.g. 018956"
                                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm ${errors.zipCode ? 'border-red-500' : 'border-gray-300'}`}
                                />
                                {errors.zipCode && <p className="mt-1 text-sm text-red-500">{errors.zipCode}</p>}
                            </div>
                        </div>

                        {/* GST Configuration + Status */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-4 bg-gray-50/50 rounded-xl border border-gray-100/50">
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <label className="text-sm font-semibold text-gray-700">GST Registered?</label>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const next = !isGstRegistered;
                                            setIsGstRegistered(next);
                                            if (next) {
                                                if (!form.gstType || form.gstType === 'NONE') {
                                                    set('gstType', 'INCLUSIVE');
                                                }
                                            } else {
                                                set('gstType', 'NONE');
                                            }
                                        }}
                                        className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${isGstRegistered ? 'bg-blue-600' : 'bg-gray-200'}`}
                                    >
                                        <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${isGstRegistered ? 'translate-x-5' : 'translate-x-0'}`} />
                                    </button>
                                </div>
                                {isGstRegistered && (
                                    <div className="animate-in fade-in slide-in-from-top-1 duration-200">
                                        <label className="block text-xs font-medium text-gray-500 mb-1.5">
                                            GST Type <span className="text-red-500">*</span>
                                        </label>
                                        <select
                                            required={isGstRegistered}
                                            value={form.gstType ?? 'INCLUSIVE'}
                                            onChange={(e) => set('gstType', e.target.value)}
                                            className="w-full px-4 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm shadow-sm"
                                        >
                                            <option value="INCLUSIVE">Inclusive</option>
                                            <option value="EXCLUSIVE">Exclusive</option>
                                        </select>
                                    </div>
                                )}
                            </div>
                            <div className="space-y-3">
                                <label className="block text-sm font-semibold text-gray-700">Status</label>
                                <select
                                    value={form.status ?? 'ACTIVE'}
                                    onChange={(e) => set('status', e.target.value)}
                                    className="w-full px-4 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm shadow-sm"
                                >
                                    <option value="ACTIVE">Active</option>
                                    <option value="INACTIVE">Inactive</option>
                                </select>
                            </div>
                        </div>

                        {/* Remarks */}
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1.5">Remarks</label>
                            <textarea
                                rows={3}
                                value={form.remarks ?? ''}
                                maxLength={1000}
                                onChange={(e) => set('remarks', e.target.value)}
                                placeholder="Optional notes about this vendor..."
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                            />
                        </div>
                    </div>

                    {/* Footer */}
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
                            {vendor ? 'Update Vendor' : 'Create Vendor'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
