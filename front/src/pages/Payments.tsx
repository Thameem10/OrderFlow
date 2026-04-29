import { useState, useMemo, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { Badge } from '../components/Badge';
import { api } from '../services/api';
import { formatCurrency, formatDateTime } from '../utils/format';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { PaymentMode, PaymentStatus } from '../types';

type PaymentRow = { id: number; orderId: number; customerName?: string; amount: number; mode: string; status: string; transactionId: string; createdAt: string };

export function Payments() {
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modeFilter, setModeFilter] = useState<PaymentMode | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | 'all'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    api.payments.list()
      .then((data) => setPayments(data as PaymentRow[]))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const today = new Date().toISOString().split('T')[0];
  const todayPayments = payments.filter(p => String(p.createdAt).startsWith(today));
  const totalToday = todayPayments.reduce((sum, p) => sum + Number(p.amount), 0);
  const paynowCount = todayPayments.filter(p => p.mode === 'PAYNOW').length;
  const cardCount = todayPayments.filter(p => p.mode === 'CARD').length;

  const filtered = useMemo(() => {
    return payments.filter(p => {
      if (modeFilter !== 'all' && p.mode !== modeFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      const created = String(p.createdAt);
      if (dateFrom && created < dateFrom) return false;
      if (dateTo && created > dateTo + 'T23:59:59') return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          String(p.id).toLowerCase().includes(q) ||
          String(p.orderId).toLowerCase().includes(q) ||
          (p.customerName ?? '').toLowerCase().includes(q) ||
          (p.transactionId ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [payments, modeFilter, statusFilter, dateFrom, dateTo, searchQuery]);

  const hasFilters = modeFilter !== 'all' || statusFilter !== 'all' || dateFrom !== '' || dateTo !== '' || searchQuery !== '';

  if (loading) {
    return (
      <Layout title="Payment Records">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  const clearFilters = () => {
    setModeFilter('all');
    setStatusFilter('all');
    setDateFrom('');
    setDateTo('');
    setSearchQuery('');
  };

  return (
    <Layout title="Payment Records">
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
            <div className="text-sm text-gray-500">Total Today</div>
            <div className="text-2xl font-semibold text-gray-900 mt-1">{formatCurrency(totalToday)}</div>
          </div>
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
            <div className="text-sm text-gray-500">PayNow Today</div>
            <div className="text-2xl font-semibold text-gray-900 mt-1">{paynowCount}</div>
          </div>
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
            <div className="text-sm text-gray-500">Card Today</div>
            <div className="text-2xl font-semibold text-gray-900 mt-1">{cardCount}</div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
          <div className="flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
            </div>

            <select
              value={modeFilter}
              onChange={e => setModeFilter(e.target.value as PaymentMode | 'all')}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Modes</option>
              <option value="PAYNOW">PayNow</option>
              <option value="CARD">Card</option>
              <option value="CASH">Cash</option>
            </select>

            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as PaymentStatus | 'all')}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="COMPLETED">Completed</option>
              <option value="FAILED">Failed</option>
              <option value="REFUNDED">Refunded</option>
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
                placeholder="Search by ID, order, customer, or transaction..."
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
              <span className="font-medium text-blue-600">{filtered.length}</span> payments match current filters
              {filtered.length > 0 && (
                <span className="ml-2">· Total: <span className="font-medium text-gray-700">{formatCurrency(filtered.reduce((s, p) => s + p.amount, 0))}</span></span>
              )}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Payment ID</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Order ID</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Customer</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Amount</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Mode</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Transaction ID</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Status</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-12 text-center">
                      <div className="flex flex-col items-center gap-2 text-gray-400">
                        <Search className="h-7 w-7" />
                        <p className="text-sm font-medium">No payments found</p>
                        <p className="text-xs">Try adjusting your filters</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filtered.map(payment => (
                    <tr key={payment.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm font-medium text-gray-900">{payment.id}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm text-blue-600">{payment.orderId}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{payment.customerName}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm font-semibold text-gray-900">{formatCurrency(payment.amount)}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className={`text-xs font-medium px-2 py-0.5 rounded ${
                          payment.mode === 'PAYNOW' ? 'bg-blue-100 text-blue-700' :
                          payment.mode === 'CARD' ? 'bg-emerald-100 text-emerald-700' :
                          'bg-gray-100 text-gray-700'
                        }`}>
                          {payment.mode}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-500 font-mono text-xs">{payment.transactionId}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap"><Badge paymentStatus={payment.status} /></td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-400">{formatDateTime(payment.createdAt)}</td>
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
