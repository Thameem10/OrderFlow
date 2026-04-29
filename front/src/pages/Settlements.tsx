import { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { Badge } from '../components/Badge';
import { api } from '../services/api';
import { formatCurrency } from '../utils/format';

type SettlementRow = { id: number; date: string; ordersCount: number; grossAmount: number; fees: number; netAmount: number; status: string };

export function Settlements() {
  const [settlements, setSettlements] = useState<SettlementRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.settlements.list()
      .then((data) => setSettlements(data as SettlementRow[]))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const thisWeekSettled = settlements.filter(s => s.status === 'COMPLETED').length;
  const totalSettlements = settlements.length || 1;

  if (loading) {
    return (
      <Layout title="Settlement Tracker (T+2)">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Settlement Tracker (T+2)">
      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
          <div className="text-sm text-gray-500 mb-2">Settlement Progress</div>
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-green-600 rounded-full"
                  style={{ width: `${(thisWeekSettled / totalSettlements) * 100}%` }}
                />
              </div>
            </div>
            <span className="text-sm font-medium text-gray-900">
              {thisWeekSettled} of {totalSettlements} settled
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Date</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Orders</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Gross</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Fees</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Net</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {settlements.map((settlement) => (
                  <tr key={settlement.id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm font-medium text-gray-900">{typeof settlement.date === 'string' ? settlement.date : (settlement.date as unknown as string)}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{settlement.ordersCount}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-900">{formatCurrency(settlement.grossAmount)}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-600">{formatCurrency(settlement.fees)}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-sm font-medium text-gray-900">{formatCurrency(settlement.netAmount)}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap"><Badge status={settlement.status} /></td>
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
