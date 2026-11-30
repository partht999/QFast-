/**
 * Bill engine. All arithmetic is done in integer paise and converted back to
 * rupees (2 decimals) only at the edges, so repeated recomputation after voids,
 * discounts and split payments can never drift.
 *
 * Tax is charged on the discounted amount: an order-level discount is allocated
 * across lines in proportion to their value (largest-remainder, so the shares
 * add up exactly), and each line's tax is computed on its share.
 */

export type BillLine = {
  /** Line net value before order discount (unit + add-ons) × quantity, in rupees. */
  totalPrice: number;
  /** Tax percentage snapshotted on the line. Null on legacy lines. */
  taxRate: number | null;
  voided?: boolean;
};

export type Discount = { kind: 'PERCENT' | 'FLAT'; value: number } | null;

export type Bill = {
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  tipAmount: number;
  totalAmount: number;
};

export function toPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) throw new Error('Invalid amount');
  return Math.round(rupees * 100);
}

export function toRupees(paise: number): number {
  return paise / 100;
}

export function validateDiscount(discount: Discount, subtotalPaise?: number): void {
  if (!discount) return;
  if (!Number.isFinite(discount.value) || discount.value <= 0) throw new Error('Discount must be more than zero.');
  if (discount.kind === 'PERCENT' && discount.value > 100) throw new Error('A percentage discount cannot exceed 100%.');
  if (discount.kind === 'FLAT' && subtotalPaise !== undefined && toPaise(discount.value) > subtotalPaise) {
    throw new Error('The discount is larger than the bill.');
  }
}

export function computeBill(input: {
  lines: BillLine[];
  discount?: Discount;
  tip?: number;
  /** Used for legacy lines with no tax snapshot. */
  fallbackTaxRate?: number;
}): Bill {
  const live = input.lines.filter((line) => !line.voided);
  const linePaise = live.map((line) => {
    const value = toPaise(line.totalPrice);
    if (value < 0) throw new Error('A line has a negative value.');
    return value;
  });
  const subtotal = linePaise.reduce((sum, value) => sum + value, 0);

  const discount = input.discount || null;
  validateDiscount(discount);
  let discountPaise = 0;
  if (discount && subtotal > 0) {
    discountPaise =
      discount.kind === 'PERCENT'
        ? Math.round((subtotal * discount.value) / 100)
        : Math.min(toPaise(discount.value), subtotal);
  }

  const shares = allocate(discountPaise, linePaise);
  let tax = 0;
  live.forEach((line, index) => {
    const rate = line.taxRate ?? input.fallbackTaxRate ?? 0;
    if (!Number.isFinite(rate) || rate < 0) throw new Error('A line has an invalid tax rate.');
    const taxable = linePaise[index] - shares[index];
    tax += Math.round((taxable * rate) / 100);
  });

  const tipRequested = Math.max(0, toPaise(input.tip || 0));
  const tip = Math.min(tipRequested, subtotal);
  const total = subtotal - discountPaise + tax + tip;

  return {
    subtotal: toRupees(subtotal),
    discountAmount: toRupees(discountPaise),
    taxAmount: toRupees(tax),
    tipAmount: toRupees(tip),
    totalAmount: toRupees(total),
  };
}

/** Split `amount` across `weights` proportionally; shares are integers that sum to `amount`. */
export function allocate(amount: number, weights: number[]): number[] {
  const totalWeight = weights.reduce((sum, value) => sum + value, 0);
  if (amount === 0 || totalWeight === 0) return weights.map(() => 0);
  const raw = weights.map((weight) => (amount * weight) / totalWeight);
  const floors = raw.map(Math.floor);
  let remainder = amount - floors.reduce((sum, value) => sum + value, 0);
  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (const { index } of order) {
    if (remainder <= 0) break;
    floors[index] += 1;
    remainder -= 1;
  }
  return floors;
}

export type TenderMethod = 'CASH' | 'CARD_AT_COUNTER' | 'UPI_AT_COUNTER';

/**
 * Decide how much of a tender is applied to the bill.
 * Cash may be over-tendered (change is returned). Card and UPI must not exceed
 * what is owed, because the excess would have to be refunded through the network.
 */
export function planTender(input: { totalAmount: number; paidAmount: number; tendered: number; method: TenderMethod }) {
  const outstanding = toPaise(input.totalAmount) - toPaise(input.paidAmount);
  const tendered = toPaise(input.tendered);
  if (tendered <= 0) throw new Error('Enter an amount greater than zero.');
  if (outstanding <= 0) throw new Error('This bill is already fully paid.');
  if (input.method !== 'CASH' && tendered > outstanding) {
    throw new Error('Card and UPI payments cannot be more than the amount due.');
  }
  const applied = Math.min(tendered, outstanding);
  return {
    applied: toRupees(applied),
    change: toRupees(tendered - applied),
    remaining: toRupees(outstanding - applied),
  };
}

/** Effective tax rate of a legacy order, used when lines have no tax snapshot. */
export function legacyTaxRate(subtotal: number, taxAmount: number): number {
  if (!(subtotal > 0) || !(taxAmount > 0)) return 0;
  return Math.round((taxAmount / subtotal) * 100 * 100) / 100;
}
