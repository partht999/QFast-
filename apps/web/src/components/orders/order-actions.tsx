'use client';

import { useEffect, useMemo, useState } from 'react';
import { Banknote, CreditCard, Smartphone } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Badge, Button, Field, Input, Segmented, Textarea, cx } from '@/components/ui/primitives';
import { api, newKey } from '@/lib/session';
import { METHOD_LABEL, money, STATUS_LABEL } from '@/lib/format';
import { lineName } from '@/lib/order-line';

export type OrderDetail = {
  id: string;
  status: string;
  source: string;
  serviceType: string;
  customerName?: string | null;
  customerPhone?: string | null;
  createdAt: string;
  servedAt?: string | null;
  subtotal: string | number;
  discountAmount: string | number;
  discountKind?: 'PERCENT' | 'FLAT' | null;
  discountValue?: string | number | null;
  discountReason?: string | null;
  taxAmount: string | number;
  tipAmount: string | number;
  totalAmount: string | number;
  cancelReason?: string | null;
  guestCount?: number | null;
  deliveryAddress?: string | null;
  table?: { id: string; name: string } | null;
  queueToken?: { tokenNumber: number } | null;
  items: Array<{
    id: string;
    menuItemId: string;
    quantity: number;
    unitPrice: string | number;
    totalPrice: string | number;
    addons: unknown;
    specialNote?: string | null;
    voidedAt?: string | null;
    voidReason?: string | null;
    menuItem: { name: string; isVeg?: boolean };
  }>;
  payments: Array<{
    id: string;
    status: string;
    method: string;
    amount: string | number;
    paidAt?: string | null;
    metadata?: any;
    refunds?: Array<{ id: string; amount: string | number; reason?: string | null; createdAt: string }>;
  }>;
  auditTrail?: Array<{ id: string; action: string; createdAt: string; after?: any; user?: { email: string } | null }>;
};

export function paidAmount(order: Pick<OrderDetail, 'payments'>) {
  return order.payments.filter((p) => p.status === 'PAID' || p.status === 'PARTIALLY_REFUNDED' || p.status === 'REFUNDED').reduce((sum, p) => sum + Number(p.amount), 0);
}

export function refundedAmount(order: Pick<OrderDetail, 'payments'>) {
  return order.payments.reduce((sum, p) => sum + (p.refunds || []).reduce((s, r) => s + Number(r.amount), 0), 0);
}

export function dueAmount(order: OrderDetail) {
  if (['CANCELLED', 'REJECTED'].includes(order.status)) return 0;
  return Math.max(0, Math.round((Number(order.totalAmount) - paidAmount(order)) * 100) / 100);
}

export function statusTone(status: string): 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info' {
  if (status === 'READY') return 'success';
  if (status === 'PREPARING' || status === 'ACCEPTED') return 'info';
  if (status === 'PENDING') return 'accent';
  if (status === 'CANCELLED' || status === 'REJECTED') return 'danger';
  return 'neutral';
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={statusTone(status)}>{STATUS_LABEL[status] || status}</Badge>;
}

export function OrderTotals({ order, currency }: { order: OrderDetail; currency?: string }) {
  const paid = paidAmount(order);
  const refunded = refundedAmount(order);
  const due = dueAmount(order);
  const row = (label: React.ReactNode, value: React.ReactNode, className?: string) => (
    <div className={cx('flex items-baseline justify-between gap-3', className)}>
      <dt>{label}</dt>
      <dd className="tabular">{value}</dd>
    </div>
  );
  return (
    <dl className="space-y-1 text-sm text-fg-muted">
      {row('Subtotal', money(order.subtotal, currency))}
      {Number(order.discountAmount) > 0 &&
        row(
          <span>
            Discount{order.discountKind === 'PERCENT' ? ` (${Number(order.discountValue)}%)` : ''}
            {order.discountReason && <span className="block text-2xs text-fg-subtle">{order.discountReason}</span>}
          </span>,
          `−${money(order.discountAmount, currency)}`,
          'text-success',
        )}
      {row('Tax', money(order.taxAmount, currency))}
      {Number(order.tipAmount) > 0 && row('Tip', money(order.tipAmount, currency))}
      {row('Total', money(order.totalAmount, currency), 'pt-1 text-base font-semibold text-fg')}
      {paid > 0 && row('Paid', money(paid, currency))}
      {refunded > 0 && row('Refunded', `−${money(refunded, currency)}`, 'text-danger')}
      {due > 0 && !['COMPLETED'].includes(order.status) && row('Due', money(due, currency), 'font-semibold text-accent-hover')}
    </dl>
  );
}

// ── Payment ───────────────────────────────────────────────────────────────────

const METHODS = [
  { value: 'CASH' as const, label: 'Cash', icon: Banknote },
  { value: 'UPI_AT_COUNTER' as const, label: 'UPI', icon: Smartphone },
  { value: 'CARD_AT_COUNTER' as const, label: 'Card', icon: CreditCard },
];

function cashSuggestions(due: number) {
  const values = new Set<number>([due]);
  for (const step of [50, 100, 500, 2000]) {
    const rounded = Math.ceil(due / step) * step;
    if (rounded > due) values.add(rounded);
  }
  return Array.from(values).sort((a, b) => a - b).slice(0, 4);
}

/**
 * Collect one or more tenders. Stays open after a partial payment so a bill can
 * be split across cash, UPI and card. The server decides the applied amount.
 */
export function PaymentDialog({
  order,
  open,
  onClose,
  onPaid,
  currency,
}: {
  order: OrderDetail;
  open: boolean;
  onClose: () => void;
  onPaid: (order: OrderDetail, change: number) => void;
  currency?: string;
}) {
  const due = dueAmount(order);
  const [method, setMethod] = useState<'CASH' | 'UPI_AT_COUNTER' | 'CARD_AT_COUNTER'>('CASH');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState(newKey);
  const [lastChange, setLastChange] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setAmount(due ? due.toFixed(2) : '');
    setError(null);
    setReference('');
    setKey(newKey());
  }, [open, due]);
  useEffect(() => {
    if (open) setLastChange(null);
  }, [open]);

  const value = Number(amount);
  const invalid = !(value > 0) || (method !== 'CASH' && value > due + 0.001);
  const change = method === 'CASH' && value > due ? value - due : 0;

  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (invalid || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ order: OrderDetail; change: number }>(`/pos/orders/${order.id}/payments`, {
        method: 'POST',
        body: { method, amount: value, idempotencyKey: key, reference: reference || undefined },
      });
      setKey(newKey());
      setLastChange(result.change);
      onPaid(result.order, result.change);
      if (dueAmount(result.order) <= 0) onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment could not be recorded');
    } finally {
      setBusy(false);
    }
  };

  const paidRows = order.payments.filter((p) => p.status === 'PAID');
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Take payment · ${money(due, currency)} due`}
      description="Record each tender as it is received. Split a bill by recording more than one."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {paidRows.length ? 'Done' : 'Cancel'}
          </Button>
          <Button variant="accent" size="lg" loading={busy} disabled={invalid} onClick={() => submit()}>
            Record {method === 'CASH' ? 'cash' : METHOD_LABEL[method]} {value > 0 ? money(Math.min(value, due), currency) : ''}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {paidRows.length > 0 && (
          <ul className="space-y-1 rounded-control border border-line bg-surface-2 px-3 py-2 text-sm">
            {paidRows.map((p) => (
              <li key={p.id} className="flex justify-between">
                <span className="text-fg-muted">{METHOD_LABEL[p.method] || p.method} received</span>
                <span className="tabular">{money(p.amount, currency)}</span>
              </li>
            ))}
          </ul>
        )}
        {lastChange !== null && lastChange > 0 && (
          <div role="status" className="rounded-control bg-success-soft px-3 py-2 text-sm font-medium text-success">
            Give change: {money(lastChange, currency)}
          </div>
        )}
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Payment method">
          {METHODS.map(({ value: m, label, icon: Icon }) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={method === m}
              onClick={() => {
                setMethod(m);
                if (m !== 'CASH' && Number(amount) > due) setAmount(due.toFixed(2));
              }}
              className={cx(
                'flex h-16 flex-col items-center justify-center gap-1 rounded-control border text-sm font-medium transition-colors',
                method === m ? 'border-accent bg-accent-soft text-accent-hover' : 'border-line-strong text-fg-muted hover:bg-surface-2',
              )}
            >
              <Icon className="h-5 w-5" aria-hidden />
              {label}
            </button>
          ))}
        </div>
        <Field label={method === 'CASH' ? 'Amount received' : 'Amount'} hint={method !== 'CASH' ? 'Card and UPI cannot exceed the amount due.' : undefined}>
          {(props) => (
            <Input {...props} data-autofocus inputMode="decimal" className="tabular h-12 text-lg" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
          )}
        </Field>
        {method === 'CASH' && due > 0 && (
          <div className="flex flex-wrap gap-2">
            {cashSuggestions(due).map((suggestion) => (
              <Button key={suggestion} size="sm" onClick={() => setAmount(suggestion.toFixed(2))}>
                {money(suggestion, currency)}
              </Button>
            ))}
          </div>
        )}
        {change > 0 && <p className="text-sm text-fg-muted">Change to return: <span className="tabular font-semibold text-fg">{money(change, currency)}</span></p>}
        {method !== 'CASH' && (
          <Field label="Reference (optional)" hint="Last digits of the card slip or UPI transaction ID">
            {(props) => <Input {...props} value={reference} maxLength={80} onChange={(e) => setReference(e.target.value)} />}
          </Field>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </form>
    </Dialog>
  );
}

// ── Discount ─────────────────────────────────────────────────────────────────

export function DiscountDialog({ order, open, onClose, onSaved, currency }: { order: OrderDetail; open: boolean; onClose: () => void; onSaved: (order: OrderDetail) => void; currency?: string }) {
  const [kind, setKind] = useState<'PERCENT' | 'FLAT'>('PERCENT');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setKind(order.discountKind || 'PERCENT');
    setValue(order.discountValue ? String(Number(order.discountValue)) : '');
    setReason(order.discountReason || '');
    setError(null);
  }, [open, order.discountKind, order.discountValue, order.discountReason]);

  const preview = useMemo(() => {
    const v = Number(value);
    if (!(v > 0)) return 0;
    const subtotal = Number(order.subtotal);
    return kind === 'PERCENT' ? Math.round(subtotal * v) / 100 : Math.min(v, subtotal);
  }, [kind, value, order.subtotal]);

  const save = async (remove = false) => {
    if (!reason.trim()) {
      setError('A reason is required. It is kept in the audit log.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body = remove ? { reason: reason.trim() } : { kind, value: Number(value), reason: reason.trim() };
      onSaved(await api<OrderDetail>(`/pos/orders/${order.id}/discount`, { method: 'PATCH', body }));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Discount could not be saved');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title="Discount"
      description={`Subtotal ${money(order.subtotal, currency)}. Tax is recalculated on the discounted amount.`}
      footer={
        <>
          {Number(order.discountAmount) > 0 && (
            <Button variant="danger" onClick={() => save(true)} disabled={busy} className="mr-auto">
              Remove
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} disabled={!(Number(value) > 0)} onClick={() => save(false)}>
            Apply {preview > 0 ? `−${money(preview, currency)}` : ''}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented<'PERCENT' | 'FLAT'> label="Discount type" value={kind} onChange={setKind} options={[{ value: 'PERCENT', label: 'Percent' }, { value: 'FLAT', label: 'Amount' }]} />
        <Field label={kind === 'PERCENT' ? 'Percent off' : 'Amount off'}>
          {(props) => <Input {...props} data-autofocus inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ''))} />}
        </Field>
        <Field label="Reason" error={error}>
          {(props) => <Input {...props} value={reason} maxLength={200} placeholder="e.g. Regular guest, service delay" onChange={(e) => setReason(e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  );
}

// ── Reason prompt (void, cancel, refund) ─────────────────────────────────────

export function ReasonDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  onConfirm,
  suggestions = [],
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  confirmLabel: string;
  onConfirm: (reason: string) => Promise<void>;
  suggestions?: string[];
  children?: React.ReactNode;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open]);
  const submit = async () => {
    if (!reason.trim()) {
      setError('Enter a reason.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep
          </Button>
          <Button variant="danger" loading={busy} onClick={submit}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {children}
        {suggestions.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((s) => (
              <Button key={s} size="sm" variant={reason === s ? 'primary' : 'secondary'} onClick={() => setReason(s)}>
                {s}
              </Button>
            ))}
          </div>
        )}
        <Field label="Reason" error={error} hint="Saved to the audit log with your name.">
          {(props) => <Textarea {...props} data-autofocus value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  );
}

// ── Lines ────────────────────────────────────────────────────────────────────

export function OrderLines({ order, currency, onVoid }: { order: OrderDetail; currency?: string; onVoid?: (itemId: string) => void }) {
  return (
    <ul className="divide-y divide-line">
      {order.items.map((item) => {
        const voided = Boolean(item.voidedAt);
        return (
          <li key={item.id} className="flex items-start gap-3 py-2 text-sm">
            <span className={cx('tabular w-6 shrink-0 text-fg-subtle', voided && 'line-through')}>{item.quantity}×</span>
            <div className="min-w-0 flex-1">
              <p className={cx('text-fg', voided && 'text-fg-subtle line-through')}>{lineName(item.menuItem?.name, item.addons)}</p>
              {item.specialNote && <p className="text-xs text-fg-subtle">“{item.specialNote}”</p>}
              {voided && <p className="text-xs text-danger">Voided: {item.voidReason}</p>}
            </div>
            <span className={cx('tabular shrink-0', voided ? 'text-fg-subtle line-through' : 'text-fg')}>{money(item.totalPrice, currency)}</span>
            {onVoid && !voided && (
              <button type="button" onClick={() => onVoid(item.id)} className="shrink-0 rounded px-1.5 text-xs text-fg-subtle hover:bg-danger-soft hover:text-danger" aria-label={`Void ${item.menuItem?.name}`}>
                Void
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
