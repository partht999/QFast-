'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Printer, Receipt, Search } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { Badge, Button, Empty, ErrorNotice, Field, Input, PageHeader, Panel, Segmented, Select, Skeleton, T, cx } from '@/components/ui/primitives';
import {
  DiscountDialog,
  OrderDetail,
  OrderLines,
  OrderTotals,
  PaymentDialog,
  ReasonDialog,
  StatusBadge,
  dueAmount,
} from '@/components/orders/order-actions';
import { api, can, newKey, useWorkspace } from '@/lib/session';
import { METHOD_LABEL, SERVICE_LABEL, dateTime, money, shortId, timeAgo } from '@/lib/format';
import { printReceipt } from '@/lib/receipt';
import { useBusinessEvents } from '@/lib/realtime';

type Row = {
  id: string;
  status: string;
  source: string;
  serviceType: string;
  customerName?: string | null;
  totalAmount: string;
  discountAmount: string;
  paidAmount: number;
  itemCount: number;
  createdAt: string;
  cancelReason?: string | null;
  table?: { name: string } | null;
  queueToken?: { tokenNumber: number } | null;
  payments: Array<{ status: string; method: string }>;
};

type StatusFilter = 'OPEN' | 'COMPLETED' | 'CANCELLED' | 'ALL';

const SOURCE_LABEL: Record<string, string> = { POS: 'POS', TABLE_QR: 'Table QR', TAKEAWAY: 'Guest link', QUEUE_PREORDER: 'Queue', RESERVATION_PREORDER: 'Reservation', INTEGRATION: 'Partner' };

function todayInput(offsetDays = 0) {
  const date = new Date(Date.now() + offsetDays * 86400000);
  return date.toISOString().slice(0, 10);
}

export default function OrdersPage() {
  const { workspace } = useWorkspace();
  const businessId = workspace?.id;
  const currency = workspace?.currencyCode || 'INR';
  const [status, setStatus] = useState<StatusFilter>('OPEN');
  const [service, setService] = useState('');
  const [q, setQ] = useState('');
  const [from, setFrom] = useState(todayInput(-6));
  const [to, setTo] = useState(todayInput());
  const [rows, setRows] = useState<Row[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const params = useMemo(() => {
    const search = new URLSearchParams();
    if (status !== 'ALL') search.set('status', status);
    if (service) search.set('serviceType', service);
    if (q.trim()) search.set('q', q.trim());
    if (status !== 'OPEN') {
      if (from) search.set('from', new Date(`${from}T00:00:00`).toISOString());
      if (to) search.set('to', new Date(`${to}T23:59:59.999`).toISOString());
    }
    search.set('take', '30');
    return search;
  }, [status, service, q, from, to]);

  const load = useCallback(
    async (after?: string) => {
      if (!businessId) return;
      const search = new URLSearchParams(params);
      if (after) search.set('cursor', after);
      const result = await api<{ items: Row[]; nextCursor: string | null }>(`/pos/${businessId}/orders?${search}`);
      setRows((current) => (after && current ? [...current, ...result.items] : result.items));
      setCursor(result.nextCursor);
      setError(null);
    },
    [businessId, params],
  );

  useEffect(() => {
    setRows(null);
    const timer = setTimeout(() => {
      load().catch((err) => setError(err instanceof Error ? err.message : 'Could not load orders'));
    }, q ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, q]);

  useBusinessEvents(businessId, ['order:new', 'order:updated'], () => {
    void load().catch(() => undefined);
  });

  const openCount = status === 'OPEN' && rows ? rows.length : undefined;
  const totals = useMemo(() => {
    if (!rows) return null;
    const live = rows.filter((row) => row.status !== 'CANCELLED' && row.status !== 'REJECTED');
    return {
      count: live.length,
      value: live.reduce((sum, row) => sum + Number(row.totalAmount), 0),
      due: live.reduce((sum, row) => sum + Math.max(0, Number(row.totalAmount) - row.paidAmount), 0),
    };
  }, [rows]);

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Orders" description="Every bill from the POS, table QR, takeaway link and partners. Open a bill to take payment, correct it or refund it." />

      <Panel>
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
          <Segmented<StatusFilter>
            label="Order status"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'OPEN', label: 'Open', count: openCount },
              { value: 'COMPLETED', label: 'Closed' },
              { value: 'CANCELLED', label: 'Cancelled' },
              { value: 'ALL', label: 'All' },
            ]}
          />
          <Select aria-label="Order type" className="w-36" value={service} onChange={(e) => setService(e.target.value)}>
            <option value="">All types</option>
            <option value="DINE_IN">Dine-in</option>
            <option value="TAKEAWAY">Takeaway</option>
            <option value="DELIVERY">Delivery</option>
          </Select>
          {status !== 'OPEN' && (
            <div className="flex items-center gap-1.5 text-sm text-fg-muted">
              <Input type="date" aria-label="From date" className="w-40" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
              <span aria-hidden>–</span>
              <Input type="date" aria-label="To date" className="w-40" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
            </div>
          )}
          <div className="relative ml-auto min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
            <Input type="search" aria-label="Search orders" placeholder="Bill #, guest, phone or table" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>

        {totals && totals.count > 0 && (
          <div className="flex flex-wrap gap-x-8 gap-y-1 border-b border-line bg-surface-2/50 px-4 py-2 text-xs text-fg-muted">
            <span>
              <span className="tabular font-medium text-fg">{totals.count}</span> bills shown
            </span>
            <span>
              Value <span className="tabular font-medium text-fg">{money(totals.value, currency)}</span>
            </span>
            {totals.due > 0.009 && (
              <span>
                Unpaid <span className="tabular font-medium text-accent-hover">{money(totals.due, currency)}</span>
              </span>
            )}
          </div>
        )}

        {error ? (
          <div className="p-4">
            <ErrorNotice message={error} onRetry={() => void load().catch(() => undefined)} />
          </div>
        ) : !rows ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <Empty
            icon={<Receipt className="h-8 w-8" />}
            title={status === 'OPEN' ? 'No open bills' : 'No orders match these filters'}
            description={status === 'OPEN' ? 'New orders from the POS and QR codes appear here instantly.' : 'Try a wider date range or clear the search.'}
          />
        ) : (
          <T.Wrap>
            <T.Table>
              <T.Head>
                <tr>
                  <T.Th>Bill</T.Th>
                  <T.Th>Where</T.Th>
                  <T.Th>Guest</T.Th>
                  <T.Th>Status</T.Th>
                  <T.Th>Payment</T.Th>
                  <T.Th align="right">Total</T.Th>
                  <T.Th align="right">Time</T.Th>
                </tr>
              </T.Head>
              <tbody className="divide-y divide-line">
                {rows.map((row) => {
                  const due = Math.max(0, Number(row.totalAmount) - row.paidAmount);
                  const cancelled = row.status === 'CANCELLED' || row.status === 'REJECTED';
                  const methods = Array.from(new Set(row.payments.filter((p) => p.status !== 'PENDING').map((p) => METHOD_LABEL[p.method] || p.method)));
                  return (
                    <tr key={row.id} className="cursor-pointer hover:bg-surface-2/60" onClick={() => setOpenId(row.id)}>
                      <T.Td>
                        <button type="button" className="font-mono text-xs font-medium text-fg hover:underline" onClick={(e) => { e.stopPropagation(); setOpenId(row.id); }}>
                          #{shortId(row.id)}
                        </button>
                        <span className="ml-2 text-2xs text-fg-subtle">{SOURCE_LABEL[row.source] || row.source}</span>
                      </T.Td>
                      <T.Td>
                        {row.table?.name || (row.queueToken ? `Queue #${row.queueToken.tokenNumber}` : SERVICE_LABEL[row.serviceType])}
                        <span className="ml-1.5 text-xs text-fg-subtle">· {row.itemCount} items</span>
                      </T.Td>
                      <T.Td className="max-w-[160px] truncate text-fg-muted">{row.customerName || '—'}</T.Td>
                      <T.Td>
                        <StatusBadge status={row.status} />
                        {row.cancelReason && <span className="ml-2 text-xs text-fg-subtle">{row.cancelReason}</span>}
                      </T.Td>
                      <T.Td>
                        {cancelled ? (
                          row.paidAmount > 0 ? <Badge tone="warning">Refund check</Badge> : <span className="text-fg-subtle">—</span>
                        ) : due > 0.009 ? (
                          <Badge tone="accent">{money(due, currency)} due</Badge>
                        ) : (
                          <Badge tone="success">Paid{methods.length ? ` · ${methods.join(' + ')}` : ''}</Badge>
                        )}
                      </T.Td>
                      <T.Td align="right" className={cx(cancelled && 'text-fg-subtle line-through')}>
                        {money(row.totalAmount, currency)}
                      </T.Td>
                      <T.Td align="right" className="text-xs text-fg-subtle">
                        {status === 'OPEN' ? timeAgo(row.createdAt) : dateTime(row.createdAt)}
                      </T.Td>
                    </tr>
                  );
                })}
              </tbody>
            </T.Table>
          </T.Wrap>
        )}
        {cursor && (
          <div className="border-t border-line p-3 text-center">
            <Button
              loading={loadingMore}
              onClick={async () => {
                setLoadingMore(true);
                try {
                  await load(cursor);
                } finally {
                  setLoadingMore(false);
                }
              }}
            >
              Load more
            </Button>
          </div>
        )}
      </Panel>

      {openId && <OrderDrawer orderId={openId} onClose={() => setOpenId(null)} onChanged={() => void load().catch(() => undefined)} />}
    </div>
  );
}

const ACTION_LABEL: Record<string, string> = {
  'order.create': 'Order created',
  'order.items_added': 'Items added',
  'order.item_voided': 'Item voided',
  'order.discount_applied': 'Discount applied',
  'order.discount_removed': 'Discount removed',
  'payment.recorded': 'Payment received',
  'payment.refunded': 'Refund issued',
  'order.cancelled': 'Order cancelled',
  'order.table_moved': 'Moved table',
  'order.merged': 'Bills merged',
};

function OrderDrawer({ orderId, onClose, onChanged }: { orderId: string; onClose: () => void; onChanged: () => void }) {
  const { workspace } = useWorkspace();
  const toast = useToast();
  const role = workspace?.myRole;
  const currency = workspace?.currencyCode || 'INR';
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | 'pay' | 'discount' | 'cancel' | 'refund' | { void: string }>(null);

  const load = useCallback(async () => {
    try {
      setOrder(await api<OrderDetail>(`/pos/orders/${orderId}`));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this order');
    }
  }, [orderId]);
  useEffect(() => {
    void load();
  }, [load]);

  const update = (next: OrderDetail) => {
    setOrder((current) => ({ ...next, auditTrail: current?.auditTrail }));
    void load();
    onChanged();
  };

  const open = order && !['COMPLETED', 'CANCELLED', 'REJECTED'].includes(order.status);
  const due = order ? dueAmount(order) : 0;
  const kitchenDone = order ? Boolean(order.servedAt) || order.status === 'READY' : false;
  const refundable = order ? order.payments.filter((p) => p.status === 'PAID' || p.status === 'PARTIALLY_REFUNDED') : [];

  return (
    <Dialog
      open
      onClose={onClose}
      variant="drawer"
      title={order ? `Bill #${shortId(order.id)}` : 'Bill'}
      description={order ? `${order.table?.name || SERVICE_LABEL[order.serviceType]} · ${dateTime(order.createdAt)}` : undefined}
      footer={
        order && (
          <>
            <Button size="sm" className="mr-auto" onClick={() => workspace && printReceipt(order, workspace, open ? 'original' : 'duplicate')}>
              <Printer className="h-3.5 w-3.5" aria-hidden /> {open ? 'Print' : 'Reprint'}
            </Button>
            {open && can.discount(role) && (
              <Button size="sm" variant="danger" onClick={() => setDialog('cancel')}>
                Cancel order
              </Button>
            )}
            {open && can.discount(role) && (
              <Button size="sm" onClick={() => setDialog('discount')}>
                Discount
              </Button>
            )}
            {!open && can.refund(role) && refundable.length > 0 && (
              <Button size="sm" variant="danger" onClick={() => setDialog('refund')}>
                Refund
              </Button>
            )}
            {open && can.takePayment(role) && due > 0 && (
              <Button size="sm" variant="accent" onClick={() => setDialog('pay')}>
                Take payment · {money(due, currency)}
              </Button>
            )}
            {open && can.takePayment(role) && due <= 0 && (
              <Button
                size="sm"
                variant="primary"
                disabled={!kitchenDone}
                onClick={async () => {
                  try {
                    update(await api<OrderDetail>(`/pos/orders/${order.id}/close`, { method: 'POST' }));
                    toast.success('Bill closed');
                  } catch (err) {
                    toast.error('Could not close', err instanceof Error ? err.message : undefined);
                  }
                }}
              >
                {kitchenDone ? 'Close bill' : 'Waiting for kitchen'}
              </Button>
            )}
          </>
        )
      }
    >
      {error ? (
        <ErrorNotice message={error} onRetry={load} />
      ) : !order ? (
        <div className="space-y-3">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-32" />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={order.status} />
            <Badge>{SOURCE_LABEL[order.source] || order.source}</Badge>
            {order.customerName && <span className="text-sm text-fg-muted">{order.customerName}</span>}
            {order.customerPhone && <span className="text-sm text-fg-subtle">{order.customerPhone}</span>}
          </div>
          {order.cancelReason && <p className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">Cancelled: {order.cancelReason}</p>}
          {order.deliveryAddress && <p className="text-sm text-fg-muted">Deliver to: {order.deliveryAddress}</p>}

          <section>
            <h3 className="mb-1 text-xs font-medium uppercase tracking-wider text-fg-subtle">Items</h3>
            <OrderLines order={order} currency={currency} onVoid={open && can.discount(role) ? (itemId) => setDialog({ void: itemId }) : undefined} />
          </section>

          <section className="rounded-panel border border-line p-3">
            <OrderTotals order={order} currency={currency} />
          </section>

          {order.payments.some((p) => p.status !== 'PENDING') && (
            <section>
              <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-fg-subtle">Payments</h3>
              <ul className="space-y-1.5 text-sm">
                {order.payments
                  .filter((p) => p.status !== 'PENDING')
                  .map((p) => (
                    <li key={p.id} className="rounded-control border border-line px-3 py-2">
                      <div className="flex items-center justify-between">
                        <span>
                          {METHOD_LABEL[p.method] || p.method}
                          {p.metadata?.reference && <span className="ml-2 text-xs text-fg-subtle">Ref {p.metadata.reference}</span>}
                        </span>
                        <span className="tabular">{money(p.amount, currency)}</span>
                      </div>
                      {p.status !== 'PAID' && <p className="text-xs text-fg-subtle">{p.status.replace('_', ' ').toLowerCase()}</p>}
                      {(p.refunds || []).map((r) => (
                        <p key={r.id} className="flex justify-between text-xs text-danger">
                          <span>Refund · {r.reason}</span>
                          <span className="tabular">−{money(r.amount, currency)}</span>
                        </p>
                      ))}
                    </li>
                  ))}
              </ul>
            </section>
          )}

          {order.auditTrail && order.auditTrail.length > 0 && (
            <section>
              <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-fg-subtle">History</h3>
              <ol className="space-y-2 border-l border-line pl-4 text-sm">
                {order.auditTrail.map((entry) => (
                  <li key={entry.id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-line-strong" aria-hidden />
                    <p className="text-fg">
                      {ACTION_LABEL[entry.action] || entry.action}
                      {entry.after?.reason && <span className="text-fg-muted"> — {entry.after.reason}</span>}
                      {entry.action === 'payment.recorded' && entry.after?.amount !== undefined && (
                        <span className="text-fg-muted"> — {METHOD_LABEL[entry.after.method] || entry.after.method} {money(entry.after.amount, currency)}</span>
                      )}
                    </p>
                    <p className="text-xs text-fg-subtle">
                      {dateTime(entry.createdAt)} · {entry.user?.email || 'system'}
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      )}

      {order && (
        <>
          <PaymentDialog order={order} currency={currency} open={dialog === 'pay'} onClose={() => setDialog(null)} onPaid={(next, change) => { update(next); if (change > 0) toast.info('Give change', money(change, currency)); }} />
          <DiscountDialog order={order} currency={currency} open={dialog === 'discount'} onClose={() => setDialog(null)} onSaved={update} />
          <ReasonDialog
            open={dialog === 'cancel'}
            onClose={() => setDialog(null)}
            title="Cancel this order?"
            description="Collected money stays on record; refund it after cancelling."
            confirmLabel="Cancel order"
            suggestions={['Guest left', 'Duplicate order', 'Item unavailable', 'Entered by mistake']}
            onConfirm={async (reason) => {
              const result = await api<{ order: OrderDetail; refundDue: number }>(`/pos/orders/${order.id}/cancel`, { method: 'POST', body: { reason } });
              update(result.order);
              if (result.refundDue > 0) toast.info('Refund due', money(result.refundDue, currency));
            }}
          />
          <ReasonDialog
            open={Boolean(dialog && typeof dialog === 'object')}
            onClose={() => setDialog(null)}
            title="Void this item?"
            confirmLabel="Void item"
            suggestions={['Wrong item', 'Guest changed mind', 'Quality issue']}
            onConfirm={async (reason) => {
              if (!dialog || typeof dialog !== 'object') return;
              update(await api<OrderDetail>(`/pos/orders/${order.id}/items/${dialog.void}`, { method: 'DELETE', body: { reason } }));
            }}
          />
          <RefundDialog order={order} currency={currency} open={dialog === 'refund'} onClose={() => setDialog(null)} onDone={update} />
        </>
      )}
    </Dialog>
  );
}

function RefundDialog({ order, open, onClose, onDone, currency }: { order: OrderDetail; open: boolean; onClose: () => void; onDone: (order: OrderDetail) => void; currency: string }) {
  const payments = order.payments.filter((p) => p.status === 'PAID' || p.status === 'PARTIALLY_REFUNDED');
  const [paymentId, setPaymentId] = useState('');
  const [amount, setAmount] = useState('');
  const [key, setKey] = useState(newKey);
  const selected = payments.find((p) => p.id === paymentId) || payments[0];
  const refundable = selected ? Number(selected.amount) - (selected.refunds || []).reduce((s, r) => s + Number(r.amount), 0) : 0;

  useEffect(() => {
    if (!open) return;
    setPaymentId(payments[0]?.id || '');
    setKey(newKey());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    setAmount(refundable > 0 ? refundable.toFixed(2) : '');
  }, [refundable]);

  return (
    <ReasonDialog
      open={open}
      onClose={onClose}
      title="Refund at the counter"
      description="Hand the money back, then record it here. Online refunds need the payment gateway, which is not connected."
      confirmLabel={`Refund ${Number(amount) > 0 ? money(Number(amount), currency) : ''}`}
      suggestions={['Order cancelled', 'Quality complaint', 'Overcharged']}
      onConfirm={async (reason) => {
        if (!selected) throw new Error('Choose a payment');
        const result = await api<{ order: OrderDetail }>(`/pos/orders/${order.id}/refunds`, {
          method: 'POST',
          body: { paymentId: selected.id, amount: Number(amount), reason, idempotencyKey: key },
        });
        setKey(newKey());
        onDone(result.order);
      }}
    >
      <Field label="Payment">
        {(props) => (
          <Select {...props} value={selected?.id || ''} onChange={(e) => setPaymentId(e.target.value)}>
            {payments.map((p) => (
              <option key={p.id} value={p.id}>
                {METHOD_LABEL[p.method] || p.method} · {money(p.amount, currency)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Amount" hint={`Up to ${money(refundable, currency)} on this payment`}>
        {(props) => <Input {...props} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />}
      </Field>
    </ReasonDialog>
  );
}
