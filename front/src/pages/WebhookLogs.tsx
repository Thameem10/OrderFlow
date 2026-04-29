import { Layout } from '../components/Layout';
import { Badge } from '../components/Badge';
import { webhookLogs } from '../data/delivery';
import { formatDateTime } from '../utils/format';
import { Check, X } from 'lucide-react';

export function WebhookLogs() {
  return (
    <Layout title="Webhook Logs">
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Timestamp</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Order ID</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Provider Status</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Mapped State</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Process Time (ms)</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Sig Valid</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Duplicate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {webhookLogs.map(log => (
                <tr key={log.id} className={`hover:bg-blue-50/30 transition-colors ${log.isDuplicate ? 'border-l-4 border-amber-500 bg-amber-50' : ''}`}>
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{formatDateTime(log.timestamp)}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm font-medium text-gray-900">{log.orderId}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{log.providerStatus}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap"><Badge state={log.mappedState} /></td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{log.processTime}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    {log.signatureValid ? (
                      <Check className="h-4 w-4 text-green-600" />
                    ) : (
                      <X className="h-4 w-4 text-red-600" />
                    )}
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    {log.isDuplicate ? (
                      <span className="text-xs px-2 py-1 bg-amber-100 text-amber-700 rounded-md">YES</span>
                    ) : (
                      <span className="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded-md">NO</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
}
