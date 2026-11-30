const formatters = new Map<string, Intl.NumberFormat>();

/** ₹1,234.50 — always two decimals so columns line up. */
export function money(value: unknown, currency = 'INR') {
  const amount = Number(value ?? 0);
  let formatter = formatters.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 });
    formatters.set(currency, formatter);
  }
  return formatter.format(Number.isFinite(amount) ? amount : 0);
}

export function quantity(value: unknown, unit?: string) {
  const amount = Number(value ?? 0);
  const text = Number.isInteger(amount) ? amount.toLocaleString('en-IN') : amount.toLocaleString('en-IN', { maximumFractionDigits: 3 });
  return unit ? `${text} ${unit}` : text;
}

export function shortId(id: string) {
  return id.slice(-6).toUpperCase();
}

export function timeAgo(value: string | Date, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - new Date(value).getTime()) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function dateTime(value: string | Date) {
  return new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export const SERVICE_LABEL: Record<string, string> = { DINE_IN: 'Dine-in', TAKEAWAY: 'Takeaway', DELIVERY: 'Delivery' };
export const METHOD_LABEL: Record<string, string> = {
  CASH: 'Cash',
  UPI_AT_COUNTER: 'UPI',
  CARD_AT_COUNTER: 'Card',
  RAZORPAY_ONLINE: 'Online',
  LOYALTY_POINTS: 'Points',
};
export const STATUS_LABEL: Record<string, string> = {
  PENDING: 'New',
  ACCEPTED: 'Accepted',
  PREPARING: 'Preparing',
  READY: 'Ready',
  COMPLETED: 'Closed',
  CANCELLED: 'Cancelled',
  REJECTED: 'Rejected',
};
