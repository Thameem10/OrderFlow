import { useState, useEffect, useMemo } from 'react';
import { Layout } from '../../components/Layout';
import { Badge } from '../../components/Badge';
import { api } from '../../services/api';
import { FileSpreadsheet, FileText, AlertTriangle, Search, Loader2 } from 'lucide-react';
import { formatCurrency } from '../../utils/format';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

type StockLevel = 'all' | 'low' | 'out-of-stock' | 'adequate';

export function StockReport() {
  const [reportData, setReportData] = useState<any[]>([]);
  const [categoriesList, setCategoriesList] = useState<any[]>([]);
  const [brandsList, setBrandsList] = useState<any[]>([]);
  const [locationsList, setLocationsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLocation, setSelectedLocation] = useState<string>('all');
  const [stockLevel, setStockLevel] = useState<StockLevel>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.products.report(),
      api.categories.list(),
      api.brands.list(),
      api.locations.list()
    ]).then(([productsRes, categoriesRes, brandsRes, locationsRes]) => {
      setReportData(productsRes);
      setCategoriesList(categoriesRes.data);
      setBrandsList(brandsRes.data);
      setLocationsList(locationsRes);
    }).catch(err => {
      console.error('Failed to fetch stock report data:', err);
    }).finally(() => {
      setLoading(false);
    });
  }, []);

  const filteredData = useMemo(() => {
    const enrichedProducts = reportData.map(product => {
      const category = categoriesList.find(c => c.id === product.categoryId);
      const brand = brandsList.find(b => b.id === product.brandId);
      const price = product.promoPrice || product.basePrice;

      const totalStock = selectedLocation === 'all'
        ? Object.values(product.stock || {}).reduce((sum: number, qty: any) => sum + Number(qty), 0)
        : product.stock?.[selectedLocation] || 0;

      const stockValue = price * totalStock;
      let stockStatus: 'Out of Stock' | 'Low Stock' | 'Adequate' = 'Adequate';

      if (totalStock === 0) {
        stockStatus = 'Out of Stock';
      } else if (totalStock < 20) {
        stockStatus = 'Low Stock';
      }

      return {
        id: product.id,
        name: product.name,
        sku: product.sku,
        category: category?.name || 'Unknown',
        categoryId: product.categoryId,
        brand: brand?.name || 'Unknown',
        price,
        stock: totalStock,
        stockValue,
        stockStatus
      };
    });

    return enrichedProducts.filter(product => {
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        if (!product.name.toLowerCase().includes(query) &&
          !product.sku.toLowerCase().includes(query)) {
          return false;
        }
      }

      if (selectedCategory !== 'all' && product.categoryId !== Number(selectedCategory)) {
        return false;
      }

      if (stockLevel !== 'all') {
        if (stockLevel === 'low' && product.stockStatus !== 'Low Stock') return false;
        if (stockLevel === 'out-of-stock' && product.stockStatus !== 'Out of Stock') return false;
        if (stockLevel === 'adequate' && product.stockStatus !== 'Adequate') return false;
      }

      return true;
    });
  }, [reportData, categoriesList, brandsList, searchQuery, selectedLocation, stockLevel, selectedCategory]);

  const stockSummary = useMemo(() => {
    const totalProducts = filteredData.length;
    const totalStockValue = filteredData.reduce((sum, p) => sum + p.stockValue, 0);
    const lowStock = filteredData.filter(p => p.stockStatus === 'Low Stock').length;
    const outOfStock = filteredData.filter(p => p.stockStatus === 'Out of Stock').length;
    const totalUnits = filteredData.reduce((sum, p) => sum + p.stock, 0);

    return { totalProducts, totalStockValue, lowStock, outOfStock, totalUnits };
  }, [filteredData]);

  const categoryOptions = useMemo(() => {
    return categoriesList.filter(c => c.status === 'ACTIVE');
  }, [categoriesList]);

  const handleExportPDF = () => {
    const doc = new jsPDF();
    const tableColumn = ['SKU', 'Product Name', 'Category', 'Price', 'Stock', 'Stock Value', 'Status'];
    const tableRows = filteredData.map(item => [
      item.sku,
      item.name,
      item.category,
      formatCurrency(item.price),
      item.stock,
      formatCurrency(item.stockValue),
      item.stockStatus
    ]);

    doc.setFontSize(18);
    doc.text('Inventory Stock Report', 14, 22);
    doc.setFontSize(11);
    doc.setTextColor(100);

    const reportDate = new Date().toLocaleDateString();
    doc.text(`Generated on: ${reportDate}`, 14, 30);
    doc.text(`Total Products: ${stockSummary.totalProducts}`, 14, 38);
    doc.text(`Total Stock Value: ${formatCurrency(stockSummary.totalStockValue)}`, 14, 46);

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 54,
      theme: 'grid',
      headStyles: { fillColor: [79, 106, 240] },
      styles: { fontSize: 8 }
    });

    doc.save(`stock_report_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const handleExportExcel = () => {
    const headers = ['SKU', 'Product Name', 'Category', 'Brand', 'Price', 'Stock', 'Stock Value', 'Status'];
    const rows = filteredData.map(item => [
      item.sku,
      item.name,
      item.category,
      item.brand,
      formatCurrency(item.price),
      item.stock,
      formatCurrency(item.stockValue),
      item.stockStatus
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `stock_report_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getStockBadgeColor = (status: string): 'green' | 'red' | 'yellow' => {
    if (status === 'Out of Stock') return 'red';
    if (status === 'Low Stock') return 'yellow';
    return 'green';
  };

  return (
    <Layout title="Stock Report">
      <div className="space-y-6">
        <div className="bg-white rounded-lg shadow-sm p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Inventory Stock Report</h2>
              <p className="text-sm text-gray-500 mt-1">Monitor stock levels and inventory value across all products</p>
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

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-6">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-4">
              <div className="text-sm font-medium text-blue-600 mb-1">Total Products</div>
              <div className="text-2xl font-bold text-blue-900">{stockSummary.totalProducts}</div>
            </div>
            <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-4">
              <div className="text-sm font-medium text-green-600 mb-1">Total Stock Value</div>
              <div className="text-2xl font-bold text-green-900">{formatCurrency(stockSummary.totalStockValue)}</div>
            </div>
            <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-4">
              <div className="text-sm font-medium text-purple-600 mb-1">Total Units</div>
              <div className="text-2xl font-bold text-purple-900">{stockSummary.totalUnits.toLocaleString()}</div>
            </div>
            <div className="bg-gradient-to-br from-amber-50 to-amber-100 rounded-lg p-4">
              <div className="text-sm font-medium text-amber-600 mb-1 flex items-center gap-1">
                <AlertTriangle className="h-4 w-4" />
                Low Stock
              </div>
              <div className="text-2xl font-bold text-amber-900">{stockSummary.lowStock}</div>
            </div>
            <div className="bg-gradient-to-br from-red-50 to-red-100 rounded-lg p-4">
              <div className="text-sm font-medium text-red-600 mb-1">Out of Stock</div>
              <div className="text-2xl font-bold text-red-900">{stockSummary.outOfStock}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <input
              type="text"
              placeholder="Search by product name or SKU..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
            />

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
            >
              <option value="all">All Categories</option>
              {categoryOptions.map(cat => (
                <option key={cat.id} value={cat.id}>{cat.name}</option>
              ))}
            </select>

            <select
              value={stockLevel}
              onChange={(e) => setStockLevel(e.target.value as StockLevel)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
            >
              <option value="all">All Stock Levels</option>
              <option value="adequate">Adequate Stock</option>
              <option value="low">Low Stock</option>
              <option value="out-of-stock">Out of Stock</option>
            </select>

            <select
              value={selectedLocation}
              onChange={(e) => setSelectedLocation(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]"
            >
              <option value="all">All Locations</option>
              {locationsList.map(location => (
                <option key={location.id} value={location.name}>
                  {location.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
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
                    Price
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Stock
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Stock Value
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center">
                      <div className="flex flex-col items-center gap-2 text-gray-400">
                        <Loader2 className="h-8 w-8 animate-spin" />
                        <p className="text-sm font-medium">Generating report...</p>
                      </div>
                    </td>
                  </tr>
                ) : filteredData.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center">
                      <div className="flex flex-col items-center gap-2 text-gray-400">
                        <Search className="h-8 w-8" />
                        <p className="text-sm font-medium">No products found</p>
                        <p className="text-xs">Try adjusting your filters</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredData.map((item) => (
                    <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-mono text-gray-900">{item.sku}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm font-medium text-gray-900">{item.name}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{item.category}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{item.brand}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{formatCurrency(item.price)}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{item.stock}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{formatCurrency(item.stockValue)}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <Badge color={getStockBadgeColor(item.stockStatus)}>
                          {item.stockStatus}
                        </Badge>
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
