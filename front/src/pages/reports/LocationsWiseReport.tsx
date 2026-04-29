import { useState, useEffect, useMemo } from 'react';
import { Layout } from '../../components/Layout';
import { api } from '../../services/api';
import { FileSpreadsheet, FileText, Search, Loader2 } from 'lucide-react';
import { formatCurrency } from '../../utils/format';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

type DateRange = 'daily' | 'weekly' | 'monthly' | 'yearly';

export function LocationsWiseReport() {
  const [reportData, setReportData] = useState<any[]>([]);
  const [locationNames, setLocationNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState<DateRange>('daily');
  const [selectedLocation, setSelectedLocation] = useState<string>('all');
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
    api.locations.list()
      .then((res: any[]) => setLocationNames(res.map(l => l.name)))
      .catch(() => { });
  }, []);

  useEffect(() => {
    setLoading(true);
    api.locations.report({ startDate, endDate })
      .then(setReportData)
      .catch((err) => console.error('Failed to fetch report:', err))
      .finally(() => setLoading(false));
  }, [startDate, endDate]);

  const filteredData = useMemo(() => {
    if (selectedLocation === 'all') return reportData;
    return reportData.filter(item => item.locationName === selectedLocation);
  }, [reportData, selectedLocation]);

  const totals = useMemo(() => {
    return filteredData.reduce((acc, loc) => ({
      orders: acc.orders + loc.totalOrders,
      revenue: acc.revenue + loc.totalRevenue,
      completed: acc.completed + loc.completedOrders
    }), { orders: 0, revenue: 0, completed: 0 });
  }, [filteredData]);

  const handleExportPDF = () => {
    const doc = new jsPDF();
    const tableColumn = ['Location', 'Total Orders', 'Completed', 'Total Revenue', 'Avg Order Value', 'Fulfillment Rate'];
    const tableRows = filteredData.map(item => [
      item.locationName,
      item.totalOrders,
      item.completedOrders,
      formatCurrency(item.totalRevenue),
      formatCurrency(item.avgOrderValue),
      `${(item.fulfillmentRate || 0).toFixed(1)}%`
    ]);

    doc.setFontSize(18);
    doc.text('Location Performance Report', 14, 22);
    doc.setFontSize(11);
    doc.setTextColor(100);

    const reportDate = new Date().toLocaleDateString();
    doc.text(`Generated on: ${reportDate}`, 14, 30);
    doc.text(`Date Range: ${startDate} to ${endDate}`, 14, 38);
    if (selectedLocation !== 'all') {
      doc.text(`Location: ${selectedLocation}`, 14, 46);
    }

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: selectedLocation !== 'all' ? 54 : 46,
      theme: 'grid',
      headStyles: { fillColor: [79, 106, 240] },
      styles: { fontSize: 9 }
    });

    const finalY = (doc as any).lastAutoTable.finalY + 10;
    doc.setFontSize(12);
    doc.setTextColor(0);
    doc.text(`Total Revenue: ${formatCurrency(totals.revenue)}`, 14, finalY);
    doc.text(`Total Orders: ${totals.orders}`, 14, finalY + 7);

    doc.save(`locations_report_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const handleExportExcel = () => {
    const headers = ['Location', 'Total Orders', 'Completed Orders', 'Total Revenue', 'Avg Order Value', 'Fulfillment Rate'];
    const rows = reportData.map(item => [
      item.locationName,
      item.totalOrders,
      item.completedOrders,
      formatCurrency(item.totalRevenue),
      formatCurrency(item.avgOrderValue),
      `${item.fulfillmentRate.toFixed(1)}%`
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `locations_report_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <Layout title="Locations Wise Report">
      <div className="space-y-6">
        <div className="bg-white rounded-lg shadow-sm p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Location Performance Report</h2>
              <p className="text-sm text-gray-500 mt-1">Analyze sales and performance across all locations</p>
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
                Location
              </label>
              <select
                value={selectedLocation}
                onChange={(e) => setSelectedLocation(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
              >
                <option value="all">All Locations</option>
                {locationNames.map(name => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-4">
              <div className="text-sm font-medium text-blue-600 mb-1">Total Orders</div>
              <div className="text-2xl font-bold text-blue-900">{totals.orders}</div>
            </div>
            <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-4">
              <div className="text-sm font-medium text-green-600 mb-1">Total Revenue</div>
              <div className="text-2xl font-bold text-green-900">{formatCurrency(totals.revenue)}</div>
            </div>
            <div className="bg-gradient-to-br from-amber-50 to-amber-100 rounded-lg p-4">
              <div className="text-sm font-medium text-amber-600 mb-1">Avg Fulfillment Rate</div>
              <div className="text-2xl font-bold text-amber-900">
                {totals.orders > 0 ? ((totals.completed / totals.orders) * 100).toFixed(1) : 0}%
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Location
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Total Orders
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Completed
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Total Revenue
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Avg Order Value
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Fulfillment Rate
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center">
                      <div className="flex flex-col items-center gap-2 text-gray-400">
                        <Loader2 className="h-8 w-8 animate-spin" />
                        <p className="text-sm font-medium">Generating report...</p>
                      </div>
                    </td>
                  </tr>
                ) : filteredData.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center">
                      <div className="flex flex-col items-center gap-2 text-gray-400">
                        <Search className="h-8 w-8" />
                        <p className="text-sm font-medium">No records found</p>
                        <p className="text-xs">Try adjusting your date range</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredData.map((item) => (
                    <tr key={item.locationId} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{item.locationName}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{item.totalOrders}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{item.completedOrders}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{formatCurrency(item.totalRevenue)}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{formatCurrency(item.avgOrderValue)}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="text-sm text-gray-900">{typeof item.fulfillmentRate === 'number' ? item.fulfillmentRate.toFixed(1) : '0.0'}%</div>
                          <div className="ml-3 w-24 bg-gray-200 rounded-full h-2">
                            <div
                              className="bg-green-500 h-2 rounded-full transition-all"
                              style={{ width: `${Math.min(item.fulfillmentRate || 0, 100)}%` }}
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
