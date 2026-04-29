import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Layout } from '../components/Layout';
import { Modal } from '../components/Modal';
import { Badge } from '../components/Badge';
import { Drawer } from '../components/Drawer';
import { InvoiceModal } from '../components/InvoiceModal';
import { api } from '../services/api';
import { useSettings } from '../context/SettingsContext';
import { filterVisibleStateHistory } from '../utils/orderState';
import { Order, OrderState, PaymentMode, LocationName } from '../types';
import { formatCurrency, formatDateTime } from '../utils/format';
import {
  MoreVertical, Check, ChevronUp, ChevronDown, ChevronsUpDown,
  ChevronLeft, ChevronRight, Download, FileText, Search,
  SlidersHorizontal, MapPin, CreditCard, Package, User, Phone, X,
  ArrowRight, Truck, RefreshCw
} from 'lucide-react';
import { useToast } from '../context/ToastContext';

type SortField = 'id' | 'customerName' | 'location' | 'grandTotal' | 'createdAt';
type SortDirection = 'asc' | 'desc';

const paymentModeLabel: Record<string, string> = {
  PAYNOW: 'PayNow',
  CARD: 'Card',
  CASH: 'Cash',
};

const stateTransitions: Record<OrderState, OrderState | null> = {
  CREATED: 'CONFIRMED',
  PAYMENT_CONFIRMED: 'CONFIRMED',
  CONFIRMED: 'ACCEPTED',
  ACCEPTED: 'PREPARING',
  PACKER_ASSIGNED: 'PACKING_IN_PROGRESS',
  PACKING_IN_PROGRESS: 'PACKED',
  PACKED: 'READY',
  PREPARING: 'READY',
  READY: 'DELIVERY_REQUESTED',
  DELIVERY_REQUESTED: 'OUT_FOR_DELIVERY',
  OUT_FOR_DELIVERY: 'DELIVERED',
  DELIVERED: 'COMPLETED',
  COMPLETED: 'SETTLED',
  SETTLED: null,
  DECLINED: null,
  CANCELLED: null,
  REFUNDED: null,
  DELIVERY_FAILED: null,
};

const stateTransitionLabel: Partial<Record<OrderState, string>> = {
  CREATED: 'Confirm Payment',
  PAYMENT_CONFIRMED: 'Accept Order',
  CONFIRMED: 'Accept Order',
  ACCEPTED: 'Start Preparing',
  PREPARING: 'Ready to Dispatch',
  PACKER_ASSIGNED: 'Start Packing',
  PACKING_IN_PROGRESS: 'Mark Packed',
  PACKED: 'Mark Ready',
  READY: 'Request Delivery',
  DELIVERY_REQUESTED: 'Out for Delivery',
  OUT_FOR_DELIVERY: 'Mark Delivered',
  DELIVERED: 'Complete Order',
  COMPLETED: 'Mark Settled',
};

const skipTransitions: Partial<Record<OrderState, OrderState>> = {
  READY: 'OUT_FOR_DELIVERY',
  DELIVERY_REQUESTED: 'DELIVERED',
  OUT_FOR_DELIVERY: 'COMPLETED',
};

const displayStateLabel: Record<OrderState, string> = {
  CREATED: 'Order Created',
  PAYMENT_CONFIRMED: 'Payment Confirmed',
  CONFIRMED: 'Payment Confirmed',
  ACCEPTED: 'Order Accepted',
  PACKER_ASSIGNED: 'Packer Assigned',
  PACKING_IN_PROGRESS: 'Packing',
  PREPARING: 'Preparing',
  PACKED: 'Order Packed',
  READY: 'Ready for Dispatch',
  DELIVERY_REQUESTED: 'Delivery Requested',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  COMPLETED: 'Order Completed',
  SETTLED: 'Settled',
  DECLINED: 'Declined',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Refunded',
  DELIVERY_FAILED: 'Delivery Failed',
};

function mapOrderFromApi(o: Record<string, unknown>): Order {
  const location = (o.location as { name?: string })?.name ?? '';
  const items = ((o.items as Array<Record<string, unknown>>) ?? []).map((i) => ({
    productId: String((i.productId ?? i.product) ?? ''),
    productName: String(i.productName ?? ''),
    quantity: Number(i.quantity),
    unitPrice: Number(i.unitPrice),
    subtotal: Number(i.subtotal),
  }));
  const stateHistory = ((o.stateHistory as Array<{ state: string; timestamp: string; actor?: string }>) ?? []).map((h) => ({
    state: h.state as OrderState,
    timestamp: typeof h.timestamp === 'string' ? h.timestamp : new Date(h.timestamp).toISOString(),
    actor: h.actor,
  }));
  return {
    id: String(o.id),
    customerId: String(o.customerId),
    customerName: String(o.customerName),
    whatsappNo: String(o.whatsappNo),
    location: location as LocationName,
    items,
    totalWeight: Number(o.totalWeight),
    subtotal: Number(o.subtotal),
    deliveryFee: Number(o.deliveryFee),
    grandTotal: Number(o.grandTotal),
    paymentMode: (o.paymentMode as PaymentMode) ?? 'PAYNOW',
    state: (o.state as OrderState) ?? 'CREATED',
    createdAt: typeof o.createdAt === 'string' ? o.createdAt : new Date(o.createdAt as string).toISOString(),
    updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : new Date(o.updatedAt as string).toISOString(),
    stateHistory,
    deliveryAddress: String(o.deliveryAddress ?? ''),
  };
}

export function OrderManagement() {
  const { hasPermission } = useAuth();
  const { enableOrderStatusChange } = useSettings();
  const [ordersList, setOrdersList] = useState<Order[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [providers] = useState<any[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [stateFilter, setStateFilter] = useState<OrderState | 'all'>('all');
  const [locationFilter, setLocationFilter] = useState<number | 'all'>('all');
  const [providerFilter, setProviderFilter] = useState<string | 'all'>('all');
  const [paymentFilter, setPaymentFilter] = useState<PaymentMode | 'all'>('all');
  const [cancelOrderTarget, setCancelOrderTarget] = useState<Order | null>(null);
  const [skipOrderTarget, setSkipOrderTarget] = useState<Order | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('createdAt');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const { success: toastSuccess, error: toastError } = useToast();
  const [currentPage, setCurrentPage] = useState(1);
  const [isUpdating, setIsUpdating] = useState(false);
  const [totalItems, setTotalItems] = useState(0);
  const itemsPerPage = 15;

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchTerm);
      setCurrentPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Initial load
  useEffect(() => {
    api.locations.list()
      .then(setLocations)
      .catch(() => { })
      .finally(() => setIsInitialLoading(false));
  }, []);

  // Fetch orders when filters change
  useEffect(() => {
    setIsRefreshing(true);
    api.orders.list({
      page: currentPage,
      limit: itemsPerPage,
      search: searchQuery,
      state: stateFilter === 'all' ? undefined : stateFilter,
      paymentMode: paymentFilter === 'all' ? undefined : paymentFilter,
      locationId: locationFilter === 'all' ? undefined : locationFilter,
      sortBy: sortField,
      sortDir: sortDirection
    })
      .then((res: any) => {
        setOrdersList(res.data.map(mapOrderFromApi));
        setTotalItems(res.total);
      })
      .catch((err) => {
        console.error('Failed to fetch orders:', err);
        setOrdersList([]);
        setTotalItems(0);
      })
      .finally(() => setIsRefreshing(false));
  }, [currentPage, searchQuery, stateFilter, paymentFilter, locationFilter, sortField, sortDirection]);

  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const paginatedOrders = ordersList; // Already paginated from server

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ChevronsUpDown className="h-3.5 w-3.5 text-gray-300" />;
    return sortDirection === 'asc'
      ? <ChevronUp className="h-3.5 w-3.5 text-blue-500" />
      : <ChevronDown className="h-3.5 w-3.5 text-blue-500" />;
  };

  const handleAdvanceState = async (order: Order) => {
    const next = stateTransitions[order.state];
    if (!next) return;
    setIsUpdating(true);
    try {
      await api.orders.update(Number(order.id), { state: next, actor: 'Admin' });
      // Refresh the orders list
      setIsRefreshing(true);
      const res: any = await api.orders.list({
        page: currentPage,
        limit: itemsPerPage,
        search: searchQuery,
        state: stateFilter === 'all' ? undefined : stateFilter,
        paymentMode: paymentFilter === 'all' ? undefined : paymentFilter,
        sortBy: sortField,
        sortDir: sortDirection
      });
      setOrdersList(res.data.map(mapOrderFromApi));
      setTotalItems(res.total);

      const updated = res.data.find((o: any) => String(o.id) === order.id);
      if (updated) setSelectedOrder(mapOrderFromApi(updated));
      toastSuccess(`Order moved to ${displayStateLabel[next as OrderState] || next}`);
    } catch (e: any) {
      toastError(e.response?.data?.error || 'Failed to update order');
    } finally {
      setIsUpdating(false);
      setIsRefreshing(false);
    }
  };

  const handleSkipState = async (order: Order) => {
    const next = skipTransitions[order.state];
    if (!next) return;
    setSkipOrderTarget(order);
  };

  const confirmSkipState = async (order: Order) => {
    const next = skipTransitions[order.state];
    if (!next) return;
    setIsUpdating(true);
    try {
      await api.orders.update(Number(order.id), { state: next, actor: 'Admin (Skip)', notify: false });
      // Refresh the orders list
      setIsRefreshing(true);
      const res: any = await api.orders.list({
        page: currentPage,
        limit: itemsPerPage,
        search: searchQuery,
        state: stateFilter === 'all' ? undefined : stateFilter,
        paymentMode: paymentFilter === 'all' ? undefined : paymentFilter,
        sortBy: sortField,
        sortDir: sortDirection
      });
      setOrdersList(res.data.map(mapOrderFromApi));
      setTotalItems(res.total);

      const updated = res.data.find((o: any) => String(o.id) === order.id);
      if (updated) setSelectedOrder(mapOrderFromApi(updated));
      setSkipOrderTarget(null);
      toastSuccess('Order state skipped successfully');
    } catch (e: any) {
      toastError(e.response?.data?.error || 'Failed to skip state');
    } finally {
      setIsUpdating(false);
      setIsRefreshing(false);
    }
  };

  const handleCancelOrder = async (order: Order) => {
    setIsUpdating(true);
    try {
      await api.orders.update(Number(order.id), { state: 'CANCELLED', actor: 'Admin' });
      // Refresh list
      setIsRefreshing(true);
      const res: any = await api.orders.list({ page: currentPage, limit: itemsPerPage, search: searchQuery, state: stateFilter === 'all' ? undefined : stateFilter });
      setOrdersList(res.data.map(mapOrderFromApi));
      const updated = res.data.find((o: any) => String(o.id) === order.id);
      if (updated) setSelectedOrder(mapOrderFromApi(updated));
      setCancelOrderTarget(null);
      toastSuccess('Order cancelled');
    } catch (e: any) {
      toastError('Failed to cancel order');
    } finally {
      setIsUpdating(false);
      setIsRefreshing(false);
    }
  };

  const handleExport = () => {
    const headers = [
      'Order ID', 'Customer Name', 'WhatsApp', 'Location', 'Items',
      'Weight (kg)', 'Subtotal', 'Delivery Fee', 'Grand Total',
      'Payment Mode', 'State', 'Packer', 'Created At', 'Delivery Address'
    ];

    const rows = ordersList.map(order => [
      order.id, order.customerName, order.whatsappNo, order.location,
      order.items.length, order.totalWeight, order.subtotal, order.deliveryFee,
      order.grandTotal, order.paymentMode, order.state,
      'N/A', formatDateTime(order.createdAt), order.deliveryAddress
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `orders_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const hasActiveFilters = stateFilter !== 'all' || locationFilter !== 'all' || providerFilter !== 'all' || paymentFilter !== 'all' || searchQuery !== '';

  const clearFilters = () => {
    setStateFilter('all');
    setLocationFilter('all');
    setProviderFilter('all');
    setPaymentFilter('all');
    setSearchTerm('');
    setSearchQuery('');
    setCurrentPage(1);
  };

  const startIndex = (currentPage - 1) * itemsPerPage + 1;
  const endIndex = Math.min(currentPage * itemsPerPage, totalItems);

  const canAdvance = selectedOrder && stateTransitions[selectedOrder.state] !== null && !['CANCELLED', 'DECLINED', 'REFUNDED'].includes(selectedOrder.state);
  const canCancel = selectedOrder && !['CANCELLED', 'DECLINED', 'REFUNDED', 'SETTLED', 'DELIVERY_FAILED'].includes(selectedOrder.state);
  const nextStateLabel = selectedOrder ? stateTransitionLabel[selectedOrder.state] : null;

  if (isInitialLoading) {
    return (
      <Layout title="Order Management">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Order Management">
      <div className="space-y-4">

        {/* Filters Bar */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
          <div className="flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
            </div>

            <div className="relative">
              <select
                className="appearance-none pl-8 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all cursor-pointer"
                value={stateFilter}
                onChange={(e) => { setStateFilter(e.target.value as any); setCurrentPage(1); }}
              >
                <option value="all">All States</option>
                <option value="CREATED">Created</option>
                <option value="CONFIRMED">Confirmed</option>
                <option value="ACCEPTED">Accepted</option>
                <option value="PREPARING">Preparing</option>
                <option value="PACKED">Packed</option>
                <option value="READY">Ready</option>
                <option value="DELIVERY_REQUESTED">Delivery Requested</option>
                <option value="OUT_FOR_DELIVERY">Out for Delivery</option>
                <option value="DELIVERED">Delivered</option>
                <option value="COMPLETED">Completed</option>
                <option value="SETTLED">Settled</option>
                <option value="DECLINED">Declined</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="DELIVERY_FAILED">Delivery Failed</option>
              </select>
              <Package className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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

            <div className="relative">
              <select
                className="appearance-none pl-8 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all cursor-pointer"
                value={providerFilter}
                onChange={(e) => { setProviderFilter(e.target.value); setCurrentPage(1); }}
              >
                <option value="all">All Providers</option>
                {providers.map(p => (
                  <option key={p.id} value={p.name}>{p.displayName}</option>
                ))}
              </select>
              <Truck className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="relative">
              <select
                className="appearance-none pl-8 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all cursor-pointer"
                value={paymentFilter}
                onChange={(e) => { setPaymentFilter(e.target.value as any); setCurrentPage(1); }}
              >
                <option value="all">All Payment Modes</option>
                <option value="PAYNOW">PayNow</option>
                <option value="CARD">Card</option>
                <option value="CASH">Cash</option>
              </select>
              <CreditCard className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-3.5 w-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
              />
              {isRefreshing && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  <div className="animate-spin rounded-full h-3 w-3 border border-blue-500 border-t-transparent" />
                </div>
              )}
            </div>

            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-gray-500 hover:text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
              >
                <X className="h-3.5 w-3.5" />
                Clear
              </button>
            )}

            {hasPermission('orders_view') && (
              <button
                onClick={handleExport}
                className="ml-auto flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors shadow-sm"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            )}
          </div>

          {hasActiveFilters && (
            <div className="mt-3 pt-3 border-t border-gray-100 flex items-center gap-2 text-xs text-gray-500">
              <span className="font-medium text-blue-600">{totalItems}</span> orders match current filters
            </div>
          )}
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  <SortableTh label="Order ID" field="id" sortField={sortField} SortIcon={SortIcon} onClick={() => handleSort('id')} />
                  <SortableTh label="Customer" field="customerName" sortField={sortField} SortIcon={SortIcon} onClick={() => handleSort('customerName')} />
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">WhatsApp</th>
                  <SortableTh label="Location" field="location" sortField={sortField} SortIcon={SortIcon} onClick={() => handleSort('location')} />
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Items</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Weight</th>
                  <SortableTh label="Amount" field="grandTotal" sortField={sortField} SortIcon={SortIcon} onClick={() => handleSort('grandTotal')} />
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Payment</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">State</th>
                  <SortableTh label="Created" field="createdAt" sortField={sortField} SortIcon={SortIcon} onClick={() => handleSort('createdAt')} />
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap"></th>
                </tr>
              </thead>
              <tbody className={`divide-y divide-gray-50 transition-opacity duration-200 ${isRefreshing ? 'opacity-50' : 'opacity-100'}`}>
                {paginatedOrders.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-5 py-16 text-center">
                      <div className="flex flex-col items-center gap-2 text-gray-400">
                        <Search className="h-8 w-8" />
                        <p className="text-sm font-medium">No orders found</p>
                        <p className="text-xs">Try adjusting your filters or search query</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="hover:bg-blue-50/30 transition-colors cursor-pointer group"
                      onClick={() => setSelectedOrder(order)}
                    >
                      <td className="px-10 py-3.5 whitespace-nowrap">
                        <span className="text-sm font-semibold text-blue-600 group-hover:text-blue-700">{order.id}</span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="text-sm font-medium text-gray-800">{order.customerName} ({order.whatsappNo})</span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="text-sm text-gray-500 font-mono">{order.whatsappNo}</span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                          <MapPin className="h-3 w-3" />
                          {order.location || 'N/A'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="text-sm text-gray-600">{order.items.length} item{order.items.length !== 1 ? 's' : ''}</span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="text-sm text-gray-600">{order.totalWeight} kg</span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="text-sm font-semibold text-gray-900">{formatCurrency(order.grandTotal)}</span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="text-xs font-medium text-gray-600 bg-gray-100 px-2 py-0.5 rounded-md">
                          {paymentModeLabel[order.paymentMode] || order.paymentMode}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <Badge state={order.state}>{displayStateLabel[order.state]}</Badge>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="text-xs text-gray-400">{formatDateTime(order.createdAt)}</span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <button
                          onClick={(e) => e.stopPropagation()}
                          className="p-1.5 text-gray-300 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="px-5 py-3.5 border-t border-gray-100 flex items-center justify-between bg-gray-50/50">
            <p className="text-xs text-gray-500">
              Showing <span className="font-semibold text-gray-700">{startIndex}–{endIndex}</span> of{' '}
              <span className="font-semibold text-gray-700">{totalItems}</span> orders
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
                  if (totalPages <= 5) {
                    pageNum = i + 1;
                  } else if (currentPage <= 3) {
                    pageNum = i + 1;
                  } else if (currentPage >= totalPages - 2) {
                    pageNum = totalPages - 4 + i;
                  } else {
                    pageNum = currentPage - 2 + i;
                  }
                  return (
                    <button
                      key={pageNum}
                      onClick={() => setCurrentPage(pageNum)}
                      className={`w-8 h-8 rounded-lg text-xs font-semibold transition-all ${currentPage === pageNum
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-gray-600 hover:bg-white hover:border hover:border-gray-200'
                        }`}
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

      {/* Order Detail Drawer */}
      <Drawer
        isOpen={!!selectedOrder}
        onClose={() => setSelectedOrder(null)}
        title={`Order ${selectedOrder?.id || ''}`}
      >
        {selectedOrder && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <Badge state={selectedOrder.state}>{displayStateLabel[selectedOrder.state]}</Badge>
              <span className="text-xs text-gray-400">{formatDateTime(selectedOrder.createdAt)}</span>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Customer Details</h3>
              <div className="bg-gray-50 rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 bg-blue-100 rounded-full flex items-center justify-center shrink-0">
                    <User className="h-3.5 w-3.5 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">Name</p>
                    <p className="text-sm font-semibold text-gray-900">{selectedOrder.customerName}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 bg-green-100 rounded-full flex items-center justify-center shrink-0">
                    <Phone className="h-3.5 w-3.5 text-green-600" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">WhatsApp</p>
                    <p className="text-sm font-semibold text-gray-900">{selectedOrder.whatsappNo}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 bg-amber-100 rounded-full flex items-center justify-center shrink-0">
                    <MapPin className="h-3.5 w-3.5 text-amber-600" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">Address</p>
                    <p className="text-sm font-semibold text-gray-900">{selectedOrder.deliveryAddress || 'N/A'}</p>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Order Items</h3>
              <div className="border border-gray-100 rounded-xl overflow-hidden">
                <table className="min-w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2.5 text-left text-xs font-semibold text-gray-500">Product</th>
                      <th className="px-3 py-2.5 text-center text-xs font-semibold text-gray-500">Qty</th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold text-gray-500">Unit</th>
                      <th className="px-3 py-2.5 text-right text-xs font-semibold text-gray-500">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {selectedOrder.items.map((item, idx) => (
                      <tr key={idx} className="bg-white">
                        <td className="px-3 py-2.5 text-sm text-gray-800 font-medium">{item.productName}</td>
                        <td className="px-3 py-2.5 text-sm text-gray-500 text-center">
                          <span className="bg-gray-100 text-gray-700 text-xs font-semibold px-2 py-0.5 rounded-md">×{item.quantity}</span>
                        </td>
                        <td className="px-3 py-2.5 text-sm text-gray-500 text-right">{formatCurrency(item.unitPrice)}</td>
                        <td className="px-3 py-2.5 text-sm font-semibold text-gray-900 text-right">{formatCurrency(item.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-gray-50 rounded-xl p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Subtotal</span>
                <span className="text-gray-800">{formatCurrency(selectedOrder.subtotal)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Delivery Fee</span>
                <span className="text-gray-800">{formatCurrency(selectedOrder.deliveryFee)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold pt-2 border-t border-gray-200">
                <span className="text-gray-900">Grand Total</span>
                <span className="text-gray-900">{formatCurrency(selectedOrder.grandTotal)}</span>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">State Timeline</h3>
              <div className="relative space-y-0">
                {filterVisibleStateHistory(selectedOrder.stateHistory).map((history, idx) => (
                  <div key={idx} className="flex items-start gap-3">
                    <div className="flex flex-col items-center">
                      <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center shrink-0 z-10">
                        <Check className="h-3 w-3 text-white" />
                      </div>
                      {idx < filterVisibleStateHistory(selectedOrder.stateHistory).length - 1 && (
                        <div className="w-px flex-1 bg-gray-200 my-1 min-h-[16px]" />
                      )}
                    </div>
                    <div className="pb-4 flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900">{displayStateLabel[history.state] || history.state.replace(/_/g, ' ')}</p>
                      <p className="text-xs text-gray-400">{formatDateTime(history.timestamp)}</p>
                      {history.actor && <p className="text-xs text-gray-400">by {history.actor}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Payment</h3>
              <div className="bg-gray-50 rounded-xl p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-gray-400">Mode</p>
                  <p className="text-sm font-semibold text-gray-900">{paymentModeLabel[selectedOrder.paymentMode] || selectedOrder.paymentMode}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-400">Amount</p>
                  <p className="text-sm font-bold text-gray-900">{formatCurrency(selectedOrder.grandTotal)}</p>
                </div>
              </div>
            </div>

            {selectedOrder.packerId && (
              <div>
                <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Packer</h3>
                <div className="bg-gray-50 rounded-xl p-4 flex items-center gap-3">
                  <div className="w-8 h-8 bg-teal-100 rounded-full flex items-center justify-center">
                    <User className="h-4 w-4 text-teal-600" />
                  </div>
                  <span className="text-sm font-semibold text-gray-900">{selectedOrder.packerName}</span>
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setInvoiceOrder(selectedOrder)}
                className="px-4 py-2.5 bg-gray-800 text-white rounded-xl text-sm font-medium hover:bg-gray-900 transition-colors flex items-center justify-center gap-2"
              >
                <FileText className="w-4 h-4" />
                Invoice
              </button>
              {enableOrderStatusChange && canAdvance && nextStateLabel && hasPermission('orders_update') && (
                <button
                  onClick={() => handleAdvanceState(selectedOrder)}
                  disabled={isUpdating}
                  className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 disabled:bg-blue-300 transition-colors flex items-center justify-center gap-2"
                >
                  {isUpdating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                  {nextStateLabel}
                </button>
              )}
              {enableOrderStatusChange && selectedOrder && skipTransitions[selectedOrder.state] && hasPermission('orders_update') && (
                <button
                  onClick={() => handleSkipState(selectedOrder)}
                  disabled={isUpdating}
                  className="px-4 py-2.5 border border-blue-200 text-blue-600 rounded-xl text-sm font-medium hover:bg-blue-50 disabled:opacity-50 transition-colors"
                >
                  Skip
                </button>
              )}
              {enableOrderStatusChange && canCancel && hasPermission('orders_update') && (
                <button
                  onClick={() => setCancelOrderTarget(selectedOrder)}
                  disabled={isUpdating}
                  className="px-4 py-2.5 border border-red-100 text-red-600 rounded-xl text-sm font-medium hover:bg-red-50 disabled:opacity-50 transition-colors"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {invoiceOrder && (
        <InvoiceModal
          isOpen={!!invoiceOrder}
          onClose={() => setInvoiceOrder(null)}
          order={invoiceOrder}
        />
      )}

      {/* Cancel Confirmation Modal */}
      {cancelOrderTarget && (
        <Modal
          isOpen={!!cancelOrderTarget}
          onClose={() => setCancelOrderTarget(null)}
          title="Cancel Order Confirmation"
        >
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Are you sure you want to cancel order <span className="font-semibold text-gray-900">{cancelOrderTarget.id}</span>?
              <span className="block mt-2 text-red-600 text-xs font-medium italic">
                This action will mark the order as CANCELLED and may affect stock if already processed.
              </span>
            </p>
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setCancelOrderTarget(null)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
              >
                Close
              </button>
              <button
                onClick={() => handleCancelOrder(cancelOrderTarget)}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors shadow-sm"
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Skip Confirmation Modal */}
      {skipOrderTarget && (
        <Modal
          isOpen={!!skipOrderTarget}
          onClose={() => setSkipOrderTarget(null)}
          title="Confirm Skip State"
        >
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Are you sure you want to skip the next step for order <span className="font-semibold text-gray-900">{skipOrderTarget.id}</span>?
              <span className="block mt-2 text-blue-600 text-xs font-medium italic">
                This will jump the order directly to <span className="uppercase">{displayStateLabel[skipTransitions[skipOrderTarget.state]!] || skipTransitions[skipOrderTarget.state]}</span>.
              </span>
            </p>
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setSkipOrderTarget(null)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => confirmSkipState(skipOrderTarget)}
                disabled={isUpdating}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:bg-blue-400 transition-colors shadow-sm flex items-center justify-center gap-2"
              >
                {isUpdating && <RefreshCw className="w-4 h-4 animate-spin" />}
                Confirm Skip
              </button>
            </div>
          </div>
        </Modal>
      )}
    </Layout>
  );
}

interface SortableThProps {
  label: string;
  field: SortField;
  sortField: SortField;
  SortIcon: React.FC<{ field: SortField }>;
  onClick: () => void;
}

function SortableTh({ label, field, sortField, SortIcon, onClick }: SortableThProps) {
  const isActive = sortField === field;
  return (
    <th
      className={`px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider cursor-pointer select-none whitespace-nowrap transition-colors ${isActive ? 'text-blue-600 bg-blue-50/50' : 'text-gray-500 hover:bg-gray-100'
        }`}
      onClick={onClick}
    >
      <div className="flex items-center gap-1.5">
        {label}
        <SortIcon field={field} />
      </div>
    </th>
  );
}
