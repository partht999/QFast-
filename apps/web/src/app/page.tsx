import Link from 'next/link';
import {
  ArrowRight,
  BellRing,
  Boxes,
  ChefHat,
  CircleCheck,
  IndianRupee,
  QrCode,
  Receipt,
  ScanLine,
  Smartphone,
  CalendarDays,
} from 'lucide-react';
import { MarketingFooter } from '@/components/marketing-footer';
import { MarketingHeader } from '@/components/marketing-header';
import { Laptop, Phone, ScaledScreen } from '@/components/marketing/devices';
import { GuestMenuPhone, GuestQueuePhone, GuestTrackPhone, PosScreen } from '@/components/marketing/screens';
import { ProductTour } from '@/components/marketing/product-tour';
import { customers } from '@/content/customers';

const FORMATS = ['Cafés', 'Quick-service counters', 'Family dining', 'Fine dining', 'Cloud kitchens', 'Bars & breweries', 'Bakeries', 'Food-court stalls', 'Dhabas', 'Dessert parlours'];

const LIVE_EVENTS = [
  { icon: QrCode, tone: 'text-ember-600', title: 'Table 11 ordered from the QR', detail: '2× Masala Papad, 2× Filter Coffee' },
  { icon: IndianRupee, tone: 'text-basil-600', title: 'UPI ₹1,000 received · Table 6', detail: '₹578.15 still due' },
  { icon: Boxes, tone: 'text-marigold-600', title: 'Paneer is running low', detail: '1.8 kg left · reorder at 2 kg' },
];

const FLOW = [
  { icon: ScanLine, title: 'Guest scans the table QR', detail: 'The menu opens in their browser. No app, no login.' },
  { icon: Smartphone, title: 'They order from their phone', detail: 'Or the waiter takes it on the POS. Same bill either way.' },
  { icon: ChefHat, title: 'The kitchen sees it instantly', detail: 'The ticket lands on the kitchen screen with notes and a timer.' },
  { icon: BellRing, title: 'Ready, served, on time', detail: 'Late tickets turn red. The floor sees what’s ready.' },
  { icon: Receipt, title: 'Pay any way, split any way', detail: 'UPI, cash and card on one bill. The receipt prints.' },
  { icon: Boxes, title: 'Stock updates itself', detail: 'Recipe ingredients are deducted when the bill closes.' },
];

const SETUPS = [
  {
    name: 'The café',
    shape: '20–40 seats, a busy counter',
    uses: ['Counter billing', 'Table QR ordering', 'Stamp cards'],
  },
  {
    name: 'The quick-service counter',
    shape: 'High volume, takeaway-heavy',
    uses: ['Fast POS with search', 'Kitchen display', 'Order-ready tracking for guests'],
  },
  {
    name: 'The family restaurant',
    shape: '60–150 covers, weekend queues',
    uses: ['Waitlist with live tokens', 'Tables and floor view', 'Pre-order while waiting'],
  },
  {
    name: 'The fine-dining room',
    shape: 'Long tables, long bills',
    uses: ['Table transfers and merges', 'Discounts with reasons', 'Recipe costing'],
  },
];

const FAQ = [
  ['Do I need to buy hardware?', 'No. QFast runs in the browser on the laptop, tablet or phone you already have. Receipts print from the browser to your existing printer.'],
  ['Do my guests need an app?', 'No. They scan a QR code and the menu, waitlist or order tracking opens in their phone’s browser.'],
  ['Which payments are supported?', 'Cash, UPI and card at the counter, split across one bill however the table wants. Online payment through a gateway is on the roadmap.'],
  ['Can my staff only see what they need?', 'Yes. Waiters, cashiers, kitchen staff and managers each get their own access. Discounts, voids and refunds are limited to the right roles and logged.'],
  ['Does it work with GST?', 'Each dish carries its own GST rate. Bills show tax after discounts, and your GSTIN prints on the receipt.'],
  ['What happens after the 30-day trial?', 'You choose a plan to keep ordering and the waitlist open. Your menu, orders and stock stay exactly where they are.'],
];

export default function HomePage() {
  return (
    <div className="min-h-screen overflow-x-clip bg-ink-50 text-ink-900">
      <MarketingHeader />

      <main>
        {/* ── Hero ─────────────────────────────────────────────────────────── */}
        <section className="relative">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgb(29_25_21/0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgb(29_25_21/0.045)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
          <div className="relative mx-auto max-w-7xl px-5 pt-14 text-center sm:px-8 sm:pt-20">
            <p className="mx-auto inline-flex animate-rise-in items-center gap-2 rounded-full border border-ink-200 bg-white px-3.5 py-1.5 text-sm text-ink-700 shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-basil-500" aria-hidden />
              Built for Indian restaurants and cafés
            </p>
            <h1 className="mx-auto mt-6 max-w-5xl animate-rise-in text-[44px] font-semibold leading-[0.98] sm:text-[72px] lg:text-[92px]">
              Run the whole restaurant
              <br className="hidden sm:block" /> from <span className="relative whitespace-nowrap text-ember-600">one screen.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl animate-rise-in text-lg leading-8 text-ink-600 sm:text-xl">
              Billing, kitchen display, tables, QR ordering, the waitlist and stock — connected, live, and running on the devices you already own.
            </p>
            <div className="mt-9 flex animate-rise-in flex-wrap items-center justify-center gap-3">
              <Link href="/auth/register" className="press inline-flex h-12 items-center gap-2 rounded-lg bg-ink-900 px-6 text-[15px] font-medium text-white shadow-lg shadow-ink-900/20 hover:bg-ink-800">
                Start free for 30 days <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href="#tour" className="press inline-flex h-12 items-center rounded-lg border border-ink-300 bg-white px-6 text-[15px] font-medium text-ink-800 hover:border-ink-400">
                See it in action
              </Link>
            </div>
            <p className="mt-4 text-sm text-ink-500">No card needed · No hardware to buy · Set up in an afternoon</p>
          </div>

          {/* Devices */}
          <div className="relative mx-auto mt-14 max-w-6xl px-5 pb-16 sm:px-8 sm:pb-24">
            <div aria-hidden className="absolute inset-x-10 top-16 h-2/3 rounded-full bg-ember-300/25 blur-3xl" />
            <div className="relative mx-auto max-w-5xl">
            <Laptop className="w-full" label="QFast point of sale on a laptop">
              <ScaledScreen>
                <PosScreen />
              </ScaledScreen>
            </Laptop>
            <Phone className="absolute -bottom-[12%] -right-1 w-[32%] min-w-[118px] max-w-[250px] sm:w-[22%] animate-float sm:-right-5 lg:-right-14" label="Guest QR menu on a phone">
              <ScaledScreen width={280} height={560}><GuestMenuPhone /></ScaledScreen>
            </Phone>
            </div>

            {/* Live events (illustrative), cycling */}
            <div className="absolute left-0 top-24 hidden w-72 lg:block xl:-left-10" aria-hidden>
              {LIVE_EVENTS.map((event, index) => {
                const Icon = event.icon;
                return (
                  <div
                    key={event.title}
                    className="absolute left-0 top-0 flex w-full animate-toast-cycle items-start gap-3 rounded-xl bg-white p-3.5 opacity-0 shadow-xl ring-1 ring-ink-200"
                    style={{ animationDelay: `${index * 4}s` }}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink-50">
                      <Icon className={`h-4 w-4 ${event.tone}`} />
                    </span>
                    <span className="text-left">
                      <span className="block text-sm font-medium">{event.title}</span>
                      <span className="block text-xs text-ink-500">{event.detail}</span>
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="mt-[14%] text-center text-xs text-ink-400 sm:mt-24">Product screens shown with sample data.</p>
          </div>
        </section>

        {/* ── Formats marquee ──────────────────────────────────────────────── */}
        <section aria-label="Restaurant formats QFast is built for" className="border-y border-ink-200 bg-white py-5">
          <div className="relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
            <div className="flex w-max animate-marquee gap-10 pr-10 motion-reduce:animate-none">
              {[...FORMATS, ...FORMATS].map((format, index) => (
                <span key={`${format}-${index}`} className="flex items-center gap-10 whitespace-nowrap font-display text-xl font-semibold text-ink-300">
                  {format}
                  <span className="h-1.5 w-1.5 rounded-full bg-ember-400" aria-hidden />
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* ── Customers (only real, permitted entries) ─────────────────────── */}
        {customers.length > 0 && (
          <section className="mx-auto max-w-7xl px-5 pt-20 sm:px-8">
            <p className="text-center text-sm font-medium text-ink-500">Restaurants running on QFast</p>
            <ul className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-ink-200 sm:grid-cols-3 lg:grid-cols-4">
              {customers.map((customer) => (
                <li key={customer.name} className="flex flex-col items-center justify-center bg-white px-6 py-8 text-center">
                  {customer.logo ? (
                    <img src={customer.logo} alt={customer.name} className="h-10 w-auto object-contain" />
                  ) : (
                    <span className="font-display text-xl font-semibold">{customer.name}</span>
                  )}
                  <span className="mt-2 text-xs text-ink-500">
                    {customer.format} · {customer.city}
                  </span>
                </li>
              ))}
            </ul>
            {customers.some((c) => c.quote) && (
              <div className="mt-10 grid gap-6 md:grid-cols-2">
                {customers
                  .filter((c) => c.quote)
                  .slice(0, 2)
                  .map((c) => (
                    <figure key={c.name} className="rounded-2xl bg-white p-7 ring-1 ring-ink-200">
                      <blockquote className="font-display text-xl leading-snug">“{c.quote}”</blockquote>
                      <figcaption className="mt-4 text-sm text-ink-500">
                        {c.person ? `${c.person}, ` : ''}
                        {c.name}, {c.city}
                      </figcaption>
                    </figure>
                  ))}
              </div>
            )}
          </section>
        )}

        {/* ── Product tour ─────────────────────────────────────────────────── */}
        <section id="tour" className="mx-auto max-w-7xl scroll-mt-16 px-5 py-24 sm:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-sm font-medium text-ember-600">The product</p>
            <h2 className="mt-3 font-display text-4xl font-semibold leading-tight tracking-tightish sm:text-5xl">Every station, one system.</h2>
            <p className="mt-4 text-lg leading-8 text-ink-600">The counter, the kitchen, the floor and the owner all look at the same live orders. Nothing is re-typed, nothing is lost between screens.</p>
          </div>
          <div className="mt-12">
            <ProductTour />
          </div>
        </section>

        {/* ── A service, end to end ────────────────────────────────────────── */}
        <section id="how-it-works" className="scroll-mt-16 bg-ink-900 text-white">
          <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
            <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-end">
              <h2 className="font-display text-4xl font-semibold leading-tight tracking-tightish sm:text-5xl">From the QR on the table to the closed bill.</h2>
              <p className="text-lg leading-8 text-ink-300 lg:pb-2">One order travels through the whole restaurant without anyone shouting it across the room.</p>
            </div>
            <ol className="mt-16 grid gap-px overflow-hidden rounded-2xl bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
              {FLOW.map((step, index) => {
                const Icon = step.icon;
                return (
                  <li key={step.title} className="group relative bg-ink-900 p-8 transition-colors hover:bg-ink-800">
                    <span className="tabular absolute right-6 top-6 font-display text-5xl font-semibold text-white/[0.06] transition-colors group-hover:text-ember-500/30">
                      0{index + 1}
                    </span>
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/[0.07] text-ember-300 ring-1 ring-white/10">
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <h3 className="mt-6 text-lg font-semibold">{step.title}</h3>
                    <p className="mt-2 text-[15px] leading-7 text-ink-300">{step.detail}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* ── Guests ───────────────────────────────────────────────────────── */}
        <section id="guests" className="relative scroll-mt-16 overflow-hidden">
          <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 py-24 sm:px-8 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <p className="text-sm font-medium text-ember-600">For your guests</p>
              <h2 className="mt-3 font-display text-4xl font-semibold leading-tight tracking-tightish sm:text-5xl">The wait stops being a guess.</h2>
              <p className="mt-5 text-lg leading-8 text-ink-600">
                Guests join the waitlist from the door, watch their token move, and order before they sit. At the table they order and ask for the bill from their own phone.
              </p>
              <ul className="mt-8 space-y-4">
                {[
                  ['A live token, not a shouted name', 'Their place, the parties ahead and a time estimate, updating by itself.'],
                  ['A menu that sells', 'Photos, veg marks and “most ordered”, grouped the way your menu is printed.'],
                  ['Service at a tap', 'Call a waiter or ask for the bill without waving across the room.'],
                ].map(([title, detail]) => (
                  <li key={title} className="flex gap-3">
                    <CircleCheck className="mt-0.5 h-5 w-5 shrink-0 text-basil-600" aria-hidden />
                    <span>
                      <span className="block font-medium">{title}</span>
                      <span className="block text-[15px] leading-6 text-ink-600">{detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative flex h-[520px] items-center justify-center sm:h-[600px]">
              <div aria-hidden className="absolute h-[420px] w-[420px] rounded-full bg-marigold-200/50 blur-3xl" />
              <Phone className="absolute left-[2%] top-16 w-[190px] -rotate-6 sm:left-[6%] sm:w-[230px]" label="Guest waitlist token">
                <ScaledScreen width={280} height={560}><GuestQueuePhone /></ScaledScreen>
              </Phone>
              <Phone className="relative z-10 w-[210px] sm:w-[250px]" label="Guest QR menu">
                <ScaledScreen width={280} height={560}><GuestMenuPhone /></ScaledScreen>
              </Phone>
              <Phone className="absolute right-[2%] top-20 w-[190px] rotate-6 sm:right-[6%] sm:w-[230px]" label="Guest order tracking">
                <ScaledScreen width={280} height={560}><GuestTrackPhone /></ScaledScreen>
              </Phone>
            </div>
          </div>
        </section>

        {/* ── Setups ───────────────────────────────────────────────────────── */}
        <section className="border-t border-ink-200 bg-white">
          <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-2xl">
                <p className="text-sm font-medium text-ember-600">Every kind of restaurant</p>
                <h2 className="mt-3 font-display text-4xl font-semibold leading-tight tracking-tightish sm:text-5xl">Switch on what your floor needs.</h2>
              </div>
              <p className="max-w-sm text-[15px] leading-7 text-ink-600">Every part of QFast is included. Most restaurants start with billing and the kitchen, then add the rest.</p>
            </div>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {SETUPS.map((setup) => (
                <article key={setup.name} className="group flex flex-col rounded-2xl border border-ink-200 bg-ink-50 p-6 transition-all hover:-translate-y-1 hover:border-ink-300 hover:bg-white hover:shadow-lg">
                  <h3 className="font-display text-xl font-semibold">{setup.name}</h3>
                  <p className="mt-1 text-sm text-ink-500">{setup.shape}</p>
                  <ul className="mt-6 space-y-2 border-t border-dashed border-ink-300 pt-5 text-sm text-ink-700">
                    {setup.uses.map((use) => (
                      <li key={use} className="flex items-center gap-2">
                        <span className="h-1 w-1 rounded-full bg-ember-500" aria-hidden />
                        {use}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ── Facts ────────────────────────────────────────────────────────── */}
        <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
          <dl className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['₹0', 'hardware to buy', 'Use the laptop, tablet or phone you have.'],
              ['0', 'apps for guests', 'Menus and tokens open in the browser.'],
              ['1', 'bill per table', 'From the QR, the POS or both at once.'],
              ['30', 'days free', 'Every feature, no card needed.'],
            ].map(([value, label, detail]) => (
              <div key={label} className="border-t-2 border-ink-900 pt-5">
                <dt className="flex items-baseline gap-2">
                  <span className="font-display text-6xl font-semibold tracking-display">{value}</span>
                  <span className="text-[15px] font-medium text-ink-700">{label}</span>
                </dt>
                <dd className="mt-2 text-sm text-ink-500">{detail}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* ── FAQ ──────────────────────────────────────────────────────────── */}
        <section className="mx-auto max-w-3xl px-5 pb-24 sm:px-8">
          <h2 className="text-center font-display text-3xl font-semibold tracking-tightish sm:text-4xl">Questions owners ask</h2>
          <div className="mt-10 divide-y divide-ink-200 border-y border-ink-200">
            {FAQ.map(([question, answer]) => (
              <details key={question} className="group py-5 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-[17px] font-medium">
                  {question}
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-ink-300 text-ink-500 transition-transform group-open:rotate-45" aria-hidden>
                    +
                  </span>
                </summary>
                <p className="mt-3 pr-10 text-[15px] leading-7 text-ink-600">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        {/* ── CTA ──────────────────────────────────────────────────────────── */}
        <section className="px-5 pb-20 sm:px-8">
          <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[28px] bg-ember-600 px-7 py-16 text-white sm:px-14 sm:py-20">
            <div aria-hidden className="absolute -right-24 -top-24 h-80 w-80 rounded-full border-[40px] border-white/10" />
            <div aria-hidden className="absolute -bottom-32 right-40 h-64 w-64 rounded-full border-[30px] border-white/[0.07]" />
            <div className="relative max-w-2xl">
              <h2 className="font-display text-4xl font-semibold leading-tight tracking-tightish sm:text-6xl">Tonight’s service, on QFast.</h2>
              <p className="mt-5 text-lg leading-8 text-ember-50/90">Load your menu, print the table QRs, and take the first order the same afternoon.</p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href="/auth/register" className="press inline-flex h-12 items-center gap-2 rounded-lg bg-white px-6 text-[15px] font-medium text-ember-700 hover:bg-ember-50">
                  Start free for 30 days <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
                <Link href="/contact" className="press inline-flex h-12 items-center gap-2 rounded-lg border border-white/40 px-6 text-[15px] font-medium text-white hover:bg-white/10">
                  <CalendarDays className="h-4 w-4" aria-hidden /> Book a walkthrough
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
