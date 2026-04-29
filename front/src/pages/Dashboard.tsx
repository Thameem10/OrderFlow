import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { Badge } from '../components/Badge';
import { api } from '../services/api';
import { useSettings } from '../context/SettingsContext';
import { formatCurrency, formatTimeAgo } from '../utils/format';
import {
  AreaChart, Area, PieChart, Pie, Cell,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer
} from 'recharts';
import {
  ShoppingCart, DollarSign, Clock, AlertTriangle,
  Wallet, Package, CheckCircle2,
  ArrowUpRight, ArrowDownRight, Users, ArrowRight
} from 'lucide-react';

type OrderRow = { id: number; state: string; grandTotal: number; createdAt: string; customerName: string; whatsappNo: string; location?: { name: string }; locationId?: number; paymentMode?: string };
type PaymentRow = { mode: string; status: string; amount: number };

export function Dashboard() {
  const navigate = useNavigate();
  const { advancedStockManagement } = useSettings();
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.dashboard.summary(),
      api.orders.list({ limit: 1000 }), // Increase limit to fetch more data for charts/stats
      api.payments.list({ status: 'COMPLETED' })
    ])
      .then(([s, o, p]) => {
        setSummary(s as Record<string, unknown>);
        const orderData = (o as { data: OrderRow[] }).data || [];
        setOrders(orderData.map((x: OrderRow) => ({ ...x, location: x.location ?? { name: '' } })));
        setPayments(p as PaymentRow[]);
      })
      .catch((e) => {
        console.error('Dashboard data fetch failed:', e);
      })
      .finally(() => setLoading(false));
  }, []);

  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  const todayOrders = orders.filter((o: OrderRow) => String(o.createdAt).startsWith(today));
  const yesterdayOrders = orders.filter((o: OrderRow) => String(o.createdAt).startsWith(yesterday));
  const todayRevenue = todayOrders.reduce((sum: number, o: OrderRow) => sum + Number(o.grandTotal), 0);
  const yesterdayRevenue = yesterdayOrders.reduce((sum: number, o: OrderRow) => sum + Number(o.grandTotal), 0);
  const pendingAssignment = summary ? Number(summary.pendingAssignment) : orders.filter((o: OrderRow) => o.state === 'ACCEPTED').length;
  const failedDeliveries = orders.filter((o: OrderRow) => o.state === 'DELIVERY_FAILED').length;
  const pendingSettlements = summary ? Number(summary.pendingSettlements) : 0;
  const totalRevenue = summary ? Number(summary.totalRevenue) : payments.filter((p: PaymentRow) => p.status === 'COMPLETED').reduce((s: number, p: PaymentRow) => s + Number(p.amount), 0);
  const deliveredOrders = summary ? Number(summary.deliveredOrders) : orders.filter((o: OrderRow) => o.state === 'DELIVERED' || o.state === 'SETTLED').length;
  const orderDelta = summary ? Number(summary.orderDelta) : (yesterdayOrders.length > 0 ? Math.round(((todayOrders.length - yesterdayOrders.length) / yesterdayOrders.length) * 100) : 0);
  const revenueDelta = summary ? Number(summary.revenueDelta) : (yesterdayRevenue > 0 ? Math.round(((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100) : 0);

  const stateCounts = {
    CREATED: orders.filter((o: OrderRow) => o.state === 'CREATED').length,
    PAYMENT_CONFIRMED: orders.filter((o: OrderRow) => o.state === 'PAYMENT_CONFIRMED').length,
    ACCEPTED: orders.filter((o: OrderRow) => o.state === 'ACCEPTED').length,
    PACKER_ASSIGNED: orders.filter((o: OrderRow) => o.state === 'PACKER_ASSIGNED').length,
    PACKING_IN_PROGRESS: orders.filter((o: OrderRow) => o.state === 'PACKING_IN_PROGRESS').length,
    PACKED: orders.filter((o: OrderRow) => o.state === 'PACKED').length,
    DELIVERY_REQUESTED: orders.filter((o: OrderRow) => o.state === 'DELIVERY_REQUESTED').length,
    OUT_FOR_DELIVERY: orders.filter((o: OrderRow) => o.state === 'OUT_FOR_DELIVERY').length,
    DELIVERED: orders.filter((o: OrderRow) => o.state === 'DELIVERED').length,
    SETTLED: orders.filter((o: OrderRow) => o.state === 'SETTLED').length,
  };

  const exceptionOrders = orders.filter((o: OrderRow) =>
    ['DELIVERY_FAILED', 'DECLINED', 'CANCELLED'].includes(o.state)
  );

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - i));
    return date.toISOString().split('T')[0];
  });

  const chartData = last7Days.map(date => {
    const dayOrders = orders.filter((o: OrderRow) => String(o.createdAt).startsWith(date));
    const dayRevenue = dayOrders.reduce((sum: number, o: OrderRow) => sum + Number(o.grandTotal), 0);
    return {
      date: new Date(date).toLocaleDateString('en-SG', { month: 'short', day: 'numeric' }),
      orders: dayOrders.length,
      revenue: dayRevenue
    };
  });

  const locationCounts: Record<string, number> = {};
  const ordersWithLocation = orders.filter((o: OrderRow) => (o as { location?: { name: string } }).location?.name);
  ordersWithLocation.forEach((o: OrderRow) => {
    const locName = (o as { location?: { name: string } }).location?.name!;
    locationCounts[locName] = (locationCounts[locName] || 0) + 1;
  });
  const locationColors = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];
  const locationData = Object.entries(locationCounts).map(([name, value], i) => ({
    name, value, color: locationColors[i % locationColors.length]
  }));

  const paymentModeData = [
    { name: 'PayNow', value: orders.filter((o: OrderRow) => o.paymentMode === 'PAYNOW').length, color: '#3B82F6' },
    { name: 'Card', value: orders.filter((o: OrderRow) => o.paymentMode === 'CARD').length, color: '#10B981' },
    { name: 'Cash', value: orders.filter((o: OrderRow) => o.paymentMode === 'CASH').length, color: '#F59E0B' },
  ].filter(p => p.value > 0);

  const recentOrders = orders.slice(0, 8);

  if (loading) {
    return (
      <Layout title="Dashboard">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  const pipelineStages = [
    { label: 'New', states: ['CREATED', 'PAYMENT_CONFIRMED'], color: 'bg-blue-500' },
    { label: 'Processing', states: ['ACCEPTED', 'PACKER_ASSIGNED', 'PACKING_IN_PROGRESS', 'PACKED'], color: 'bg-amber-500' },
    { label: 'Delivery', states: ['DELIVERY_REQUESTED', 'OUT_FOR_DELIVERY'], color: 'bg-orange-500' },
    { label: 'Completed', states: ['DELIVERED', 'SETTLED'], color: 'bg-emerald-500' },
  ].map(stage => ({
    ...stage,
    count: stage.states.reduce((sum, s) => sum + (stateCounts[s as keyof typeof stateCounts] || 0), 0)
  }));

  const totalPipelineOrders = pipelineStages.reduce((s, p) => s + p.count, 0) || 1;

  return (
    <Layout title="Dashboard">
      <div className="space-y-6">

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KPICard
            title="Today's Orders"
            value={todayOrders.length.toString()}
            subValue={`${yesterdayOrders.length} yesterday`}
            delta={orderDelta}
            icon={ShoppingCart}
            accent="blue"
          />
          <KPICard
            title="Today's Revenue"
            value={formatCurrency(todayRevenue)}
            subValue={`${formatCurrency(yesterdayRevenue)} yesterday`}
            delta={revenueDelta}
            icon={DollarSign}
            accent="emerald"
          />
          <KPICard
            title="Delivered"
            value={deliveredOrders.toString()}
            subValue="Total delivered / settled"
            icon={CheckCircle2}
            accent="sky"
          />
          <KPICard
            title="Total Revenue"
            value={formatCurrency(totalRevenue)}
            subValue={`${payments.filter((p: PaymentRow) => p.status === 'COMPLETED').length} transactions`}
            icon={Wallet}
            accent="violet"
          />
        </div>

        {/* Secondary KPI row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MiniKPICard
            label="Pending Assignment"
            value={pendingAssignment}
            icon={Clock}
            color="text-amber-600"
            bg="bg-amber-50"
            urgent={pendingAssignment > 3}
          />
          <MiniKPICard
            label="Failed Deliveries"
            value={failedDeliveries}
            icon={AlertTriangle}
            color="text-red-600"
            bg="bg-red-50"
            urgent={failedDeliveries > 0}
          />
          <MiniKPICard
            label="Pending Settlements"
            value={pendingSettlements}
            icon={Wallet}
            color="text-orange-600"
            bg="bg-orange-50"
            urgent={pendingSettlements > 2}
          />
          <MiniKPICard
            label="Packed Orders"
            value={stateCounts.PACKED}
            icon={Package}
            color="text-teal-600"
            bg="bg-teal-50"
          />
        </div>

        {/* Order Pipeline */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Order Pipeline</h2>
              <p className="text-xs text-gray-500 mt-0.5">{orders.length} total orders across all stages</p>
            </div>
            <span className="text-xs bg-gray-100 text-gray-600 px-2.5 py-1 rounded-full font-medium">Live</span>
          </div>

          {/* Funnel bars */}
          <div className="space-y-3 mb-5">
            {pipelineStages.map(stage => (
              <div key={stage.label} className="flex items-center gap-3">
                <span className="text-xs text-gray-500 w-20 shrink-0">{stage.label}</span>
                <div className="flex-1 bg-gray-100 rounded-full h-5 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${stage.color} transition-all duration-500`}
                    style={{ width: `${Math.max((stage.count / totalPipelineOrders) * 100, 2)}%` }}
                  />
                </div>
                <span className="text-sm font-semibold text-gray-900 w-6 text-right">{stage.count}</span>
              </div>
            ))}
          </div>

          {/* Detailed state breakdown */}
          <div className="grid grid-cols-5 gap-2 pt-4 border-t border-gray-100">
            {Object.entries(stateCounts).map(([state, count]) => (
              <div key={state} className="text-center p-2 rounded-lg hover:bg-gray-50 transition-colors">
                <div className="text-xl font-bold text-gray-900">{count}</div>
                <div className="text-[10px] text-gray-400 mt-0.5 leading-tight">{state.replace(/_/g, ' ')}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Exception Alerts */}
        {exceptionOrders.length > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 bg-red-100 rounded-full flex items-center justify-center">
                  <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
                </div>
                <h2 className="text-sm font-semibold text-red-900">
                  Exception Alerts — {exceptionOrders.length} order{exceptionOrders.length > 1 ? 's' : ''} require attention
                </h2>
              </div>
              <button
                onClick={() => navigate('/orders', { state: { stateFilter: 'DELIVERY_FAILED' } })}
                className="text-xs font-medium text-red-700 hover:text-red-900 flex items-center gap-1 hover:bg-red-100 px-2 py-1 rounded-lg transition-colors"
              >
                View all
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            <div className="space-y-2">
              {exceptionOrders.slice(0, 5).map((order: OrderRow) => (
                <button
                  key={order.id}
                  onClick={() => navigate('/orders', { state: { highlightOrder: String(order.id) } })}
                  className="w-full flex items-center justify-between bg-white rounded-lg px-4 py-2.5 shadow-sm hover:shadow-md hover:bg-red-50/30 transition-all text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold text-gray-900">{order.id}</span>
                    <Badge state={order.state as import('../types').OrderState} />
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-sm text-gray-600">{order.customerName}</span>
                    <span className="text-xs text-gray-400">{formatTimeAgo(String(order.createdAt))}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-gray-300" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className={`${advancedStockManagement ? 'lg:col-span-2' : 'lg:col-span-3'} bg-white rounded-xl border border-gray-100 shadow-sm p-6`}>
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-sm font-semibold text-gray-900">Orders & Revenue Trend</h2>
                <p className="text-xs text-gray-500 mt-0.5">Last 7 days performance</p>
              </div>
              <div className="flex gap-4 text-xs text-gray-500">
                <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-blue-500 inline-block rounded"></span>Orders</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-emerald-500 inline-block rounded"></span>Revenue</span>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={chartData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="colorOrders" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} width={30} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} width={50} />
                <Tooltip
                  contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '12px', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}
                  formatter={(value: any, name: any) => [
                    name === 'Revenue (SGD)' ? formatCurrency(Number(value)) : value,
                    name
                  ]}
                />
                <Area yAxisId="left" type="monotone" dataKey="orders" stroke="#3B82F6" strokeWidth={2} fill="url(#colorOrders)" name="Orders" dot={{ r: 3, fill: '#3B82F6' }} />
                <Area yAxisId="right" type="monotone" dataKey="revenue" stroke="#10B981" strokeWidth={2} fill="url(#colorRevenue)" name="Revenue (SGD)" dot={{ r: 3, fill: '#10B981' }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {advancedStockManagement && (
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
              <div className="mb-5">
                <h2 className="text-sm font-semibold text-gray-900">Orders by Location</h2>
                <p className="text-xs text-gray-500 mt-0.5">Distribution breakdown</p>
              </div>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie
                    data={locationData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={70}
                    dataKey="value"
                    strokeWidth={2}
                    stroke="#fff"
                  >
                    {locationData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '12px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 mt-2">
                {locationData.map(loc => (
                  <div key={loc.name} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: loc.color }} />
                      <span className="text-xs text-gray-600">{loc.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-gray-900">{loc.value}</span>
                      <span className="text-xs text-gray-400">
                        {ordersWithLocation.length ? Math.round((loc.value / ordersWithLocation.length) * 100) : 0}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Payment Mode + Fulfillment */}
        <div className="grid grid-cols-1 lg:grid-cols-1 gap-6">
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
            <div className="mb-5">
              <h2 className="text-sm font-semibold text-gray-900">Payment Methods</h2>
              <p className="text-xs text-gray-500 mt-0.5">Transaction breakdown by mode</p>
            </div>
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={paymentModeData} barSize={36} margin={{ top: 0, right: 0, bottom: 0, left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '12px' }}
                />
                <Bar dataKey="value" name="Transactions" radius={[4, 4, 0, 0]}>
                  {paymentModeData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
            <div className="mb-5">
              <h2 className="text-sm font-semibold text-gray-900">Fulfillment Rate</h2>
              <p className="text-xs text-gray-500 mt-0.5">Order completion health</p>
            </div>
            <div className="space-y-4">
              {[
                {
                  label: 'Successfully Delivered',
                  count: orders.filter(o => ['DELIVERED', 'SETTLED'].includes(o.state)).length,
                  total: orders.length,
                  color: 'bg-emerald-500',
                  icon: CheckCircle2,
                  iconColor: 'text-emerald-600'
                },
                {
                  label: 'In Progress',
                  count: orders.filter((o: OrderRow) => ['PACKING_IN_PROGRESS', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERY_REQUESTED'].includes(o.state)).length,
                  total: orders.length,
                  color: 'bg-blue-500',
                  icon: Zap,
                  iconColor: 'text-blue-600'
                },
                {
                  label: 'Exceptions',
                  count: exceptionOrders.length,
                  total: orders.length,
                  color: 'bg-red-500',
                  icon: AlertTriangle,
                  iconColor: 'text-red-600'
                },
              ].map(item => (
                <div key={item.label}>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <item.icon className={`h-3.5 w-3.5 ${item.iconColor}`} />
                      <span className="text-xs text-gray-600">{item.label}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-gray-900">{item.count}</span>
                      <span className="text-xs text-gray-400">({Math.round((item.count / (orders.length || 1)) * 100)}%)</span>
                    </div>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${item.color} transition-all duration-500`}
                      style={{ width: `${(item.count / (orders.length || 1)) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div> */}
        </div>

        {/* Recent Orders */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Recent Orders</h2>
              <p className="text-xs text-gray-500 mt-0.5">Latest {recentOrders.length} orders</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="bg-gray-50">
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Order ID</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Customer</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Location</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Amount</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {recentOrders.map((order: OrderRow) => (
                  <tr key={order.id} className="hover:bg-gray-50 transition-colors cursor-pointer group">
                    <td className="px-6 py-3.5 whitespace-nowrap text-sm font-semibold text-blue-600 group-hover:text-blue-700">{order.id}</td>
                    <td className="px-6 py-3.5 whitespace-nowrap text-sm text-gray-700">{order.customerName} ({order.whatsappNo}) </td>
                    <td className="px-6 py-3.5 whitespace-nowrap">
                      <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{((order as { location?: { name: string } }).location?.name ?? order.locationId) || 'N/A'}</span>
                    </td>
                    <td className="px-6 py-3.5 whitespace-nowrap text-sm font-semibold text-gray-900">{formatCurrency(Number(order.grandTotal))}</td>
                    <td className="px-6 py-3.5 whitespace-nowrap"><Badge state={order.state as import('../types').OrderState} /></td>
                    <td className="px-6 py-3.5 whitespace-nowrap text-xs text-gray-400">{formatTimeAgo(String(order.createdAt))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Layout>
  );
}

interface KPICardProps {
  title: string;
  value: string;
  subValue?: string;
  delta?: number;
  icon: React.ElementType;
  accent: 'blue' | 'emerald' | 'sky' | 'violet';
}

const accentStyles = {
  blue: { bg: 'bg-blue-50', icon: 'text-blue-600', border: 'border-blue-100' },
  emerald: { bg: 'bg-emerald-50', icon: 'text-emerald-600', border: 'border-emerald-100' },
  sky: { bg: 'bg-sky-50', icon: 'text-sky-600', border: 'border-sky-100' },
  violet: { bg: 'bg-violet-50', icon: 'text-violet-600', border: 'border-violet-100' },
};

function KPICard({ title, value, subValue, delta, icon: Icon, accent }: KPICardProps) {
  const styles = accentStyles[accent];
  const isPositive = delta !== undefined && delta >= 0;

  return (
    <div className={`bg-white rounded-xl border ${styles.border} shadow-sm p-5 hover:shadow-md transition-shadow`}>
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">{title}</p>
          <p className="text-2xl font-bold text-gray-900 mt-1.5 truncate">{value}</p>
          {subValue && (
            <p className="text-xs text-gray-400 mt-1">{subValue}</p>
          )}
        </div>
        <div className={`${styles.bg} p-2.5 rounded-lg shrink-0 ml-3`}>
          <Icon className={`h-5 w-5 ${styles.icon}`} />
        </div>
      </div>
      {delta !== undefined && (
        <div className={`flex items-center gap-1 mt-3 text-xs font-medium ${isPositive ? 'text-emerald-600' : 'text-red-500'}`}>
          {isPositive ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
          <span>{Math.abs(delta)}% vs yesterday</span>
        </div>
      )}
    </div>
  );
}

interface MiniKPICardProps {
  label: string;
  value: number;
  icon: React.ElementType;
  color: string;
  bg: string;
  urgent?: boolean;
}

function MiniKPICard({ label, value, icon: Icon, color, bg, urgent }: MiniKPICardProps) {
  return (
    <div className={`bg-white rounded-xl border shadow-sm p-4 flex items-center gap-3 hover:shadow-md transition-shadow ${urgent && value > 0 ? 'border-red-200' : 'border-gray-100'}`}>
      <div className={`${bg} p-2.5 rounded-lg`}>
        <Icon className={`h-4 w-4 ${color}`} />
      </div>
      <div>
        <p className="text-xl font-bold text-gray-900">{value}</p>
        <p className="text-xs text-gray-500 leading-tight">{label}</p>
      </div>
      {urgent && value > 0 && (
        <div className="ml-auto w-2 h-2 bg-red-500 rounded-full animate-pulse" />
      )}
    </div>
  );
}
