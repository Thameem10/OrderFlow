import { Layout } from '../components/Layout';
import { Badge } from '../components/Badge';
import { deliveryJobs } from '../data/delivery';
import { formatCurrency, formatDateTime } from '../utils/format';

export function DeliveryJobs() {
  return (
    <Layout title="Delivery Jobs">
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Job ID</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Order ID</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Provider</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">External ID</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Tracking ID</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Status</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Fee</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Created</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {deliveryJobs.map(job => (
                <tr key={job.id} className="hover:bg-blue-50/30 transition-colors cursor-pointer">
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm font-medium text-gray-900">{job.id}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{job.orderId}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{job.provider}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{job.externalId}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{job.trackingId}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap"><Badge deliveryStatus={job.status} /></td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-900">{formatCurrency(job.fee)}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-500">{formatDateTime(job.createdAt)}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm">
                    {job.status === 'FAILED' ? (
                      <button className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 px-2 py-1 rounded-lg transition-colors mr-1">Retry</button>
                    ) : null}
                    <button className="text-xs font-medium text-gray-600 hover:text-gray-700 hover:bg-gray-50 px-2 py-1 rounded-lg transition-colors">View</button>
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
