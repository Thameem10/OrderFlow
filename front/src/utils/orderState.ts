import type { OrderState } from '../types';

/** States shown in Order Management and State Tracker timelines (plan: hide packing/delivery-in-transit). */
export const VISIBLE_ORDER_STATES: OrderState[] = [
  'CREATED',
  'PAYMENT_CONFIRMED',
  'CONFIRMED',
  'ACCEPTED',
  'PREPARING',
  'READY',
  'DELIVERY_REQUESTED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'COMPLETED',
  'SETTLED',
];

export function filterVisibleStateHistory<T extends { state: string; actor?: string }>(history: T[]): T[] {
  return history.filter((h) => 
    VISIBLE_ORDER_STATES.includes(h.state as OrderState) && 
    h.actor !== 'Admin (Skip)'
  );
}
