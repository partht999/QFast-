'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, Printer, Search, Trash2, Utensils } from 'lucide-react';
import { useToast } from '@/components/ui/toast';
import { Dialog } from '@/components/ui/dialog';
import { Badge, Button, Empty, ErrorNotice, Input, Segmented, Skeleton, cx } from '@/components/ui/primitives';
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
import { money, shortId, timeAgo } from '@/lib/format';
import { printReceipt } from '@/lib/receipt';
import { useBusinessEvents } from '@/lib/realtime';

type MenuItem = {
  id: string;
  name: string;
  price: string;
  taxRate: string;
  isVeg: boolean;
  isAvailable: boolean;
  description?: string | null;
  variants: Array<{ id: string; name: string; price: string; isDefault: boolean }>;
  addons: Array<{ id: string; name: string; price: string; isRequired: boolean }>;
};
type Category = { id: string; name: string; items: MenuItem[] };
type FloorTable = {
  id: string;
  name: string;
  capacity: number;
  state: 'FREE' | 'OCCUPIED' | 'SERVED';
  order: { id: string; status: string; totalAmount: string; paidAmount: number; itemCount: number; guestCount?: number | null; openedAt: string } | null;
};
type CartLine = { key: string; item: MenuItem; quantity: number; variantId?: string; addonIds: string[]; note?: string };
type Service = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';

function linePrice(line: CartLine) {
  const variant = line.item.variants.find((v) => v.id === line.variantId);
  const base = Number(variant ? variant.price : line.item.price);
  const addons = line.item.addons.filter((a) => line.addonIds.includes(a.id)).reduce((sum, a) => sum + Number(a.price), 0);
  return (base + addons) * line.quantity;
}

function lineLabel(line: CartLine) {
  const parts = [line.item.variants.find((v) => v.id === line.variantId)?.name, ...line.item.addons.filter((a) => line.addonIds.includes(a.id)).map((a) => a.name)].filter(Boolean);
  return parts.join(', ');
}

export default function PosPage() {
  const { workspace } = useWorkspace();
  const toast = useToast();
  const businessId = workspace?.id;
  const currency = workspace?.currencyCode || 'INR';
  const role = workspace?.myRole;

  const [categories, setCategories] = useState<Category[] | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [service, setService] = useState<Service>('DINE_IN');
  const [table, setTable] = useState<FloorTable | null>(null);
  const [guests, setGuests] = useState('');
  const [customer, setCustomer] = useState({ name: '', phone: '', address: '' });
  const [cart, setCart] = useState<CartLine[]>([]);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [sending, setSending] = useState(false);
  const [sendKey, setSendKey] = useState(newKey);
  const [dialog, setDialog] = useState<null | 'table' | 'pay' | 'discount' | 'cancel' | 'ticket' | { void: string } | { modifiers: MenuItem }>(null);
  const [floor, setFloor] = useState<FloorTable[] | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const loadMenu = useCallback(async () => {
    if (!businessId) return;
    try {
      setCategories(await api<Category[]>(`/menu/${businessId}/sellable`));
      setMenuError(null);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Could not load the menu');
    }
  }, [businessId]);

  const loadFloor = useCallback(async () => {
    if (!businessId) return;
    try {
      setFloor(await api<FloorTable[]>(`/pos/${businessId}/floor`));
    } catch {
      /* the picker shows its own empty state */
    }
  }, [businessId]);

  // The bill on screen. Realtime refetches read this ref, never a captured
  // `order`, so a refetch that resolves after "New order" cannot bring it back.
  const orderIdRef = useRef<string | null>(null);
  useEffect(() => {
    orderIdRef.current = order?.id || null;
  }, [order?.id]);

  const refreshOrder = useCallback(async () => {
    const id = orderIdRef.current;
    if (!id) return;
    try {
      const fresh = await api<OrderDetail>(`/pos/orders/${id}`);
      if (orderIdRef.current === id) setOrder(fresh);
    } catch {}
  }, []);

  useEffect(() => {
    void loadMenu();
    void loadFloor();
  }, [loadMenu, loadFloor]);

  useBusinessEvents(businessId, ['order:new', 'order:updated', 'table:updated'], () => {
    void loadFloor();
    void refreshOrder();
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const items = useMemo(() => {
    const all = (categories || []).flatMap((c) => c.items.map((item) => ({ ...item, categoryId: c.id })));
    const q = query.trim().toLowerCase();
    return all.filter((item) => (activeCategory === 'all' || item.categoryId === activeCategory) && (!q || item.name.toLowerCase().includes(q)));
  }, [categories, activeCategory, query]);

  const cartTotal = cart.reduce((sum, line) => sum + linePrice(line), 0);
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);

  const addToCart = (item: MenuItem, variantId?: string, addonIds: string[] = []) => {
    setCart((lines) => {
      const sameKey = `${item.id}|${variantId || ''}|${[...addonIds].sort().join(',')}`;
      const existing = lines.find((line) => line.key === sameKey && !line.note);
      if (existing) return lines.map((line) => (line === existing ? { ...line, quantity: Math.min(50, line.quantity + 1) } : line));
      return [...lines, { key: sameKey, item, quantity: 1, variantId, addonIds }];
    });
  };

  const pick = (item: MenuItem) => {
    if (!item.isAvailable) return;
    if (item.variants.length || item.addons.length) setDialog({ modifiers: item });
    else addToCart(item);
  };

  const changeQty = (index: number, delta: number) =>
    setCart((lines) => lines.flatMap((line, i) => (i !== index ? [line] : line.quantity + delta <= 0 ? [] : [{ ...line, quantity: Math.min(50, line.quantity + delta) }])));

  const startNew = () => {
    orderIdRef.current = null;
    setOrder(null);
    setCart([]);
    setTable(null);
    setGuests('');
    setCustomer({ name: '', phone: '', address: '' });
    setSendKey(newKey());
  };

  const chooseTable = async (row: FloorTable) => {
    setDialog(null);
    setService('DINE_IN');
    setTable(row);
    if (row.order) {
      try {
        setOrder(await api<OrderDetail>(`/pos/orders/${row.order.id}`));
      } catch (err) {
        toast.error('Could not open that bill', err instanceof Error ? err.message : undefined);
      }
    } else {
      setOrder(null);
    }
  };

  const send = async () => {
    if (!businessId || !cart.length) return;
    if (!order && service === 'DINE_IN' && !table) {
      setDialog('table');
      return;
    }
    setSending(true);
    const lines = cart.map((line) => ({ menuItemId: line.item.id, quantity: line.quantity, variantId: line.variantId, addonIds: line.addonIds, specialNote: line.note }));
    try {
      let next: OrderDetail;
      if (order && !closed) {
        next = await api<OrderDetail>(`/pos/orders/${order.id}/items`, { method: 'POST', body: { items: lines, idempotencyKey: sendKey } });
      } else {
        const result = await api<{ order: OrderDetail; appended: boolean }>(`/pos/${businessId}/orders`, {
          method: 'POST',
          body: {
            serviceType: service,
            tableId: service === 'DINE_IN' ? table?.id : undefined,
            guestCount: guests ? Number(guests) : undefined,
            customerName: customer.name || undefined,
            customerPhone: customer.phone || undefined,
            deliveryAddress: service === 'DELIVERY' ? customer.address : undefined,
            idempotencyKey: sendKey,
            items: lines,
          },
        });
        next = result.order;
        if (result.appended) toast.info('Added to the running bill', `${next.table?.name} already had an open bill.`);
      }
      setOrder(next);
      setCart([]);
      setSendKey(newKey());
      toast.success('Sent to kitchen', `${cartCount} item${cartCount === 1 ? '' : 's'}`);
      void loadFloor();
    } catch (err) {
      toast.error('Not sent', err instanceof Error ? err.message : undefined);
    } finally {
      setSending(false);
    }
  };

  const closeBill = async () => {
    if (!order) return;
    try {
      const closed = await api<OrderDetail>(`/pos/orders/${order.id}/close`, { method: 'POST' });
      toast.success('Bill closed', `#${shortId(closed.id)} · ${money(closed.totalAmount, currency)}`);
      startNew();
      void loadFloor();
    } catch (err) {
      toast.error('Could not close the bill', err instanceof Error ? err.message : undefined);
    }
  };

  const due = order ? dueAmount(order) : 0;
  const closed = order ? ['COMPLETED', 'CANCELLED', 'REJECTED'].includes(order.status) : false;
  const kitchenDone = order ? Boolean(order.servedAt) || order.status === 'READY' : false;

  const ticket = (
    <TicketPanel
      currency={currency}
      service={service}
      onService={(value) => {
        if (order) return;
        setService(value);
        if (value !== 'DINE_IN') setTable(null);
      }}
      table={table}
      onPickTable={() => {
        void loadFloor();
        setDialog('table');
      }}
      guests={guests}
      onGuests={setGuests}
      customer={customer}
      onCustomer={setCustomer}
      order={order}
      cart={cart}
      cartTotal={cartTotal}
      onQty={changeQty}
      onNote={(index, note) => setCart((lines) => lines.map((line, i) => (i === index ? { ...line, note } : line)))}
      onClearCart={() => setCart([])}
      onVoid={can.discount(role) && !closed ? (itemId) => setDialog({ void: itemId }) : undefined}
      actions={
        <div className="space-y-2">
          {cart.length > 0 && (
            <Button variant="accent" size="lg" className="w-full" loading={sending} onClick={send}>
              {order && !closed ? 'Add to bill' : 'Send to kitchen'} · {cartCount} item{cartCount === 1 ? '' : 's'}
            </Button>
          )}
          {order && closed && (
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={() => workspace && printReceipt(order, workspace, 'duplicate')}>
                <Printer className="h-3.5 w-3.5" aria-hidden /> Reprint
              </Button>
              <Button variant="primary" onClick={startNew}>
                New order
              </Button>
            </div>
          )}
          {order && !closed && cart.length === 0 && (
            <>
              {can.takePayment(role) && due > 0 && (
                <Button variant="accent" size="lg" className="w-full" onClick={() => setDialog('pay')}>
                  Take payment · {money(due, currency)}
                </Button>
              )}
              {can.takePayment(role) && due <= 0 && (
                <Button variant="primary" size="lg" className="w-full" disabled={!kitchenDone} onClick={closeBill} title={kitchenDone ? undefined : 'The kitchen has not finished this order'}>
                  {kitchenDone ? 'Close bill' : 'Paid · waiting for kitchen'}
                </Button>
              )}
              <div className="grid grid-cols-3 gap-2">
                {can.discount(role) && (
                  <Button size="sm" onClick={() => setDialog('discount')}>
                    Discount
                  </Button>
                )}
                <Button size="sm" onClick={() => workspace && printReceipt(order, workspace)}>
                  <Printer className="h-3.5 w-3.5" aria-hidden /> Print
                </Button>
                {can.discount(role) && (
                  <Button size="sm" variant="danger" onClick={() => setDialog('cancel')}>
                    Cancel
                  </Button>
                )}
              </div>
            </>
          )}
          {(order || cart.length > 0) && (
            <Button variant="ghost" size="sm" className="w-full" onClick={startNew}>
              New order
            </Button>
          )}
        </div>
      }
    />
  );

  if (!businessId) return null;

  return (
    <div className="flex h-full min-h-0">
      <section aria-label="Menu" className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
            <Input
              ref={searchRef}
              type="search"
              aria-label="Search dishes"
              placeholder="Search dishes  ( / )"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && items[0]) {
                  pick(items[0]);
                  setQuery('');
                }
              }}
              className="h-10 pl-9"
            />
          </div>
          <Button variant={table ? 'secondary' : 'primary'} className="h-10" onClick={() => { void loadFloor(); setDialog('table'); }} disabled={Boolean(order)}>
            <Utensils className="h-4 w-4" aria-hidden />
            {table ? table.name : 'Tables'}
          </Button>
        </div>
        <nav aria-label="Categories" className="flex gap-1.5 overflow-x-auto border-b border-line bg-surface px-4 py-2">
          {[{ id: 'all', name: 'All' }, ...(categories || [])].map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={activeCategory === c.id}
              onClick={() => setActiveCategory(c.id)}
              className={cx(
                'h-8 shrink-0 rounded-full px-3 text-sm transition-colors',
                activeCategory === c.id ? 'bg-fg text-white' : 'bg-surface-2 text-fg-muted hover:text-fg',
              )}
            >
              {c.name}
            </button>
          ))}
        </nav>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-28 lg:pb-4">
          {menuError ? (
            <ErrorNotice message={menuError} onRetry={loadMenu} />
          ) : !categories ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 12 }, (_, i) => (
                <Skeleton key={i} className="h-24" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <Empty
              title={query ? `No dish matches “${query}”` : 'No dishes yet'}
              description={query ? 'Try a shorter search.' : 'Add categories and dishes in the menu editor to start selling.'}
            />
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {items.map((item) => {
                const inCart = cart.filter((l) => l.item.id === item.id).reduce((s, l) => s + l.quantity, 0);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => pick(item)}
                      disabled={!item.isAvailable}
                      className={cx(
                        'relative flex h-full min-h-[92px] w-full flex-col justify-between rounded-panel border bg-surface p-3 text-left transition-colors',
                        item.isAvailable ? 'border-line hover:border-accent/50 active:bg-accent-soft' : 'cursor-not-allowed border-line opacity-50',
                        inCart > 0 && 'border-accent/60 ring-1 ring-accent/30',
                      )}
                    >
                      <span className="flex items-start gap-1.5">
                        <span aria-label={item.isVeg ? 'Vegetarian' : 'Non-vegetarian'} className={cx('mt-1 h-2.5 w-2.5 shrink-0 rounded-sm border', item.isVeg ? 'border-success bg-success/20' : 'border-danger bg-danger/20')} />
                        <span className="line-clamp-2 text-sm font-medium leading-snug text-fg">{item.name}</span>
                      </span>
                      <span className="mt-2 flex items-center justify-between">
                        <span className="tabular text-sm text-fg-muted">{money(item.price, currency)}</span>
                        {!item.isAvailable ? <Badge>Sold out</Badge> : item.variants.length + item.addons.length > 0 ? <span className="text-2xs text-fg-subtle">Options</span> : null}
                      </span>
                      {inCart > 0 && <span className="tabular absolute right-2 top-2 rounded-full bg-accent px-1.5 text-2xs font-semibold text-white">{inCart}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <aside aria-label="Ticket" className="hidden w-[380px] shrink-0 flex-col border-l border-line bg-surface lg:flex">
        {ticket}
      </aside>

      <div className="fixed inset-x-0 bottom-14 z-30 border-t border-line bg-surface p-3 md:bottom-0 lg:hidden">
        <Button variant="accent" size="lg" className="w-full justify-between" onClick={() => setDialog('ticket')}>
          <span>{order ? `Bill #${shortId(order.id)}` : `${cartCount} item${cartCount === 1 ? '' : 's'}`}</span>
          <span className="tabular">{money(order ? Number(order.totalAmount) + cartTotal : cartTotal, currency)}</span>
        </Button>
      </div>
      <Dialog open={dialog === 'ticket'} onClose={() => setDialog(null)} variant="drawer" title="Ticket">
        <div className="-mx-5 -my-4 flex h-full flex-col">{ticket}</div>
      </Dialog>

      <TablePicker open={dialog === 'table'} onClose={() => setDialog(null)} tables={floor} onPick={chooseTable} currency={currency} />

      {dialog && typeof dialog === 'object' && 'modifiers' in dialog && (
        <ModifierDialog
          item={dialog.modifiers}
          currency={currency}
          onClose={() => setDialog(null)}
          onAdd={(variantId, addonIds) => {
            addToCart(dialog.modifiers, variantId, addonIds);
            setDialog(null);
          }}
        />
      )}

      {order && (
        <>
          <PaymentDialog
            order={order}
            currency={currency}
            open={dialog === 'pay'}
            onClose={() => setDialog(null)}
            onPaid={(next, change) => {
              setOrder(next);
              if (change > 0) toast.info('Give change', money(change, currency));
            }}
          />
          <DiscountDialog order={order} currency={currency} open={dialog === 'discount'} onClose={() => setDialog(null)} onSaved={setOrder} />
          <ReasonDialog
            open={dialog === 'cancel'}
            onClose={() => setDialog(null)}
            title={`Cancel bill #${shortId(order.id)}?`}
            description={order.payments.some((p) => p.status === 'PAID') ? 'Money already collected stays on record. A manager refunds it from Orders.' : 'The kitchen ticket is withdrawn.'}
            confirmLabel="Cancel order"
            suggestions={['Guest left', 'Duplicate order', 'Item unavailable', 'Entered by mistake']}
            onConfirm={async (reason) => {
              const result = await api<{ order: OrderDetail; refundDue: number }>(`/pos/orders/${order.id}/cancel`, { method: 'POST', body: { reason } });
              toast.success('Order cancelled', result.refundDue > 0 ? `Refund due: ${money(result.refundDue, currency)}` : undefined);
              startNew();
              void loadFloor();
            }}
          />
          <ReasonDialog
            open={Boolean(dialog && typeof dialog === 'object' && 'void' in dialog)}
            onClose={() => setDialog(null)}
            title="Void this item?"
            description="It is removed from the bill and the totals are recalculated."
            confirmLabel="Void item"
            suggestions={['Wrong item', 'Guest changed mind', 'Quality issue', 'Out of stock']}
            onConfirm={async (reason) => {
              if (!dialog || typeof dialog !== 'object' || !('void' in dialog)) return;
              setOrder(await api<OrderDetail>(`/pos/orders/${order.id}/items/${dialog.void}`, { method: 'DELETE', body: { reason } }));
            }}
          />
        </>
      )}
    </div>
  );
}

function TicketPanel(props: {
  currency: string;
  service: Service;
  onService: (value: Service) => void;
  table: FloorTable | null;
  onPickTable: () => void;
  guests: string;
  onGuests: (value: string) => void;
  customer: { name: string; phone: string; address: string };
  onCustomer: (value: { name: string; phone: string; address: string }) => void;
  order: OrderDetail | null;
  cart: CartLine[];
  cartTotal: number;
  onQty: (index: number, delta: number) => void;
  onNote: (index: number, note: string) => void;
  onClearCart: () => void;
  onVoid?: (itemId: string) => void;
  actions: React.ReactNode;
}) {
  const { order, cart, currency } = props;
  const [noteFor, setNoteFor] = useState<number | null>(null);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-3 border-b border-line p-4">
        {order ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold">
                {order.table?.name || (order.serviceType === 'DELIVERY' ? 'Delivery' : 'Takeaway')} · #{shortId(order.id)}
              </p>
              <p className="text-xs text-fg-subtle">
                Opened {timeAgo(order.createdAt) === 'just now' ? 'just now' : `${timeAgo(order.createdAt)} ago`}{order.customerName ? ` · ${order.customerName}` : ''}
              </p>
            </div>
            <StatusBadge status={order.status} />
          </div>
        ) : (
          <>
            <Segmented
              label="Order type"
              value={props.service}
              onChange={props.onService}
              options={[
                { value: 'DINE_IN', label: 'Dine-in' },
                { value: 'TAKEAWAY', label: 'Takeaway' },
                { value: 'DELIVERY', label: 'Delivery' },
              ]}
            />
            {props.service === 'DINE_IN' ? (
              <div className="flex gap-2">
                <Button className="flex-1 justify-start" onClick={props.onPickTable}>
                  <Utensils className="h-4 w-4" aria-hidden /> {props.table ? props.table.name : 'Choose table'}
                </Button>
                <Input aria-label="Guests" inputMode="numeric" placeholder="Guests" className="w-24" value={props.guests} onChange={(e) => props.onGuests(e.target.value.replace(/\D/g, '').slice(0, 3))} />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Input aria-label="Customer name" placeholder="Name" value={props.customer.name} onChange={(e) => props.onCustomer({ ...props.customer, name: e.target.value })} />
                <Input aria-label="Customer phone" placeholder={props.service === 'DELIVERY' ? 'Phone (required)' : 'Phone'} inputMode="tel" value={props.customer.phone} onChange={(e) => props.onCustomer({ ...props.customer, phone: e.target.value })} />
                {props.service === 'DELIVERY' && (
                  <Input aria-label="Delivery address" placeholder="Delivery address (required)" className="col-span-2" value={props.customer.address} onChange={(e) => props.onCustomer({ ...props.customer, address: e.target.value })} />
                )}
              </div>
            )}
          </>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4">
        {order && (
          <div className="py-2">
            <p className="pt-1 text-2xs font-medium uppercase tracking-wider text-fg-subtle">On the bill</p>
            <OrderLines order={order} currency={currency} onVoid={props.onVoid} />
          </div>
        )}
        {cart.length > 0 && (
          <div className="py-2">
            <div className="flex items-center justify-between pt-1">
              <p className="text-2xs font-medium uppercase tracking-wider text-accent-hover">{order ? 'New items' : 'Ticket'}</p>
              <button type="button" onClick={props.onClearCart} className="text-xs text-fg-subtle hover:text-danger">
                Clear
              </button>
            </div>
            <ul className="divide-y divide-line">
              {cart.map((line, index) => (
                <li key={`${line.key}-${index}`} className="py-2">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-fg">{line.item.name}</p>
                      {lineLabel(line) && <p className="text-xs text-fg-subtle">{lineLabel(line)}</p>}
                      {noteFor === index ? (
                        <Input
                          autoFocus
                          aria-label="Kitchen note"
                          className="mt-1 h-8 text-xs"
                          defaultValue={line.note}
                          maxLength={200}
                          placeholder="Note for the kitchen"
                          onBlur={(e) => {
                            props.onNote(index, e.target.value.trim());
                            setNoteFor(null);
                          }}
                          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                        />
                      ) : (
                        <button type="button" onClick={() => setNoteFor(index)} className="text-xs text-fg-subtle hover:text-fg">
                          {line.note ? `“${line.note}”` : '+ Note'}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center rounded-control border border-line">
                      <button type="button" aria-label={`Fewer ${line.item.name}`} onClick={() => props.onQty(index, -1)} className="flex h-8 w-8 items-center justify-center text-fg-muted hover:text-fg">
                        {line.quantity === 1 ? <Trash2 className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                      </button>
                      <span className="tabular w-6 text-center text-sm">{line.quantity}</span>
                      <button type="button" aria-label={`More ${line.item.name}`} onClick={() => props.onQty(index, 1)} className="flex h-8 w-8 items-center justify-center text-fg-muted hover:text-fg">
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="tabular w-20 text-right text-sm">{money(linePrice(line), currency)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        {!order && cart.length === 0 && <Empty title="No items yet" description="Tap a dish to start the ticket. Press / to search." />}
      </div>

      <div className="space-y-3 border-t border-line p-4">
        {order ? (
          <OrderTotals order={order} currency={currency} />
        ) : cart.length > 0 ? (
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-fg-muted">Items before tax</span>
            <span className="tabular font-semibold">{money(props.cartTotal, currency)}</span>
          </div>
        ) : null}
        {order && cart.length > 0 && (
          <p className="text-xs text-fg-subtle">
            New items add {money(props.cartTotal, currency)} before tax. The bill is recalculated when they are sent.
          </p>
        )}
        {props.actions}
      </div>
    </div>
  );
}

function TablePicker({ open, onClose, tables, onPick, currency }: { open: boolean; onClose: () => void; tables: FloorTable[] | null; onPick: (row: FloorTable) => void; currency: string }) {
  return (
    <Dialog open={open} onClose={onClose} title="Choose a table" description="Occupied tables open their running bill." size="lg">
      {!tables ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : tables.length === 0 ? (
        <Empty title="No tables" description="Add tables from the Tables screen." />
      ) : (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {tables.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => onPick(row)}
                className={cx(
                  'flex h-20 w-full flex-col justify-between rounded-panel border p-2.5 text-left transition-colors',
                  row.state === 'FREE' && 'border-line bg-surface hover:border-accent/50',
                  row.state === 'OCCUPIED' && 'border-info/30 bg-info-soft',
                  row.state === 'SERVED' && 'border-success/30 bg-success-soft',
                )}
              >
                <span className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{row.name}</span>
                  <span className="text-2xs text-fg-subtle">{row.capacity} seats</span>
                </span>
                {row.order ? (
                  <span className="flex items-center justify-between text-xs">
                    <span className="tabular font-medium">{money(row.order.totalAmount, currency)}</span>
                    <span className="text-fg-subtle">{timeAgo(row.order.openedAt)}</span>
                  </span>
                ) : (
                  <span className="text-xs text-fg-subtle">Free</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

function ModifierDialog({ item, onClose, onAdd, currency }: { item: MenuItem; onClose: () => void; onAdd: (variantId: string | undefined, addonIds: string[]) => void; currency: string }) {
  const [variantId, setVariantId] = useState<string | undefined>(item.variants.find((v) => v.isDefault)?.id || item.variants[0]?.id);
  const [addonIds, setAddonIds] = useState<string[]>(item.addons.filter((a) => a.isRequired).map((a) => a.id));
  const price = linePrice({ key: '', item, quantity: 1, variantId, addonIds });
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={item.name}
      footer={
        <Button variant="accent" size="lg" className="w-full" onClick={() => onAdd(variantId, addonIds)}>
          Add · {money(price, currency)}
        </Button>
      }
    >
      <div className="space-y-4">
        {item.variants.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-fg-muted">Size or option</legend>
            <div className="grid grid-cols-2 gap-2">
              {item.variants.map((v) => (
                <label key={v.id} className={cx('flex cursor-pointer items-center justify-between rounded-control border px-3 py-2.5 text-sm', variantId === v.id ? 'border-accent bg-accent-soft' : 'border-line-strong')}>
                  <span className="flex items-center gap-2">
                    <input type="radio" name="variant" className="accent-[rgb(var(--accent))]" checked={variantId === v.id} onChange={() => setVariantId(v.id)} />
                    {v.name}
                  </span>
                  <span className="tabular text-fg-muted">{money(v.price, currency)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {item.addons.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-fg-muted">Add-ons</legend>
            <div className="space-y-1.5">
              {item.addons.map((a) => (
                <label key={a.id} className="flex cursor-pointer items-center justify-between rounded-control border border-line px-3 py-2.5 text-sm">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="accent-[rgb(var(--accent))]"
                      checked={addonIds.includes(a.id)}
                      disabled={a.isRequired}
                      onChange={(e) => setAddonIds((ids) => (e.target.checked ? [...ids, a.id] : ids.filter((id) => id !== a.id)))}
                    />
                    {a.name}
                    {a.isRequired && <Badge>Required</Badge>}
                  </span>
                  <span className="tabular text-fg-muted">+{money(a.price, currency)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </div>
    </Dialog>
  );
}
