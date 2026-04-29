import { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { api } from '../services/api';
import { formatDateTime } from '../utils/format';
import { useToast } from '../context/ToastContext';
import { Plus, User as UserIcon } from 'lucide-react';

type UserRow = { id: number; name: string; email: string; role: string; roleId: number; locationId?: number | null; location?: string | null; status: string; lastLoginAt?: string | null };
type RoleRow = { id: number; name: string; description?: string | null };
type LocationRow = { id: number; name: string };

interface UserFormData {
  name: string;
  email: string;
  password: string;
  roleId: number;
  locationId: number | '';
  status: 'ACTIVE' | 'INACTIVE';
}

const defaultForm: UserFormData = {
  name: '',
  email: '',
  password: '',
  roleId: 0,
  locationId: '',
  status: 'ACTIVE',
};

export function UserManagement() {
  const [usersList, setUsersList] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [locations, setLocations] = useState<LocationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [form, setForm] = useState<UserFormData>(defaultForm);
  const { success, error } = useToast();

  const load = () => {
    Promise.all([api.users.list(), api.roles.list(), api.locations.list()])
      .then(([users, rolesData, locationsData]) => {
        setUsersList(users as UserRow[]);
        setRoles((rolesData as RoleRow[]).map((r: RoleRow) => ({ id: r.id, name: r.name, description: r.description })));
        setLocations(locationsData as LocationRow[]);
      })
      .catch(() => {
        error('Failed to load users data');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => {
    setEditingUser(null);
    setForm({
      ...defaultForm,
      roleId: roles[0]?.id ?? 0,
      locationId: '',
    });
    setModalOpen(true);
  };

  const openEdit = (user: UserRow) => {
    setEditingUser(user);
    setForm({
      name: user.name,
      email: user.email,
      password: '',
      roleId: user.roleId,
      locationId: user.locationId ?? '',
      status: user.status as 'ACTIVE' | 'INACTIVE',
    });
    setModalOpen(true);
  };

  const handleToggleDisable = async (user: UserRow) => {
    const newStatus = user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await api.users.update(user.id, { status: newStatus });
      success(`User ${user.name} has been ${newStatus === 'ACTIVE' ? 'enabled' : 'disabled'}`);
      load();
    } catch (err) {
      error(err instanceof Error ? err.message : 'Failed to update user status');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.roleId) return;
    try {
      if (editingUser) {
        await api.users.update(editingUser.id, {
          name: form.name,
          email: form.email,
          roleId: form.roleId,
          locationId: form.locationId || undefined,
          status: form.status,
          ...(form.password ? { password: form.password } : {}),
        });
        success('User updated successfully');
      } else {
        if (!form.password.trim()) return;
        await api.users.create({
          name: form.name,
          email: form.email,
          password: form.password,
          roleId: form.roleId,
          locationId: form.locationId || undefined,
          status: form.status,
        });
        success('User created successfully');
      }
      load();
      setModalOpen(false);
    } catch (err) {
      error(err instanceof Error ? err.message : 'Failed to save user');
    }
  };

  if (loading) {
    return (
      <Layout title="User Management">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="User Management">
      <div className="space-y-4">
        <div className="flex justify-end">
          <button
            onClick={openCreate}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg shadow-sm text-sm font-medium hover:bg-blue-700 transition-colors flex items-center gap-2"
          >
            <Plus className="w-5 h-5" />
            Create User
          </button>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Name</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Email</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Role</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Location</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Status</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Last Login</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {usersList.map(user => (
                  <tr key={user.id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                          <UserIcon className="h-4 w-4 text-blue-600" />
                        </div>
                        <span className="text-sm font-medium text-gray-900">{user.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{user.email}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="text-xs px-2 py-1 rounded font-medium bg-sky-100 text-sky-700">
                        {user.role}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{user.location || '-'}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap"><Badge status={user.status as 'ACTIVE' | 'INACTIVE'} /></td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-500">
                      {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : '-'}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm flex items-center gap-1">
                      <button
                        onClick={() => openEdit(user)}
                        className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 px-2 py-1 rounded-lg transition-colors"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleToggleDisable(user)}
                        className={`text-xs font-medium px-2 py-1 rounded-lg transition-colors ${
                          user.status === 'ACTIVE'
                            ? 'text-red-600 hover:text-red-700 hover:bg-red-50'
                            : 'text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50'
                        }`}
                      >
                        {user.status === 'ACTIVE' ? 'Disable' : 'Enable'}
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
        title={editingUser ? 'Edit User' : 'Create User'}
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
              placeholder="user@orderflow.sg"
              readOnly={!!editingUser}
            />
          </div>
          {!editingUser && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Password <span className="text-red-500">*</span></label>
              <input
                type="password"
                required={!editingUser}
                value={form.password}
                onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="••••••••"
              />
            </div>
          )}
          {editingUser && form.password && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">New password (leave blank to keep)</label>
              <input
                type="password"
                value={form.password}
                onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="••••••••"
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Role <span className="text-red-500">*</span></label>
              <select
                value={form.roleId || ''}
                onChange={e => setForm(p => ({ ...p, roleId: Number(e.target.value) }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {roles.map(r => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Location</label>
              <select
                value={form.locationId === '' ? '' : form.locationId}
                onChange={e => setForm(p => ({ ...p, locationId: e.target.value === '' ? '' : Number(e.target.value) }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">No location</option>
                {locations.map(l => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Status</label>
            <select
              value={form.status}
              onChange={e => setForm(p => ({ ...p, status: e.target.value as 'ACTIVE' | 'INACTIVE' }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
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
              {editingUser ? 'Save Changes' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  );
}
