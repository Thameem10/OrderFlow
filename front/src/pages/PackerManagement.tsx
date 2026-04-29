import { useState } from 'react';
import { Layout } from '../components/Layout';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { packers as initialPackers } from '../data/packers';
import { Packer, PackerStatus, LocationName } from '../types';
import { getInitials } from '../utils/format';
import { Plus } from 'lucide-react';

const statusOptions: PackerStatus[] = ['AVAILABLE', 'BUSY', 'OFFLINE', 'DISABLED'];
const locationOptions: LocationName[] = ['Tampines', 'Jurong West', 'Orchard'];

interface PackerFormData {
  name: string;
  email: string;
  mobile: string;
  location: LocationName;
  status: PackerStatus;
}

const defaultForm: PackerFormData = {
  name: '',
  email: '',
  mobile: '',
  location: 'Tampines',
  status: 'AVAILABLE',
};

export function PackerManagement() {
  const [packersList, setPackersList] = useState(initialPackers);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPacker, setEditingPacker] = useState<Packer | null>(null);
  const [form, setForm] = useState<PackerFormData>(defaultForm);

  const openCreate = () => {
    setEditingPacker(null);
    setForm(defaultForm);
    setModalOpen(true);
  };

  const openEdit = (packer: Packer) => {
    setEditingPacker(packer);
    setForm({
      name: packer.name,
      email: packer.email,
      mobile: packer.mobile,
      location: packer.location,
      status: packer.status,
    });
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingPacker) {
      setPackersList(prev =>
        prev.map(p =>
          p.id === editingPacker.id
            ? { ...p, name: form.name, email: form.email, mobile: form.mobile, location: form.location, status: form.status }
            : p
        )
      );
    } else {
      const newPacker: Packer = {
        id: `PACK${String(packersList.length + 1).padStart(3, '0')}`,
        name: form.name,
        email: form.email,
        mobile: form.mobile,
        location: form.location,
        status: form.status,
        ordersToday: 0,
      };
      setPackersList(prev => [...prev, newPacker]);
    }
    setModalOpen(false);
  };

  return (
    <Layout title="Packer Management">
      <div className="space-y-4">
        <div className="flex justify-end">
          <button
            onClick={openCreate}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg shadow-sm text-sm font-medium hover:bg-blue-700 transition-colors flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            Add Packer
          </button>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Packer</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Location</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Status</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Orders Today</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Current Order</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {packersList.map(packer => (
                  <tr key={packer.id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="h-10 w-10 rounded-full bg-blue-600 flex items-center justify-center text-white text-sm font-medium flex-shrink-0">
                          {getInitials(packer.name)}
                        </div>
                        <div className="ml-4">
                          <div className="text-sm font-medium text-gray-900">{packer.name}</div>
                          <div className="text-xs text-gray-500">{packer.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{packer.location}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap"><Badge packerStatus={packer.status} /></td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-900">{packer.ordersToday}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{packer.currentOrderId || '-'}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm">
                      <button
                        onClick={() => openEdit(packer)}
                        className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 px-2 py-1 rounded-lg transition-colors"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPacker ? 'Edit Packer' : 'Add Packer'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Full Name <span className="text-red-500">*</span></label>
            <input
              type="text"
              required
              value={form.name}
              onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Enter full name"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Email <span className="text-red-500">*</span></label>
            <input
              type="email"
              required
              value={form.email}
              onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="packer@orderflow.sg"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Mobile</label>
            <input
              type="text"
              value={form.mobile}
              onChange={e => setForm(p => ({ ...p, mobile: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="+65 9123 4567"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Location <span className="text-red-500">*</span></label>
              <select
                value={form.location}
                onChange={e => setForm(p => ({ ...p, location: e.target.value as LocationName }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {locationOptions.map(l => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Status</label>
              <select
                value={form.status}
                onChange={e => setForm(p => ({ ...p, status: e.target.value as PackerStatus }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {statusOptions.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              {editingPacker ? 'Save Changes' : 'Add Packer'}
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  );
}
