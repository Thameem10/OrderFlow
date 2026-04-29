import { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { api } from '../services/api';
import { formatCurrency } from '../utils/format';
import { Download, ChevronUp, ChevronDown, ChevronsUpDown, ChevronLeft, ChevronRight, Search, MapPin, SlidersHorizontal, X } from 'lucide-react';

type CustomerRow = {
  id: number;
  name: string;
  whatsappNo: string;
  ordersCount: number;
  totalSpend: number;
  lastOrderDate?: string;
  address: string;
};

type SortField = 'name' | 'whatsappNo' | 'ordersCount' | 'totalSpend';
type SortDirection = 'asc' | 'desc';

interface SortableThProps {
  label: string;
  field: SortField;
  sortField: SortField;
  sortDirection: SortDirection;
  onClick: () => void;
}

function SortableTh({ label, field, sortField, sortDirection, onClick }: SortableThProps) {
  const isActive = sortField === field;
  const Icon = isActive ? (sortDirection === 'asc' ? ChevronUp : ChevronDown) : ChevronsUpDown;
  return (
    <th
      className={`px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider cursor-pointer select-none whitespace-nowrap transition-colors ${isActive ? 'text-blue-600 bg-blue-50/50' : 'text-gray-500 hover:bg-gray-100'}`}
      onClick={onClick}
    >
      <div className="flex items-center gap-1.5">
        {label}
        <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-blue-500' : 'text-gray-300'}`} />
      </div>
    </th>
  );
}

export function Customers() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState<number | 'all'>('all');
  const [sortField, setSortField] = useState<SortField>('totalSpend');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const itemsPerPage = 15;

  useEffect(() => {
    setLoading(true);
    api.customers.list({
      page: currentPage,
      limit: itemsPerPage,
      search: searchQuery || undefined,
      locationId: locationFilter === 'all' ? undefined : locationFilter,
      sortBy: sortField,
      sortDir: sortDirection
    })
      .then((res: any) => {
        setCustomers(res.data);
        setTotalItems(res.total);
      })
      .catch(console.error)
      .finally(() => setLoading(false));

    // Fetch locations if not already fetched
    if (locations.length === 0) {
      api.locations.list().then(setLocations).catch(() => { });
    }
  }, [currentPage, searchQuery, locationFilter, sortField, sortDirection]);

  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const paginatedCustomers = customers; // Already paginated from server

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  const handleExport = () => {
    const headers = ['Name', 'WhatsApp', 'Orders', 'Total Spend'];
    const rows = customers.map(customer => [
      customer.name, customer.whatsappNo, customer.ordersCount,
      customer.totalSpend
    ]);
    const csvContent = [headers.join(','), ...rows.map(row => row.map(cell => `"${cell}"`).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `customers_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const hasActiveFilters = locationFilter !== 'all' || searchQuery !== '';
  const startIndex = (currentPage - 1) * itemsPerPage + 1;
  const endIndex = Math.min(currentPage * itemsPerPage, totalItems);

  if (loading) {
    return (
      <Layout title="Customer Directory">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Customer Directory">
      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
          <div className="flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
            </div>
            <div className="relative">
              <select
                className="appearance-none pl-8 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all cursor-pointer"
                value={locationFilter}
                onChange={(e) => { setLocationFilter(e.target.value === 'all' ? 'all' : Number(e.target.value)); setCurrentPage(1); }}
              >
                <option value="all">All Locations</option>
                {locations.map(loc => (
                  <option key={loc.id} value={loc.id}>{loc.name}</option>
                ))}
              </select>
              <MapPin className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-3.5 w-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search by name or phone..."
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
              />
            </div>
            {hasActiveFilters && (
              <button
                onClick={() => { setLocationFilter('all'); setSearchQuery(''); setCurrentPage(1); }}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-gray-500 hover:text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
              >
                <X className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
            <button
              onClick={handleExport}
              className="ml-auto flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors shadow-sm"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
          {hasActiveFilters && (
            <div className="mt-3 pt-3 border-t border-gray-100 text-xs text-gray-500">
              <span className="font-medium text-blue-600">{totalItems}</span> customers match current filters
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  <SortableTh label="Name" field="name" sortField={sortField} sortDirection={sortDirection} onClick={() => handleSort('name')} />
                  <SortableTh label="WhatsApp" field="whatsappNo" sortField={sortField} sortDirection={sortDirection} onClick={() => handleSort('whatsappNo')} />
                  <SortableTh label="Orders" field="ordersCount" sortField={sortField} sortDirection={sortDirection} onClick={() => handleSort('ordersCount')} />
                  <SortableTh label="Total Spend" field="totalSpend" sortField={sortField} sortDirection={sortDirection} onClick={() => handleSort('totalSpend')} />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {paginatedCustomers.map(customer => (
                  <tr key={customer.id} className="hover:bg-blue-50/30 transition-colors group">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="text-sm font-semibold text-gray-800">{customer.name}</span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="text-xs font-mono text-gray-500">{customer.whatsappNo}</span>
                    </td>
                    <td className="px-10 py-3.5 whitespace-nowrap">
                      <span className="text-sm text-gray-600">{customer.ordersCount}</span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="text-sm font-semibold text-gray-900">{formatCurrency(Number(customer.totalSpend))}</span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-right">
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-3.5 border-t border-gray-100 flex items-center justify-between bg-gray-50/50">
            <p className="text-xs text-gray-500">
              Showing <span className="font-semibold text-gray-700">{startIndex}–{endIndex}</span> of{' '}
              <span className="font-semibold text-gray-700">{totalItems}</span> customers
            </p>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-white hover:border-gray-300 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-1">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pageNum;
                  if (totalPages <= 5) pageNum = i + 1;
                  else if (currentPage <= 3) pageNum = i + 1;
                  else if (currentPage >= totalPages - 2) pageNum = totalPages - 4 + i;
                  else pageNum = currentPage - 2 + i;
                  return (
                    <button
                      key={pageNum}
                      onClick={() => setCurrentPage(pageNum)}
                      className={`w-8 h-8 rounded-lg text-xs font-semibold transition-all ${currentPage === pageNum ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-600 hover:bg-white hover:border hover:border-gray-200'}`}
                    >
                      {pageNum}
                    </button>
                  );
                })}
              </div>
              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-white hover:border-gray-300 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
