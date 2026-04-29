import { useState, useEffect } from 'react';
import { Order } from '../types';
import { formatCurrency, formatDateTime } from '../utils/format';
import { Building2, Phone, Mail } from 'lucide-react';
import { api } from '../services/api';

interface InvoiceProps {
  order: Order;
}

export function Invoice({ order }: InvoiceProps) {
  const [settings, setSettings] = useState<any>(null);

  useEffect(() => {
    api.companySettings.get()
      .then(setSettings)
      .catch(() => { });
  }, []);

  return (
    <div className="bg-white p-8 max-w-4xl mx-auto" id="invoice-content">
      <div className="border-b-2 border-gray-300 pb-6 mb-6">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">INVOICE</h1>
            <p className="text-gray-600">Invoice #{order.id}</p>
            <p className="text-sm text-gray-500">Date: {formatDateTime(order.createdAt)}</p>
          </div>
          <div className="text-right">
            <div className="flex items-center gap-2 justify-end mb-1">
              <Building2 className="w-5 h-5 text-gray-600" />
              <h2 className="text-xl font-bold text-gray-900">{settings?.company_name || '—'}</h2>
            </div>
            <p className="text-sm text-gray-600">{settings?.address_line1 || '—'}</p>
            <p className="text-sm text-gray-600">
              {[settings?.city, settings?.state, settings?.postal_code].filter(Boolean).join(', ') || '—'}
            </p>
            <div className="flex items-center gap-2 justify-end mt-2">
              <Phone className="w-4 h-4 text-gray-500" />
              <p className="text-sm text-gray-600">{settings?.phone || '—'}</p>
            </div>
            <div className="flex items-center gap-2 justify-end">
              <Mail className="w-4 h-4 text-gray-500" />
              <p className="text-sm text-gray-600">{settings?.email || '—'}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-8 mb-8">
        <div>
          <h3 className="text-sm font-semibold text-gray-700 mb-2">BILL TO</h3>
          <div className="bg-gray-50 p-4 rounded-lg">
            <p className="font-semibold text-gray-900">{order.customerName}</p>
            <p className="text-sm text-gray-600 mt-1">{order.deliveryAddress}</p>
            <p className="text-sm text-gray-600">{order.location}</p>
            <p className="text-sm text-gray-600 mt-2">WhatsApp: {order.whatsappNo}</p>
          </div>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-gray-700 mb-2">PAYMENT INFO</h3>
          <div className="bg-gray-50 p-4 rounded-lg">
            <div className="flex justify-between mb-1">
              <span className="text-sm text-gray-600">Payment Method:</span>
              <span className="text-sm font-medium text-gray-900">{order.paymentMode}</span>
            </div>
            <div className="flex justify-between mb-1">
              <span className="text-sm text-gray-600">Order Status:</span>
              <span className="text-sm font-medium text-gray-900">{order.state.replace(/_/g, ' ')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-sm text-gray-600">Delivery Location:</span>
              <span className="text-sm font-medium text-gray-900">{order.location}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="mb-8">
        <table className="min-w-full">
          <thead>
            <tr className="border-b-2 border-gray-300">
              <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">ITEM</th>
              <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700">QTY</th>
              <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">UNIT PRICE</th>
              <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">AMOUNT</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item, idx) => (
              <tr key={idx} className="border-b border-gray-200">
                <td className="py-3 px-4 text-sm text-gray-900">{item.productName}</td>
                <td className="py-3 px-4 text-sm text-gray-700 text-center">{item.quantity}</td>
                <td className="py-3 px-4 text-sm text-gray-700 text-right">{formatCurrency(item.unitPrice)}</td>
                <td className="py-3 px-4 text-sm font-medium text-gray-900 text-right">{formatCurrency(item.subtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end mb-8">
        <div className="w-80">
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Subtotal:</span>
              <span className="text-gray-900">{formatCurrency(order.subtotal)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Delivery Fee:</span>
              <span className="text-gray-900">{formatCurrency(order.deliveryFee)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">GST ({settings?.gst_percentage || 0}%):</span>
              <span className="text-gray-900">{formatCurrency(order.subtotal * ((settings?.gst_percentage || 0) / 100))}</span>
            </div>
            <div className="border-t-2 border-gray-300 pt-2 mt-2">
              <div className="flex justify-between">
                <span className="text-base font-bold text-gray-900">TOTAL:</span>
                <span className="text-base font-bold text-gray-900">{formatCurrency(order.grandTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-gray-200 pt-6">
        <div className="bg-gray-50 p-4 rounded-lg">
          <h4 className="text-sm font-semibold text-gray-700 mb-2">NOTES</h4>
          <p className="text-sm text-gray-600">
            Thank you for your business! If you have any questions about this invoice, please contact us.
          </p>
          <p className="text-sm text-gray-600 mt-2">
            Total Weight: {order.totalWeight} kg
          </p>
        </div>
      </div>

      <div className="mt-8 pt-6 border-t border-gray-200 text-center">
        <p className="text-xs text-gray-500">
          This is a computer-generated invoice and does not require a signature.
        </p>
      </div>
    </div>
  );
}
