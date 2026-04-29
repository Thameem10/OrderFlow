import { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { api } from '../services/api';
import { Refund, RefundType, RefundStatus } from '../types';
import { formatCurrency, formatDateTime } from '../utils/format';
import { Plus } from 'lucide-react';

const REASON_TEMPLATES = [
  'Delivery failed - customer not available',
  'Delivery failed - address not found',
  'Product quality issue - not fresh',
  'Wrong items delivered',
  'Partial refund - missing item from order',
  'Cancelled by customer - wrong items ordered',
  'Duplicate payment',
  'Other',
];

interface RefundForm {
  orderId: string;
  customerName: string;
  amount: string;
  reason: string;
  customReason: string;
  type: RefundType;
}

const defaultForm: RefundForm = {
  orderId: '',
  customerName: '',
  amount: '',
  reason: '',
  customReason: '',
  type: 'MANUAL',
};

export function Refunds() {
  const [refundsList, setRefundsList] = useState<Refund[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<RefundType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<RefundStatus | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<RefundForm>(defaultForm);

  useEffect(() => {
    api.refunds.list()
      .then((data: any) => setRefundsList((data as Record<string, unknown>[]).map((r) => ({
        id: String(r.id),
        orderId: String(r.orderId),
        customerId: String(r.customerId),
        customerName: String(r.customerName ?? ''),
        amount: Number(r.amount),
        reason: String(r.reason),
        type: r.type as RefundType,
        status: r.status as RefundStatus,
        initiatedBy: String(r.initiatedBy),
        createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date(r.createdAt as string).toISOString(),
      }))))
      .catch(() => { })
      .finally(() => setLoading(false));
  }, []);

  const filtered = refundsList.filter(r => {
    if (typeFilter !== 'all' && r.type !== typeFilter) return false;
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    return true;
  });

  if (loading) {
    return (
      <Layout title="Refunds">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalReason = form.reason === 'Other' ? form.customReason : form.reason;
    const newRefund: Refund = {
      id: `REF${String(refundsList.length + 1).padStart(5, '0')}`,
      orderId: form.orderId,
      customerId: '',
      customerName: form.customerName,
      amount: parseFloat(form.amount),
      reason: finalReason,
      type: form.type,
      status: 'PENDING',
      initiatedBy: 'Admin',
      createdAt: new Date().toISOString(),
    };
    setRefundsList(prev => [newRefund, ...prev]);
    setModalOpen(false);
    setForm(defaultForm);
  };

  return (
    <Layout title="Refunds">
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex gap-2">
            <select
              value={typeFilter}
              onChange={e => setTypeFilter(e.target.value as RefundType | 'all')}
              className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Types</option>
              <option value="AUTO">Auto</option>
              <option value="MANUAL">Manual</option>
            </select>
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as RefundStatus | 'all')}
              className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="COMPLETED">Completed</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
          <button
            onClick={() => { setForm(defaultForm); setModalOpen(true); }}
            className="ml-auto px-4 py-2 bg-blue-600 text-white rounded-lg shadow-sm text-sm font-medium hover:bg-blue-700 transition-colors flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            Initiate Refund
          </button>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Refund ID</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Order ID</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Customer</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Amount</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Reason</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Type</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Status</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Initiated By</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Date</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map(refund => (
                  <tr key={refund.id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm font-medium text-gray-900">{refund.id}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm text-blue-600 font-medium">{refund.orderId}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-700">{refund.customerName}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm font-semibold text-gray-900">{formatCurrency(refund.amount)}</td>
                    <td className="px-5 py-3.5 text-sm text-gray-500 max-w-[200px]">
                      <span className="block truncate" title={refund.reason}>{refund.reason}</span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className={`text-xs px-2 py-0.5 rounded font-medium ${refund.type === 'AUTO' ? 'bg-gray-100 text-gray-600' : 'bg-blue-100 text-blue-700'
                        }`}>
                        {refund.type}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap"><Badge refundStatus={refund.status} /></td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-500">{refund.initiatedBy}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-400">{formatDateTime(refund.createdAt)}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      {refund.status === 'PENDING' && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setRefundsList(prev => prev.map(r => r.id === refund.id ? { ...r, status: 'APPROVED' as RefundStatus } : r))}
                            className="text-xs font-medium text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 px-2 py-1 rounded-lg transition-colors"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => setRefundsList(prev => prev.map(r => r.id === refund.id ? { ...r, status: 'REJECTED' as RefundStatus } : r))}
                            className="text-xs font-medium text-red-600 hover:text-red-700 hover:bg-red-50 px-2 py-1 rounded-lg transition-colors"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                      {refund.status === 'APPROVED' && (
                        <button
                          onClick={() => setRefundsList(prev => prev.map(r => r.id === refund.id ? { ...r, status: 'COMPLETED' as RefundStatus } : r))}
                          className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 px-2 py-1 rounded-lg transition-colors"
                        >
                          Complete
                        </button>
                      )}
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
        title="Initiate Refund"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Order ID <span className="text-red-500">*</span></label>
              <input
                type="text"
                required
                value={form.orderId}
                onChange={e => setForm(p => ({ ...p, orderId: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="ORD00001"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Amount (SGD) <span className="text-red-500">*</span></label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={form.amount}
                onChange={e => setForm(p => ({ ...p, amount: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="0.00"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Customer Name <span className="text-red-500">*</span></label>
            <input
              type="text"
              required
              value={form.customerName}
              onChange={e => setForm(p => ({ ...p, customerName: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Enter customer name"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Reason <span className="text-red-500">*</span></label>
            <select
              required
              value={form.reason}
              onChange={e => setForm(p => ({ ...p, reason: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Select a reason</option>
              {REASON_TEMPLATES.map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          {form.reason === 'Other' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Custom Reason <span className="text-red-500">*</span></label>
              <textarea
                required
                rows={3}
                value={form.customReason}
                onChange={e => setForm(p => ({ ...p, customReason: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                placeholder="Describe the reason for refund..."
              />
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Refund Type</label>
            <div className="flex gap-4">
              {(['MANUAL', 'AUTO'] as RefundType[]).map(t => (
                <label key={t} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="refundType"
                    value={t}
                    checked={form.type === t}
                    onChange={() => setForm(p => ({ ...p, type: t }))}
                    className="text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-700">{t === 'MANUAL' ? 'Manual' : 'Auto'}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-800">
            Refund will be created with <strong>PENDING</strong> status and requires admin approval before processing.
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
              Submit Refund
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  );
}
