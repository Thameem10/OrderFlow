import { Layout } from '../components/Layout';
import { orders } from '../data/orders';
import { packers } from '../data/packers';
import { formatCurrency, formatTimeAgo } from '../utils/format';
import { AlertTriangle } from 'lucide-react';

export function AssignmentQueue() {
  const awaitingOrders = orders.filter(o => o.state === 'ACCEPTED');
  const availablePackers = packers.filter(p => p.status === 'AVAILABLE');

  return (
    <Layout title="Assignment Queue">
      {awaitingOrders.some(o => {
        const created = new Date(o.createdAt);
        const now = new Date();
        const minutesWaiting = (now.getTime() - created.getTime()) / (1000 * 60);
        return minutesWaiting > 10;
      }) && (
        <div className="bg-amber-50 border-l-4 border-amber-500 p-4 mb-4 rounded-lg">
          <div className="flex items-center">
            <AlertTriangle className="h-5 w-5 text-amber-600 mr-2" />
            <p className="text-sm text-amber-800">
              <strong>Alert:</strong> Some orders have been waiting for more than 10 minutes
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-6">
        <div>
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="text-sm font-medium text-gray-900">
                Awaiting Assignment ({awaitingOrders.length})
              </h2>
            </div>
            <div className="p-4 space-y-3">
              {awaitingOrders.map(order => (
                <div key={order.id} className="bg-gray-50 rounded-xl p-4 hover:bg-gray-100 transition-colors">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <div className="text-sm font-medium text-gray-900">{order.id}</div>
                      <div className="text-xs text-gray-600">{order.customerName}</div>
                    </div>
                    <span className="text-xs px-2 py-0.5 bg-white border border-gray-200 rounded-lg text-gray-600">{order.location}</span>
                  </div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs text-gray-500">{order.items.length} items</span>
                    <span className="text-xs text-gray-500">Wait: {formatTimeAgo(order.createdAt)}</span>
                  </div>
                  <button className="w-full px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 transition-colors">
                    Assign Packer
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="text-sm font-medium text-gray-900">
                Available Packers ({availablePackers.length})
              </h2>
            </div>
            <div className="p-4 space-y-3">
              {availablePackers.map(packer => (
                <div key={packer.id} className="bg-green-50 rounded-xl p-4 border border-green-100">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-sm font-medium text-gray-900">{packer.name}</div>
                    <span className="bg-green-100 text-green-700 rounded-lg px-2 py-0.5 text-xs">{packer.location}</span>
                  </div>
                  <div className="text-xs text-gray-600">Orders today: {packer.ordersToday}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
