/**
 * End-to-end API workflow tests against a real PostgreSQL database.
 *
 * Requires TEST_DATABASE_URL pointing at a database whose name contains "test".
 * The database is reset (all data dropped) on every run.
 *
 *   TEST_DATABASE_URL=postgresql://postgres@localhost:55432/qfast_test npm run test:integration
 */
const assert = require('node:assert/strict');
import { spawnSync } from 'child_process';
import * as path from 'path';

const url = process.env.TEST_DATABASE_URL || '';
if (!url) {
  console.log('skip integration tests: TEST_DATABASE_URL is not set');
  process.exit(0);
}
const dbName = url.split('/').pop()?.split('?')[0] || '';
if (!/test/i.test(dbName)) {
  console.error(`Refusing to run: database "${dbName}" does not look like a test database.`);
  process.exit(1);
}
process.env.DATABASE_URL = url;
process.env.JWT_SECRET = 'integration-test-access-secret-0123456789abcdef';
process.env.JWT_REFRESH_SECRET = 'integration-test-refresh-secret-0123456789abcdef';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:3002';

const dbPackage = path.resolve(__dirname, '../../../../packages/database');
function run(cmd: string) {
  const result = spawnSync(cmd, { cwd: dbPackage, shell: true, env: process.env, encoding: 'utf8' });
  if (result.status !== 0) {
    console.error(result.stdout, result.stderr);
    throw new Error(`Command failed: ${cmd}`);
  }
}

let base = '';
type Res = { status: number; body: any };
async function call(method: string, route: string, token?: string, body?: unknown): Promise<Res> {
  const response = await fetch(`${base}/api/v1${route}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let parsed: any = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {}
  return { status: response.status, body: parsed };
}
function ok(res: Res, label: string) {
  if (res.status >= 300) throw new Error(`${label}: HTTP ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}
const key = (() => {
  let n = 0;
  return (label: string) => `${label}-${Date.now()}-${++n}`;
})();

async function main() {
  run('npx prisma migrate reset --force --skip-generate --skip-seed');
  run('npx ts-node --compiler-options "{\\"module\\":\\"CommonJS\\"}" prisma/seed.ts');

  const { NestFactory } = await import('@nestjs/core');
  const { ValidationPipe } = await import('@nestjs/common');
  const { AppModule } = await import('../app.module');
  const app = await NestFactory.create(AppModule, { logger: ['error'] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.setGlobalPrefix('api/v1');
  await app.listen(0, '127.0.0.1');
  const address = app.getHttpServer().address();
  base = `http://127.0.0.1:${address.port}`;

  const results: Array<[string, boolean, unknown?]> = [];
  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      results.push([name, true]);
      console.log(`ok ${name}`);
    } catch (error) {
      results.push([name, false, error]);
      console.error(`FAIL ${name}\n`, error);
    }
  }

  // ── Fixtures ───────────────────────────────────────────────────────────────
  const owner = ok(await call('POST', '/auth/register', undefined, { username: 'owner-a@test.local', password: 'Owner-pass-123!' }), 'register A');
  const ownerB = ok(await call('POST', '/auth/register', undefined, { username: 'owner-b@test.local', password: 'Owner-pass-123!' }), 'register B');
  const A = owner.accessToken as string;
  const B = ownerB.accessToken as string;
  const biz = ok(await call('POST', '/business', A, { name: 'Test Kitchen A', slug: 'test-kitchen-a', type: 'RESTAURANT' }), 'business A');
  const bizB = ok(await call('POST', '/business', B, { name: 'Test Kitchen B', slug: 'test-kitchen-b', type: 'RESTAURANT' }), 'business B');
  const category = ok(await call('POST', `/menu/${biz.id}/categories`, A, { name: 'Starters' }), 'category');
  const tikka = ok(await call('POST', '/menu/items', A, { categoryId: category.id, name: 'Paneer Tikka', price: 280, taxRate: 5 }), 'tikka');
  const soda = ok(await call('POST', '/menu/items', A, { categoryId: category.id, name: 'Lime Soda', price: 90, taxRate: 18 }), 'soda');
  const tables = ok(await call('GET', `/tables/${biz.id}`, A), 'tables') as Array<{ id: string; name: string }>;
  assert.ok(tables.length >= 3, 'business setup creates tables');
  const [t1, t2, t3] = tables;

  async function staff(role: string, username: string) {
    ok(await call('POST', `/business/${biz.id}/staff`, A, { username, password: 'Staff-pass-123!', role }), `staff ${role}`);
    return ok(await call('POST', '/auth/login', undefined, { username, password: 'Staff-pass-123!' }), `login ${role}`).accessToken as string;
  }
  const waiter = await staff('WAITER', 'waiter@test.local');
  const cashier = await staff('CASHIER', 'cashier@test.local');
  const kitchen = await staff('KITCHEN_STAFF', 'kitchen@test.local');

  const paneer = ok(await call('POST', `/inventory/${biz.id}/items`, A, { name: 'Paneer', unit: 'g', reorderLevel: 1000, costPerUnit: 0.4, openingStock: 5000 }), 'paneer');
  ok(await call('PUT', `/inventory/recipes/${tikka.id}`, A, { lines: [{ inventoryItemId: paneer.id, quantity: 150 }] }), 'recipe');

  // ── Workflow 1: dine-in ─────────────────────────────────────────────────────
  let dineInId = '';
  await test('dine-in: waiter opens a table bill; server prices it, ignoring nothing from the client', async () => {
    const idem = key('dinein');
    const res = ok(await call('POST', `/pos/${biz.id}/orders`, waiter, { serviceType: 'DINE_IN', tableId: t1.id, guestCount: 2, idempotencyKey: idem, items: [{ menuItemId: tikka.id, quantity: 2 }] }), 'create');
    dineInId = res.order.id;
    assert.equal(Number(res.order.subtotal), 560);
    assert.equal(Number(res.order.taxAmount), 28);
    assert.equal(Number(res.order.totalAmount), 588);
    assert.equal(res.order.source, 'POS');
    const replay = ok(await call('POST', `/pos/${biz.id}/orders`, waiter, { serviceType: 'DINE_IN', tableId: t1.id, idempotencyKey: idem, items: [{ menuItemId: tikka.id, quantity: 2 }] }), 'replay');
    assert.equal(replay.order.id, dineInId);
    assert.equal(replay.replayed, true);
    assert.equal(Number(replay.order.totalAmount), 588, 'a replay must not add items');
  });

  await test('dine-in: a second order on the same table joins the running bill', async () => {
    const res = ok(await call('POST', `/pos/${biz.id}/orders`, waiter, { serviceType: 'DINE_IN', tableId: t1.id, items: [{ menuItemId: tikka.id, quantity: 1 }, { menuItemId: soda.id, quantity: 1 }] }), 'append');
    assert.equal(res.order.id, dineInId);
    assert.equal(res.appended, true);
    // 3 x 280 @5% + 90 @18%  = 840 + 42 + 90 + 16.20
    assert.equal(Number(res.order.totalAmount), 988.2);
  });

  await test('kitchen: moves the ticket forward but cannot complete or cancel it', async () => {
    ok(await call('PATCH', `/orders/${dineInId}/status`, kitchen, { status: 'PREPARING' }), 'preparing');
    assert.equal((await call('PATCH', `/orders/${dineInId}/status`, kitchen, { status: 'COMPLETED' })).status, 409);
    assert.equal((await call('PATCH', `/orders/${dineInId}/status`, kitchen, { status: 'CANCELLED' })).status, 409);
    ok(await call('PATCH', `/orders/${dineInId}/status`, kitchen, { status: 'READY' }), 'ready');
  });

  await test('discount: waiters cannot discount; cashier 10% recomputes tax on the discounted amount', async () => {
    assert.equal((await call('PATCH', `/pos/orders/${dineInId}/discount`, waiter, { kind: 'PERCENT', value: 10, reason: 'try' })).status, 403);
    const order = ok(await call('PATCH', `/pos/orders/${dineInId}/discount`, cashier, { kind: 'PERCENT', value: 10, reason: 'Regular guest' }), 'discount');
    // subtotal 930, discount 93; tax: tikka 840-84=756 @5% = 37.80, soda 90-9=81 @18% = 14.58
    assert.equal(Number(order.discountAmount), 93);
    assert.equal(Number(order.taxAmount), 52.38);
    assert.equal(Number(order.totalAmount), 889.38);
    assert.equal((await call('PATCH', `/pos/orders/${dineInId}/discount`, cashier, { kind: 'PERCENT', value: 150, reason: 'x' })).status, 400);
  });

  await test('split payment: UPI then cash with change; a retried tender is not recorded twice', async () => {
    const upiKey = key('upi');
    const first = ok(await call('POST', `/pos/orders/${dineInId}/payments`, cashier, { method: 'UPI_AT_COUNTER', amount: 400, idempotencyKey: upiKey }), 'upi');
    assert.equal(first.change, 0);
    const retry = ok(await call('POST', `/pos/orders/${dineInId}/payments`, cashier, { method: 'UPI_AT_COUNTER', amount: 400, idempotencyKey: upiKey }), 'upi retry');
    assert.equal(retry.replayed, true);
    assert.equal((await call('POST', `/pos/orders/${dineInId}/payments`, cashier, { method: 'CARD_AT_COUNTER', amount: 600, idempotencyKey: key('card') })).status, 409, 'card cannot exceed due');
    const cash = ok(await call('POST', `/pos/orders/${dineInId}/payments`, cashier, { method: 'CASH', amount: 500, idempotencyKey: key('cash') }), 'cash');
    assert.equal(cash.change, 10.62);
    const paid = cash.order.payments.filter((p: any) => p.status === 'PAID');
    assert.equal(paid.length, 2);
    assert.equal(paid.reduce((s: number, p: any) => s + Number(p.amount), 0), 889.38);
    assert.equal(cash.order.payments.filter((p: any) => p.status === 'PENDING').length, 0, 'no amount-due row once paid');
  });

  await test('close: completes the bill and deducts recipe stock exactly once', async () => {
    const closed = ok(await call('POST', `/pos/orders/${dineInId}/close`, cashier), 'close');
    assert.equal(closed.status, 'COMPLETED');
    const again = await call('POST', `/pos/orders/${dineInId}/close`, cashier);
    assert.ok(again.status < 300 || again.status === 409);
    const items = ok(await call('GET', `/inventory/${biz.id}/items`, A), 'stock');
    const row = items.find((i: any) => i.id === paneer.id);
    assert.equal(Number(row.currentStock), 5000 - 3 * 150);
    const moves = ok(await call('GET', `/inventory/${biz.id}/movements?itemId=${paneer.id}&type=SALE`, A), 'moves');
    assert.equal(moves.items.length, 1);
    const detail = ok(await call('GET', `/pos/orders/${dineInId}`, A), 'detail');
    const actions = detail.auditTrail.map((row: any) => row.action);
    for (const action of ['order.create', 'order.items_added', 'order.discount_applied', 'payment.recorded']) assert.ok(actions.includes(action), action);
  });

  // ── Voids ──────────────────────────────────────────────────────────────────
  await test('void: removes the line from totals with a reason; cannot void the last line or below what was paid', async () => {
    const res = ok(await call('POST', `/pos/${biz.id}/orders`, waiter, { serviceType: 'TAKEAWAY', items: [{ menuItemId: tikka.id, quantity: 1 }, { menuItemId: soda.id, quantity: 2 }] }), 'create');
    const order = res.order;
    const sodaLine = order.items.find((i: any) => i.menuItemId === soda.id);
    const tikkaLine = order.items.find((i: any) => i.menuItemId === tikka.id);
    assert.equal((await call('DELETE', `/pos/orders/${order.id}/items/${sodaLine.id}`, waiter, { reason: 'x' })).status, 403);
    const after = ok(await call('DELETE', `/pos/orders/${order.id}/items/${sodaLine.id}`, cashier, { reason: 'Wrong item' }), 'void');
    assert.equal(Number(after.totalAmount), 294);
    assert.equal((await call('DELETE', `/pos/orders/${order.id}/items/${tikkaLine.id}`, cashier, { reason: 'x' })).status, 409);
    const more = ok(await call('POST', `/pos/orders/${order.id}/items`, waiter, { items: [{ menuItemId: soda.id, quantity: 1 }] }), 'add');
    const newSoda = more.items.find((i: any) => i.menuItemId === soda.id && !i.voidedAt);
    ok(await call('POST', `/pos/orders/${order.id}/payments`, cashier, { method: 'CASH', amount: 400, idempotencyKey: key('pay') }), 'pay');
    // Paid 400.20 now (294 + 106.20); voiding the soda would drop the total below what was collected.
    assert.equal((await call('DELETE', `/pos/orders/${order.id}/items/${newSoda.id}`, cashier, { reason: 'x' })).status, 409);
  });

  // ── Workflow 5: cancellation and refund ─────────────────────────────────────
  await test('cancel + refund: cancelled paid order reports refund due; only managers refund; no over-refund', async () => {
    const res = ok(await call('POST', `/pos/${biz.id}/orders`, cashier, { serviceType: 'TAKEAWAY', customerPhone: '9876500001', customerName: 'Asha', items: [{ menuItemId: tikka.id, quantity: 1 }] }), 'create');
    const id = res.order.id;
    ok(await call('POST', `/pos/orders/${id}/payments`, cashier, { method: 'UPI_AT_COUNTER', amount: 294, idempotencyKey: key('upi') }), 'pay');
    const cancelled = ok(await call('POST', `/pos/orders/${id}/cancel`, cashier, { reason: 'Kitchen out of paneer' }), 'cancel');
    assert.equal(cancelled.order.status, 'CANCELLED');
    assert.equal(cancelled.refundDue, 294);
    assert.equal((await call('POST', `/pos/orders/${id}/cancel`, cashier, { reason: 'again' })).status, 409);
    const paymentId = cancelled.order.payments.find((p: any) => p.status === 'PAID').id;
    assert.equal((await call('POST', `/pos/orders/${id}/refunds`, cashier, { paymentId, amount: 294, reason: 'x', idempotencyKey: key('r') })).status, 403);
    const refundKey = key('refund');
    const partial = ok(await call('POST', `/pos/orders/${id}/refunds`, A, { paymentId, amount: 200, reason: 'Cancelled', idempotencyKey: refundKey }), 'refund');
    assert.equal(partial.order.payments[0].status, 'PARTIALLY_REFUNDED');
    const replay = ok(await call('POST', `/pos/orders/${id}/refunds`, A, { paymentId, amount: 200, reason: 'Cancelled', idempotencyKey: refundKey }), 'replay');
    assert.equal(replay.replayed, true);
    assert.equal((await call('POST', `/pos/orders/${id}/refunds`, A, { paymentId, amount: 100, reason: 'x', idempotencyKey: key('r') })).status, 409);
    const full = ok(await call('POST', `/pos/orders/${id}/refunds`, A, { paymentId, amount: 94, reason: 'Rest', idempotencyKey: key('r') }), 'rest');
    assert.equal(full.order.payments[0].status, 'REFUNDED');
    assert.equal(full.order.payments[0].refunds.length, 2);
  });

  // ── Tables ─────────────────────────────────────────────────────────────────
  await test('tables: move to a free table, then merge into an occupied one', async () => {
    const a = ok(await call('POST', `/pos/${biz.id}/orders`, waiter, { serviceType: 'DINE_IN', tableId: t2.id, items: [{ menuItemId: soda.id, quantity: 1 }] }), 'a').order;
    const moved = ok(await call('POST', `/pos/orders/${a.id}/move`, waiter, { tableId: t3.id }), 'move');
    assert.equal(moved.order.table.id, t3.id);
    assert.equal(moved.merged, false);
    const b = ok(await call('POST', `/pos/${biz.id}/orders`, waiter, { serviceType: 'DINE_IN', tableId: t2.id, items: [{ menuItemId: tikka.id, quantity: 1 }] }), 'b').order;
    const merged = ok(await call('POST', `/pos/orders/${b.id}/move`, waiter, { tableId: t3.id }), 'merge');
    assert.equal(merged.merged, true);
    assert.equal(merged.order.id, a.id);
    assert.equal(Number(merged.order.totalAmount), 106.2 + 294);
    const floor = ok(await call('GET', `/pos/${biz.id}/floor`, waiter), 'floor');
    assert.equal(floor.find((t: any) => t.id === t2.id).state, 'FREE');
    assert.equal(floor.find((t: any) => t.id === t3.id).state, 'OCCUPIED');
  });

  // ── Concurrency ────────────────────────────────────────────────────────────
  await test('concurrency: parallel full payments on one bill collect exactly once', async () => {
    const order = ok(await call('POST', `/pos/${biz.id}/orders`, cashier, { serviceType: 'TAKEAWAY', items: [{ menuItemId: soda.id, quantity: 2 }] }), 'create').order;
    const due = Number(order.totalAmount);
    const attempts = await Promise.all(
      Array.from({ length: 6 }, () => call('POST', `/pos/orders/${order.id}/payments`, cashier, { method: 'UPI_AT_COUNTER', amount: due, idempotencyKey: key('race') })),
    );
    assert.equal(attempts.filter((r) => r.status < 300).length, 1);
    assert.ok(attempts.filter((r) => r.status >= 300).every((r) => r.status === 409));
    const detail = ok(await call('GET', `/pos/orders/${order.id}`, cashier), 'detail');
    assert.equal(detail.payments.filter((p: any) => p.status === 'PAID').length, 1);
  });

  await test('concurrency: parallel orders on a free table produce one shared bill', async () => {
    const fresh = ok(await call('POST', `/tables/${biz.id}`, A, { name: 'Patio 9', capacity: 4 }), 'table');
    const created = await Promise.all(
      Array.from({ length: 5 }, () => call('POST', `/pos/${biz.id}/orders`, waiter, { serviceType: 'DINE_IN', tableId: fresh.id, items: [{ menuItemId: soda.id, quantity: 1 }] })),
    );
    const ids = new Set(created.map((r) => ok(r, 'parallel').order.id));
    assert.equal(ids.size, 1);
    const detail = ok(await call('GET', `/pos/orders/${[...ids][0]}`, waiter), 'detail');
    assert.equal(detail.items.length, 5);
    assert.equal(Number(detail.totalAmount), 5 * 106.2);
  });

  // ── Authorization & isolation ──────────────────────────────────────────────
  await test('isolation: another restaurant cannot read or change this restaurant\'s data', async () => {
    assert.equal((await call('GET', `/pos/orders/${dineInId}`, B)).status, 403);
    assert.equal((await call('POST', `/pos/${biz.id}/orders`, B, { serviceType: 'TAKEAWAY', items: [{ menuItemId: soda.id, quantity: 1 }] })).status, 403);
    assert.equal((await call('GET', `/inventory/${biz.id}/items`, B)).status, 403);
    assert.equal((await call('PATCH', `/inventory/items/${paneer.id}`, B, { name: 'x' })).status, 403);
    assert.equal((await call('POST', `/pos/${bizB.id}/orders`, B, { serviceType: 'TAKEAWAY', items: [{ menuItemId: soda.id, quantity: 1 }] })).status, 400, 'cannot order another restaurant\'s dish');
    assert.equal((await call('GET', `/pos/orders/${dineInId}`)).status, 401);
  });

  await test('roles: kitchen staff cannot take payments; waiters cannot change tables or stock', async () => {
    const order = ok(await call('POST', `/pos/${biz.id}/orders`, waiter, { serviceType: 'TAKEAWAY', items: [{ menuItemId: soda.id, quantity: 1 }] }), 'create').order;
    assert.equal((await call('POST', `/pos/orders/${order.id}/payments`, kitchen, { method: 'CASH', amount: 10, idempotencyKey: key('k') })).status, 403);
    assert.equal((await call('POST', `/tables/${biz.id}`, waiter, { name: 'Rogue', capacity: 2 })).status, 403);
    assert.equal((await call('POST', `/inventory/items/${paneer.id}/adjust`, waiter, { type: 'WASTAGE', quantity: 10, reason: 'x' })).status, 403);
  });

  // ── Workflow 4: inventory ──────────────────────────────────────────────────
  await test('inventory: wastage and physical counts post ledger rows with reasons', async () => {
    const wasted = ok(await call('POST', `/inventory/items/${paneer.id}/adjust`, A, { type: 'WASTAGE', quantity: 50, reason: 'Spoiled' }), 'waste');
    assert.equal(Number(wasted.item.currentStock), 4500);
    const counted = ok(await call('POST', `/inventory/items/${paneer.id}/adjust`, A, { type: 'ADJUSTMENT', countedQuantity: 4400, reason: 'Night count' }), 'count');
    assert.equal(Number(counted.movement.quantity), -100);
    assert.equal(Number(counted.item.currentStock), 4400);
    assert.equal((await call('POST', `/inventory/items/${paneer.id}/adjust`, A, { type: 'WASTAGE', quantity: 5, reason: '' })).status, 400);
  });

  await test('inventory: purchase order receipt adds stock, updates average cost, and cannot be received twice', async () => {
    const supplier = ok(await call('POST', `/inventory/${biz.id}/suppliers`, A, { name: 'Fresh Dairy Co' }), 'supplier');
    const po = ok(await call('POST', `/inventory/${biz.id}/purchase-orders`, A, { supplierId: supplier.id, markOrdered: true, lines: [{ inventoryItemId: paneer.id, quantity: 4400, unitCost: 0.5 }] }), 'po');
    assert.equal(Number(po.totalCost), 2200);
    const receipts = await Promise.all([call('POST', `/inventory/purchase-orders/${po.id}/receive`, A), call('POST', `/inventory/purchase-orders/${po.id}/receive`, A)]);
    assert.deepEqual(receipts.map((r) => r.status).sort(), [201, 409]);
    const items = ok(await call('GET', `/inventory/${biz.id}/items`, A), 'items');
    const row = items.find((i: any) => i.id === paneer.id);
    assert.equal(Number(row.currentStock), 8800);
    assert.equal(Number(row.costPerUnit), 0.45);
    const summary = ok(await call('GET', `/inventory/${biz.id}/summary`, A), 'summary');
    assert.equal(summary.lowStockCount, 0);
    assert.equal(Number(summary.stockValue), 3960);
  });

  // ── Menu integrity ─────────────────────────────────────────────────────────
  await test('menu: deleting a dish with sales archives it and old bills still show it', async () => {
    const res = ok(await call('DELETE', `/menu/items/${tikka.id}`, A), 'delete');
    assert.equal(res.isArchived, true);
    const detail = ok(await call('GET', `/pos/orders/${dineInId}`, A), 'detail');
    assert.ok(detail.items.some((i: any) => i.menuItem.name === 'Paneer Tikka'));
    assert.equal((await call('POST', `/pos/${biz.id}/orders`, waiter, { serviceType: 'TAKEAWAY', items: [{ menuItemId: tikka.id, quantity: 1 }] })).status, 400);
    const unsold = ok(await call('POST', '/menu/items', A, { categoryId: category.id, name: 'Never Sold', price: 10 }), 'unsold');
    assert.equal(ok(await call('DELETE', `/menu/items/${unsold.id}`, A), 'delete unsold').deleted, true);
  });

  await test('guest view: public order hides the phone number', async () => {
    const created = ok(await call('POST', `/pos/${biz.id}/orders`, cashier, { serviceType: 'TAKEAWAY', customerPhone: '9876500002', items: [{ menuItemId: soda.id, quantity: 1 }] }), 'create');
    const pub = ok(await call('GET', `/orders/public/${created.order.id}`), 'public');
    assert.equal(pub.customerPhone, '+91******0002');
  });

  await test('platform: health check answers and login is rate limited', async () => {
    assert.equal(ok(await call('GET', '/health'), 'health').database, 'ok');
    const attempts = await Promise.all(Array.from({ length: 12 }, () => call('POST', '/auth/login', undefined, { username: 'nobody@test.local', password: 'wrong-password' })));
    assert.ok(attempts.some((r) => r.status === 429), 'expected a 429 after 10 attempts/minute');
  });

  await app.close();
  const failed = results.filter(([, passed]) => !passed);
  console.log(`\n${results.length - failed.length}/${results.length} integration tests passed`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
