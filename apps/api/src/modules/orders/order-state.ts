/**
 * Order lifecycle.
 *
 * Active states (PENDING, ACCEPTED, PREPARING, READY) may move between each other:
 * the kitchen can recall a ticket, and adding items to a READY order sends it back
 * to PREPARING. Terminal states (COMPLETED, CANCELLED, REJECTED) are final.
 * COMPLETED is reached only through bill closing; CANCELLED only through the
 * cancel flow, which requires a reason.
 */
export const ACTIVE_STATUSES = ['PENDING', 'ACCEPTED', 'PREPARING', 'READY'] as const;
export const TERMINAL_STATUSES = ['COMPLETED', 'CANCELLED', 'REJECTED'] as const;

export type OrderStatusName = (typeof ACTIVE_STATUSES)[number] | (typeof TERMINAL_STATUSES)[number];

export function isTerminal(status: string): boolean {
  return (TERMINAL_STATUSES as readonly string[]).includes(status);
}

export function kitchenTransitionError(from: string, to: string): string | null {
  if (from === to) return null;
  if (isTerminal(from)) return 'This order is already closed.';
  if (to === 'COMPLETED') return 'The front desk closes the bill. The kitchen stops at served.';
  if (to === 'CANCELLED') return 'Cancel the order from the bill so a reason is recorded.';
  if (to === 'REJECTED' && from !== 'PENDING') return 'Only a new order can be rejected.';
  if (!(ACTIVE_STATUSES as readonly string[]).includes(to) && to !== 'REJECTED') return 'Unknown order status.';
  return null;
}
