import { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { Badge } from '../components/Badge';
import { api } from '../services/api';
import { VISIBLE_ORDER_STATES } from '../utils/orderState';
import { OrderState } from '../types';
import { formatTimeAgo } from '../utils/format';

const exceptionStates: OrderState[] = ['DECLINED', 'CANCELLED', 'REFUNDED', 'DELIVERY_FAILED'];

type OrderRow = { id: number; state: string; customerName: string; whatsappNo: string; location?: { name: string }; locationId?: number; createdAt: string };

export function OrderStateTracker() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.orders.list({ limit: 100 })
      .then((res) => setOrders(res.data as OrderRow[]))
      .catch(() => { })
      .finally(() => setLoading(false));
  }, []);

  const loc = (o: OrderRow) => (o.location as { name?: string } | undefined)?.name ?? o.locationId ?? '';

  if (loading) {
    return (
      <Layout title="Order State Tracker">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Order State Tracker">
      <div className="flex gap-3 overflow-x-auto pb-4">
        {VISIBLE_ORDER_STATES.map(state => {
          const stateOrders = orders.filter(o => o.state === state);
          return (
            <div key={state} className="flex-shrink-0 w-60">
              <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between bg-gray-50">
                  <h3 className="text-xs font-semibold text-gray-700 uppercase tracking-wide">{state.replace(/_/g, ' ')}</h3>
                  <span className="text-xs font-semibold text-gray-500 bg-white border border-gray-200 px-2 py-0.5 rounded-lg">
                    {stateOrders.length}
                  </span>
                </div>
                <div className="p-2.5 space-y-2 max-h-[600px] overflow-y-auto">
                  {stateOrders.slice(0, 10).map(order => (
                    <div key={order.id} className="bg-gray-50 rounded-xl p-3 hover:bg-blue-50/40 transition-colors cursor-pointer border border-transparent hover:border-blue-100">
                      <div className="text-sm font-semibold text-gray-800 mb-0.5">{order.id}</div>
                      <div className="text-xs text-gray-500 mb-2">{order.customerName} ({order.whatsappNo})</div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs px-2 py-0.5 mt-2 bg-white border border-gray-200 rounded-lg text-gray-600">{loc(order) || 'N/A'}</span>
                        <span className="text-xs text-gray-400">{formatTimeAgo(String(order.createdAt))}</span>
                      </div>
                    </div>
                  ))}
                  {stateOrders.length === 0 && (
                    <div className="text-center py-6 text-xs text-gray-400">No orders</div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        <div className="flex-shrink-0 w-60">
          <div className="bg-white rounded-xl border border-amber-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-amber-100 flex items-center justify-between bg-amber-50">
              <h3 className="text-xs font-semibold text-amber-800 uppercase tracking-wide">Exceptions</h3>
              <span className="text-xs font-semibold text-amber-700 bg-white border border-amber-200 px-2 py-0.5 rounded-lg">
                {orders.filter(o => exceptionStates.includes(o.state as OrderState)).length}
              </span>
            </div>
            <div className="p-2.5 space-y-2 max-h-[600px] overflow-y-auto">
              {orders.filter(o => exceptionStates.includes(o.state as OrderState)).slice(0, 10).map(order => (
                <div key={order.id} className="bg-red-50 rounded-xl p-3 hover:bg-red-100/60 transition-colors cursor-pointer border border-red-100">
                  <div className="text-sm font-semibold text-gray-800 mb-0.5">{order.id}</div>
                  <div className="text-xs text-gray-500 mb-2">{order.customerName} ({order.whatsappNo})</div>
                  <div className="mb-2"><Badge state={order.state as OrderState} /></div>
                  <div className="text-xs text-gray-400">{formatTimeAgo(String(order.createdAt))}</div>
                </div>
              ))}
              {orders.filter(o => exceptionStates.includes(o.state as OrderState)).length === 0 && (
                <div className="text-center py-6 text-xs text-gray-400">No exceptions</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
