import { OrderState, PaymentStatus, DeliveryStatus, PackerStatus, RefundStatus } from '../types';

interface BadgeProps {
  state?: OrderState;
  paymentStatus?: PaymentStatus;
  deliveryStatus?: DeliveryStatus;
  packerStatus?: PackerStatus;
  refundStatus?: RefundStatus;
  status?: 'ACTIVE' | 'INACTIVE' | 'PENDING' | 'COMPLETED';
  children?: React.ReactNode;
  className?: string;
  color?: string;
}

export function Badge({ state, paymentStatus, deliveryStatus, packerStatus, refundStatus, status, children, className = '' }: BadgeProps) {
  let classes = 'inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium ';

  if (state) {
    const stateClasses: Record<OrderState, string> = {
      CREATED: 'bg-gray-100 text-gray-600',
      PAYMENT_CONFIRMED: 'bg-blue-100 text-blue-700',
      CONFIRMED: 'bg-blue-100 text-blue-700 font-bold border border-blue-200',
      ACCEPTED: 'bg-indigo-100 text-indigo-700',
      PACKER_ASSIGNED: 'bg-purple-100 text-purple-700',
      PACKING_IN_PROGRESS: 'bg-amber-100 text-amber-700',
      PREPARING: 'bg-amber-100 text-amber-700',
      PACKED: 'bg-orange-100 text-orange-700',
      READY: 'bg-orange-100 text-orange-700 font-bold border border-orange-200',
      DELIVERY_REQUESTED: 'bg-cyan-100 text-cyan-700',
      OUT_FOR_DELIVERY: 'bg-sky-100 text-sky-700',
      DELIVERED: 'bg-green-100 text-green-700',
      COMPLETED: 'bg-emerald-100 text-emerald-700 bold border border-emerald-200',
      SETTLED: 'bg-emerald-100 text-emerald-700',
      DECLINED: 'bg-red-100 text-red-700',
      CANCELLED: 'bg-red-100 text-red-700',
      REFUNDED: 'bg-pink-100 text-pink-700',
      DELIVERY_FAILED: 'bg-red-100 text-red-700'
    };
    classes += stateClasses[state];
    return <span className={`${classes} ${className}`}>{state.replace(/_/g, ' ')}</span>;
  }

  if (paymentStatus) {
    const statusClasses: Record<PaymentStatus, string> = {
      PENDING: 'bg-amber-100 text-amber-700',
      COMPLETED: 'bg-green-100 text-green-700',
      FAILED: 'bg-red-100 text-red-700',
      REFUNDED: 'bg-pink-100 text-pink-700'
    };
    classes += statusClasses[paymentStatus];
    return <span className={`${classes} ${className}`}>{paymentStatus}</span>;
  }

  if (deliveryStatus) {
    const statusClasses: Record<DeliveryStatus, string> = {
      PENDING: 'bg-gray-100 text-gray-600',
      ASSIGNED: 'bg-blue-100 text-blue-700',
      PICKED_UP: 'bg-cyan-100 text-cyan-700',
      IN_TRANSIT: 'bg-sky-100 text-sky-700',
      DELIVERED: 'bg-green-100 text-green-700',
      FAILED: 'bg-red-100 text-red-700'
    };
    classes += statusClasses[deliveryStatus];
    return <span className={`${classes} ${className}`}>{deliveryStatus.replace(/_/g, ' ')}</span>;
  }

  if (packerStatus) {
    const statusClasses: Record<PackerStatus, string> = {
      AVAILABLE: 'bg-green-100 text-green-700',
      BUSY: 'bg-amber-100 text-amber-700',
      OFFLINE: 'bg-gray-100 text-gray-600',
      DISABLED: 'bg-red-100 text-red-700'
    };
    classes += statusClasses[packerStatus];
    return <span className={`${classes} ${className}`}>{packerStatus}</span>;
  }

  if (refundStatus) {
    const statusClasses: Record<RefundStatus, string> = {
      PENDING: 'bg-amber-100 text-amber-700',
      APPROVED: 'bg-blue-100 text-blue-700',
      COMPLETED: 'bg-green-100 text-green-700',
      REJECTED: 'bg-red-100 text-red-700'
    };
    classes += statusClasses[refundStatus];
    return <span className={`${classes} ${className}`}>{refundStatus}</span>;
  }

  if (status) {
    const statusClasses = {
      ACTIVE: 'bg-green-100 text-green-700',
      INACTIVE: 'bg-gray-100 text-gray-600',
      PENDING: 'bg-amber-100 text-amber-700',
      COMPLETED: 'bg-green-100 text-green-700'
    };
    classes += statusClasses[status];
    return <span className={`${classes} ${className}`}>{status}</span>;
  }

  classes += 'bg-gray-100 text-gray-600';
  return <span className={`${classes} ${className}`}>{children}</span>;
}
