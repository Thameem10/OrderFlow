import { Role, Permission } from '../types';
import { Check, X } from 'lucide-react';

interface PermissionsGridProps {
  roles: Role[];
  permissions: Permission[];
}

export function PermissionsGrid({ roles, permissions }: PermissionsGridProps) {
  const groupedPermissions = permissions.reduce((acc, permission) => {
    if (!acc[permission.module]) {
      acc[permission.module] = [];
    }
    acc[permission.module].push(permission);
    return acc;
  }, {} as Record<string, Permission[]>);

  const hasPermission = (role: Role, permissionId: string) => {
    return role.permissions?.some(p => p.id === permissionId) || false;
  };

  return (
    <div className="bg-white rounded-lg shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider sticky left-0 bg-gray-50 z-10">
                Permission
              </th>
              {roles.map(role => (
                <th
                  key={role.id}
                  className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  {role.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {Object.entries(groupedPermissions).map(([module, modulePermissions]) => (
              <>
                <tr key={`${module}-header`} className="bg-gray-50">
                  <td
                    colSpan={roles.length + 1}
                    className="px-6 py-2 text-sm font-semibold text-gray-900 uppercase tracking-wide"
                  >
                    {module}
                  </td>
                </tr>
                {modulePermissions.map(permission => (
                  <tr key={permission.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 sticky left-0 bg-white z-10">
                      <div className="text-sm font-medium text-gray-900">
                        {permission.name}
                      </div>
                      <div className="text-xs text-gray-500 mt-0.5">
                        {permission.description}
                      </div>
                    </td>
                    {roles.map(role => (
                      <td key={`${role.id}-${permission.id}`} className="px-6 py-4 text-center">
                        {hasPermission(role, permission.id) ? (
                          <div className="inline-flex items-center justify-center w-6 h-6 bg-green-100 rounded-full">
                            <Check className="h-4 w-4 text-green-600" />
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-center w-6 h-6 bg-gray-100 rounded-full">
                            <X className="h-4 w-4 text-gray-400" />
                          </div>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
