'use client';

import { useEffect, useState } from 'react';
import { clsx as cx } from 'clsx';
import { Boxes, ChefHat, LayoutGrid, ShoppingBag, Utensils } from 'lucide-react';
import { Laptop, ScaledScreen } from './devices';
import { FloorScreen, InventoryScreen, KitchenScreen, OverviewScreen, PosScreen } from './screens';

const TABS = [
  {
    key: 'pos',
    icon: ShoppingBag,
    label: 'Billing',
    title: 'A counter that keeps up with Saturday night',
    points: ['Dine-in, takeaway and delivery from one screen', 'Split a bill across UPI, cash and card', 'Discounts and voids need a reason, and every one is logged'],
    Screen: PosScreen,
  },
  {
    key: 'kitchen',
    icon: ChefHat,
    label: 'Kitchen',
    title: 'Tickets reach the kitchen the moment they’re sent',
    points: ['New, cooking and ready columns with timers', 'Late tickets turn red before guests complain', 'Notes like “less spicy” sit right on the ticket'],
    Screen: KitchenScreen,
  },
  {
    key: 'tables',
    icon: Utensils,
    label: 'Tables',
    title: 'The whole floor, at a glance',
    points: ['Who is eating, who is served, who asked for the bill', 'Move a party or merge two tables in two taps', 'One running bill per table, from any device'],
    Screen: FloorScreen,
  },
  {
    key: 'inventory',
    icon: Boxes,
    label: 'Inventory',
    title: 'Stock that follows every plate you sell',
    points: ['Recipes deduct ingredients when a bill closes', 'Purchases, wastage and counts kept in one ledger', 'Know your food cost before the month ends'],
    Screen: InventoryScreen,
  },
  {
    key: 'overview',
    icon: LayoutGrid,
    label: 'Owner view',
    title: 'Know how tonight is going without walking the floor',
    points: ['Sales, open orders, waitlist and tables in one strip', 'Every bill with its payments and history', 'Works on your phone when you’re away'],
    Screen: OverviewScreen,
  },
] as const;

export function ProductTour() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  // Gently advance until the visitor picks a tab themselves.
  useEffect(() => {
    if (paused) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    const timer = window.setInterval(() => setActive((i) => (i + 1) % TABS.length), 6000);
    return () => window.clearInterval(timer);
  }, [paused]);

  const tab = TABS[active];
  const Screen = tab.Screen;
  return (
    <div>
      <div role="tablist" aria-label="Product areas" className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0">
        {TABS.map((t, i) => {
          const Icon = t.icon;
          const selected = i === active;
          return (
            <button
              key={t.key}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="tour-panel"
              onClick={() => {
                setActive(i);
                setPaused(true);
              }}
              className={cx(
                'press relative flex h-11 shrink-0 items-center gap-2 overflow-hidden rounded-full px-4 text-sm font-medium',
                selected ? 'bg-ink-900 text-white' : 'bg-white text-ink-700 ring-1 ring-ink-200 hover:ring-ink-400',
              )}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {t.label}
              {selected && !paused && <span key={active} className="absolute bottom-0 left-0 h-0.5 animate-[tour-progress_6s_linear] bg-ember-400" aria-hidden />}
            </button>
          );
        })}
      </div>

      <div id="tour-panel" role="tabpanel" className="mt-10 grid items-center gap-10 lg:grid-cols-[0.75fr_1.6fr]">
        <div key={tab.key} className="animate-rise-in lg:order-none">
          <h3 className="font-display text-3xl font-semibold leading-tight tracking-tightish">{tab.title}</h3>
          <ul className="mt-6 space-y-3">
            {tab.points.map((point) => (
              <li key={point} className="flex gap-3 text-[15px] leading-6 text-ink-600">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ember-500" aria-hidden />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <Laptop label={`QFast ${tab.label} screen`}>
          <div key={tab.key} className="animate-fade-in">
            <ScaledScreen>
              <Screen />
            </ScaledScreen>
          </div>
        </Laptop>
      </div>
    </div>
  );
}
