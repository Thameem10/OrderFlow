import { Role, Permission } from '../types';
import { api } from './api';

function mapPermission(p: Record<string, unknown>): Permission {
  return {
    id: String(p.id),
    module: String(p.module),
    action: String(p.action),
    name: String(p.name),
    description: String((p as { description?: string }).description ?? ''),
    created_at: (p as { createdAt?: string }).createdAt ?? '',
  };
}

function mapRole(r: Record<string, unknown>): Role {
  const perms = (r.permissions as Record<string, unknown>[]) ?? (r.rolePermissions as { permission: Record<string, unknown> }[])?.map((rp: { permission: Record<string, unknown> }) => rp.permission) ?? [];
  return {
    id: String(r.id),
    name: String(r.name),
    description: String((r as { description?: string }).description ?? ''),
    is_system: Boolean((r as { isSystem?: boolean }).isSystem),
    created_at: (r as { createdAt?: string }).createdAt ?? '',
    updated_at: (r as { updatedAt?: string }).updatedAt ?? '',
    permissions: perms.map(mapPermission),
  };
}

export const roleService = {
  async getAllRoles(): Promise<Role[]> {
    const data = await api.roles.list();
    return (data as Record<string, unknown>[]).map(mapRole);
  },

  async getAllPermissions(): Promise<Permission[]> {
    const data = await api.permissions.list();
    return (data as Record<string, unknown>[]).map(mapPermission);
  },

  async createRole(role: Partial<Role>, permissionIds: string[]): Promise<Role> {
    const body = {
      name: role.name ?? '',
      description: role.description ?? '',
      isSystem: role.is_system ?? false,
      permissionIds: permissionIds.map(Number).filter(Boolean),
    };
    const created = await api.roles.create(body);
    return mapRole(created as Record<string, unknown>);
  },

  async updateRole(roleId: string, role: Partial<Role>, permissionIds: string[]): Promise<void> {
    const body: Record<string, unknown> = {};
    if (role.name !== undefined) body.name = role.name;
    if (role.description !== undefined) body.description = role.description;
    if (role.is_system !== undefined) body.isSystem = role.is_system;
    body.permissionIds = permissionIds.map(Number).filter(Boolean);
    await api.roles.update(Number(roleId), body);
  },

  async deleteRole(roleId: string): Promise<void> {
    await api.roles.delete(Number(roleId));
  },
};
