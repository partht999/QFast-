import { BrandMark } from './brand-mark';
import { Ticket } from './ticket';

/**
 * Sign-in and sign-up frame. The form sits directly on the page (no floating
 * card); on large screens a quiet ink panel shows what the product does.
 */
export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-ink-50 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10">
        <BrandMark href="/" label="QFast home" />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="text-[32px] font-semibold leading-tight">{title}</h1>
          <p className="mt-2 text-[15px] leading-6 text-ink-500">{subtitle}</p>
          <div className="mt-8 animate-rise-in">{children}</div>
        </div>
        <p className="text-xs text-ink-400">The full product is free for 30 days.</p>
      </section>

      <section className="relative hidden overflow-hidden bg-ink-900 lg:flex lg:flex-col lg:justify-center lg:px-16" aria-hidden>
        <p className="text-sm font-medium text-ember-300">One place for the whole visit</p>
        <h2 className="mt-4 max-w-md font-display text-4xl font-semibold leading-tight tracking-tightish text-white">
          Guests follow their place. Your team calls the next one.
        </h2>
        <ul className="mt-8 max-w-md space-y-3 text-[15px] leading-6 text-ink-300">
          <li>An entrance QR opens the queue in the browser.</li>
          <li>A table QR opens the menu for that table.</li>
          <li>The counter, kitchen, stock and stamp cards share one workspace.</li>
        </ul>
        <Ticket
          className="mt-12 w-72 rotate-[-3deg]"
          label="Token"
          number="#42"
          status="Called"
          statusTone="called"
          footer={<p className="text-sm text-ink-600">Table 6 is ready for you</p>}
        />
      </section>
    </main>
  );
}
