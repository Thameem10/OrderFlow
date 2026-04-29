import { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { api } from '../services/api';
import { Plus, Edit2, Trash2, Clock } from 'lucide-react';
import { useToast } from '../context/ToastContext';

interface PickupSlot {
  id: number;
  slot: string;
  isActive: boolean;
}

export function PickupSlots() {
  const { success, error: toastError } = useToast();
  const [slots, setSlots] = useState<PickupSlot[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<PickupSlot | null>(null);
  
  const [formSlot, setFormSlot] = useState('');
  const [formIsActive, setFormIsActive] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const load = () => {
    api.pickupSlots.list()
      .then((data) => setSlots(data as PickupSlot[]))
      .catch(() => toastError('Failed to load pickup slots.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const openAddModal = () => {
    setEditingSlot(null);
    setFormSlot('');
    setFormIsActive(true);
    setIsModalOpen(true);
  };

  const openEditModal = (s: PickupSlot) => {
    setEditingSlot(s);
    setFormSlot(s.slot);
    setFormIsActive(s.isActive);
    setIsModalOpen(true);
  };

  const deleteSlot = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this pickup slot?')) return;
    try {
      await api.pickupSlots.delete(id);
      success('Pickup slot deleted successfully.');
      load();
    } catch (e) {
      toastError((e as Error).message ?? 'Failed to delete pickup slot.');
    }
  };

  const saveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSlot.trim()) {
      toastError('Slot time is mandatory.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingSlot) {
        await api.pickupSlots.update(editingSlot.id, {
          slot: formSlot,
          isActive: formIsActive
        });
        success('Pickup slot updated successfully.');
      } else {
        await api.pickupSlots.create({
          slot: formSlot,
          isActive: formIsActive
        });
        success('Pickup slot created successfully.');
      }
      load();
      setIsModalOpen(false);
    } catch (e) {
      toastError((e as Error).message ?? 'Failed to save pickup slot.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Layout title="Pickup Slots">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Pickup Slots">
      <div className="mb-6 flex justify-between items-center">
        <p className="text-gray-500">Manage available time slots for order pickups</p>
        <button
          onClick={openAddModal}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          Add Pickup Slot
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <table className="w-full text-left text-sm text-gray-600">
          <thead className="bg-gray-50 text-gray-900 border-b border-gray-200">
            <tr>
              <th className="px-6 py-4 font-semibold">Time Slot</th>
              <th className="px-6 py-4 font-semibold">Status</th>
              <th className="px-6 py-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {slots.map(s => (
              <tr key={s.id} className="hover:bg-gray-50/50 transition-colors">
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2 font-medium text-gray-900">
                    <Clock className="w-4 h-4 text-blue-500" />
                    {s.slot}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    s.isActive 
                      ? 'bg-green-100 text-green-800' 
                      : 'bg-gray-100 text-gray-800'
                  }`}>
                    {s.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-6 py-4 text-right">
                  <button
                    onClick={() => openEditModal(s)}
                    className="p-2 text-gray-400 hover:text-blue-600 transition-colors"
                    title="Edit"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => deleteSlot(s.id)}
                    className="p-2 text-gray-400 hover:text-red-600 transition-colors ml-2"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
            {slots.length === 0 && (
              <tr>
                <td colSpan={3} className="px-6 py-8 text-center text-gray-500">
                  No pickup slots found.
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
                {editingSlot ? 'Edit Pickup Slot' : 'Add Pickup Slot'}
              </h2>
            </div>
            <form onSubmit={saveSlot} className="p-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Time Slot <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formSlot}
                    onChange={(e) => setFormSlot(e.target.value)}
                    placeholder="e.g. 12-2 PM"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all placeholder:text-gray-400"
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    Define the pickup window (e.g. 12-2 PM, 4-6 PM).
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="isActive"
                    checked={formIsActive}
                    onChange={(e) => setFormIsActive(e.target.checked)}
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  />
                  <label htmlFor="isActive" className="text-sm font-medium text-gray-700">
                    Active
                  </label>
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
