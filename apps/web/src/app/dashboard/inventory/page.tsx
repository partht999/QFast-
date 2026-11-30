'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Boxes, Plus, Search } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { Badge, Button, Empty, ErrorNotice, Field, Input, PageHeader, Panel, PanelHeader, Segmented, Select, Skeleton, Stat, T, cx } from '@/components/ui/primitives';
import { api, can, newKey, useWorkspace } from '@/lib/session';
import { dateTime, money, quantity } from '@/lib/format';
import { useBusinessEvents } from '@/lib/realtime';

type StockItem = {
  id: string;
  name: string;
  unit: string;
  sku?: string | null;
  category?: string | null;
  currentStock: string;
  reorderLevel?: string | null;
  costPerUnit: string;
  isActive: boolean;
  isLow: boolean;
  stockValue: string;
  usedInDishes: number;
};
type Movement = {
  id: string;
  type: string;
  quantity: string;
  balanceAfter: string;
  unitCost?: string | null;
  reason?: string | null;
  referenceType?: string | null;
  createdAt: string;
  inventoryItem: { name: string; unit: string };
};
type Supplier = { id: string; name: string; phone?: string | null; email?: string | null; gstin?: string | null };
type PurchaseOrder = {
  id: string;
  status: 'DRAFT' | 'ORDERED' | 'RECEIVED' | 'CANCELLED';
  reference?: string | null;
  totalCost: string;
  createdAt: string;
  receivedAt?: string | null;
  supplier?: { name: string } | null;
  lines: Array<{ id: string; quantity: string; unitCost: string; inventoryItem: { name: string; unit: string } }>;
};

type Tab = 'stock' | 'movements' | 'purchases' | 'suppliers' | 'recipes';
const UNITS = ['g', 'kg', 'ml', 'l', 'pcs', 'pack', 'box', 'dozen'];
const MOVEMENT_LABEL: Record<string, string> = { OPENING: 'Opening', PURCHASE: 'Purchase', SALE: 'Sale', SALE_REVERSAL: 'Sale reversed', ADJUSTMENT: 'Adjustment', WASTAGE: 'Wastage' };

export default function InventoryPage() {
  const { workspace } = useWorkspace();
  const businessId = workspace?.id;
  const manager = can.manage(workspace?.myRole);
  const [tab, setTab] = useState<Tab>('stock');
  const [items, setItems] = useState<StockItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadItems = useCallback(async () => {
    if (!businessId) return;
    try {
      setItems(await api<StockItem[]>(`/inventory/${businessId}/items`));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load stock');
    }
  }, [businessId]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);
  useBusinessEvents(businessId, ['inventory:updated'], () => void loadItems(), 60000);

  const summary = useMemo(() => {
    if (!items) return null;
    return {
      value: items.reduce((sum, item) => sum + Number(item.stockValue), 0),
      low: items.filter((item) => item.isLow).length,
      negative: items.filter((item) => Number(item.currentStock) < 0).length,
    };
  }, [items]);

  const tabs: Array<{ value: Tab; label: string }> = [
    { value: 'stock', label: 'Stock' },
    { value: 'movements', label: 'History' },
    ...(manager
      ? ([
          { value: 'purchases', label: 'Purchases' },
          { value: 'suppliers', label: 'Suppliers' },
        ] as Array<{ value: Tab; label: string }>)
      : []),
    { value: 'recipes', label: 'Recipes' },
  ];

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Inventory"
        description="Ingredient stock, recipes and purchases. Every change is a ledger entry, and sales deduct recipe quantities when a bill closes."
      />
      {summary && (
        <Panel className="mb-4 grid grid-cols-2 gap-4 px-4 py-3 sm:grid-cols-4">
          <Stat label="Stock items" value={items!.length} />
          <Stat label="Stock value" value={money(summary.value, workspace?.currencyCode)} hint="At weighted-average cost" />
          <Stat label="At or below reorder level" value={summary.low} tone={summary.low ? 'warning' : undefined} />
          <Stat label="Negative balance" value={summary.negative} tone={summary.negative ? 'danger' : undefined} hint={summary.negative ? 'Record a purchase or count' : undefined} />
        </Panel>
      )}
      <div className="mb-3">
        <Segmented<Tab> label="Inventory section" value={tab} onChange={setTab} options={tabs} />
      </div>
      {error ? (
        <ErrorNotice message={error} onRetry={loadItems} />
      ) : tab === 'stock' ? (
        <StockTab items={items} manager={manager} businessId={businessId!} onChanged={loadItems} />
      ) : tab === 'movements' ? (
        <MovementsTab businessId={businessId!} />
      ) : tab === 'purchases' ? (
        <PurchasesTab businessId={businessId!} items={items || []} onChanged={loadItems} />
      ) : tab === 'suppliers' ? (
        <SuppliersTab businessId={businessId!} />
      ) : (
        <RecipesTab businessId={businessId!} items={items || []} manager={manager} />
      )}
    </div>
  );
}

// ── Stock ────────────────────────────────────────────────────────────────────

function StockTab({ items, manager, businessId, onChanged }: { items: StockItem[] | null; manager: boolean; businessId: string; onChanged: () => void }) {
  const { workspace } = useWorkspace();
  const [q, setQ] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [creating, setCreating] = useState(false);
  const [adjusting, setAdjusting] = useState<StockItem | null>(null);
  const shown = (items || []).filter((item) => (!lowOnly || item.isLow || Number(item.currentStock) < 0) && (!q || item.name.toLowerCase().includes(q.toLowerCase())));

  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
          <Input type="search" aria-label="Search stock" placeholder="Search ingredients" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm text-fg-muted">
          <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} className="accent-[rgb(var(--accent))]" />
          Needs attention
        </label>
        {manager && (
          <Button variant="primary" className="ml-auto" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" aria-hidden /> Add ingredient
          </Button>
        )}
      </div>
      {!items ? (
        <div className="space-y-2 p-4">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <Empty
          icon={<Boxes className="h-8 w-8" />}
          title={items.length ? 'Nothing matches' : 'No ingredients yet'}
          description={items.length ? 'Clear the search or filter.' : 'Add the ingredients you buy, then link them to dishes under Recipes so sales deduct stock automatically.'}
          action={manager && !items.length ? <Button variant="primary" onClick={() => setCreating(true)}>Add ingredient</Button> : undefined}
        />
      ) : (
        <T.Wrap>
          <T.Table>
            <T.Head>
              <tr>
                <T.Th>Ingredient</T.Th>
                <T.Th align="right">On hand</T.Th>
                <T.Th align="right">Reorder at</T.Th>
                <T.Th align="right">Cost / unit</T.Th>
                <T.Th align="right">Value</T.Th>
                <T.Th>Used in</T.Th>
                {manager && <T.Th align="right"><span className="sr-only">Actions</span></T.Th>}
              </tr>
            </T.Head>
            <tbody className="divide-y divide-line">
              {shown.map((item) => {
                const negative = Number(item.currentStock) < 0;
                return (
                  <tr key={item.id}>
                    <T.Td>
                      <p className="font-medium text-fg">{item.name}</p>
                      <p className="text-xs text-fg-subtle">{[item.category, item.sku].filter(Boolean).join(' · ') || item.unit}</p>
                    </T.Td>
                    <T.Td align="right">
                      <span className={cx('font-medium', negative ? 'text-danger' : item.isLow ? 'text-warning' : 'text-fg')}>{quantity(item.currentStock, item.unit)}</span>
                      {negative ? <Badge tone="danger" className="ml-2">Negative</Badge> : item.isLow ? <Badge tone="warning" className="ml-2">Low</Badge> : null}
                    </T.Td>
                    <T.Td align="right" className="text-fg-muted">{item.reorderLevel ? quantity(item.reorderLevel, item.unit) : '—'}</T.Td>
                    <T.Td align="right" className="text-fg-muted">
                      ₹{Number(item.costPerUnit).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                      <span className="text-fg-subtle"> / {item.unit}</span>
                    </T.Td>
                    <T.Td align="right">{money(item.stockValue, workspace?.currencyCode)}</T.Td>
                    <T.Td className="text-fg-muted">{item.usedInDishes ? `${item.usedInDishes} dish${item.usedInDishes === 1 ? '' : 'es'}` : <span className="text-fg-subtle">No recipe</span>}</T.Td>
                    {manager && (
                      <T.Td align="right">
                        <Button size="sm" onClick={() => setAdjusting(item)}>
                          Adjust
                        </Button>
                      </T.Td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </T.Table>
        </T.Wrap>
      )}
      <CreateItemDialog open={creating} onClose={() => setCreating(false)} businessId={businessId} onSaved={onChanged} />
      {adjusting && <AdjustDialog item={adjusting} onClose={() => setAdjusting(null)} onSaved={onChanged} />}
    </Panel>
  );
}

function CreateItemDialog({ open, onClose, businessId, onSaved }: { open: boolean; onClose: () => void; businessId: string; onSaved: () => void }) {
  const toast = useToast();
  const empty = { name: '', unit: 'g', category: '', reorderLevel: '', costPerUnit: '', openingStock: '' };
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setForm(empty);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const num = (value: string) => (value.trim() === '' ? undefined : Number(value));
  const save = async () => {
    if (!form.name.trim()) {
      setError('Enter a name.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api(`/inventory/${businessId}/items`, {
        method: 'POST',
        body: {
          name: form.name.trim(),
          unit: form.unit,
          category: form.category.trim() || undefined,
          reorderLevel: num(form.reorderLevel),
          costPerUnit: num(form.costPerUnit),
          openingStock: num(form.openingStock),
        },
      });
      toast.success('Ingredient added', form.name.trim());
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  };
  const set = (key: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add ingredient"
      description="Track stock in the smallest unit you use in recipes (grams, millilitres or pieces)."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={save}>Add ingredient</Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <Field label="Name" className="col-span-2" error={error}>
          {(p) => <Input {...p} data-autofocus value={form.name} onChange={set('name')} placeholder="e.g. Paneer" />}
        </Field>
        <Field label="Unit">
          {(p) => (
            <Select {...p} value={form.unit} onChange={set('unit')}>
              {UNITS.map((u) => <option key={u}>{u}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Category">{(p) => <Input {...p} value={form.category} onChange={set('category')} placeholder="e.g. Dairy" />}</Field>
        <Field label={`Opening stock (${form.unit})`} hint="What you have right now">{(p) => <Input {...p} inputMode="decimal" value={form.openingStock} onChange={set('openingStock')} />}</Field>
        <Field label={`Reorder at (${form.unit})`} hint="Flags the item as low">{(p) => <Input {...p} inputMode="decimal" value={form.reorderLevel} onChange={set('reorderLevel')} />}</Field>
        <Field label={`Cost per ${form.unit}`} className="col-span-2" hint="Used for stock value and recipe cost. Updated automatically when purchases are received.">
          {(p) => <Input {...p} inputMode="decimal" value={form.costPerUnit} onChange={set('costPerUnit')} />}
        </Field>
      </div>
    </Dialog>
  );
}

function AdjustDialog({ item, onClose, onSaved }: { item: StockItem; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<'WASTAGE' | 'COUNT' | 'ADJUSTMENT'>('WASTAGE');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(newKey);
  const preview = useMemo(() => {
    const v = Number(value);
    if (value.trim() === '' || !Number.isFinite(v)) return null;
    const current = Number(item.currentStock);
    if (mode === 'COUNT') return { change: v - current, after: v };
    if (mode === 'WASTAGE') return { change: -Math.abs(v), after: current - Math.abs(v) };
    return { change: v, after: current + v };
  }, [value, mode, item.currentStock]);

  const save = async () => {
    if (!preview) return setError('Enter a quantity.');
    if (!reason.trim()) return setError('A reason is required.');
    setBusy(true);
    setError(null);
    try {
      await api(`/inventory/items/${item.id}/adjust`, {
        method: 'POST',
        body: {
          type: mode === 'WASTAGE' ? 'WASTAGE' : 'ADJUSTMENT',
          ...(mode === 'COUNT' ? { countedQuantity: Number(value) } : { quantity: Number(value) }),
          reason: reason.trim(),
          idempotencyKey: key,
        },
      });
      toast.success('Stock updated', `${item.name}: ${quantity(preview.after, item.unit)}`);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update stock');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={`Adjust ${item.name}`}
      description={`On hand: ${quantity(item.currentStock, item.unit)}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={save}>Save</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented<'WASTAGE' | 'COUNT' | 'ADJUSTMENT'>
          label="Adjustment type"
          size="sm"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'WASTAGE', label: 'Wastage' },
            { value: 'COUNT', label: 'Stock count' },
            { value: 'ADJUSTMENT', label: 'Correction' },
          ]}
        />
        <Field
          label={mode === 'COUNT' ? `Counted quantity (${item.unit})` : mode === 'WASTAGE' ? `Quantity lost (${item.unit})` : `Change (${item.unit}, use − to reduce)`}
        >
          {(p) => <Input {...p} data-autofocus inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.-]/g, ''))} />}
        </Field>
        {preview && (
          <p className="text-sm text-fg-muted">
            Change <span className={cx('tabular font-medium', preview.change < 0 ? 'text-danger' : 'text-success')}>{preview.change > 0 ? '+' : ''}{quantity(preview.change, item.unit)}</span> → new balance{' '}
            <span className="tabular font-medium text-fg">{quantity(preview.after, item.unit)}</span>
          </p>
        )}
        <Field label="Reason" error={error}>
          {(p) => <Input {...p} value={reason} maxLength={200} placeholder={mode === 'WASTAGE' ? 'e.g. Spoiled, dropped, expired' : 'e.g. Night count'} onChange={(e) => setReason(e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  );
}

// ── History ──────────────────────────────────────────────────────────────────

function MovementsTab({ businessId }: { businessId: string }) {
  const { workspace } = useWorkspace();
  const [type, setType] = useState('');
  const [rows, setRows] = useState<Movement[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    async (after?: string) => {
      const search = new URLSearchParams({ take: '50' });
      if (type) search.set('type', type);
      if (after) search.set('cursor', after);
      try {
        const result = await api<{ items: Movement[]; nextCursor: string | null }>(`/inventory/${businessId}/movements?${search}`);
        setRows((current) => (after && current ? [...current, ...result.items] : result.items));
        setCursor(result.nextCursor);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load history');
      }
    },
    [businessId, type],
  );
  useEffect(() => {
    setRows(null);
    void load();
  }, [load]);
  return (
    <Panel>
      <PanelHeader
        title="Stock ledger"
        description="Every change to stock, newest first. Rows are never edited or deleted."
        actions={
          <Select aria-label="Movement type" className="w-40" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All movements</option>
            {Object.entries(MOVEMENT_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        }
      />
      {error ? (
        <div className="p-4"><ErrorNotice message={error} onRetry={() => load()} /></div>
      ) : !rows ? (
        <div className="space-y-2 p-4">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-9" />)}</div>
      ) : rows.length === 0 ? (
        <Empty title="No stock movements yet" />
      ) : (
        <T.Wrap>
          <T.Table>
            <T.Head>
              <tr>
                <T.Th>When</T.Th>
                <T.Th>Ingredient</T.Th>
                <T.Th>Type</T.Th>
                <T.Th align="right">Change</T.Th>
                <T.Th align="right">Balance</T.Th>
                <T.Th>Reason</T.Th>
              </tr>
            </T.Head>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr key={row.id}>
                  <T.Td className="whitespace-nowrap text-xs text-fg-subtle">{dateTime(row.createdAt)}</T.Td>
                  <T.Td>{row.inventoryItem.name}</T.Td>
                  <T.Td><Badge tone={row.type === 'WASTAGE' ? 'danger' : row.type === 'PURCHASE' ? 'success' : row.type === 'SALE' ? 'info' : 'neutral'}>{MOVEMENT_LABEL[row.type] || row.type}</Badge></T.Td>
                  <T.Td align="right" className={Number(row.quantity) < 0 ? 'text-danger' : 'text-success'}>
                    {Number(row.quantity) > 0 ? '+' : ''}{quantity(row.quantity, row.inventoryItem.unit)}
                  </T.Td>
                  <T.Td align="right">{quantity(row.balanceAfter, row.inventoryItem.unit)}</T.Td>
                  <T.Td className="max-w-[240px] truncate text-fg-muted">{row.reason || (row.referenceType === 'ORDER' ? 'Bill closed' : '—')}</T.Td>
                </tr>
              ))}
            </tbody>
          </T.Table>
        </T.Wrap>
      )}
      {cursor && <div className="border-t border-line p-3 text-center"><Button onClick={() => load(cursor)}>Load more</Button></div>}
      <p className="sr-only">{workspace?.name}</p>
    </Panel>
  );
}

// ── Purchases ────────────────────────────────────────────────────────────────

function PurchasesTab({ businessId, items, onChanged }: { businessId: string; items: StockItem[]; onChanged: () => void }) {
  const { workspace } = useWorkspace();
  const toast = useToast();
  const [orders, setOrders] = useState<PurchaseOrder[] | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState('');
  const load = useCallback(async () => {
    const [po, sup] = await Promise.all([api<PurchaseOrder[]>(`/inventory/${businessId}/purchase-orders`), api<Supplier[]>(`/inventory/${businessId}/suppliers`)]);
    setOrders(po);
    setSuppliers(sup);
  }, [businessId]);
  useEffect(() => {
    void load().catch(() => setOrders([]));
  }, [load]);

  const act = async (po: PurchaseOrder, action: 'receive' | 'ordered' | 'cancel') => {
    setBusyId(po.id);
    try {
      await api(`/inventory/purchase-orders/${po.id}/${action}`, { method: 'POST' });
      toast.success(action === 'receive' ? 'Goods received — stock updated' : action === 'ordered' ? 'Marked as ordered' : 'Purchase order cancelled');
      await load();
      if (action === 'receive') onChanged();
    } catch (err) {
      toast.error('Could not update', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId('');
    }
  };

  const tone = { DRAFT: 'neutral', ORDERED: 'info', RECEIVED: 'success', CANCELLED: 'danger' } as const;
  return (
    <Panel>
      <PanelHeader
        title="Purchase orders"
        description="Receiving a purchase order adds stock and updates each ingredient's average cost."
        actions={<Button variant="primary" onClick={() => setCreating(true)} disabled={!items.length}><Plus className="h-4 w-4" aria-hidden /> New purchase</Button>}
      />
      {!orders ? (
        <div className="space-y-2 p-4">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
      ) : orders.length === 0 ? (
        <Empty title="No purchase orders" description={items.length ? 'Record what you order from suppliers. Stock goes up when you mark it received.' : 'Add ingredients first.'} />
      ) : (
        <ul className="divide-y divide-line">
          {orders.map((po) => (
            <li key={po.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {po.supplier?.name || 'No supplier'}
                  {po.reference && <span className="ml-2 font-normal text-fg-subtle">Ref {po.reference}</span>}
                </p>
                <p className="truncate text-xs text-fg-subtle">
                  {po.lines.map((l) => `${l.inventoryItem.name} ${quantity(l.quantity, l.inventoryItem.unit)}`).join(' · ')}
                </p>
              </div>
              <span className="tabular text-sm">{money(po.totalCost, workspace?.currencyCode)}</span>
              <Badge tone={tone[po.status]}>{po.status.toLowerCase()}</Badge>
              <span className="w-28 text-right text-xs text-fg-subtle">{dateTime(po.receivedAt || po.createdAt)}</span>
              <div className="flex gap-2">
                {po.status === 'DRAFT' && <Button size="sm" loading={busyId === po.id} onClick={() => act(po, 'ordered')}>Mark ordered</Button>}
                {(po.status === 'DRAFT' || po.status === 'ORDERED') && (
                  <>
                    <Button size="sm" variant="primary" loading={busyId === po.id} onClick={() => act(po, 'receive')}>Receive</Button>
                    <Button size="sm" variant="ghost" onClick={() => act(po, 'cancel')}>Cancel</Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {creating && <CreatePurchaseDialog businessId={businessId} items={items} suppliers={suppliers} onClose={() => setCreating(false)} onSaved={load} />}
    </Panel>
  );
}

function CreatePurchaseDialog({ businessId, items, suppliers, onClose, onSaved }: { businessId: string; items: StockItem[]; suppliers: Supplier[]; onClose: () => void; onSaved: () => void }) {
  const { workspace } = useWorkspace();
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [reference, setReference] = useState('');
  const [lines, setLines] = useState([{ inventoryItemId: items[0]?.id || '', quantity: '', unitCost: '' }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = lines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0), 0);
  const save = async (markOrdered: boolean) => {
    const clean = lines.filter((l) => l.inventoryItemId && Number(l.quantity) > 0);
    if (!clean.length) return setError('Add at least one line with a quantity.');
    setBusy(true);
    setError(null);
    try {
      await api(`/inventory/${businessId}/purchase-orders`, {
        method: 'POST',
        body: { supplierId: supplierId || undefined, reference: reference || undefined, markOrdered, lines: clean.map((l) => ({ inventoryItemId: l.inventoryItemId, quantity: Number(l.quantity), unitCost: Number(l.unitCost) || 0 })) },
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title="New purchase order"
      footer={
        <>
          <span className="mr-auto text-sm text-fg-muted">Total <span className="tabular font-semibold text-fg">{money(total, workspace?.currencyCode)}</span></span>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button loading={busy} onClick={() => save(false)}>Save draft</Button>
          <Button variant="primary" loading={busy} onClick={() => save(true)}>Mark ordered</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Supplier" hint={suppliers.length ? undefined : 'Add suppliers in the Suppliers tab'}>
            {(p) => (
              <Select {...p} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">No supplier</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Invoice or reference">{(p) => <Input {...p} value={reference} onChange={(e) => setReference(e.target.value)} />}</Field>
        </div>
        <div className="space-y-2">
          {lines.map((line, index) => {
            const unit = items.find((i) => i.id === line.inventoryItemId)?.unit || '';
            const update = (patch: Partial<typeof line>) => setLines((ls) => ls.map((l, i) => (i === index ? { ...l, ...patch } : l)));
            return (
              <div key={index} className="grid grid-cols-[1fr_120px_120px_auto] items-end gap-2">
                <Select aria-label="Ingredient" value={line.inventoryItemId} onChange={(e) => update({ inventoryItemId: e.target.value })}>
                  {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </Select>
                <Input aria-label={`Quantity in ${unit}`} placeholder={`Qty (${unit})`} inputMode="decimal" value={line.quantity} onChange={(e) => update({ quantity: e.target.value })} />
                <Input aria-label={`Cost per ${unit}`} placeholder={`Cost / ${unit}`} inputMode="decimal" value={line.unitCost} onChange={(e) => update({ unitCost: e.target.value })} />
                <Button variant="ghost" size="sm" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, i) => i !== index))}>Remove</Button>
              </div>
            );
          })}
          <Button size="sm" onClick={() => setLines((ls) => [...ls, { inventoryItemId: items[0]?.id || '', quantity: '', unitCost: '' }])}>
            <Plus className="h-3.5 w-3.5" aria-hidden /> Add line
          </Button>
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>
    </Dialog>
  );
}

// ── Suppliers ────────────────────────────────────────────────────────────────

function SuppliersTab({ businessId }: { businessId: string }) {
  const [rows, setRows] = useState<Supplier[] | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', gstin: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => setRows(await api<Supplier[]>(`/inventory/${businessId}/suppliers`)), [businessId]);
  useEffect(() => {
    void load().catch(() => setRows([]));
  }, [load]);
  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) return setError('Enter a name.');
    setBusy(true);
    setError(null);
    try {
      await api(`/inventory/${businessId}/suppliers`, { method: 'POST', body: { name: form.name.trim(), phone: form.phone || undefined, gstin: form.gstin || undefined } });
      setForm({ name: '', phone: '', gstin: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel>
      <PanelHeader title="Suppliers" />
      <form onSubmit={add} className="grid gap-3 border-b border-line px-4 py-3 sm:grid-cols-[1fr_160px_180px_auto] sm:items-end">
        <Field label="Name" error={error}>{(p) => <Input {...p} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}</Field>
        <Field label="Phone">{(p) => <Input {...p} inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />}</Field>
        <Field label="GSTIN">{(p) => <Input {...p} value={form.gstin} maxLength={15} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} />}</Field>
        <Button type="submit" variant="primary" loading={busy}>Add supplier</Button>
      </form>
      {!rows ? (
        <div className="p-4"><Skeleton className="h-10" /></div>
      ) : rows.length === 0 ? (
        <Empty title="No suppliers yet" />
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-4 px-4 py-2.5 text-sm">
              <span className="flex-1 font-medium">{s.name}</span>
              <span className="text-fg-muted">{s.phone || '—'}</span>
              <span className="w-40 font-mono text-xs text-fg-subtle">{s.gstin || ''}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ── Recipes ──────────────────────────────────────────────────────────────────

type Recipe = {
  menuItem: { id: string; name: string; price: string };
  lines: Array<{ inventoryItemId: string; quantity: string; inventoryItem: { name: string; unit: string; costPerUnit: string } }>;
  cost: string;
  foodCostPercent: string | null;
};

function RecipesTab({ businessId, items, manager }: { businessId: string; items: StockItem[]; manager: boolean }) {
  const { workspace } = useWorkspace();
  const toast = useToast();
  const [dishes, setDishes] = useState<Array<{ id: string; name: string; category: string }> | null>(null);
  const [dishId, setDishId] = useState('');
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [draft, setDraft] = useState<Array<{ inventoryItemId: string; quantity: string }>>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Array<{ name: string; items: Array<{ id: string; name: string }> }>>(`/menu/${businessId}/sellable`)
      .then((cats) => {
        const list = cats.flatMap((c) => c.items.map((i) => ({ id: i.id, name: i.name, category: c.name })));
        setDishes(list);
        if (list[0]) setDishId((current) => current || list[0].id);
      })
      .catch(() => setDishes([]));
  }, [businessId]);

  useEffect(() => {
    if (!dishId) return;
    setRecipe(null);
    api<Recipe>(`/inventory/recipes/${dishId}`)
      .then((r) => {
        setRecipe(r);
        setDraft(r.lines.map((l) => ({ inventoryItemId: l.inventoryItemId, quantity: String(Number(l.quantity)) })));
      })
      .catch(() => undefined);
  }, [dishId]);

  const draftCost = draft.reduce((sum, line) => sum + (Number(line.quantity) || 0) * Number(items.find((i) => i.id === line.inventoryItemId)?.costPerUnit || 0), 0);
  const price = Number(recipe?.menuItem.price || 0);

  const save = async () => {
    setBusy(true);
    try {
      const saved = await api<Recipe>(`/inventory/recipes/${dishId}`, {
        method: 'PUT',
        body: { lines: draft.filter((l) => l.inventoryItemId && Number(l.quantity) > 0).map((l) => ({ inventoryItemId: l.inventoryItemId, quantity: Number(l.quantity) })) },
      });
      setRecipe(saved);
      toast.success('Recipe saved', saved.menuItem.name);
    } catch (err) {
      toast.error('Could not save recipe', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  if (dishes && !dishes.length) return <Panel><Empty title="No dishes on the menu" /></Panel>;
  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <Panel className="max-h-[560px] overflow-y-auto">
        {!dishes ? (
          <div className="space-y-2 p-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-8" />)}</div>
        ) : (
          <ul className="p-1.5" role="listbox" aria-label="Dishes">
            {dishes.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={d.id === dishId}
                  onClick={() => setDishId(d.id)}
                  className={cx('w-full rounded-control px-2.5 py-1.5 text-left text-sm', d.id === dishId ? 'bg-accent-soft text-accent-hover' : 'hover:bg-surface-2')}
                >
                  {d.name}
                  <span className="block text-2xs text-fg-subtle">{d.category}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel>
        {!recipe ? (
          <div className="p-4"><Skeleton className="h-40" /></div>
        ) : (
          <>
            <PanelHeader title={recipe.menuItem.name} description={`Menu price ${money(price, workspace?.currencyCode)} · quantities per single portion`} />
            <div className="space-y-2 p-4">
              {!items.length && <p className="text-sm text-fg-muted">Add ingredients in the Stock tab first.</p>}
              {draft.map((line, index) => {
                const item = items.find((i) => i.id === line.inventoryItemId);
                const update = (patch: Partial<typeof line>) => setDraft((ls) => ls.map((l, i) => (i === index ? { ...l, ...patch } : l)));
                return (
                  <div key={index} className="grid grid-cols-[1fr_140px_100px_auto] items-center gap-2">
                    <Select aria-label="Ingredient" disabled={!manager} value={line.inventoryItemId} onChange={(e) => update({ inventoryItemId: e.target.value })}>
                      {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </Select>
                    <Input aria-label={`Quantity in ${item?.unit || ''}`} disabled={!manager} inputMode="decimal" value={line.quantity} onChange={(e) => update({ quantity: e.target.value })} placeholder={item?.unit} />
                    <span className="tabular text-right text-sm text-fg-muted">{money((Number(line.quantity) || 0) * Number(item?.costPerUnit || 0), workspace?.currencyCode)}</span>
                    {manager && <Button size="sm" variant="ghost" onClick={() => setDraft((ls) => ls.filter((_, i) => i !== index))}>Remove</Button>}
                  </div>
                );
              })}
              {manager && items.length > 0 && (
                <Button size="sm" onClick={() => setDraft((ls) => [...ls, { inventoryItemId: items[0].id, quantity: '' }])}>
                  <Plus className="h-3.5 w-3.5" aria-hidden /> Add ingredient
                </Button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-6 border-t border-line px-4 py-3">
              <Stat label="Cost per portion" value={money(draftCost, workspace?.currencyCode)} />
              <Stat
                label="Food cost"
                value={price > 0 ? `${((draftCost / price) * 100).toFixed(1)}%` : '—'}
                tone={price > 0 && draftCost / price > 0.4 ? 'warning' : undefined}
                hint={price > 0 && draftCost / price > 0.4 ? 'Above 40% of the menu price' : undefined}
              />
              {manager && <Button variant="primary" className="ml-auto" loading={busy} onClick={save}>Save recipe</Button>}
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
