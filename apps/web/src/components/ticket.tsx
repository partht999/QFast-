import { clsx as cx } from 'clsx';

/**
 * The queue token as a physical ticket: the object guests hold while they wait.
 * Used for the guest's live token and for illustrations of it. The notches sit
 * on the tear line between the token and its details.
 */
export function Ticket({
  label,
  number,
  status,
  statusTone = 'waiting',
  children,
  footer,
  className,
}: {
  label: string;
  number: React.ReactNode;
  status?: string;
  statusTone?: 'waiting' | 'called' | 'done' | 'muted';
  children?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  const tone = {
    waiting: 'bg-ink-100 text-ink-700',
    called: 'bg-ember-500 text-white',
    done: 'bg-basil-100 text-basil-700',
    muted: 'bg-ink-100 text-ink-500',
  }[statusTone];
  return (
    <div className={cx('ticket rounded-2xl shadow-lift', className)} style={{ ['--tear' as string]: footer ? '58%' : '100%' }}>
      <div className="px-6 pb-5 pt-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-ink-500">{label}</p>
          {status && (
            <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', tone)}>
              {statusTone === 'called' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" aria-hidden />}
              {status}
            </span>
          )}
        </div>
        <p className="tabular mt-2 font-display text-[64px] font-semibold leading-none tracking-display text-ink-900">{number}</p>
        {children}
      </div>
      {footer && (
        <>
          <div className="ticket-tear mx-5" aria-hidden />
          <div className="px-6 pb-5 pt-4">{footer}</div>
        </>
      )}
    </div>
  );
}
