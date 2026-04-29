import { useState, useMemo, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { api } from '../services/api';
import { formatDateTime } from '../utils/format';
import { Search, SlidersHorizontal, X } from 'lucide-react';

const actionColors: Record<string, string> = {
  // User & Access
  CREATE_USER: 'bg-emerald-100 text-emerald-700',
  UPDATE_USER: 'bg-emerald-100 text-emerald-700',
  CREATE_ROLE: 'bg-blue-100 text-blue-700',
  UPDATE_ROLE: 'bg-blue-100 text-blue-700',
  DELETE_ROLE: 'bg-red-100 text-red-700',
  UPDATE_PERMISSIONS: 'bg-orange-100 text-orange-700',

  // Order Operations
  ASSIGN_PACKER: 'bg-indigo-100 text-indigo-700',
  MARK_PACKED: 'bg-teal-100 text-teal-700',
  UPDATE_ORDER_STATE: 'bg-sky-100 text-sky-700',
  CANCEL_ORDER: 'bg-red-100 text-red-700',
  INITIATE_REFUND: 'bg-amber-100 text-amber-700',

  // Catalog
  CREATE_BRAND: 'bg-purple-100 text-purple-700',
  UPDATE_BRAND: 'bg-purple-100 text-purple-700',
  DELETE_BRAND: 'bg-red-100 text-red-700',
  CREATE_CATEGORY: 'bg-fuchsia-100 text-fuchsia-700',
  UPDATE_CATEGORY: 'bg-fuchsia-100 text-fuchsia-700',
  DELETE_CATEGORY: 'bg-red-100 text-red-700',
  CREATE_PRODUCT: 'bg-rose-100 text-rose-700',
  UPDATE_PRODUCT: 'bg-rose-100 text-rose-700',
  DELETE_PRODUCT: 'bg-red-100 text-red-700',

  // Business & Admin
  CREATE_PROMOTION: 'bg-pink-100 text-pink-700',
  UPDATE_PROMOTION: 'bg-pink-100 text-pink-700',
  DELETE_PROMOTION: 'bg-red-100 text-red-700',
  CREATE_VENDOR: 'bg-violet-100 text-violet-700',
  UPDATE_VENDOR: 'bg-violet-100 text-violet-700',
  DELETE_VENDOR: 'bg-red-100 text-red-700',
  CREATE_PURCHASE_ORDER: 'bg-amber-100 text-amber-700',
  UPDATE_PURCHASE_ORDER: 'bg-amber-100 text-amber-700',
  DELETE_PURCHASE_ORDER: 'bg-red-100 text-red-700',
  CREATE_LOCATION: 'bg-pink-100 text-pink-800',
  UPDATE_LOCATION: 'bg-pink-100 text-pink-800',
  DELETE_LOCATION: 'bg-red-100 text-red-700',
  UPDATE_COMPANY_SETTINGS: 'bg-cyan-100 text-cyan-700',
};

type AuditLogRow = { id: number; actorId: number; actorName: string; role: string; actionType: string; entityId: number; details: string; ipAddress: string; timestamp: string; createdAt: string };
type RoleRow = { id: number; name: string };

export function AuditLogs() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    Promise.all([api.auditLogs.list(), api.roles.list()])
      .then(([logsData, rolesData]) => {
        setLogs((logsData as any[]).map((l: any): AuditLogRow => ({
          id: Number(l.id),
          actorId: Number(l.actorId),
          actorName: String(l.actorName),
          role: String(l.role || l.roleName || 'Unknown'),
          actionType: String(l.actionType),
          entityId: Number(l.entityId),
          details: String(l.details),
          ipAddress: String(l.ipAddress),
          timestamp: String(l.timestamp || l.createdAt),
          createdAt: String(l.createdAt),
        })));
        setRoles((rolesData as any[]).map((r: any): RoleRow => ({ id: Number(r.id), name: String(r.name) })));
      })
      .catch(() => { })
      .finally(() => setLoading(false));
  }, []);

  const actionTypes = useMemo(() => {
    const set = new Set(logs.map(l => l.actionType));
    return Array.from(set).sort();
  }, [logs]);

  const filtered = useMemo(() => {
    return logs.filter(log => {
      if (actionFilter !== 'all' && log.actionType !== actionFilter) return false;
      if (roleFilter !== 'all' && log.role !== roleFilter) return false;
      if (dateFrom && log.timestamp < dateFrom) return false;
      if (dateTo && log.timestamp > dateTo + 'T23:59:59') return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          log.actorName.toLowerCase().includes(q) ||
          String(log.entityId).toLowerCase().includes(q) ||
          log.details.toLowerCase().includes(q) ||
          String(log.id).toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, actionFilter, roleFilter, searchQuery, dateFrom, dateTo]);

  const hasFilters = actionFilter !== 'all' || roleFilter !== 'all' || searchQuery !== '' || dateFrom !== '' || dateTo !== '';

  const clearFilters = () => {
    setActionFilter('all');
    setRoleFilter('all');
    setSearchQuery('');
    setDateFrom('');
    setDateTo('');
  };

  if (loading) {
    return (
      <Layout title="Audit Logs">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Audit Logs">
      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
          <div className="flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
            </div>

            <select
              value={actionFilter}
              onChange={e => setActionFilter(e.target.value)}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Actions</option>
              {actionTypes.map(a => (
                <option key={a} value={a}>{a.replace(/_/g, ' ')}</option>
              ))}
            </select>

            <select
              value={roleFilter}
              onChange={e => setRoleFilter(e.target.value)}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Roles</option>
              {roles.map(r => (
                <option key={r.id} value={r.name}>{r.name}</option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <label className="text-xs text-gray-500 whitespace-nowrap">From</label>
              <input
                type="date"
                value={dateFrom}
                onChange={e => setDateFrom(e.target.value)}
                className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <label className="text-xs text-gray-500">To</label>
              <input
                type="date"
                value={dateTo}
                onChange={e => setDateTo(e.target.value)}
                className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="relative flex-1 min-w-[180px]">
              <Search className="h-3.5 w-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search actor, entity, or details..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {hasFilters && (
              <button
                onClick={clearFilters}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-gray-500 hover:text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
              >
                <X className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </div>

          {hasFilters && (
            <div className="mt-3 pt-3 border-t border-gray-100 text-xs text-gray-500">
              <span className="font-medium text-blue-600">{filtered.length}</span> log entries match current filters
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Timestamp</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Actor</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Role</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Action</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Entity</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Details</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">IP Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-12 text-center">
                      <div className="flex flex-col items-center gap-2 text-gray-400">
                        <Search className="h-7 w-7" />
                        <p className="text-sm font-medium">No audit logs found</p>
                        <p className="text-xs">Try adjusting your filters</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filtered.map(log => (
                    <tr key={log.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-500">{formatDateTime(log.timestamp)}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm font-medium text-gray-900">{log.actorName}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="text-xs px-2 py-0.5 rounded font-medium bg-sky-100 text-sky-700">
                          {log.role}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className={`text-xs px-2 py-0.5 rounded font-medium ${actionColors[log.actionType] || 'bg-gray-100 text-gray-700'}`}>
                          {log.actionType.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm font-mono text-blue-600">{log.entityId}</td>
                      <td className="px-5 py-3.5 text-sm text-gray-600 max-w-xs">
                        <span className="block truncate" title={log.details}>{log.details}</span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm font-mono text-gray-400">{log.ipAddress}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Layout>
  );
}
