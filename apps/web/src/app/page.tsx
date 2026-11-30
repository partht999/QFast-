import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  Boxes,
  ChefHat,
  ClipboardList,
  Coffee,
  QrCode,
  Receipt,
  Scissors,
  Stethoscope,
  Store,
  Ticket as TicketIcon,
  Wrench,
} from 'lucide-react';
import { MarketingFooter } from '@/components/marketing-footer';
import { MarketingHeader } from '@/components/marketing-header';
import { Ticket } from '@/components/ticket';

const problems = [
  {
    title: 'The room fills up before anyone is served',
    detail: 'People stand because they are afraid of losing their place. Staff spend the rush answering “how long?” instead of doing the work.',
  },
  {
    title: 'Paper tokens and shouted names do not scale',
    detail: 'A missed call becomes a no-show. The next person does not know they are next. The counter has no shared picture of the line.',
  },
  {
    title: 'One busy hour sets the tone for the whole day',
    detail: 'Clinics, salons, labs, service desks and restaurants lose the same thing: time, calm, and customers who would have stayed if the wait was clear.',
  },
];

const steps = [
  {
    icon: QrCode,
    title: 'Put a QR at the entrance',
    detail: 'Customers join from the browser. There is no app to install and no public directory of every business on QFast.',
  },
  {
    icon: TicketIcon,
    title: 'They keep their place in line',
    detail: 'Each person sees their token and where they stand. Your team sees the same line, in the order people joined.',
  },
  {
    icon: Bell,
    title: 'Call the next person',
    detail: 'One tap on the staff board calls, recalls or completes the visit. The customer is told on the page they already have open.',
  },
];

const restaurantTools = [
  { icon: Receipt, title: 'Counter and table billing', detail: 'Take orders at the counter or the table, split a bill across cash, UPI and card, and print the receipt.' },
  { icon: ChefHat, title: 'Kitchen screen', detail: 'Tickets arrive the moment they are sent, with notes, timers and a clear ready column.' },
  { icon: Boxes, title: 'Stock that follows sales', detail: 'Recipes deduct ingredients when a bill closes. Purchases, wastage and counts keep the numbers honest.' },
];

const industries = [
  { icon: Store, label: 'Restaurants', href: '/restaurants', detail: 'The waitlist, plus table ordering, billing, kitchen and stock.' },
  { icon: Coffee, label: 'Cafes', href: '/cafes', detail: 'The same queue and table QR, sized for a counter that turns over fast.' },
  { icon: Stethoscope, label: 'Clinics', href: '/clinics', detail: 'One live queue. A completed visit asks for a Google review.' },
  { icon: Scissors, label: 'Salons', href: '/salons', detail: 'One walk-in queue, in arrival order.' },
  { icon: ClipboardList, label: 'Diagnostics', href: '/diagnostics', detail: 'One queue for collection and imaging.' },
  { icon: Wrench, label: 'Service centres', href: '/service-centres', detail: 'One queue for the counter.' },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-ink-50 text-ink-900">
      <MarketingHeader />

      <main>
        {/* ── Hero ─────────────────────────────────────────────────────────── */}
        <section className="mx-auto grid max-w-7xl gap-12 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:pt-20">
          <div className="animate-rise-in">
            <p className="text-sm font-medium text-ember-600">For restaurants, cafés, clinics, salons and service desks</p>
            <h1 className="mt-5 max-w-3xl text-[44px] font-semibold leading-[1.02] text-ink-900 sm:text-[64px] lg:text-[76px]">
              The wait should be <span className="text-ember-600">obvious.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-ink-600">
              QFast gives every customer a place in line from a QR code, and gives your team one board to call the next person. Restaurants also run table ordering, billing, the kitchen and stock from the same place.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href="/auth/register" className="press inline-flex h-12 items-center gap-2 rounded-lg bg-ink-900 px-5 text-[15px] font-medium text-white hover:bg-ink-800">
                Open your queue <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href="/contact" className="press inline-flex h-12 items-center rounded-lg border border-ink-300 bg-white px-5 text-[15px] font-medium text-ink-800 hover:border-ink-400">
                Book a demo
              </Link>
            </div>
            <dl className="mt-12 grid max-w-lg grid-cols-3 gap-6 border-t border-ink-200 pt-6">
              {[
                ['30 days', 'Full product, free'],
                ['1 QR', 'Where every guest starts'],
                ['0 apps', 'Runs in the browser'],
              ].map(([value, label]) => (
                <div key={label}>
                  <dt className="font-display text-2xl font-semibold tracking-tightish text-ink-900">{value}</dt>
                  <dd className="mt-1 text-sm text-ink-500">{label}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* The guest's view and the counter's view of the same line. */}
          <div className="relative mx-auto w-full max-w-sm animate-rise-in lg:max-w-none" aria-label="Illustration of a guest token and the staff board">
            <div className="absolute -right-2 top-10 hidden w-56 rotate-[3deg] rounded-2xl border border-ink-200 bg-white p-4 shadow-lg sm:block lg:-right-4">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-ink-500">Staff board</p>
              <ul className="mt-3 space-y-2 text-sm">
                {[
                  ['#24', 'Ananya R.', 'Called'],
                  ['#25', 'Imran Q.', 'Next'],
                  ['#26', 'Meera I.', '2 · party'],
                ].map(([token, name, state], index) => (
                  <li key={token} className="flex items-center gap-3">
                    <span className={`tabular font-display font-semibold ${index === 0 ? 'text-ember-600' : 'text-ink-800'}`}>{token}</span>
                    <span className="flex-1 truncate text-ink-600">{name}</span>
                    <span className="text-xs text-ink-400">{state}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 rounded-lg bg-ink-900 py-2 text-center text-sm font-medium text-white">Call next</div>
            </div>
            <Ticket
              className="relative w-[88%] -rotate-[2deg] sm:w-72"
              label="Your token"
              number="#25"
              status="You’re next"
              statusTone="called"
              footer={
                <dl className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-ink-500">Ahead of you</dt>
                    <dd className="mt-0.5 font-display text-xl font-semibold">1 party</dd>
                  </div>
                  <div>
                    <dt className="text-ink-500">About</dt>
                    <dd className="mt-0.5 font-display text-xl font-semibold">4 min</dd>
                  </div>
                </dl>
              }
            >
              <p className="mt-3 text-sm text-ink-600">Copper Kettle Kitchen · party of 2</p>
            </Ticket>
            <p className="mt-6 text-xs text-ink-400">Illustration. Guests only ever see the queue for the business they joined.</p>
          </div>
        </section>

        {/* ── Problem ──────────────────────────────────────────────────────── */}
        <section className="border-y border-ink-200 bg-white">
          <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
            <h2 className="max-w-2xl font-display text-3xl font-semibold tracking-tightish sm:text-4xl">Waiting feels worse when nobody can see the line.</h2>
            <ol className="mt-12 grid gap-10 md:grid-cols-3">
              {problems.map((problem, index) => (
                <li key={problem.title} className="border-t-2 border-ink-900 pt-5">
                  <span className="tabular font-display text-sm font-semibold text-ember-600">0{index + 1}</span>
                  <h3 className="mt-2 text-lg font-semibold leading-snug">{problem.title}</h3>
                  <p className="mt-3 text-[15px] leading-7 text-ink-600">{problem.detail}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── How it works ─────────────────────────────────────────────────── */}
        <section id="how-it-works" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-20 sm:px-8">
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="text-sm font-medium text-ember-600">How it works</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tightish sm:text-4xl">Three steps between the door and a calmer counter.</h2>
            </div>
            <ol className="relative space-y-10 border-l border-dashed border-ink-300 pl-8">
              {steps.map((step, index) => {
                const Icon = step.icon;
                return (
                  <li key={step.title} className="relative">
                    <span className="absolute -left-[49px] flex h-9 w-9 items-center justify-center rounded-full border border-ink-200 bg-white text-ember-600 shadow-sm">
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    <p className="text-sm text-ink-400">Step {index + 1}</p>
                    <h3 className="mt-1 text-xl font-semibold">{step.title}</h3>
                    <p className="mt-2 max-w-xl text-[15px] leading-7 text-ink-600">{step.detail}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* ── Restaurants ──────────────────────────────────────────────────── */}
        <section className="bg-ink-900 text-white">
          <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-2xl">
                <p className="text-sm font-medium text-ember-300">For restaurants and cafés</p>
                <h2 className="mt-3 font-display text-3xl font-semibold tracking-tightish sm:text-4xl">From the waitlist to the closed bill, in one system.</h2>
              </div>
              <Link href="/restaurants" className="inline-flex items-center gap-2 text-sm font-medium text-ember-300 hover:text-ember-200">
                See the restaurant tools <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <div className="mt-12 grid gap-px overflow-hidden rounded-2xl bg-white/10 md:grid-cols-3">
              {restaurantTools.map((tool) => {
                const Icon = tool.icon;
                return (
                  <div key={tool.title} className="bg-ink-900 p-7">
                    <Icon className="h-5 w-5 text-ember-300" aria-hidden />
                    <h3 className="mt-5 text-lg font-semibold">{tool.title}</h3>
                    <p className="mt-2 text-[15px] leading-7 text-ink-300">{tool.detail}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── Industries ───────────────────────────────────────────────────── */}
        <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
          <h2 className="font-display text-3xl font-semibold tracking-tightish">The same queue, shaped for your work.</h2>
          <ul className="mt-10 divide-y divide-ink-200 border-y border-ink-200">
            {industries.map((industry) => {
              const Icon = industry.icon;
              return (
                <li key={industry.label}>
                  <Link href={industry.href} className="group flex items-center gap-5 py-5 transition-colors hover:bg-white sm:px-3">
                    <Icon className="h-5 w-5 shrink-0 text-ink-400 transition-colors group-hover:text-ember-600" aria-hidden />
                    <span className="w-40 shrink-0 text-lg font-semibold">{industry.label}</span>
                    <span className="hidden flex-1 text-[15px] text-ink-600 sm:block">{industry.detail}</span>
                    <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-ink-300 transition-transform group-hover:translate-x-1 group-hover:text-ink-700" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ── Pricing note + CTA ───────────────────────────────────────────── */}
        <section className="mx-auto max-w-7xl px-5 pb-20 sm:px-8">
          <div className="grid gap-10 rounded-3xl bg-ember-600 px-7 py-12 text-white sm:px-12 lg:grid-cols-[1.3fr_0.7fr] lg:items-center">
            <div>
              <h2 className="font-display text-3xl font-semibold tracking-tightish sm:text-4xl">Thirty days of the full product, then a subscription.</h2>
              <p className="mt-4 max-w-2xl text-[15px] leading-7 text-ember-50/90">
                Restaurants and cafés get the queue, table ordering, billing, the kitchen and stamp cards. Clinics, salons, labs and service desks get a live queue and a Google review after the visit. When the 30 days end, the workspace asks you to subscribe before customers can join again.
              </p>
            </div>
            <div className="flex flex-col gap-3 lg:items-end">
              <Link href="/auth/register" className="press inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-white px-6 text-[15px] font-medium text-ember-700 hover:bg-ember-50">
                Open your queue today <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href="/pricing" className="text-sm font-medium text-white/85 underline-offset-4 hover:underline">
                See pricing
              </Link>
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
