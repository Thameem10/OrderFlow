import { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { api } from '../services/api';
import { Plus, Edit2, Trash2, IndianRupee, MapPin } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { formatCurrency } from '../utils/format';

interface DeliveryCharge {
  id: number;
  pincodes: string;
  amount: number;
}

export function DeliveryCharges() {
  const { success, error: toastError } = useToast();
  const [charges, setCharges] = useState<DeliveryCharge[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCharge, setEditingCharge] = useState<DeliveryCharge | null>(null);
  
  const [formPincodes, setFormPincodes] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const load = () => {
    api.deliveryCharges.list()
      .then((data) => setCharges(data as DeliveryCharge[]))
      .catch(() => toastError('Failed to load delivery charges.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const openAddModal = () => {
    setEditingCharge(null);
    setFormPincodes('');
    setFormAmount('');
    setIsModalOpen(true);
  };

  const openEditModal = (c: DeliveryCharge) => {
    setEditingCharge(c);
    setFormPincodes(c.pincodes);
    setFormAmount(String(c.amount));
    setIsModalOpen(true);
  };

  const deleteCharge = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this delivery charge?')) return;
    try {
      await api.deliveryCharges.delete(id);
      success('Delivery charge deleted successfully.');
      load();
    } catch (e) {
      toastError((e as Error).message ?? 'Failed to delete delivery charge.');
    }
  };

  const validateLocal = () => {
    if (!formPincodes.trim()) {
      toastError('Pincode field is mandatory.');
      return false;
    }
    if (!formAmount.trim()) {
      toastError('Amount field is mandatory.');
      return false;
    }

    const rawPins = formPincodes.split(',').map(p => p.trim()).filter(Boolean);
    if (rawPins.length === 0) {
      toastError('Please enter at least one pincode.');
      return false;
    }

    const seen = new Set<string>();
    for (const p of rawPins) {
      if (!/^\d{2}$/.test(p)) {
        toastError(`Invalid pincode '${p}'. Each pincode must be exactly 2 digits and contain only numbers.`);
        return false;
      }
      if (seen.has(p)) {
        toastError(`Duplicate pincode '${p}' found in the input.`);
        return false;
      }
      seen.add(p);
    }
    return true;
  };

  const saveCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateLocal()) return;

    setIsSubmitting(true);
    try {
      if (editingCharge) {
        await api.deliveryCharges.update(editingCharge.id, {
          pincodes: formPincodes,
          amount: Number(formAmount)
        });
        success('Delivery charge updated successfully.');
      } else {
        await api.deliveryCharges.create({
          pincodes: formPincodes,
          amount: Number(formAmount)
        });
        success('Delivery charge created successfully.');
      }
      load();
      setIsModalOpen(false);
    } catch (e) {
      toastError((e as Error).message ?? 'Failed to save delivery charge.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Layout title="Delivery Charges">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Delivery Charges">
      <div className="mb-6 flex justify-between items-center">
        <p className="text-gray-500">Manage pincode-based delivery charges</p>
        <button
          onClick={openAddModal}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          Add Delivery Charge
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <table className="w-full text-left text-sm text-gray-600">
          <thead className="bg-gray-50 text-gray-900 border-b border-gray-200">
            <tr>
              <th className="px-6 py-4 font-semibold">Pincodes</th>
              <th className="px-6 py-4 font-semibold">Amount</th>
              <th className="px-6 py-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {charges.map(charge => (
              <tr key={charge.id} className="hover:bg-gray-50/50 transition-colors">
                <td className="px-6 py-4">
                  <div className="flex flex-wrap gap-2">
                    {charge.pincodes.split(',').map(pin => (
                      <span key={pin} className="inline-flex items-center gap-1 text-xs px-2.5 py-1 bg-blue-50 text-blue-700 rounded-md font-medium border border-blue-100">
                        <MapPin className="w-3 h-3" />
                        {pin.trim()}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-6 py-4 font-semibold text-gray-900">
                  {formatCurrency(charge.amount)}
                </td>
                <td className="px-6 py-4 text-right">
                  <button
                    onClick={() => openEditModal(charge)}
                    className="p-2 text-gray-400 hover:text-blue-600 transition-colors"
                    title="Edit"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => deleteCharge(charge.id)}
                    className="p-2 text-gray-400 hover:text-red-600 transition-colors ml-2"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
            {charges.length === 0 && (
              <tr>
                <td colSpan={3} className="px-6 py-8 text-center text-gray-500">
                  No delivery charges found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-gray-100">
              <h2 className="text-xl font-semibold text-gray-900">
                {editingCharge ? 'Edit Delivery Charge' : 'Add Delivery Charge'}
              </h2>
            </div>
            <form onSubmit={saveCharge} className="p-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Pincodes <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    required
                    value={formPincodes}
                    onChange={(e) => setFormPincodes(e.target.value)}
                    placeholder="e.g. 18, 19, 20"
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all placeholder:text-gray-400"
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    Comma-separated values. Each must be exactly 2 digits. (e.g. 18, 19, 20)
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Amount <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <IndianRupee className="h-4 w-4 text-gray-400" />
                    </div>
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      value={formAmount}
                      onChange={(e) => setFormAmount(e.target.value)}
                      className="w-full pl-9 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                    />
                  </div>
                </div>
              </div>
              <div className="mt-8 flex items-center justify-end gap-3 pt-6 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 bg-white border border-gray-300 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-sm disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
