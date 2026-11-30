import { clsx as cx } from 'clsx';
import {
  BarChart3,
  Boxes,
  ChefHat,
  LayoutGrid,
  ListOrdered,
  MenuSquare,
  Receipt,
  Search,
  ShoppingBag,
  Utensils,
} from 'lucide-react';

/*
 * Product screens for the marketing site, drawn on a 1280×800 canvas with the
 * same tokens as the real dashboard. All names and numbers are illustrative.
 */

const NAV = [
  { icon: LayoutGrid, label: 'Overview', key: 'overview' },
  { icon: ShoppingBag, label: 'Point of sale', key: 'pos' },
  { icon: Receipt, label: 'Orders', key: 'orders' },
  { icon: ChefHat, label: 'Kitchen', key: 'kitchen' },
  { icon: Utensils, label: 'Tables', key: 'tables' },
  { icon: ListOrdered, label: 'Queue', key: 'queue' },
  { icon: MenuSquare, label: 'Menu', key: 'menu' },
  { icon: Boxes, label: 'Inventory', key: 'inventory' },
  { icon: BarChart3, label: 'Reports', key: 'reports' },
];

function Chrome({ active, title, children }: { active: string; title: string; children: React.ReactNode }) {
  return (
    <div className="flex h-[800px] w-[1280px] bg-ink-50 font-sans text-ink-900">
      <aside className="flex w-[220px] shrink-0 flex-col border-r border-ink-200 bg-white">
        <div className="flex h-[56px] items-center gap-2 border-b border-ink-200 px-5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-ember-600 font-display text-[15px] font-bold text-white">Q</span>
          <span className="font-display text-[17px] font-semibold">QFast</span>
        </div>
        <div className="flex items-center gap-2.5 border-b border-ink-200 px-5 py-3.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-ember-50 text-[12px] font-semibold text-ember-700">S</span>
          <span className="text-[14px] font-medium">Saffron &amp; Salt</span>
        </div>
        <nav className="space-y-0.5 p-2.5">
          {NAV.map(({ icon: Icon, label, key }) => (
            <div key={key} className={cx('flex h-[34px] items-center gap-2.5 rounded-lg px-2.5 text-[13.5px]', key === active ? 'bg-ember-50 font-medium text-ember-700' : 'text-ink-600')}>
              <Icon className="h-[16px] w-[16px]" aria-hidden />
              {label}
            </div>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[56px] shrink-0 items-center justify-between border-b border-ink-200 bg-white px-6">
          <p className="text-[14px] font-semibold">{title}</p>
          <p className="text-[12.5px] text-ink-500">Saturday · 8:42 pm</p>
        </header>
        <div className="min-h-0 flex-1">{children}</div>
      </div>
    </div>
  );
}

const veg = (isVeg: boolean) => (
  <span className={cx('inline-flex h-[12px] w-[12px] shrink-0 items-center justify-center rounded-[2px] border-[1.5px]', isVeg ? 'border-basil-600' : 'border-red-700')}>
    <span className={cx('h-[5px] w-[5px] rounded-full', isVeg ? 'bg-basil-600' : 'bg-red-700')} />
  </span>
);

const DISHES: Array<[string, number, boolean, number?]> = [
  ['Paneer Tikka', 325, true, 2],
  ['Chicken 65', 345, false],
  ['Dal Makhani', 295, true, 1],
  ['Butter Chicken', 445, false, 1],
  ['Hyderabadi Biryani', 395, false],
  ['Malabar Paratha', 70, true, 4],
  ['Mango Lassi', 145, true],
  ['Filter Coffee', 95, true],
  ['Gulab Jamun', 135, true],
  ['Masala Papad', 85, true],
  ['Fish Amritsari', 425, false],
  ['Veg Pulao', 265, true],
];

export function PosScreen() {
  const lines: Array<[number, string, number]> = [
    [2, 'Paneer Tikka', 650],
    [1, 'Dal Makhani', 295],
    [1, 'Butter Chicken', 445],
    [4, 'Malabar Paratha', 280],
  ];
  return (
    <Chrome active="pos" title="Point of sale">
      <div className="flex h-full">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-3 border-b border-ink-200 bg-white px-5 py-3">
            <div className="flex h-[38px] flex-1 items-center gap-2 rounded-lg border border-ink-300 px-3 text-[13.5px] text-ink-400">
              <Search className="h-4 w-4" aria-hidden /> Search dishes ( / )
            </div>
            <div className="flex h-[38px] items-center gap-2 rounded-lg bg-ink-900 px-3.5 text-[13.5px] font-medium text-white">
              <Utensils className="h-4 w-4" aria-hidden /> Table 6
            </div>
          </div>
          <div className="flex gap-1.5 border-b border-ink-200 bg-white px-5 py-2.5 text-[13px]">
            {['All', 'Starters', 'Mains', 'Breads', 'Rice', 'Drinks', 'Desserts'].map((c, i) => (
              <span key={c} className={cx('rounded-full px-3 py-1.5', i === 0 ? 'bg-ink-900 text-white' : 'bg-ink-100 text-ink-600')}>
                {c}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-3 p-5">
            {DISHES.map(([name, price, isVeg, count]) => (
              <div key={name} className={cx('relative flex h-[96px] flex-col justify-between rounded-xl border bg-white p-3', count ? 'border-ember-300 ring-1 ring-ember-200' : 'border-ink-200')}>
                <span className="flex items-start gap-1.5 text-[13.5px] font-medium leading-snug">
                  <span className="mt-[3px]">{veg(isVeg)}</span>
                  {name}
                </span>
                <span className="text-[13px] text-ink-500">₹{price}</span>
                {count && <span className="absolute right-2 top-2 rounded-full bg-ember-600 px-1.5 text-[11px] font-semibold text-white">{count}</span>}
              </div>
            ))}
          </div>
        </div>
        <aside className="flex w-[340px] shrink-0 flex-col border-l border-ink-200 bg-white">
          <div className="flex items-center justify-between border-b border-ink-200 p-4">
            <div>
              <p className="text-[14px] font-semibold">Table 6 · #K7Q2RM</p>
              <p className="text-[12px] text-ink-500">Opened 24 min ago · 4 guests</p>
            </div>
            <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-700 ring-1 ring-sky-200">Preparing</span>
          </div>
          <div className="flex-1 px-4 py-2">
            <p className="py-1 text-[11px] font-medium text-ink-400">On the bill</p>
            {lines.map(([q, n, a]) => (
              <div key={n} className="flex items-center gap-3 border-b border-ink-100 py-2 text-[13.5px]">
                <span className="w-6 text-ink-400">{q}×</span>
                <span className="flex-1">{n}</span>
                <span className="tabular">₹{a.toFixed(2)}</span>
              </div>
            ))}
          </div>
          <div className="space-y-1.5 border-t border-ink-200 p-4 text-[13px] text-ink-600">
            <div className="flex justify-between"><span>Subtotal</span><span>₹1,670.00</span></div>
            <div className="flex justify-between text-basil-700"><span>Discount (10%)</span><span>−₹167.00</span></div>
            <div className="flex justify-between"><span>GST 5%</span><span>₹75.15</span></div>
            <div className="flex justify-between pt-1 font-display text-[18px] font-semibold text-ink-900"><span>Total</span><span>₹1,578.15</span></div>
            <div className="flex justify-between"><span>Paid · UPI</span><span>₹1,000.00</span></div>
            <div className="flex justify-between font-semibold text-ember-700"><span>Due</span><span>₹578.15</span></div>
            <div className="mt-3 flex h-[46px] items-center justify-center rounded-lg bg-ember-600 text-[14.5px] font-medium text-white">Take payment · ₹578.15</div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-[12.5px] text-ink-700">
              {['Discount', 'Print', 'Split'].map((b) => (
                <span key={b} className="flex h-[32px] items-center justify-center rounded-md border border-ink-300">{b}</span>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </Chrome>
  );
}

export function KitchenScreen() {
  const col = (title: string, tone: string, tickets: Array<{ where: string; age: string; late?: boolean; items: string[]; note?: string }>) => (
    <div className="flex min-w-0 flex-1 flex-col rounded-xl bg-white/[0.04] p-3 ring-1 ring-white/10">
      <p className={cx('mb-3 flex items-center gap-2 text-[13px] font-semibold', tone)}>
        <span className="h-2 w-2 rounded-full bg-current" /> {title} ({tickets.length})
      </p>
      <div className="space-y-3">
        {tickets.map((t) => (
          <div key={t.where} className={cx('rounded-lg p-3 ring-1', t.late ? 'bg-red-500/10 ring-red-400/40' : 'bg-white/[0.06] ring-white/10')}>
            <div className="flex items-center justify-between">
              <p className="font-display text-[17px] font-semibold text-white">{t.where}</p>
              <span className={cx('rounded-md px-1.5 py-0.5 text-[12px] font-medium', t.late ? 'bg-red-500 text-white' : 'bg-white/10 text-ink-200')}>{t.age}</span>
            </div>
            <ul className="mt-2 space-y-1 text-[14px] text-ink-100">
              {t.items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
            {t.note && <p className="mt-2 rounded-md bg-marigold-400/15 px-2 py-1 text-[12px] text-marigold-200">{t.note}</p>}
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <div className="flex h-[800px] w-[1280px] flex-col bg-ink-950 p-5 font-sans">
      <div className="mb-4 flex items-center justify-between text-white">
        <p className="font-display text-[20px] font-semibold">Kitchen · Saffron &amp; Salt</p>
        <div className="flex gap-2 text-[12.5px]">
          {['All', 'Dine-in', 'Takeaway', 'QR'].map((f, i) => (
            <span key={f} className={cx('rounded-md px-3 py-1.5', i === 0 ? 'bg-ember-600 text-white' : 'bg-white/10 text-ink-300')}>{f}</span>
          ))}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 gap-4">
        {col('New', 'text-marigold-300', [
          { where: 'Table 9', age: '1m', items: ['2× Chicken 65', '1× Veg Pulao', '3× Mango Lassi'] },
          { where: 'Takeaway #41', age: '3m', items: ['1× Hyderabadi Biryani', '1× Gulab Jamun'], note: 'Less spicy, extra raita' },
        ])}
        {col('Cooking', 'text-sky-300', [
          { where: 'Table 6', age: '14m', items: ['2× Paneer Tikka', '1× Dal Makhani', '1× Butter Chicken', '4× Malabar Paratha'] },
          { where: 'Table 2', age: '22m', late: true, items: ['1× Fish Amritsari', '2× Veg Pulao'] },
          { where: 'QR · Table 11', age: '6m', items: ['2× Masala Papad', '2× Filter Coffee'] },
        ])}
        {col('Ready to serve', 'text-basil-300', [
          { where: 'Table 4', age: '18m', items: ['1× Butter Chicken', '2× Malabar Paratha'] },
          { where: 'Takeaway #39', age: '11m', items: ['2× Hyderabadi Biryani'] },
        ])}
      </div>
    </div>
  );
}

export function FloorScreen() {
  const tables: Array<[string, number, 'free' | 'busy' | 'served' | 'bill', string?, string?]> = [
    ['T1', 2, 'busy', '₹860', '32m'], ['T2', 4, 'busy', '₹1,240', '48m'], ['T3', 2, 'free'], ['T4', 4, 'served', '₹1,105', '55m'],
    ['T5', 6, 'free'], ['T6', 4, 'busy', '₹1,578', '24m'], ['T7', 2, 'bill', '₹640', '61m'], ['T8', 4, 'free'],
    ['T9', 6, 'busy', '₹2,310', '9m'], ['T10', 4, 'free'], ['T11', 2, 'busy', '₹360', '6m'], ['T12', 8, 'served', '₹3,920', '72m'],
  ];
  const tone = {
    free: 'border-ink-200 bg-white',
    busy: 'border-sky-200 bg-sky-50',
    served: 'border-basil-200 bg-basil-50',
    bill: 'border-ember-300 bg-ember-50',
  };
  return (
    <Chrome active="tables" title="Tables">
      <div className="p-6">
        <div className="mb-5 flex items-center gap-5 text-[13px] text-ink-600">
          {[['bg-white ring-1 ring-ink-300', 'Free · 4'], ['bg-sky-100', 'Eating · 5'], ['bg-basil-100', 'Served · 2'], ['bg-ember-100', 'Asked for bill · 1']].map(([c, l]) => (
            <span key={l} className="flex items-center gap-2"><span className={cx('h-3 w-3 rounded', c)} />{l}</span>
          ))}
          <span className="ml-auto rounded-lg bg-ink-900 px-3 py-1.5 text-white">Main floor</span>
          <span className="rounded-lg bg-ink-100 px-3 py-1.5">Terrace</span>
        </div>
        <div className="grid grid-cols-4 gap-4">
          {tables.map(([name, seats, state, total, time]) => (
            <div key={name} className={cx('flex h-[132px] flex-col justify-between rounded-2xl border p-4', tone[state])}>
              <div className="flex items-center justify-between">
                <span className="font-display text-[22px] font-semibold">{name}</span>
                <span className="text-[12px] text-ink-500">{seats} seats</span>
              </div>
              {total ? (
                <div className="flex items-end justify-between">
                  <span className="tabular text-[16px] font-medium">{total}</span>
                  <span className={cx('text-[12px]', state === 'bill' ? 'font-medium text-ember-700' : 'text-ink-500')}>{state === 'bill' ? 'Bill requested' : time}</span>
                </div>
              ) : (
                <span className="text-[13px] text-ink-400">Free</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </Chrome>
  );
}

export function InventoryScreen() {
  const rows: Array<[string, string, string, string, string, string?]> = [
    ['Paneer', 'Dairy', '1.8 kg', '2 kg', '₹756', 'low'],
    ['Chicken (boneless)', 'Meat', '14.2 kg', '6 kg', '₹4,118'],
    ['Basmati rice', 'Dry store', '38 kg', '15 kg', '₹3,420'],
    ['Butter', 'Dairy', '2.7 kg', '1 kg', '₹1,566'],
    ['Fresh cream', 'Dairy', '−0.4 l', '2 l', '₹0', 'neg'],
    ['Onion', 'Produce', '21 kg', '8 kg', '₹798'],
    ['Tomato', 'Produce', '6.5 kg', '5 kg', '₹292'],
    ['Mango pulp', 'Dry store', '4 cans', '6 cans', '₹720', 'low'],
  ];
  return (
    <Chrome active="inventory" title="Inventory">
      <div className="p-6">
        <div className="mb-5 grid grid-cols-4 divide-x divide-ink-200 rounded-xl border border-ink-200 bg-white">
          {[['Stock value', '₹48,210'], ['Below reorder level', '2'], ['Negative balance', '1'], ['Food cost this week', '29.4%']].map(([l, v]) => (
            <div key={l} className="px-5 py-4">
              <p className="text-[12px] text-ink-500">{l}</p>
              <p className="mt-1 font-display text-[24px] font-semibold">{v}</p>
            </div>
          ))}
        </div>
        <div className="overflow-hidden rounded-xl border border-ink-200 bg-white">
          <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_100px] border-b border-ink-200 bg-ink-50 px-5 py-2.5 text-[12px] text-ink-500">
            <span>Ingredient</span><span>Category</span><span className="text-right">On hand</span><span className="text-right">Reorder at</span><span className="text-right">Value</span><span />
          </div>
          {rows.map(([n, c, on, re, v, flag]) => (
            <div key={n} className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_100px] items-center border-b border-ink-100 px-5 py-3 text-[13.5px] last:border-0">
              <span className="font-medium">{n}</span>
              <span className="text-ink-500">{c}</span>
              <span className={cx('text-right font-medium', flag === 'low' && 'text-marigold-700', flag === 'neg' && 'text-red-700')}>{on}</span>
              <span className="text-right text-ink-500">{re}</span>
              <span className="text-right">{v}</span>
              <span className="text-right">
                {flag && <span className={cx('rounded px-1.5 py-0.5 text-[11px] font-medium', flag === 'low' ? 'bg-marigold-50 text-marigold-700' : 'bg-red-50 text-red-700')}>{flag === 'low' ? 'Low' : 'Negative'}</span>}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Chrome>
  );
}

export function OverviewScreen() {
  const orders: Array<[string, string, string, string, string]> = [
    ['8:41', 'Table 9', 'Ananya', 'New', '₹2,310.00'],
    ['8:38', 'Takeaway #41', 'Rohit', 'New', '₹530.00'],
    ['8:31', 'Table 11', 'QR guest', 'Cooking', '₹360.00'],
    ['8:18', 'Table 6', 'Meera', 'Cooking', '₹1,578.15'],
    ['8:02', 'Table 4', 'Kabir', 'Ready', '₹1,105.00'],
    ['7:46', 'Table 7', 'Imran', 'Closed', '₹640.00'],
  ];
  const tone: Record<string, string> = { New: 'bg-ember-50 text-ember-700', Cooking: 'bg-sky-50 text-sky-700', Ready: 'bg-basil-50 text-basil-700', Closed: 'bg-ink-100 text-ink-600' };
  const bars = [12, 18, 14, 22, 30, 52, 74, 88, 64, 40, 58, 92, 100, 81];
  return (
    <Chrome active="overview" title="Overview">
      <div className="p-6">
        <p className="text-[13px] text-ink-500">Saturday, 30 November</p>
        <p className="mt-1 font-display text-[28px] font-semibold">Good evening, Saffron &amp; Salt</p>
        <div className="mt-5 grid grid-cols-5 divide-x divide-ink-200 rounded-xl border border-ink-200 bg-white">
          {[['Sales today', '₹64,820', '71 bills closed'], ['Orders today', '86', '9 still open'], ['Waiting for a table', '5', 'about 12 min'], ['Tables in use', '9/12', '75% of the floor'], ['In the kitchen', '7', 'tickets open']].map(([l, v, h]) => (
            <div key={l} className="px-5 py-4">
              <p className="text-[12px] text-ink-500">{l}</p>
              <p className="mt-1.5 font-display text-[26px] font-semibold leading-none">{v}</p>
              <p className="mt-2 text-[12px] text-ink-500">{h}</p>
            </div>
          ))}
        </div>
        <div className="mt-5 grid grid-cols-[1fr_380px] gap-5">
          <div className="rounded-xl border border-ink-200 bg-white">
            <p className="border-b border-ink-200 px-5 py-3 text-[14px] font-semibold">Latest orders</p>
            {orders.map(([t, w, g, s, a]) => (
              <div key={w} className="flex items-center gap-4 border-b border-ink-100 px-5 py-2.5 text-[13.5px] last:border-0">
                <span className="w-10 text-[12px] text-ink-400">{t}</span>
                <span className="flex-1"><span className="font-medium">{w}</span><span className="text-ink-500"> · {g}</span></span>
                <span className={cx('rounded px-1.5 py-0.5 text-[11px] font-medium', tone[s])}>{s}</span>
                <span className="w-24 text-right tabular">{a}</span>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-ink-200 bg-white p-5">
            <p className="text-[14px] font-semibold">Sales by hour</p>
            <p className="text-[12px] text-ink-500">Lunch and dinner peaks</p>
            <div className="mt-5 flex h-[180px] items-end gap-1.5">
              {bars.map((h, i) => (
                <span key={i} className={cx('flex-1 rounded-t', i === bars.length - 2 ? 'bg-ember-500' : 'bg-ink-200')} style={{ height: `${h}%` }} />
              ))}
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-ink-400"><span>11 am</span><span>4 pm</span><span>10 pm</span></div>
          </div>
        </div>
      </div>
    </Chrome>
  );
}

/** Guest phone: the QR menu at the table. Natural width ≈ 280px. */
export function GuestMenuPhone() {
  const photo = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=240&h=200&q=75`;
  const items: Array<[string, number, boolean, string, number, string]> = [
    ['Paneer Tikka', 325, true, 'Chargrilled cottage cheese, mint yoghurt', 2, photo('photo-1567188040759-fb8a883dc6d8')],
    ['Chicken Pepper Fry', 365, false, 'Pepper-crusted chicken, curry leaves', 0, photo('photo-1603894584373-5ac82b2ae398')],
    ['Smoky Butter Paneer', 385, true, 'Tandoor-finished paneer, silky tomato gravy', 1, photo('photo-1631452180519-c014fe946bc7')],
  ];
  return (
    <div className="relative h-[560px] pt-12 text-ink-900">
      <div className="px-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-900 font-display text-lg font-semibold text-white">S</span>
          <div>
            <p className="font-display text-[19px] font-semibold leading-tight">Saffron &amp; Salt</p>
            <p className="text-[11px] text-ink-500"><span className="rounded bg-ink-900 px-1.5 py-0.5 text-white">Table 6</span> Pay when you’re done</p>
          </div>
        </div>
        <div className="mt-3 flex h-9 items-center gap-2 rounded-lg border border-ink-200 bg-white px-3 text-[12px] text-ink-400">
          <Search className="h-3.5 w-3.5" aria-hidden /> Search 42 dishes
        </div>
        <div className="mt-2 flex gap-1 text-[11.5px]">
          <span className="rounded-full bg-ink-900 px-2.5 py-1 text-white">Starters</span>
          <span className="px-2.5 py-1 text-ink-600">Mains</span>
          <span className="px-2.5 py-1 text-ink-600">Breads</span>
        </div>
        <p className="mt-3 font-display text-[15px] font-semibold">Starters</p>
        {items.map(([name, price, isVeg, desc, qty, image]) => (
          <div key={name} className="flex gap-3 border-b border-ink-200 py-3">
            <div className="min-w-0 flex-1">
              {veg(isVeg)}
              <p className="mt-1 text-[13.5px] font-semibold leading-tight">{name}</p>
              <p className="text-[12px]">₹{price}</p>
              <p className="mt-1 line-clamp-2 text-[11px] text-ink-500">{desc}</p>
            </div>
            <div className="relative w-[78px] shrink-0 pb-3">
              <img src={image} alt="" loading="lazy" className="h-[66px] w-full rounded-lg bg-ink-200 object-cover" />
              <div className={cx('absolute inset-x-1.5 bottom-0 flex h-7 items-center justify-center rounded-md text-[11px] font-semibold shadow', qty ? 'bg-ember-600 text-white' : 'border border-ink-200 bg-white text-ember-600')}>
                {qty ? `−  ${qty}  +` : 'ADD'}
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="absolute inset-x-2.5 bottom-3 flex h-12 items-center justify-between rounded-xl bg-ember-600 px-4 text-white shadow-lg">
        <span>
          <span className="block text-[10px] text-ember-100">3 items · Table 6</span>
          <span className="font-display text-[15px] font-semibold">₹1,086.75</span>
        </span>
        <span className="text-[12.5px] font-medium">View order →</span>
      </div>
    </div>
  );
}

/** Guest phone: their place in the waitlist. */
export function GuestQueuePhone() {
  return (
    <div className="h-[560px] px-4 pt-14 text-center text-ink-900">
      <p className="text-[11px] font-medium text-ember-600">Your place in line</p>
      <p className="font-display text-[20px] font-semibold">Saffron &amp; Salt</p>
      <div className="ticket mt-5 rounded-2xl px-4 pb-4 pt-4 shadow-lift" style={{ ['--tear' as string]: '64%' }}>
        <p className="text-[10px] uppercase tracking-[0.14em] text-ink-500">Your token</p>
        <p className="font-display text-[64px] font-semibold leading-none tracking-display">#25</p>
        <p className="mt-2 text-[12px] text-ink-600">Ritika · party of 4</p>
        <div className="ticket-tear -mx-4 my-4" />
        <div className="grid grid-cols-2 divide-x divide-ink-200">
          <div>
            <p className="text-[11px] text-ink-500">Ahead of you</p>
            <p className="font-display text-[24px] font-semibold">2</p>
          </div>
          <div>
            <p className="text-[11px] text-ink-500">About</p>
            <p className="font-display text-[24px] font-semibold">9 min</p>
          </div>
        </div>
      </div>
      <div className="mt-4 flex h-11 items-center justify-center rounded-xl bg-ember-600 text-[13px] font-medium text-white">Order while you wait</div>
      <p className="mt-3 text-[11px] text-ink-500">This page updates by itself.</p>
    </div>
  );
}

/** Guest phone: order tracking after ordering. */
export function GuestTrackPhone() {
  const steps: Array<[string, 'done' | 'current' | 'next']> = [
    ['Order received', 'done'],
    ['In the kitchen', 'current'],
    ['Ready to serve', 'next'],
    ['Served', 'next'],
  ];
  return (
    <div className="h-[560px] px-4 pt-14 text-ink-900">
      <p className="text-[11px] text-ink-500">Saffron &amp; Salt</p>
      <p className="font-display text-[22px] font-semibold">Order #K7Q2RM</p>
      <ol className="mt-5">
        {steps.map(([label, state], i) => (
          <li key={label} className="relative flex gap-3 pb-5 last:pb-0">
            {i < steps.length - 1 && <span className={cx('absolute left-[13px] top-7 h-[calc(100%-28px)] w-0.5', state === 'done' ? 'bg-basil-500' : 'bg-ink-200')} />}
            <span className={cx('relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-[11px]', state === 'done' ? 'bg-basil-600 text-white' : state === 'current' ? 'animate-pulse-ring bg-ember-600 text-white' : 'bg-ink-100 text-ink-400')}>
              {state === 'done' ? '✓' : i + 1}
            </span>
            <span className={cx('pt-1 text-[13px]', state === 'next' ? 'text-ink-400' : 'font-medium')}>{label}</span>
          </li>
        ))}
      </ol>
      <div className="mt-6 grid grid-cols-2 gap-2 text-[12px]">
        <span className="flex h-10 items-center justify-center rounded-lg border border-ink-300 bg-white">Call waiter</span>
        <span className="flex h-10 items-center justify-center rounded-lg border border-ink-300 bg-white">Ask for bill</span>
      </div>
    </div>
  );
}
