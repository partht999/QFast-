'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Gift,
  Hourglass,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { BackLink, releaseOverlayHistory, useOverlayHistory } from '@/components/navigation-memory';
import { getApiUrl } from '@/lib/api';
import { guestTokenUrl, readGuestToken } from '@/lib/guest-token';
import { isIndianMobile, localMobile } from '@/lib/phone';

interface CartItem {
  id: string;
  name: string;
  price: number;
  taxRate: number;
  quantity: number;
  isVeg: boolean;
  specialNote?: string;
}

export default function TableOrderPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = params?.slug as string;
  const tableNumber = decodeURIComponent((params?.tableNumber as string) || '');
  const tokenParam = searchParams?.get('token') || null;

  const isQueueParam = tableNumber.toLowerCase() === 'queue' || Boolean(tokenParam);
  const isTakeawayParam = tableNumber.toLowerCase() === 'takeaway';
  const isFixedTable = !isQueueParam && !isTakeawayParam && tableNumber.length > 0;

  const [restaurant, setRestaurant] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [orderSource, setOrderSource] = useState<'TABLE_QR' | 'QUEUE_PREORDER' | 'TAKEAWAY'>(
    isQueueParam ? 'QUEUE_PREORDER' : isTakeawayParam ? 'TAKEAWAY' : 'TABLE_QR'
  );
  const [queueToken, setQueueToken] = useState<any>(null);
  const [tipPercentage, setTipPercentage] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [menuLoadAttempt, setMenuLoadAttempt] = useState(0);
  const [placingOrder, setPlacingOrder] = useState(false);
  const orderKey = useRef('');
  const [error, setError] = useState('');
  const [menuError, setMenuError] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [detailItem, setDetailItem] = useState<any | null>(null);
  useOverlayHistory(Boolean(detailItem), () => setDetailItem(null));
  useOverlayHistory(isCartOpen, () => setIsCartOpen(false));

  const apiUrl = getApiUrl();

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  useEffect(() => {
    if (isFixedTable) return;
    const stored = typeof window !== 'undefined' ? readGuestToken(slug) : { id: '', secret: '' };
    const tokenId = tokenParam || stored.id || null;
    const secret = stored.secret;
    if (tokenId && secret) {
      fetch(guestTokenUrl(apiUrl, tokenId, secret))
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && (data.status === 'WAITING' || data.status === 'CALLED' || data.status === 'SEATED')) {
            setQueueToken(data);
            if (isQueueParam || !isFixedTable) {
              setOrderSource('QUEUE_PREORDER');
            }
            if (data.customerName && !customerName) setCustomerName(data.customerName);
            if (data.customerPhone && !customerPhone) setCustomerPhone(data.customerPhone);
          }
        })
        .catch(() => {});
    }
  }, [slug, tokenParam, isQueueParam, isFixedTable, apiUrl]);

  useEffect(() => {
    setLoading(true);
    setMenuError('');
    fetch(`${apiUrl}/api/v1/business/public/${slug}`)
      .then((res) => {
        if (!res.ok) throw new Error('Restaurant not found');
        return res.json();
      })
      .then((data) => {
        setRestaurant(data);
        const menu = data.menus?.[0];
        if (menu?.categories) {
          setCategories(menu.categories);
        }
      })
      .catch((err) => {
        console.error(err);
        setMenuError(err instanceof Error ? err.message : 'Could not load restaurant menu');
      })
      .finally(() => setLoading(false));
  }, [slug, apiUrl, menuLoadAttempt]);

  const addToCart = (item: any) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === item.id);
      if (existing) {
        return prev.map((i) =>
          i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i,
        );
      }
      return [
        ...prev,
        {
          id: item.id,
          name: item.name,
          price: Number(item.price),
          taxRate: Number(item.taxRate || 0),
          quantity: 1,
          isVeg: item.isVeg,
        },
      ];
    });
    showToast(`Added ${item.name} to order`);
  };

  const removeFromCart = (itemId: string) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === itemId);
      if (existing && existing.quantity > 1) {
        return prev.map((i) =>
          i.id === itemId ? { ...i, quantity: i.quantity - 1 } : i,
        );
      }
      return prev.filter((i) => i.id !== itemId);
    });
  };

  const deleteFromCart = (itemId: string) => {
    setCart((prev) => prev.filter((i) => i.id !== itemId));
  };

  const getQuantity = (itemId: string) => {
    return cart.find((i) => i.id === itemId)?.quantity || 0;
  };

  const subtotal = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const taxAmount = Math.round(
    cart.reduce((acc, item) => acc + Math.round(item.price * item.quantity * (item.taxRate / 100) * 100) / 100, 0) * 100,
  ) / 100;
  const tipAmount = tipPercentage > 0 ? Math.round((subtotal * tipPercentage) / 100) : 0;
  const total = subtotal + taxAmount + tipAmount;
  const totalCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const orderContext = orderSource === 'TABLE_QR'
    ? `Table ${tableNumber}`
    : orderSource === 'TAKEAWAY'
      ? 'Takeaway pickup'
      : queueToken?.tokenNumber
        ? `Queue #${queueToken.tokenNumber}`
        : 'Dine-in pre-order';

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (orderSource === 'TABLE_QR' && (!customerName.trim() || !isIndianMobile(customerPhone))) {
      setError('Enter your name and a 10-digit mobile number. Stamps are saved to that number.');
      return;
    }
    if (!orderKey.current) orderKey.current = crypto.randomUUID();
    setPlacingOrder(true);
    setError('');

    try {
      const resolvedQueueTokenId =
        orderSource === 'QUEUE_PREORDER'
          ? (queueToken?.id || tokenParam || (typeof window !== 'undefined' ? localStorage.getItem(`qfast_token_${slug}`) : undefined) || undefined)
          : undefined;

      const res = await fetch(`${apiUrl}/api/v1/orders/public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessSlug: slug,
          source: orderSource,
          tableName: orderSource === 'TABLE_QR' ? tableNumber : undefined,
          queueTokenId: resolvedQueueTokenId,
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() ? localMobile(customerPhone) : undefined,
          specialInstructions: specialInstructions.trim() || undefined,
          paymentMethod: 'UPI_AT_COUNTER',
          tipAmount,
          idempotencyKey: orderKey.current,
          items: cart.map((i) => ({
            menuItemId: i.id,
            quantity: i.quantity,
            unitPrice: i.price,
            specialNote: i.specialNote,
          })),
        }),
      });

      const orderData = await res.json();
      if (!res.ok) throw new Error(orderData.message || 'Failed to submit order');

      if (orderSource === 'TAKEAWAY' && orderData.id) {
        localStorage.setItem(`qfast_takeaway_${slug}`, orderData.id);
      }
      releaseOverlayHistory();
      const destination =
        orderSource === 'QUEUE_PREORDER' || resolvedQueueTokenId
          ? `/r/${slug}/join`
          : `/r/${slug}/order/${orderData.id}`;
      window.location.assign(destination);
    } catch (err: any) {
      setError(err.message || 'Could not place order');
      setPlacingOrder(false);
    }
  };

  // Scroll-spy: highlight the section the guest is reading.
  useEffect(() => {
    if (!categories.length || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        const id = visible?.target.getAttribute('data-category');
        if (id) setSelectedCategory(id);
      },
      { rootMargin: '-140px 0px -60% 0px' },
    );
    document.querySelectorAll('[data-category]').forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [categories, searchQuery, vegOnly, loading]);

  if (!loading && restaurant && restaurant.visitsOpen === false) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ink-50 p-6 text-center">
        <div className="max-w-sm">
          <h1 className="text-2xl font-semibold">{restaurant.name}</h1>
          <p className="mt-2 text-[15px] leading-6 text-ink-600">Ordering is paused right now. Please ask at the counter.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-ink-50" aria-busy="true" aria-label="Loading the menu">
        <div className="mx-auto max-w-2xl px-4 pt-6">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 animate-pulse rounded-xl bg-ink-200" />
            <div className="space-y-2">
              <div className="h-5 w-44 animate-pulse rounded bg-ink-200" />
              <div className="h-3 w-24 animate-pulse rounded bg-ink-100" />
            </div>
          </div>
          <div className="mt-6 h-11 animate-pulse rounded-xl bg-ink-100" />
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex gap-4 border-b border-ink-200 py-6">
              <div className="flex-1 space-y-2">
                <div className="h-4 w-40 animate-pulse rounded bg-ink-200" />
                <div className="h-3 w-16 animate-pulse rounded bg-ink-100" />
                <div className="h-3 w-full animate-pulse rounded bg-ink-100" />
              </div>
              <div className="h-28 w-28 animate-pulse rounded-xl bg-ink-100" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const allItems = categories.flatMap((c) =>
    (c.items || []).map((i: any) => ({ ...i, categoryName: c.name })),
  );
  const filtering = Boolean(searchQuery.trim()) || vegOnly;
  const matches = (item: any) => {
    if (vegOnly && !item.isVeg) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      if (!item.name.toLowerCase().includes(q) && !item.description?.toLowerCase().includes(q)) return false;
    }
    return true;
  };
  const filteredItems = allItems.filter(matches);
  const sections = categories
    .map((c) => ({ id: c.id as string, name: c.name as string, items: (c.items || []).map((i: any) => ({ ...i, categoryName: c.name })).filter(matches) }))
    .filter((c) => c.items.length > 0);

  const contextLabel =
    orderSource === 'QUEUE_PREORDER'
      ? `Queue #${queueToken?.tokenNumber || '—'}`
      : orderSource === 'TAKEAWAY'
        ? 'Takeaway'
        : `Table ${tableNumber.replace(/^table\s*/i, '')}`;

  const jumpTo = (id: string) => {
    setSelectedCategory(id);
    document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderItem = (item: any) => {
    const qty = getQuantity(item.id);
    return (
      <li key={item.id} className="flex gap-4 py-5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <VegMark veg={item.isVeg} />
            {item.mostOrdered && <span className="text-xs font-medium text-ember-600">Most ordered</span>}
            {!item.mostOrdered && item.badge && <span className="text-xs font-medium text-ink-500">{item.badge}</span>}
          </div>
          <h3 className="mt-1.5 text-[17px] font-semibold leading-snug text-ink-900">{item.name}</h3>
          <p className="tabular mt-1 text-[15px] font-medium text-ink-800">₹{Number(item.price).toFixed(0)}</p>
          {item.description && <p className="mt-2 line-clamp-2 text-sm leading-5 text-ink-500">{item.description}</p>}
          <button type="button" onClick={() => setDetailItem(item)} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-ink-700 underline decoration-ink-300 underline-offset-4 hover:decoration-ink-700">
            Details{item.prepTimeMinutes ? ` · ~${item.prepTimeMinutes} min` : ''}
          </button>
        </div>
        <div className="relative w-32 shrink-0 pb-4">
          {item.imageUrl ? (
            <button type="button" onClick={() => setDetailItem(item)} className="block w-full" aria-label={`Photo of ${item.name}`}>
              <img src={item.imageUrl} alt="" loading="lazy" className="h-28 w-32 rounded-xl object-cover" />
            </button>
          ) : (
            <div className="h-16 w-32" aria-hidden />
          )}
          <div className="absolute inset-x-3 bottom-0">
            <Stepper qty={qty} name={item.name} onAdd={() => addToCart(item)} onRemove={() => removeFromCart(item.id)} />
          </div>
        </div>
      </li>
    );
  };

  return (
    <div className="min-h-screen bg-ink-50 pb-32 text-ink-900">
      {toastMessage && (
        <div role="status" className="fixed left-1/2 top-3 z-50 flex -translate-x-1/2 animate-rise-in items-center gap-2 rounded-full bg-ink-900 px-4 py-2 text-sm text-white shadow-lg">
          <CheckCircle2 className="h-4 w-4 text-basil-300" aria-hidden />
          {toastMessage}
        </div>
      )}

      {/* Restaurant identity */}
      <header className="mx-auto max-w-2xl px-4 pb-4 pt-4">
        <div className="flex items-center justify-between gap-2">
          {!isFixedTable ? <BackLink fallback={`/r/${slug}/join`} /> : <span />}
          <div className="flex items-center gap-1.5">
            <Link href={`/r/${slug}/loyalty`} className="press inline-flex h-9 items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 text-sm font-medium text-ink-700">
              <Gift className="h-4 w-4 text-ember-600" aria-hidden /> Stamps
            </Link>
          </div>
        </div>
        <div className="mt-4 flex items-start gap-3.5">
          {restaurant?.logoUrl ? (
            <img src={restaurant.logoUrl} alt="" className="h-14 w-14 shrink-0 rounded-2xl object-cover" />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-ink-900 font-display text-xl font-semibold text-white">
              {(restaurant?.name || 'R')[0]}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-[26px] font-semibold leading-tight">{restaurant?.name || 'Restaurant'}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-ink-500">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-ink-900 px-2 py-0.5 text-xs font-medium text-white">{contextLabel}</span>
              <span>
                {orderSource === 'QUEUE_PREORDER'
                  ? 'Served at your table'
                  : orderSource === 'TAKEAWAY'
                    ? 'Pick up at the counter'
                    : 'Order here, pay when you’re done'}
              </span>
            </p>
            {restaurant?.instagramHandle && (
              <a href={`https://instagram.com/${restaurant.instagramHandle}`} target="_blank" rel="noreferrer" className="mt-1 inline-block text-sm text-ink-500 hover:text-ink-800">
                @{restaurant.instagramHandle}
              </a>
            )}
          </div>
        </div>
      </header>

      {orderSource === 'QUEUE_PREORDER' && (
        <div className="mx-auto max-w-2xl px-4 pb-3">
          <div className="flex items-start gap-3 rounded-xl bg-marigold-50 px-4 py-3 text-sm text-marigold-900 ring-1 ring-marigold-200">
            <Hourglass className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <p className="flex-1">
              {queueToken?.status === 'SEATED'
                ? `You’re at ${queueToken.table?.name ? `table ${queueToken.table.name}` : 'your table'}. New items join the same bill.`
                : 'Order while you wait. The kitchen starts when you’re seated.'}
            </p>
            <Link href={`/r/${slug}/join`} className="shrink-0 font-medium underline underline-offset-4">
              My place
            </Link>
          </div>
        </div>
      )}

      {/* Sticky search + categories */}
      <div className="sticky top-0 z-20 border-b border-ink-200 bg-ink-50/95 supports-[backdrop-filter]:bg-ink-50/85 supports-[backdrop-filter]:backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 pt-3">
          <label className="relative flex-1">
            <span className="sr-only">Search the menu</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${allItems.length} dishes`}
              className="h-11 w-full rounded-xl border border-ink-200 bg-white pl-10 pr-9 text-base placeholder:text-ink-400 focus:border-ember-500 focus:outline-none focus:ring-2 focus:ring-ember-500/15"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-ink-400 hover:text-ink-700">
                <X className="h-4 w-4" aria-hidden />
              </button>
            )}
          </label>
          <button
            type="button"
            role="switch"
            aria-checked={vegOnly}
            onClick={() => setVegOnly(!vegOnly)}
            className={`press flex h-11 shrink-0 items-center gap-2 rounded-xl border px-3 text-sm font-medium ${vegOnly ? 'border-basil-600 bg-basil-50 text-basil-700' : 'border-ink-200 bg-white text-ink-700'}`}
          >
            <span className={`relative h-4 w-7 rounded-full transition-colors ${vegOnly ? 'bg-basil-600' : 'bg-ink-300'}`} aria-hidden>
              <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${vegOnly ? 'left-3.5' : 'left-0.5'}`} />
            </span>
            Veg
          </button>
        </div>
        {!filtering && sections.length > 1 && (
          <nav aria-label="Menu sections" className="scrollbar-none mx-auto flex max-w-2xl gap-1 overflow-x-auto px-4 py-2.5">
            {sections.map((section) => (
              <button
                key={section.id}
                type="button"
                onClick={() => jumpTo(section.id)}
                aria-current={selectedCategory === section.id ? 'true' : undefined}
                className={`press shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium ${selectedCategory === section.id ? 'bg-ink-900 text-white' : 'text-ink-600 hover:bg-ink-100'}`}
              >
                {section.name}
              </button>
            ))}
          </nav>
        )}
        {filtering && <div className="h-3" />}
      </div>

      <main className="mx-auto max-w-2xl px-4">
        {menuError ? (
          <div role="alert" className="mt-6 rounded-xl bg-red-50 p-5 text-sm text-red-800 ring-1 ring-red-200">
            <p className="font-medium">We couldn’t load this menu.</p>
            <p className="mt-1">{menuError}</p>
            <button
              type="button"
              onClick={() => {
                setMenuError('');
                setMenuLoadAttempt((attempt) => attempt + 1);
              }}
              className="press mt-3 h-10 rounded-lg bg-white px-4 font-medium text-red-800 ring-1 ring-red-200"
            >
              Try again
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-20 text-center">
            <UtensilsCrossed className="mx-auto h-8 w-8 text-ink-300" aria-hidden />
            <p className="mt-3 font-medium text-ink-800">{allItems.length === 0 ? 'The menu is being updated' : 'Nothing matches that'}</p>
            <p className="mt-1 text-sm text-ink-500">{allItems.length === 0 ? 'Ask the staff for today’s menu.' : 'Try another word, or turn off Veg.'}</p>
            {filtering && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setVegOnly(false);
                }}
                className="press mt-5 h-10 rounded-lg border border-ink-300 bg-white px-4 text-sm font-medium"
              >
                Show the full menu
              </button>
            )}
          </div>
        ) : filtering ? (
          <ul className="divide-y divide-ink-200">{filteredItems.map(renderItem)}</ul>
        ) : (
          sections.map((section) => (
            <section key={section.id} id={`cat-${section.id}`} className="scroll-mt-32 pt-6" data-category={section.id}>
              <h2 className="flex items-baseline justify-between font-display text-xl font-semibold tracking-tightish">
                {section.name}
                <span className="font-sans text-sm font-normal text-ink-400">{section.items.length}</span>
              </h2>
              <ul className="divide-y divide-ink-200">{section.items.map(renderItem)}</ul>
            </section>
          ))
        )}
        <p className="py-10 text-center text-xs text-ink-400">
          Ordering by <span className="font-display font-semibold text-ink-500">QFast</span>
        </p>
      </main>

      {totalCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 animate-slide-up px-3 pb-[max(env(safe-area-inset-bottom),12px)] pt-2">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="press mx-auto flex h-14 w-full max-w-2xl items-center justify-between rounded-2xl bg-ember-600 px-5 text-white shadow-xl hover:bg-ember-700"
          >
            <span className="text-left">
              <span className="block text-xs text-ember-100">
                {totalCount} {totalCount === 1 ? 'item' : 'items'} · {contextLabel}
              </span>
              <span className="tabular block font-display text-lg font-semibold leading-tight">₹{total.toFixed(2)}</span>
            </span>
            <span className="flex items-center gap-1.5 font-medium">
              View order <ArrowRight className="h-4 w-4" aria-hidden />
            </span>
          </button>
        </div>
      )}

      {isCartOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="cart-title">
          <div className="absolute inset-0 animate-fade-in bg-ink-950/45" onClick={() => setIsCartOpen(false)} aria-hidden />
          <div className="relative flex max-h-[92dvh] w-full max-w-lg animate-slide-up flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-ink-200 sm:hidden" aria-hidden />
            <div className="flex items-center justify-between px-5 pb-3 pt-3">
              <div>
                <h2 id="cart-title" className="font-display text-xl font-semibold tracking-tightish">Your order</h2>
                <p className="text-sm text-ink-500">
                  {restaurant?.name} · {contextLabel}
                </p>
              </div>
              <button type="button" onClick={() => setIsCartOpen(false)} aria-label="Close" className="rounded-full p-2 text-ink-500 hover:bg-ink-100">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 pb-5">
              <ul className="divide-y divide-ink-100">
                {cart.map((item) => (
                  <li key={item.id} className="flex items-center gap-3 py-3">
                    <VegMark veg={item.isVeg} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium">{item.name}</p>
                      <p className="tabular text-sm text-ink-500">₹{(item.price * item.quantity).toFixed(2)}</p>
                    </div>
                    <div className="w-[104px]">
                      <Stepper qty={item.quantity} name={item.name} onAdd={() => addToCart(item)} onRemove={() => removeFromCart(item.id)} compact />
                    </div>
                    <button type="button" onClick={() => deleteFromCart(item.id)} className="rounded-md p-1.5 text-ink-300 hover:text-red-600" aria-label={`Remove ${item.name}`}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>

              <form onSubmit={handlePlaceOrder} className="mt-3 space-y-5">
                {!isFixedTable && !isTakeawayParam && !queueToken && !tokenParam && (
                  <fieldset>
                    <legend className="mb-2 text-sm font-medium text-ink-700">How are you eating?</legend>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { value: 'QUEUE_PREORDER' as const, icon: Hourglass, title: 'Dine in', hint: 'Served when you’re seated' },
                        { value: 'TAKEAWAY' as const, icon: ShoppingBag, title: 'Takeaway', hint: 'Packed at the counter' },
                      ].map((option) => {
                        const Icon = option.icon;
                        const active = orderSource === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setOrderSource(option.value)}
                            className={`press rounded-xl border p-3 text-left ${active ? 'border-ember-500 bg-ember-50' : 'border-ink-200 bg-white'}`}
                          >
                            <Icon className={`h-4 w-4 ${active ? 'text-ember-600' : 'text-ink-400'}`} aria-hidden />
                            <span className="mt-2 block text-sm font-medium">{option.title}</span>
                            <span className="block text-xs text-ink-500">{option.hint}</span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <GuestField id="order-customer-name" label={`Your name${orderSource === 'TABLE_QR' ? '' : ' (optional)'}`}>
                    <input id="order-customer-name" type="text" autoComplete="name" required={orderSource === 'TABLE_QR'} value={customerName} onChange={(e) => setCustomerName(e.target.value)} className={guestInput} />
                  </GuestField>
                  <GuestField id="order-customer-phone" label={`Mobile${orderSource === 'TABLE_QR' ? '' : ' (optional)'}`} hint="Your stamps are saved to this number">
                    <input id="order-customer-phone" type="tel" autoComplete="tel" inputMode="numeric" maxLength={14} required={orderSource === 'TABLE_QR'} value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className={guestInput} />
                  </GuestField>
                </div>
                <GuestField id="order-instructions" label="Notes for the kitchen (optional)">
                  <textarea id="order-instructions" rows={2} value={specialInstructions} onChange={(e) => setSpecialInstructions(e.target.value)} placeholder="Allergies, spice level…" className={`${guestInput} h-auto resize-none py-2.5`} />
                </GuestField>

                <fieldset>
                  <legend className="mb-2 text-sm font-medium text-ink-700">Tip the team (optional)</legend>
                  <div className="grid grid-cols-4 gap-2">
                    {[0, 5, 10, 15].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        aria-pressed={tipPercentage === pct}
                        onClick={() => setTipPercentage(pct)}
                        className={`press h-10 rounded-lg border text-sm font-medium ${tipPercentage === pct ? 'border-ink-900 bg-ink-900 text-white' : 'border-ink-200 bg-white text-ink-700'}`}
                      >
                        {pct === 0 ? 'None' : `${pct}%`}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <dl className="space-y-1.5 border-t border-dashed border-ink-200 pt-4 text-sm">
                  <div className="flex justify-between text-ink-600">
                    <dt>Items</dt>
                    <dd className="tabular">₹{subtotal.toFixed(2)}</dd>
                  </div>
                  <div className="flex justify-between text-ink-600">
                    <dt>Tax</dt>
                    <dd className="tabular">₹{taxAmount.toFixed(2)}</dd>
                  </div>
                  {tipAmount > 0 && (
                    <div className="flex justify-between text-ink-600">
                      <dt>Tip</dt>
                      <dd className="tabular">₹{tipAmount.toFixed(2)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between pt-1 font-display text-lg font-semibold">
                    <dt>To pay</dt>
                    <dd className="tabular">₹{total.toFixed(2)}</dd>
                  </div>
                </dl>
                <p className="text-xs leading-5 text-ink-500">
                  {orderSource === 'QUEUE_PREORDER'
                    ? 'Nothing is charged now. Pay by UPI, cash or card after you’re seated.'
                    : 'Nothing is charged now. Pay by UPI, cash or card when you’re done — the restaurant confirms the final bill.'}
                </p>

                {error && (
                  <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">
                    {error}
                  </p>
                )}
                <button type="submit" disabled={placingOrder} className="press flex w-full items-center justify-center gap-2 rounded-xl bg-ember-600 py-3.5 text-[15px] font-medium text-white hover:bg-ember-700 disabled:opacity-60">
                  {placingOrder
                    ? orderSource === 'QUEUE_PREORDER'
                      ? 'Saving your order…'
                      : 'Sending to the kitchen…'
                    : orderSource === 'QUEUE_PREORDER'
                      ? 'Add to my pre-order'
                      : orderSource === 'TAKEAWAY'
                        ? 'Place takeaway order'
                        : 'Send to the kitchen'}
                  {!placingOrder && <ArrowRight className="h-4 w-4" aria-hidden />}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {detailItem && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="dish-title">
          <div className="absolute inset-0 animate-fade-in bg-ink-950/45" onClick={() => setDetailItem(null)} aria-hidden />
          <div className="relative w-full max-w-md animate-slide-up overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
            {detailItem.imageUrl && <img src={detailItem.imageUrl} alt="" className="h-56 w-full object-cover" />}
            <button type="button" onClick={() => setDetailItem(null)} aria-label="Close" className="absolute right-3 top-3 rounded-full bg-white/95 p-2 text-ink-700 shadow">
              <X className="h-4 w-4" aria-hidden />
            </button>
            <div className="p-5 pb-[max(env(safe-area-inset-bottom),20px)]">
              <div className="flex items-center gap-2">
                <VegMark veg={detailItem.isVeg} />
                {detailItem.mostOrdered && <span className="text-xs font-medium text-ember-600">Most ordered</span>}
                {detailItem.prepTimeMinutes && (
                  <span className="inline-flex items-center gap-1 text-xs text-ink-500">
                    <Clock className="h-3 w-3" aria-hidden /> ~{detailItem.prepTimeMinutes} min
                  </span>
                )}
              </div>
              <h2 id="dish-title" className="mt-2 text-2xl font-semibold">{detailItem.name}</h2>
              <p className="tabular mt-1 text-lg">₹{Number(detailItem.price).toFixed(0)}</p>
              {detailItem.description && <p className="mt-3 text-[15px] leading-6 text-ink-600">{detailItem.description}</p>}
              <p className="mt-3 text-sm text-ink-500">{detailItem.servedAs ? `Served: ${detailItem.servedAs}` : 'Ask the staff how this dish is served.'}</p>
              <button
                type="button"
                onClick={() => {
                  addToCart(detailItem);
                  setDetailItem(null);
                }}
                className="press mt-5 h-12 w-full rounded-xl bg-ember-600 text-[15px] font-medium text-white hover:bg-ember-700"
              >
                Add to order · ₹{Number(detailItem.price).toFixed(0)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const guestInput =
  'h-11 w-full rounded-lg border border-ink-200 bg-white px-3 text-base text-ink-900 placeholder:text-ink-400 focus:border-ember-500 focus:outline-none focus:ring-2 focus:ring-ember-500/15';

function GuestField({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink-700">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-ink-400">{hint}</p>}
    </div>
  );
}

/** Indian food-labelling mark: green square-and-dot for veg, red for non-veg. */
function VegMark({ veg }: { veg: boolean }) {
  return (
    <span
      role="img"
      aria-label={veg ? 'Vegetarian' : 'Non-vegetarian'}
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] ${veg ? 'border-basil-600' : 'border-red-700'}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${veg ? 'bg-basil-600' : 'bg-red-700'}`} />
    </span>
  );
}

function Stepper({ qty, name, onAdd, onRemove, compact }: { qty: number; name: string; onAdd: () => void; onRemove: () => void; compact?: boolean }) {
  if (qty === 0) {
    return (
      <button
        type="button"
        onClick={onAdd}
        aria-label={`Add ${name}`}
        className="press flex h-9 w-full items-center justify-center rounded-lg border border-ink-200 bg-white text-sm font-semibold uppercase tracking-wide text-ember-600 shadow-md hover:border-ember-300"
      >
        Add
      </button>
    );
  }
  return (
    <div className={`flex h-9 w-full items-center justify-between rounded-lg bg-ember-600 text-white ${compact ? '' : 'shadow-md'}`}>
      <button type="button" onClick={onRemove} aria-label={`One less ${name}`} className="flex h-9 w-9 items-center justify-center rounded-l-lg hover:bg-ember-700">
        <Minus className="h-3.5 w-3.5" aria-hidden />
      </button>
      <span key={qty} className="tabular animate-tick text-sm font-semibold" aria-live="polite">
        {qty}
      </span>
      <button type="button" onClick={onAdd} aria-label={`One more ${name}`} className="flex h-9 w-9 items-center justify-center rounded-r-lg hover:bg-ember-700">
        <Plus className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}
