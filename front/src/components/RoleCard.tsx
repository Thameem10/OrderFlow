import { Role } from '../types';
import { Shield, Users, Edit2, Trash2, Lock } from 'lucide-react';

interface RoleCardProps {
  role: Role;
  onEdit: (role: Role) => void;
  onDelete: (role: Role) => void;
}

export function RoleCard({ role, onEdit, onDelete }: RoleCardProps) {
  const permissionCount = role.permissions?.length || 0;

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg flex items-center justify-center">
            <Shield className="h-6 w-6 text-blue-600" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-semibold text-gray-900">{role.name}</h3>
              {role.is_system && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-100 text-gray-600 text-xs font-medium rounded">
                  <Lock className="h-3 w-3" />
                  System
                </span>
              )}
            </div>
            <p className="text-sm text-gray-500 mt-0.5">{role.description}</p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => onEdit(role)}
            className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
            title="Edit role"
          >
            <Edit2 className="h-4 w-4" />
          </button>
          {!role.is_system && (
            <button
              onClick={() => onDelete(role)}
              className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              title="Delete role"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-4 pt-4 border-t border-gray-100">
        <div className="flex items-center gap-2 text-sm text-gray-600">
          <Users className="h-4 w-4" />
          <span className="font-medium">{permissionCount}</span>
          <span>permissions</span>
        </div>
        <div className="text-xs text-gray-400">
          Updated {new Date(role.updated_at).toLocaleDateString()}
        </div>
      </div>
    </div>
  );
}
