import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { Badge } from '../components/Badge';
import { api } from '../services/api';
import { formatCurrency, formatDateTime } from '../utils/format';
import { ArrowLeft, Phone, Mail, MapPin, ShoppingBag, Calendar, Package, CreditCard, RotateCcw } from 'lucide-react';

type CustomerRow = {
  id: number;
  name: string;
  whatsappNo: string;
  email?: string;
  address: string;
  preferredLocation?: string | { name: string };
  ordersCount?: number;
  totalSpend?: number;
  lastOrderDate?: string;
};
type OrderRow = {
  id: string;
  customerId: number;
  state: string;
  grandTotal: number;
  createdAt: string;
  items: any[];
  subtotal: number;
  deliveryFee: number;
  paymentMode: string;
  location: string;
  deliveryAddress?: string;
};
type RefundRow = {
  id: number;
  customerId: number;
  amount: number;
  createdAt: string;
  orderId: string;
  reason: string;
  type: string;
  status: string;
};

export function CustomerDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'orders' | 'refunds'>('orders');
  const [customer, setCustomer] = useState<CustomerRow | null>(null);
  const [customerOrders, setCustomerOrders] = useState<OrderRow[]>([]);
  const [customerRefunds, setCustomerRefunds] = useState<RefundRow[]>([]);
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [refundsPage, setRefundsPage] = useState(1);
  const [refundsTotal, setRefundsTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const itemsPerPage = 10;

  useEffect(() => {
    if (!id) return;
    const numId = Number(id);

    api.customers.get(numId)
      .then((c) => {
        setCustomer(c as CustomerRow);
      })
      .catch(() => { });
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const numId = Number(id);
    setLoading(true);

    const fetchOrders = api.orders.list({
      customerId: numId,
      page: ordersPage,
      limit: itemsPerPage
    });

    const fetchRefunds = api.refunds.list({
      customerId: numId,
      page: refundsPage,
      limit: itemsPerPage
    });

    Promise.all([fetchOrders, fetchRefunds])
      .then(([ordersRes, refundsRes]: [any, any]) => {
        setCustomerOrders(ordersRes.data);
        setOrdersTotal(ordersRes.total);
        setCustomerRefunds(refundsRes.data);
        setRefundsTotal(refundsRes.total);
      })
      .catch(() => { })
      .finally(() => setLoading(false));
  }, [id, ordersPage, refundsPage]);

  const preferredLocationName = customer && (typeof customer.preferredLocation === 'string' ? customer.preferredLocation : (customer.preferredLocation as { name?: string })?.name);

  if (loading && !customer) {
    return (
      <Layout title="Customer Details">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  if (!customer) {
    return (
      <Layout title="Customer Not Found">
        <div className="text-center py-12">
          <p className="text-gray-500">Customer not found</p>
          <button
            onClick={() => navigate('/customers')}
            className="mt-4 text-blue-600 hover:text-blue-700 font-medium"
          >
            Back to Customers
          </button>
        </div>
      </Layout>
    );
  }

  const getStateColor = (state: string) => {
    switch (state) {
      case 'DELIVERED':
      case 'SETTLED':
        return 'green';
      case 'OUT_FOR_DELIVERY':
      case 'PACKED':
        return 'blue';
      case 'PACKING_IN_PROGRESS':
      case 'PACKER_ASSIGNED':
        return 'yellow';
      case 'PAYMENT_CONFIRMED':
      case 'ACCEPTED':
        return 'gray';
      case 'CANCELLED':
      case 'DECLINED':
      case 'DELIVERY_FAILED':
        return 'red';
      default:
        return 'gray';
    }
  };

  const totalRevenue = customer?.totalSpend ?? 0;
  const averageOrderValue = (customer?.ordersCount ?? 0) > 0 ? totalRevenue / (customer?.ordersCount ?? 1) : 0;
  const totalOrders = customer?.ordersCount ?? 0;
  const completedOrders = 0; // Backend doesnt easily provide this count in the summary yet, but we could add it.

  return (
    <Layout title={`Customer: ${customer.name}`}>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/customers')}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{customer.name}</h1>
            <p className="text-gray-600">Customer Details</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 space-y-6">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Contact Information</h2>
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-blue-50 rounded-lg">
                    <Phone className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">WhatsApp</p>
                    <p className="text-sm font-medium text-gray-900">{customer.whatsappNo}</p>
                  </div>
                </div>
                {customer.email && (
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-green-50 rounded-lg">
                      <Mail className="w-5 h-5 text-green-600" />
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Email</p>
                      <p className="text-sm font-medium text-gray-900">{customer.email}</p>
                    </div>
                  </div>
                )}
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-orange-50 rounded-lg">
                    <MapPin className="w-5 h-5 text-orange-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Address</p>
                    <p className="text-sm font-medium text-gray-900">{customer.address}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-purple-50 rounded-lg">
                    <MapPin className="w-5 h-5 text-purple-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Preferred Location</p>
                    <p className="text-sm font-medium text-gray-900">{preferredLocationName ?? '—'}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Statistics</h2>
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm text-gray-600">Total Orders</span>
                    <span className="text-lg font-bold text-gray-900">{totalOrders}</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full transition-all"
                      style={{ width: `${Math.min((customerOrders.length / 20) * 100, 100)}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm text-gray-600">Completed</span>
                    <span className="text-lg font-bold text-green-600">{completedOrders}</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-green-500 rounded-full transition-all"
                      style={{ width: `${customerOrders.length > 0 ? (completedOrders / customerOrders.length) * 100 : 0}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm text-gray-600">Total Revenue</span>
                    <span className="text-lg font-bold text-gray-900">{formatCurrency(totalRevenue)}</span>
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm text-gray-600">Avg Order Value</span>
                    <span className="text-lg font-bold text-gray-900">{formatCurrency(averageOrderValue)}</span>
                  </div>
                </div>
                {customer.lastOrderDate && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm text-gray-600">Last Order</span>
                      <span className="text-sm font-medium text-gray-900">
                        {new Date(customer.lastOrderDate).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-2">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200">
              <div className="p-6 border-b border-gray-200">
                <div className="flex items-center gap-4">
                  <button
                    onClick={() => setActiveTab('orders')}
                    className={`flex items-center gap-2 pb-1 text-sm font-medium border-b-2 transition-colors ${activeTab === 'orders'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                      }`}
                  >
                    <ShoppingBag className="w-4 h-4" />
                    Orders
                    <span className="ml-1 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full">{ordersTotal}</span>
                  </button>
                  <button
                    onClick={() => setActiveTab('refunds')}
                    className={`flex items-center gap-2 pb-1 text-sm font-medium border-b-2 transition-colors ${activeTab === 'refunds'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                      }`}
                  >
                    <RotateCcw className="w-4 h-4" />
                    Refunds
                    <span className="ml-1 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full">{refundsTotal}</span>
                  </button>
                </div>
              </div>

              {activeTab === 'orders' && (
                <div className="divide-y divide-gray-200">
                  {customerOrders.length === 0 ? (
                    <div className="text-center py-12">
                      <ShoppingBag className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                      <p className="text-gray-500">No orders yet</p>
                    </div>
                  ) : (
                    customerOrders.map((order) => (
                      <div key={order.id} className="p-6 hover:bg-gray-50 transition-colors">
                        <div className="flex items-start justify-between mb-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-3 mb-2">
                              <h3 className="font-semibold text-gray-900">{order.id}</h3>
                              <Badge color={getStateColor(order.state)}>
                                {order.state.replace(/_/g, ' ')}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-4 text-sm text-gray-600">
                              <div className="flex items-center gap-1">
                                <Calendar className="w-4 h-4" />
                                {new Date(order.createdAt).toLocaleString()}
                              </div>
                              <div className="flex items-center gap-1">
                                <MapPin className="w-4 h-4" />
                                {order.location}
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-lg font-bold text-gray-900">{formatCurrency(order.grandTotal)}</p>
                            <div className="flex items-center gap-1 text-sm text-gray-600 mt-1">
                              <CreditCard className="w-4 h-4" />
                              {order.paymentMode}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                            <Package className="w-4 h-4" />
                            Items ({order.items.length})
                          </div>
                          <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                            {order.items.map((item, idx) => (
                              <div key={idx} className="flex items-center justify-between text-sm">
                                <div className="flex-1">
                                  <span className="text-gray-900">{item.productName}</span>
                                  <span className="text-gray-500 ml-2">× {item.quantity}</span>
                                </div>
                                <span className="font-medium text-gray-900">
                                  {formatCurrency(item.subtotal)}
                                </span>
                              </div>
                            ))}
                            <div className="pt-2 mt-2 border-t border-gray-200 flex items-center justify-between text-sm">
                              <span className="text-gray-600">Subtotal</span>
                              <span className="font-medium text-gray-900">{formatCurrency(order.subtotal)}</span>
                            </div>
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-gray-600">Delivery Fee</span>
                              <span className="font-medium text-gray-900">{formatCurrency(order.deliveryFee)}</span>
                            </div>
                          </div>
                        </div>

                        {order.deliveryAddress && (
                          <div className="mt-3 flex items-start gap-2 text-sm text-gray-600">
                            <MapPin className="w-4 h-4 mt-0.5 flex-shrink-0" />
                            <span>{order.deliveryAddress}</span>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                  {ordersTotal > itemsPerPage && (
                    <div className="p-4 border-t border-gray-100 flex items-center justify-between bg-gray-50/50">
                      <p className="text-xs text-gray-500">
                        Page {ordersPage} of {Math.ceil(ordersTotal / itemsPerPage)}
                      </p>
                      <div className="flex gap-2">
                        <button
                          disabled={ordersPage === 1}
                          onClick={() => setOrdersPage(p => p - 1)}
                          className="px-3 py-1 text-xs border rounded disabled:opacity-50"
                        >
                          Prev
                        </button>
                        <button
                          disabled={ordersPage >= Math.ceil(ordersTotal / itemsPerPage)}
                          onClick={() => setOrdersPage(p => p + 1)}
                          className="px-3 py-1 text-xs border rounded disabled:opacity-50"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'refunds' && (
                <div>
                  {customerRefunds.length === 0 ? (
                    <div className="text-center py-12">
                      <RotateCcw className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                      <p className="text-gray-500">No refunds on record</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead className="bg-gray-50 border-b border-gray-100">
                          <tr>
                            <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Refund ID</th>
                            <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Order ID</th>
                            <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Amount</th>
                            <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Reason</th>
                            <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Type</th>
                            <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Status</th>
                            <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                          {customerRefunds.map(refund => (
                            <tr key={refund.id} className="hover:bg-blue-50/30 transition-colors">
                              <td className="px-5 py-3.5 whitespace-nowrap text-sm font-medium text-gray-900">{refund.id}</td>
                              <td className="px-5 py-3.5 whitespace-nowrap text-sm text-blue-600 font-medium">{refund.orderId}</td>
                              <td className="px-5 py-3.5 whitespace-nowrap text-sm font-semibold text-gray-900">{formatCurrency(refund.amount)}</td>
                              <td className="px-5 py-3.5 text-sm text-gray-500 max-w-[180px]">
                                <span className="block truncate" title={refund.reason}>{refund.reason}</span>
                              </td>
                              <td className="px-5 py-3.5 whitespace-nowrap">
                                <span className={`text-xs px-2 py-0.5 rounded font-medium ${refund.type === 'AUTO' ? 'bg-gray-100 text-gray-600' : 'bg-blue-100 text-blue-700'
                                  }`}>
                                  {refund.type}
                                </span>
                              </td>
                              <td className="px-5 py-3.5 whitespace-nowrap"><Badge refundStatus={refund.status as any} /></td>
                              <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-400">{formatDateTime(refund.createdAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {refundsTotal > itemsPerPage && (
                    <div className="p-4 border-t border-gray-100 flex items-center justify-between bg-gray-50/50">
                      <p className="text-xs text-gray-500">
                        Page {refundsPage} of {Math.ceil(refundsTotal / itemsPerPage)}
                      </p>
                      <div className="flex gap-2">
                        <button
                          disabled={refundsPage === 1}
                          onClick={() => setRefundsPage(p => p - 1)}
                          className="px-3 py-1 text-xs border rounded disabled:opacity-50"
                        >
                          Prev
                        </button>
                        <button
                          disabled={refundsPage >= Math.ceil(refundsTotal / itemsPerPage)}
                          onClick={() => setRefundsPage(p => p + 1)}
                          className="px-3 py-1 text-xs border rounded disabled:opacity-50"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
