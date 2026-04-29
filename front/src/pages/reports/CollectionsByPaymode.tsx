import { useState, useEffect, useMemo } from 'react';
import { Layout } from '../../components/Layout';
import { api } from '../../services/api';
import { FileSpreadsheet, FileText, CreditCard, Wallet, Smartphone, Loader2, Search } from 'lucide-react';
import { formatCurrency } from '../../utils/format';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

type DateRange = 'daily' | 'weekly' | 'monthly' | 'yearly';

export function CollectionsByPaymode() {
  const [reportData, setReportData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState<DateRange>('daily');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setHours(23, 59, 59, 999);
    return d.toISOString().split('T')[0];
  });
  const [selectedPaymode, setSelectedPaymode] = useState<string>('all');

  useEffect(() => {
    const now = new Date();
    let start = new Date();
    const end = new Date();

    switch (dateRange) {
      case 'daily':
        start = new Date(now.setHours(0, 0, 0, 0));
        break;
      case 'weekly':
        start = new Date(now.setDate(now.getDate() - 7));
        break;
      case 'monthly':
        start = new Date(now.setMonth(now.getMonth() - 1));
        break;
      case 'yearly':
        start = new Date(now.setFullYear(now.getFullYear() - 1));
        break;
    }

    setStartDate(start.toISOString().split('T')[0]);
    setEndDate(end.toISOString().split('T')[0]);
  }, [dateRange]);

  useEffect(() => {
    setLoading(true);
    api.payments.report({ startDate, endDate })
      .then(setReportData)
      .catch(err => console.error('Failed to fetch payment report:', err))
      .finally(() => setLoading(false));
  }, [startDate, endDate]);

  const filteredData = useMemo(() => {
    let filtered = [...reportData];
    if (selectedPaymode !== 'all') {
      filtered = filtered.filter(item => item.method === selectedPaymode);
    }
    return filtered.sort((a, b) => b.totalAmount - a.totalAmount);
  }, [reportData, selectedPaymode]);

  const totals = useMemo(() => {
    return filteredData.reduce((acc: any, item: any) => ({
      amount: acc.amount + item.totalAmount,
      transactions: acc.transactions + item.count,
      successful: acc.successful + item.successfulAmount,
      failed: acc.failed + item.failedAmount
    }), { amount: 0, transactions: 0, successful: 0, failed: 0 });
  }, [filteredData]);

  const chartData = useMemo(() => {
    return filteredData.map((item: any) => ({
      name: item.method.replace('_', ' ').toUpperCase(),
      amount: item.totalAmount,
      transactions: item.count
    }));
  }, [filteredData]);

  const pieChartData = useMemo(() => {
    return filteredData.map((item: any) => ({
      name: item.method.replace('_', ' ').toUpperCase(),
      value: item.totalAmount
    }));
  }, [filteredData]);

  const COLORS = ['#4F6AF0', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'];

  const paymodes = useMemo(() => {
    return Array.from(new Set(reportData.map(p => p.method)));
  }, [reportData]);

  const handleExportPDF = () => {
    const doc = new jsPDF();
    const tableColumn = ['Payment Method', 'Transactions', 'Successful', 'Failed', 'Total Amount', 'Success Rate'];
    const tableRows = filteredData.map((item: any) => [
      item.method.replace('_', ' ').toUpperCase(),
      item.count,
      formatCurrency(item.successfulAmount),
      formatCurrency(item.failedAmount),
      formatCurrency(item.totalAmount),
      `${((item.successCount / item.count) * 100).toFixed(1)}%`
    ]);

    doc.setFontSize(18);
    doc.text('Collections by Payment Mode Report', 14, 22);
    doc.setFontSize(11);
    doc.setTextColor(100);

    const reportDate = new Date().toLocaleDateString();
    doc.text(`Generated on: ${reportDate}`, 14, 30);
    doc.text(`Date Range: ${startDate} to ${endDate}`, 14, 38);

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 46,
      theme: 'grid',
      headStyles: { fillColor: [79, 106, 240] },
      styles: { fontSize: 8 }
    });

    doc.save(`collections_by_paymode_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const handleExportExcel = () => {
    const headers = ['Payment Method', 'Total Transactions', 'Successful', 'Failed', 'Total Amount', 'Success Rate'];
    const rows = filteredData.map((item: any) => [
      item.method,
      item.count,
      item.successCount,
      item.failedCount,
      formatCurrency(item.totalAmount),
      `${((item.successCount / item.count) * 100).toFixed(1)}%`
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `collections_by_paymode_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getPaymentIcon = (method: string) => {
    const m = method.toLowerCase();
    if (m.includes('card')) return <CreditCard className="h-5 w-5" />;
    if (m.includes('upi') || m.includes('paynow')) return <Smartphone className="h-5 w-5" />;
    return <Wallet className="h-5 w-5" />;
  };

  return (
    <Layout title="Collections by Payment Mode">
      <div className="space-y-6">
        <div className="bg-white rounded-lg shadow-sm p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Daily Collections by Payment Mode</h2>
              <p className="text-sm text-gray-500 mt-1">Analyze payment collections across different payment methods</p>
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
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Date Range
              </label>
              <select
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value as DateRange)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Payment Method
              </label>
              <select
                value={selectedPaymode}
                onChange={(e) => setSelectedPaymode(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
              >
                <option value="all">All Methods</option>
                {paymodes.map(mode => (
                  <option key={mode} value={mode}>
                    {mode.replace('_', ' ').toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-4">
              <div className="text-sm font-medium text-blue-600 mb-1">Total Transactions</div>
              <div className="text-2xl font-bold text-blue-900">{totals.transactions}</div>
            </div>
            <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-4">
              <div className="text-sm font-medium text-green-600 mb-1">Total Collections</div>
              <div className="text-2xl font-bold text-green-900">{formatCurrency(totals.amount)}</div>
            </div>
            <div className="bg-gradient-to-br from-emerald-50 to-emerald-100 rounded-lg p-4">
              <div className="text-sm font-medium text-emerald-600 mb-1">Successful</div>
              <div className="text-2xl font-bold text-emerald-900">{formatCurrency(totals.successful)}</div>
            </div>
            <div className="bg-gradient-to-br from-red-50 to-red-100 rounded-lg p-4">
              <div className="text-sm font-medium text-red-600 mb-1">Failed</div>
              <div className="text-2xl font-bold text-red-900">{formatCurrency(totals.failed)}</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg shadow-sm p-6">
            <h3 className="text-base font-semibold text-gray-900 mb-4">Collections by Payment Method</h3>
            {loading ? (
              <div className="h-[300px] flex items-center justify-center text-gray-400">
                <Loader2 className="h-8 w-8 animate-spin" />
              </div>
            ) : chartData.length === 0 ? (
              <div className="h-[300px] flex flex-col items-center justify-center text-gray-400 gap-2">
                <Search className="h-8 w-8" />
                <p>No collection data found</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip formatter={(value: any) => formatCurrency(value)} />
                  <Legend />
                  <Bar dataKey="amount" fill="#4F6AF0" name="Amount" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="bg-white rounded-lg shadow-sm p-6">
            <h3 className="text-base font-semibold text-gray-900 mb-4">Distribution by Payment Method</h3>
            {loading ? (
              <div className="h-[300px] flex items-center justify-center text-gray-400">
                <Loader2 className="h-8 w-8 animate-spin" />
              </div>
            ) : pieChartData.length === 0 ? (
              <div className="h-[300px] flex flex-col items-center justify-center text-gray-400 gap-2">
                <Search className="h-8 w-8" />
                <p>No data to distribute</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={pieChartData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={(entry) => `${entry.name}: ${((entry.value / totals.amount) * 100).toFixed(0)}%`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {pieChartData.map((_entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: any) => formatCurrency(value)} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Payment Method
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Total Transactions
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Successful
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Failed
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Total Amount
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Success Rate
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-gray-400">
                      <div className="flex flex-col items-center gap-2">
                        <Loader2 className="h-8 w-8 animate-spin" />
                        <p>Loading report data...</p>
                      </div>
                    </td>
                  </tr>
                ) : filteredData.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-gray-400">
                      <div className="flex flex-col items-center gap-2">
                        <Search className="h-8 w-8" />
                        <p>No payments found for the selected range</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredData.map((item: any) => (
                    <tr key={item.method} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="text-gray-600">
                            {getPaymentIcon(item.method)}
                          </div>
                          <div className="text-sm font-medium text-gray-900">
                            {item.method.replace('_', ' ').toUpperCase()}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{item.count}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-green-600 font-medium">{item.successCount}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-red-600 font-medium">{item.failedCount}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{formatCurrency(item.totalAmount)}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="text-sm text-gray-900">
                            {((item.successCount / item.count) * 100).toFixed(1)}%
                          </div>
                          <div className="w-24 bg-gray-200 rounded-full h-2">
                            <div
                              className="bg-green-500 h-2 rounded-full transition-all"
                              style={{ width: `${(item.successCount / item.count) * 100}%` }}
                            />
                          </div>
                        </div>
                      </td>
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
