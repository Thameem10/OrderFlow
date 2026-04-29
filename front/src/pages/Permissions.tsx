import { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { RoleCard } from '../components/RoleCard';
import { RoleFormModal } from '../components/RoleFormModal';
import { PermissionsGrid } from '../components/PermissionsGrid';
import { Role, Permission } from '../types';
import { roleService } from '../services/roleService';
import { useToast } from '../context/ToastContext';
import { Plus, Shield, Grid3x3, List, AlertCircle } from 'lucide-react';

type ViewMode = 'cards' | 'grid';

export function Permissions() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>('cards');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorState, setErrorState] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<Role | null>(null);
  const { success, error } = useToast();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setIsLoading(true);
      setErrorState(null);
      const [rolesData, permissionsData] = await Promise.all([
        roleService.getAllRoles(),
        roleService.getAllPermissions(),
      ]);
      setRoles(rolesData);
      setPermissions(permissionsData);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load data';
      setErrorState(msg);
      error(msg);
      console.error('Error loading roles and permissions:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateRole = () => {
    setSelectedRole(null);
    setIsModalOpen(true);
  };

  const handleEditRole = (role: Role) => {
    setSelectedRole(role);
    setIsModalOpen(true);
  };

  const handleDeleteRole = (role: Role) => {
    setDeleteConfirm(role);
  };

  const confirmDelete = async () => {
    if (!deleteConfirm) return;

    try {
      await roleService.deleteRole(deleteConfirm.id);
      success('Role deleted successfully');
      await loadData();
      setDeleteConfirm(null);
    } catch (err) {
      error(err instanceof Error ? err.message : 'Failed to delete role');
      console.error('Error deleting role:', err);
    }
  };

  const handleSaveRole = async (role: Partial<Role>, permissionIds: string[]) => {
    try {
      if (role.id) {
        await roleService.updateRole(role.id, role, permissionIds);
        success('Role updated successfully');
      } else {
        await roleService.createRole(role, permissionIds);
        success('Role created successfully');
      }
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save role';
      error(msg);
      throw err;
    }
  };

  if (isLoading) {
    return (
      <Layout title="Role Permissions">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-4"></div>
            <p className="text-gray-600">Loading roles and permissions...</p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Role Permissions">
      <div className="space-y-6">
        {errorState && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-red-600 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-red-900">Error</h3>
              <p className="text-sm text-red-700 mt-1">{errorState}</p>
            </div>
          </div>
        )}

        <div className="bg-white rounded-lg shadow-sm p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg flex items-center justify-center">
                <Shield className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Roles & Permissions</h2>
                <p className="text-sm text-gray-500 mt-0.5">
                  Manage user roles and their access permissions
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex bg-gray-100 rounded-lg p-1">
                <button
                  onClick={() => setViewMode('cards')}
                  className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                    viewMode === 'cards'
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setViewMode('grid')}
                  className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <Grid3x3 className="h-4 w-4" />
                </button>
              </div>

              <button
                onClick={handleCreateRole}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors flex items-center gap-2"
              >
                <Plus className="h-4 w-4" />
                Add Role
              </button>
            </div>
          </div>
        </div>

        {viewMode === 'cards' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {roles.map(role => (
              <RoleCard
                key={role.id}
                role={role}
                onEdit={handleEditRole}
                onDelete={handleDeleteRole}
              />
            ))}
          </div>
        ) : (
          <PermissionsGrid roles={roles} permissions={permissions} />
        )}

        {roles.length === 0 && !isLoading && (
          <div className="bg-white rounded-lg shadow-sm p-12 text-center">
            <Shield className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No roles yet</h3>
            <p className="text-gray-500 mb-6">
              Get started by creating your first role with custom permissions
            </p>
            <button
              onClick={handleCreateRole}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors inline-flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Create First Role
            </button>
          </div>
        )}
      </div>

      <RoleFormModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedRole(null);
        }}
        onSave={handleSaveRole}
        role={selectedRole}
        allPermissions={permissions}
      />

      {deleteConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Delete Role</h3>
            <p className="text-gray-600 mb-6">
              Are you sure you want to delete the role "{deleteConfirm.name}"? This action cannot be
              undone.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors"
              >
                Delete Role
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
