import { useState, useEffect, useMemo } from 'react';
import { Layout } from '../../components/Layout';
import { api } from '../../services/api';
import { FileSpreadsheet, FileText, TrendingUp, Search, Loader2 } from 'lucide-react';
import { formatCurrency } from '../../utils/format';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

type DateRange = 'daily' | 'weekly' | 'monthly' | 'yearly';

export function SalesByProduct() {
  const [reportData, setReportData] = useState<any[]>([]);
  const [categoriesList, setCategoriesList] = useState<any[]>([]);
  const [locationsList, setLocationsList] = useState<any[]>([]);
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
  const [selectedLocation, setSelectedLocation] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'revenue' | 'quantity'>('revenue');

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
    Promise.all([
      api.categories.list(),
      api.locations.list()
    ]).then(([cats, locs]) => {
      setCategoriesList(cats.data || cats);
      setLocationsList(locs);
    }).catch(console.error);
  }, []);

  useEffect(() => {
    setLoading(true);
    api.products.salesReport({ startDate, endDate, locationId: selectedLocation })
      .then(setReportData)
      .catch(err => console.error('Failed to fetch sales report:', err))
      .finally(() => setLoading(false));
  }, [startDate, endDate, selectedLocation]);

  const filteredData = useMemo(() => {
    let filtered = [...reportData];
    if (selectedCategory !== 'all') {
      filtered = filtered.filter(item => item.category === selectedCategory);
    }

    return filtered.sort((a, b) => {
      if (sortBy === 'revenue') return b.totalRevenue - a.totalRevenue;
      return b.totalQuantity - a.totalQuantity;
    });
  }, [reportData, selectedCategory, sortBy]);

  const totals = useMemo(() => {
    return filteredData.reduce((acc, item) => ({
      quantity: acc.quantity + item.totalQuantity,
      revenue: acc.revenue + item.totalRevenue,
      orders: acc.orders + item.orderCount
    }), { quantity: 0, revenue: 0, orders: 0 });
  }, [filteredData]);

  const topProducts = useMemo(() => {
    return filteredData.slice(0, 10).map(item => ({
      name: item.productName.length > 20 ? item.productName.substring(0, 20) + '...' : item.productName,
      revenue: item.totalRevenue,
      quantity: item.totalQuantity
    }));
  }, [filteredData]);

  const categoryOptions = useMemo(() => {
    return categoriesList.filter(c => c.status === 'ACTIVE' || !c.status);
  }, [categoriesList]);

  const handleExportPDF = () => {
    const doc = new jsPDF();
    const tableColumn = ['Rank', 'SKU', 'Product Name', 'Category', 'Qty Sold', 'Revenue', 'Orders'];
    const tableRows = filteredData.map((item, index) => [
      `#${index + 1}`,
      item.sku,
      item.productName,
      item.category,
      item.totalQuantity,
      formatCurrency(item.totalRevenue),
      item.orderCount
    ]);

    doc.setFontSize(18);
    doc.text('Sales by Product Report', 14, 22);
    doc.setFontSize(11);
    doc.setTextColor(100);

    const reportDate = new Date().toLocaleDateString();
    doc.text(`Generated on: ${reportDate}`, 14, 30);
    doc.text(`Date Range: ${startDate} to ${endDate}`, 14, 38);
    if (selectedLocation !== 'all') {
      const loc = locationsList.find(l => String(l.id) === selectedLocation);
      doc.text(`Location: ${loc?.name || selectedLocation}`, 14, 46);
    }

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: selectedLocation !== 'all' ? 54 : 46,
      theme: 'grid',
      headStyles: { fillColor: [79, 106, 240] },
      styles: { fontSize: 8 }
    });

    doc.save(`sales_by_product_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const handleExportExcel = () => {
    const headers = ['SKU', 'Product Name', 'Category', 'Brand', 'Quantity Sold', 'Total Revenue', 'Orders', 'Avg Order Value'];
    const rows = filteredData.map(item => [
      item.sku,
      item.productName,
      item.category,
      item.brand,
      item.totalQuantity,
      formatCurrency(item.totalRevenue),
      item.orderCount,
      formatCurrency(item.avgOrderValue)
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `sales_by_product_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <Layout title="Sales by Product">
      <div className="space-y-6">
        <div className="bg-white rounded-lg shadow-sm p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Daily Sales by Product by Location</h2>
              <p className="text-sm text-gray-500 mt-1">Product-wise sales performance across locations</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-6 gap-4 mb-6">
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
                {locationsList.map(location => (
                  <option key={location.id} value={String(location.id)}>
                    {location.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Category
              </label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
              >
                <option value="all">All Categories</option>
                {categoryOptions.map(cat => (
                  <option key={cat.id} value={cat.name}>{cat.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Sort By
              </label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'revenue' | 'quantity')}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
              >
                <option value="revenue">Revenue</option>
                <option value="quantity">Quantity</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-4">
              <div className="text-sm font-medium text-blue-600 mb-1">Total Units Sold</div>
              <div className="text-2xl font-bold text-blue-900">{totals.quantity.toLocaleString()}</div>
            </div>
            <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-4">
              <div className="text-sm font-medium text-green-600 mb-1">Total Revenue</div>
              <div className="text-2xl font-bold text-green-900">{formatCurrency(totals.revenue)}</div>
            </div>
            <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-4">
              <div className="text-sm font-medium text-purple-600 mb-1">Total Orders</div>
              <div className="text-2xl font-bold text-purple-900">{totals.orders.toLocaleString()}</div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm p-6">
          <h3 className="text-base font-semibold text-gray-900 mb-4">Top 10 Products by Revenue</h3>
          {loading ? (
            <div className="h-[400px] flex items-center justify-center text-gray-400">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
          ) : topProducts.length === 0 ? (
            <div className="h-[400px] flex flex-col items-center justify-center text-gray-400 gap-2">
              <Search className="h-8 w-8" />
              <p>No sales data found for the selected filters</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={400}>
              <BarChart data={topProducts} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis dataKey="name" type="category" width={150} />
                <Tooltip formatter={(value: any) => formatCurrency(value)} />
                <Legend />
                <Bar dataKey="revenue" fill="#4F6AF0" name="Revenue" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-white rounded-lg shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
            <h3 className="text-md font-semibold text-gray-900">Sales Data Table</h3>
            <div className="flex gap-2">
              <button
                onClick={handleExportPDF}
                className="px-3 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors flex items-center gap-1.5"
                title="Export current table to PDF"
              >
                <FileText className="h-4 w-4" />
                Export PDF
              </button>
              <button
                onClick={handleExportExcel}
                className="px-3 py-2 bg-[#4F6AF0] text-white rounded-lg text-sm font-medium hover:bg-[#4055CC] transition-colors flex items-center gap-1.5"
                title="Export current table to Excel/CSV"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Export Excel
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Rank
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    SKU
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Product Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Category
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Brand
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Quantity Sold
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Total Revenue
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Orders
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Avg Order Value
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-12 text-center text-gray-400">
                      <div className="flex flex-col items-center gap-2">
                        <Loader2 className="h-8 w-8 animate-spin" />
                        <p>Loading report data...</p>
                      </div>
                    </td>
                  </tr>
                ) : filteredData.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-12 text-center text-gray-400">
                      <div className="flex flex-col items-center gap-2">
                        <Search className="h-8 w-8" />
                        <p>No products found with sales records</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredData.map((item, index) => (
                    <tr key={item.productId} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-gray-900">#{index + 1}</span>
                          {index < 3 && <TrendingUp className="h-4 w-4 text-green-500" />}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-mono text-gray-900">{item.sku}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm font-medium text-gray-900">{item.productName}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{item.category}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{item.brand}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{item.totalQuantity}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-bold text-green-600">{formatCurrency(item.totalRevenue)}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{item.orderCount}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{formatCurrency(item.avgOrderValue)}</div>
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
