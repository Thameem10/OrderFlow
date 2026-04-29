import { useState, useMemo, useEffect } from 'react';
import { Layout } from '../../components/Layout';
import { Badge } from '../../components/Badge';
import { api } from '../../services/api';
import { FileSpreadsheet, FileText, AlertCircle, CheckCircle, Clock, Loader2 } from 'lucide-react';
import { formatCurrency, formatDate } from '../../utils/format';
import { useToast } from '../../context/ToastContext';

type DisputeStatus = 'all' | 'pending' | 'resolved' | 'escalated';

export function DisputePaymentReport() {
  const { error: toastError } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [disputeStatus, setDisputeStatus] = useState<DisputeStatus>('all');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedPaymode, setSelectedPaymode] = useState<string>('all');
  
  const [rawPayments, setRawPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.payments.getDisputes({ startDate, endDate })
      .then(data => {
        setRawPayments(data);
      })
      .catch(err => {
        console.error(err);
        toastError('Failed to load dispute payments.');
      })
      .finally(() => setLoading(false));
  }, [startDate, endDate]);

  const disputeData = useMemo(() => {
    const enrichedDisputes = rawPayments.map(payment => {
      let dispStatus: 'Pending' | 'Resolved' | 'Escalated' = 'Pending';
      const daysSincePayment = Math.floor((Date.now() - new Date(payment.createdAt).getTime()) / (1000 * 60 * 60 * 24));

      if (payment.status === 'FAILED' && daysSincePayment > 7) {
        dispStatus = 'Escalated';
      } else if (payment.status === 'PENDING' && daysSincePayment > 3) {
        dispStatus = 'Escalated';
      } else if (payment.status === 'COMPLETED') {
        dispStatus = 'Resolved';
      }

      return {
        id: payment.id,
        orderId: payment.order?.tranNo || payment.orderId.toString(),
        transactionId: payment.transactionId,
        customerName: payment.customer?.name || payment.customerName || 'Unknown',
        amount: payment.amount,
        method: payment.mode,
        status: payment.status,
        disputeStatus: dispStatus,
        date: payment.createdAt,
        daysSincePayment,
        reason: payment.status === 'FAILED' ? 'Payment Failed' : 'Payment Pending'
      };
    });

    return enrichedDisputes.filter(dispute => {
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        if (!dispute.orderId.toLowerCase().includes(query) &&
            !dispute.transactionId.toLowerCase().includes(query) &&
            !dispute.customerName.toLowerCase().includes(query)) {
          return false;
        }
      }

      if (disputeStatus !== 'all') {
        if (disputeStatus === 'pending' && dispute.disputeStatus !== 'Pending') return false;
        if (disputeStatus === 'resolved' && dispute.disputeStatus !== 'Resolved') return false;
        if (disputeStatus === 'escalated' && dispute.disputeStatus !== 'Escalated') return false;
      }

      if (selectedPaymode !== 'all' && dispute.method !== selectedPaymode) {
        return false;
      }

      return true;
    }).sort((a, b) => b.daysSincePayment - a.daysSincePayment);
  }, [rawPayments, searchQuery, disputeStatus, selectedPaymode]);

  const summary = useMemo(() => {
    const totalDisputes = disputeData.length;
    const totalAmount = disputeData.reduce((sum, d) => sum + d.amount, 0);
    const pending = disputeData.filter(d => d.disputeStatus === 'Pending').length;
    const escalated = disputeData.filter(d => d.disputeStatus === 'Escalated').length;
    const resolved = disputeData.filter(d => d.disputeStatus === 'Resolved').length;

    return { totalDisputes, totalAmount, pending, escalated, resolved };
  }, [disputeData]);

  const paymodes = useMemo(() => {
    return Array.from(new Set(rawPayments.map(p => p.mode)));
  }, [rawPayments]);

  const handleExportPDF = () => {
    console.log('Exporting to PDF...');
  };

  const handleExportExcel = () => {
    const headers = ['Order ID', 'Transaction ID', 'Customer', 'Amount', 'Payment Method', 'Status', 'Dispute Status', 'Days Pending', 'Date', 'Reason'];
    const rows = disputeData.map(item => [
      item.orderId,
      item.transactionId,
      item.customerName,
      formatCurrency(item.amount),
      item.method,
      item.status,
      item.disputeStatus,
      item.daysSincePayment,
      formatDate(item.date),
      item.reason
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `dispute_payment_report_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getStatusIcon = (status: string) => {
    if (status === 'Resolved') return <CheckCircle className="h-4 w-4" />;
    if (status === 'Escalated') return <AlertCircle className="h-4 w-4" />;
    return <Clock className="h-4 w-4" />;
  };

  return (
    <Layout title="Dispute Payment Report">
      <div className="space-y-6">
        <div className="bg-white rounded-lg shadow-sm p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Payment Dispute Report</h2>
              <p className="text-sm text-gray-500 mt-1">Track and manage payment disputes and failed transactions</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleExportPDF}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors flex items-center gap-2"
              >
                <FileText className="h-4 w-4" />
                Export PDF
              </button>
              <button
                onClick={handleExportExcel}
                className="px-4 py-2 bg-[#4F6AF0] text-white rounded-lg text-sm font-medium hover:bg-[#4055CC] transition-colors flex items-center gap-2"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Export Excel
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-gradient-to-br from-red-50 to-red-100 rounded-lg p-4">
              <div className="text-sm font-medium text-red-600 mb-1">Total Disputes</div>
              <div className="text-2xl font-bold text-red-900">{summary.totalDisputes}</div>
            </div>
            <div className="bg-gradient-to-br from-amber-50 to-amber-100 rounded-lg p-4">
              <div className="text-sm font-medium text-amber-600 mb-1">Amount in Dispute</div>
              <div className="text-2xl font-bold text-amber-900">{formatCurrency(summary.totalAmount)}</div>
            </div>
            <div className="bg-gradient-to-br from-yellow-50 to-yellow-100 rounded-lg p-4">
              <div className="text-sm font-medium text-yellow-600 mb-1">Pending</div>
              <div className="text-2xl font-bold text-yellow-900">{summary.pending}</div>
            </div>
            <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-4">
              <div className="text-sm font-medium text-orange-600 mb-1 flex items-center gap-1">
                <AlertCircle className="h-4 w-4" />
                Escalated
              </div>
              <div className="text-2xl font-bold text-orange-900">{summary.escalated}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <input
              type="text"
              placeholder="Search by order ID, transaction ID, or customer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
            />

            <select
              value={disputeStatus}
              onChange={(e) => setDisputeStatus(e.target.value as DisputeStatus)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="escalated">Escalated</option>
              <option value="resolved">Resolved</option>
            </select>

            <select
              value={selectedPaymode}
              onChange={(e) => setSelectedPaymode(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
            >
              <option value="all">All Payment Methods</option>
              {paymodes.map(mode => (
                <option key={mode} value={mode}>
                  {mode.replace('_', ' ').toUpperCase()}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
              />
              <span className="text-gray-500">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm overflow-hidden min-h-[400px] relative">
          {loading && (
            <div className="absolute inset-0 bg-white/50 backdrop-blur-[1px] z-10 flex items-center justify-center">
              <Loader2 className="h-8 w-8 text-[#4F6AF0] animate-spin" />
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Order ID
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Transaction ID
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Customer
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Amount
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Payment Method
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Payment Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Dispute Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Days Pending
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Date
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Reason
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {disputeData.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-blue-600">{item.orderId}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-mono text-gray-900">{item.transactionId}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{item.customerName}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">{formatCurrency(item.amount)}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{item.method.replace('_', ' ').toUpperCase()}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <Badge paymentStatus={item.status} />
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        {getStatusIcon(item.disputeStatus)}
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium ${
                          item.disputeStatus === 'Resolved' ? 'bg-green-100 text-green-700' :
                          item.disputeStatus === 'Escalated' ? 'bg-red-100 text-red-700' :
                          'bg-amber-100 text-amber-700'
                        }`}>
                          {item.disputeStatus}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className={`text-sm font-medium ${item.daysSincePayment > 7 ? 'text-red-600' : 'text-gray-900'}`}>
                        {item.daysSincePayment} days
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{formatDate(item.date)}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm text-gray-900">{item.reason}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {disputeData.length === 0 && (
            <div className="text-center py-12">
              <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-3" />
              <p className="text-gray-500">No payment disputes found</p>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
