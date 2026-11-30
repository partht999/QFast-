const assert = require('node:assert/strict');
import { Prisma } from '@prisma/client';
import { allocate, computeBill, legacyTaxRate, planTender, validateDiscount } from './bill';
import { kitchenTransitionError } from './order-state';
import { isLowStock, recipeUsage, weightedAverageCost } from '../inventory/stock-math';
import { maskPhone } from '../../common/phone';
import { originIsAllowed, allowedOrigins } from '../../common/cors';

const tests: [string, () => void][] = [];
const test = (name: string, fn: () => void) => tests.push([name, fn]);

test('bill: tax is charged per line at its own rate', () => {
  const bill = computeBill({ lines: [{ totalPrice: 200, taxRate: 5 }, { totalPrice: 100, taxRate: 18 }] });
  assert.deepEqual(bill, { subtotal: 300, discountAmount: 0, taxAmount: 28, tipAmount: 0, totalAmount: 328 });
});

test('bill: voided lines are excluded from every total', () => {
  const bill = computeBill({ lines: [{ totalPrice: 200, taxRate: 5 }, { totalPrice: 100, taxRate: 18, voided: true }] });
  assert.equal(bill.subtotal, 200);
  assert.equal(bill.taxAmount, 10);
  assert.equal(bill.totalAmount, 210);
});

test('bill: a percent discount reduces the taxable amount, not just the total', () => {
  const bill = computeBill({ lines: [{ totalPrice: 1000, taxRate: 5 }], discount: { kind: 'PERCENT', value: 10 } });
  assert.equal(bill.discountAmount, 100);
  assert.equal(bill.taxAmount, 45); // 5% of 900, not of 1000
  assert.equal(bill.totalAmount, 945);
});

test('bill: a flat discount is split across lines in proportion and taxed per line', () => {
  const bill = computeBill({
    lines: [{ totalPrice: 300, taxRate: 0 }, { totalPrice: 100, taxRate: 18 }],
    discount: { kind: 'FLAT', value: 40 },
  });
  // Shares: 30 and 10. Line 2 taxable = 90 -> 16.20 tax.
  assert.equal(bill.discountAmount, 40);
  assert.equal(bill.taxAmount, 16.2);
  assert.equal(bill.totalAmount, 376.2);
});

test('bill: a flat discount larger than the bill is capped at the subtotal', () => {
  const bill = computeBill({ lines: [{ totalPrice: 50, taxRate: 5 }], discount: { kind: 'FLAT', value: 80 } });
  assert.equal(bill.discountAmount, 50);
  assert.equal(bill.totalAmount, 0);
});

test('bill: paise arithmetic does not drift (0.1 + 0.2 style inputs)', () => {
  const bill = computeBill({ lines: Array.from({ length: 30 }, () => ({ totalPrice: 0.1, taxRate: 0 })) });
  assert.equal(bill.subtotal, 3);
  assert.equal(bill.totalAmount, 3);
});

test('bill: tip is capped at the subtotal and never negative', () => {
  assert.equal(computeBill({ lines: [{ totalPrice: 100, taxRate: 0 }], tip: 500 }).tipAmount, 100);
  assert.equal(computeBill({ lines: [{ totalPrice: 100, taxRate: 0 }], tip: -20 }).tipAmount, 0);
});

test('bill: legacy lines without a tax snapshot use the fallback rate', () => {
  const bill = computeBill({ lines: [{ totalPrice: 200, taxRate: null }], fallbackTaxRate: legacyTaxRate(200, 10) });
  assert.equal(bill.taxAmount, 10);
});

test('discount validation rejects zero, negative and >100% values', () => {
  assert.throws(() => validateDiscount({ kind: 'PERCENT', value: 0 }));
  assert.throws(() => validateDiscount({ kind: 'FLAT', value: -5 }));
  assert.throws(() => validateDiscount({ kind: 'PERCENT', value: 101 }));
  assert.throws(() => validateDiscount({ kind: 'FLAT', value: 501 }, 50000));
  assert.doesNotThrow(() => validateDiscount({ kind: 'PERCENT', value: 100 }));
});

test('allocate: shares are integers that sum exactly to the amount', () => {
  const shares = allocate(100, [1, 1, 1]);
  assert.equal(shares.reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(shares, [34, 33, 33]);
  assert.deepEqual(allocate(0, [5, 5]), [0, 0]);
});

test('tender: cash over-tender returns change; card/UPI over-tender is refused', () => {
  assert.deepEqual(planTender({ totalAmount: 328, paidAmount: 0, tendered: 500, method: 'CASH' }), { applied: 328, change: 172, remaining: 0 });
  assert.throws(() => planTender({ totalAmount: 328, paidAmount: 0, tendered: 500, method: 'UPI_AT_COUNTER' }), /cannot be more/);
});

test('tender: split payments leave the exact remainder', () => {
  const first = planTender({ totalAmount: 328.5, paidAmount: 0, tendered: 200, method: 'UPI_AT_COUNTER' });
  assert.equal(first.remaining, 128.5);
  const second = planTender({ totalAmount: 328.5, paidAmount: 200, tendered: 128.5, method: 'CARD_AT_COUNTER' });
  assert.equal(second.remaining, 0);
  assert.throws(() => planTender({ totalAmount: 328.5, paidAmount: 328.5, tendered: 1, method: 'CASH' }), /already fully paid/);
  assert.throws(() => planTender({ totalAmount: 100, paidAmount: 0, tendered: 0, method: 'CASH' }), /greater than zero/);
});

test('order state: terminal states are final and cancellation needs the reasoned flow', () => {
  assert.equal(kitchenTransitionError('PENDING', 'PREPARING'), null);
  assert.equal(kitchenTransitionError('READY', 'PREPARING'), null);
  assert.match(kitchenTransitionError('COMPLETED', 'PENDING') || '', /closed/);
  assert.match(kitchenTransitionError('CANCELLED', 'READY') || '', /closed/);
  assert.match(kitchenTransitionError('PREPARING', 'CANCELLED') || '', /reason/);
  assert.match(kitchenTransitionError('PREPARING', 'REJECTED') || '', /new order/);
  assert.match(kitchenTransitionError('READY', 'COMPLETED') || '', /front desk/);
});

test('stock: recipe usage multiplies by quantity and aggregates shared ingredients', () => {
  const usage = recipeUsage([
    { quantity: 2, recipe: [{ inventoryItemId: 'paneer', quantity: 150 }, { inventoryItemId: 'butter', quantity: 20 }] },
    { quantity: 1, recipe: [{ inventoryItemId: 'butter', quantity: 10.5 }] },
  ]);
  assert.equal(usage.get('paneer')!.toString(), '300');
  assert.equal(usage.get('butter')!.toString(), '50.5');
});

test('stock: weighted average cost ignores negative on-hand balance', () => {
  const D = (v: number) => new Prisma.Decimal(v);
  assert.equal(weightedAverageCost({ onHand: D(1000), currentCost: D(0.4), received: D(1000), receivedCost: D(0.5) }).toString(), '0.45');
  assert.equal(weightedAverageCost({ onHand: D(-200), currentCost: D(0.4), received: D(1000), receivedCost: D(0.5) }).toString(), '0.5');
  assert.equal(isLowStock({ currentStock: 500, reorderLevel: 500 }), true);
  assert.equal(isLowStock({ currentStock: 501, reorderLevel: 500 }), false);
  assert.equal(isLowStock({ currentStock: 0, reorderLevel: null }), false);
});

test('privacy: public phone numbers are masked', () => {
  assert.equal(maskPhone('+919876543210'), '+91******3210');
  assert.equal(maskPhone(null), null);
});

test('cors: only allow-listed origins in production; LAN origins only in development', () => {
  const prod = { NODE_ENV: 'production', FRONTEND_URL: 'https://app.qfast.in', CORS_ORIGINS: 'https://admin.qfast.in/' } as any;
  const list = allowedOrigins(prod);
  assert.deepEqual(list, ['https://app.qfast.in', 'https://admin.qfast.in']);
  assert.equal(originIsAllowed('https://app.qfast.in', list, prod), true);
  assert.equal(originIsAllowed('https://evil.example', list, prod), false);
  assert.equal(originIsAllowed('http://localhost:3002', list, prod), false);
  assert.equal(originIsAllowed('http://192.168.1.20:3002', list, { NODE_ENV: 'development' } as any), true);
  assert.equal(originIsAllowed(undefined, list, prod), true);
});

let failed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    console.log(`ok ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}`);
    console.error(error);
  }
}
if (failed) {
  console.error(`${failed} test(s) failed`);
  process.exit(1);
}
