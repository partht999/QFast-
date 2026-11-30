'use client';

import { tableLabel } from '@/lib/table-name';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  CheckCircle2,
  Bell,
  Receipt,
  Star,
  ExternalLink,
  Gift,
  ChefHat,
  ClipboardCheck,
  BellRing,
  PartyPopper,
} from 'lucide-react';
import { getApiUrl } from '@/lib/api';
import { lineName } from '@/lib/order-line';
import { reviewHref } from '@/lib/google-place';
import { BrandLockup } from '@/components/brand-mark';
import { BackLink } from '@/components/navigation-memory';
import { GuestVisitActions } from '@/components/guest-visit-actions';
import { VisitBill } from '@/components/visit-bill';
import { ReviewPrompt } from '@/components/review-prompt';

export default function OrderTrackingPage() {
  const params = useParams();
  const slug = params?.slug as string;
  const orderId = params?.orderId as string;

  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [assistanceMsg, setAssistanceMsg] = useState('');
  const [rating, setRating] = useState(5);
  const [tags, setTags] = useState<string[]>([]);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  const apiUrl = getApiUrl();

  const fetchOrder = async () => {
    try {
      const res = await fetch(`${apiUrl}/api/v1/orders/public/${orderId}`);
      if (res.ok) {
        const data = await res.json();
        setOrder(data);
        if (data.status === 'COMPLETED' && !sessionStorage.getItem(`qfast_review_order_${orderId}`)) {
          sessionStorage.setItem(`qfast_review_order_${orderId}`, '1');
          setReviewOpen(true);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrder();
    const interval = setInterval(fetchOrder, 4000);
    return () => clearInterval(interval);
  }, [orderId]);

  const askStaff = async (kind: 'waiter' | 'bill', reason?: string) => {
    try {
      await fetch(`${apiUrl}/api/v1/orders/public/${orderId}/help`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind }),
      });
      setAssistanceMsg(
        kind === 'bill'
          ? 'The host has your bill request.'
          : `The host knows you need someone${reason ? ` for ${reason}` : ''}.`,
      );
    } catch {
      setAssistanceMsg('Could not reach the host. Please wave someone down.');
    }
    setTimeout(() => setAssistanceMsg(''), 6000);
  };

  const toggleTag = (t: string) => {
    setTags((prev) =>
      prev.includes(t) ? prev.filter((item) => item !== t) : [...prev, t],
    );
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingFeedback(true);

    try {
      await fetch(`${apiUrl}/api/v1/reviews/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessSlug: slug,
          orderId,
          rating,
          tags,
          comment: feedbackComment,
          customerPhone: order?.customerPhone,
        }),
      });
      setFeedbackSubmitted(true);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmittingFeedback(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-50 flex items-center justify-center p-4">
        <div className="text-center">
          <div className="w-12 h-12 border-3 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-semibold text-neutral-500 tracking-wide uppercase">Locating order status...</p>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-neutral-50 flex items-center justify-center p-4">
        <div className="text-center max-w-sm bg-white p-8 rounded-3xl border border-neutral-100 shadow-sm">
          <Receipt className="w-12 h-12 text-neutral-300 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-neutral-800">Order not found</h2>
          <p className="text-xs text-neutral-400 mt-1">Please ask your server for assistance.</p>
        </div>
      </div>
    );
  }

  const isTakeaway = order.source === 'TAKEAWAY';
  const steps = isTakeaway
    ? [
        { key: 'PENDING', label: 'Order received', desc: 'The kitchen has your takeaway', icon: ClipboardCheck },
        { key: 'PREPARING', label: 'Cooking', desc: 'Your food is being prepared', icon: ChefHat },
        { key: 'READY', label: 'Ready to collect', desc: 'Come to the counter', icon: BellRing },
        { key: 'COMPLETED', label: 'Collected', desc: 'Your bill is ready to download', icon: PartyPopper },
      ]
    : [
        { key: 'PENDING', label: 'Order Received', desc: 'Sent to kitchen display', icon: ClipboardCheck },
        { key: 'PREPARING', label: 'In Kitchen', desc: 'Chef is cooking your meal', icon: ChefHat },
        { key: 'READY', label: 'Ready to Serve', desc: 'On the way to your table', icon: BellRing },
        { key: 'COMPLETED', label: 'Served', desc: 'Enjoy your meal!', icon: PartyPopper },
      ];

  const getStepStatus = (stepKey: string) => {
    const statusOrder = ['PENDING', 'ACCEPTED', 'PREPARING', 'READY', 'COMPLETED'];
    const currentIdx = statusOrder.indexOf(order.status === 'ACCEPTED' ? 'PREPARING' : order.status);
    const targetIdx = statusOrder.indexOf(stepKey);

    if (currentIdx > targetIdx) return 'done';
    if (currentIdx === targetIdx) return 'current';
    return 'upcoming';
  };

  const isCompleted = order.status === 'COMPLETED';
  const totalAmount = Number(order.totalAmount || 0);

  return (
    <div className="min-h-screen bg-ink-50 pb-20 text-ink-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-ink-200 bg-ink-50 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <BackLink
            fallback={
              order.table?.name
                ? `/r/${slug}/table/${encodeURIComponent(order.table.name)}`
                : order.source === 'TAKEAWAY'
                  ? `/r/${slug}/table/takeaway`
                  : `/r/${slug}/join`
            }
          />
          <BrandLockup
            href={`/r/${slug}/order/${order.id}`}
            size="sm"
            venueName={order.business?.name}
            venueLogoUrl={order.business?.logoUrl}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/r/${slug}/loyalty`}
            className="press inline-flex h-9 items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 text-sm font-medium text-ink-700"
          >
            <Gift className="h-3.5 w-3.5 text-orange-600" />
            <span>Stamps</span>
          </Link>
          {order.table?.name ? (
            <span className="rounded-md bg-ink-900 px-2 py-1 text-xs font-medium text-white">
              {tableLabel(order.table.name)}
            </span>
          ) : order.source === 'QUEUE_PREORDER' || order.queueToken ? (
            <span className="rounded-md bg-ink-900 px-2 py-1 text-xs font-medium text-white">
              Queue {order.queueToken?.tokenNumber ? `#${order.queueToken.tokenNumber}` : 'pre-order'}
            </span>
          ) : (
            <span className="rounded-md bg-ink-900 px-2 py-1 text-xs font-medium text-white">
              Takeaway
            </span>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-md w-full mx-auto p-4 space-y-4">
        {/* Assistance Toast */}
        {assistanceMsg && (
          <div role="status" className="flex animate-rise-in items-center gap-3 rounded-xl bg-ink-900 p-4 text-sm text-white shadow-lg">
            <Bell className="h-4 w-4 shrink-0 text-ember-300" aria-hidden />
            <span className="flex-1">{assistanceMsg}</span>
          </div>
        )}

        {isTakeaway && order.status === 'READY' && (
          <div role="alert" className="rounded-2xl bg-basil-600 p-5 text-center text-white">
            <p className="font-display text-2xl font-semibold">Your takeaway is ready</p>
            <p className="mt-1 text-sm text-basil-50">Collect it at the counter. The bill is below.</p>
          </div>
        )}
        {isTakeaway && order.status === 'COMPLETED' && (
          <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5 text-center">
            <p className="text-lg font-semibold text-emerald-950">Collected</p>
            <p className="mt-1 text-sm text-emerald-800">Download the bill whenever you need it.</p>
          </div>
        )}

        {/* Live Order Timeline Card */}
        <div className="rounded-2xl bg-white p-6 shadow-lift ring-1 ring-ink-200">
          {/* Queue Status Callout */}
          {(order.source === 'QUEUE_PREORDER' || order.queueToken) && (
            order.table?.name ? (
              <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950">
                <p className="text-xs font-medium text-emerald-700">Your table</p>
                <p className="mt-1 text-xl font-semibold">{order.table.name}</p>
                <p className="mt-1 text-xs">Your pre-order is on this table. Add more, pay, or call a waiter.</p>
              </div>
            ) : order.queueToken?.status === 'WAITING' ? (
              <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                <strong>Pre-order held.</strong> The kitchen starts when the restaurant calls you and gives you a table.
              </div>
            ) : (
              <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                <strong>Called.</strong> Come to the host. Your food moves to the table they confirm.
              </div>
            )
          )}
          <div className="flex items-center justify-between mb-5">
            <div className="flex min-w-0 items-center gap-3">
              {order.business?.logoUrl && (
                <img src={order.business.logoUrl} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
              )}
              <div className="min-w-0">
              <span className="block text-sm text-ink-500">{order.business?.name}</span>
              <h2 className="tabular mt-0.5 font-display text-2xl font-semibold tracking-tightish">
                Order #{order.id.slice(-6).toUpperCase()}
              </h2>
              </div>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                isCompleted ? 'bg-basil-100 text-basil-700' : order.status === 'CANCELLED' || order.status === 'REJECTED' ? 'bg-red-50 text-red-700' : 'bg-ember-50 text-ember-700'
              }`}
            >
              {({ PENDING: 'Received', ACCEPTED: 'Accepted', PREPARING: 'Cooking', READY: 'Ready', COMPLETED: 'Done', CANCELLED: 'Cancelled', REJECTED: 'Declined' } as Record<string, string>)[order.status] || order.status}
            </span>
          </div>

          {/* Progress Timeline Steps */}
          <ol className="pt-1">
            {steps.map((s, index) => {
              const st = getStepStatus(s.key);
              const Icon = s.icon;
              return (
                <li key={s.key} className="relative flex gap-4 pb-5 last:pb-0" aria-current={st === 'current' ? 'step' : undefined}>
                  {index < steps.length - 1 && (
                    <span className={`absolute left-[17px] top-9 h-[calc(100%-36px)] w-0.5 ${st === 'done' ? 'bg-basil-500' : 'bg-ink-200'}`} aria-hidden />
                  )}
                  <span
                    className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
                      st === 'done' ? 'bg-basil-600 text-white' : st === 'current' ? 'animate-pulse-ring bg-ember-600 text-white' : 'bg-ink-100 text-ink-400'
                    }`}
                  >
                    {st === 'done' ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <Icon className="h-4 w-4" aria-hidden />}
                  </span>
                  <div className="pt-1.5">
                    <p className={`text-[15px] leading-tight ${st === 'upcoming' ? 'text-ink-400' : 'font-medium text-ink-900'}`}>{s.label}</p>
                    {st !== 'upcoming' && <p className="mt-0.5 text-sm text-ink-500">{s.desc}</p>}
                  </div>
                </li>
              );
            })}
          </ol>

        </div>

        {isCompleted ? (
          <section className="rounded-3xl bg-emerald-50 p-5 text-center">
            <p className="text-lg font-semibold text-emerald-950">You’re done</p>
            {order.loyalty?.hasProgram !== false && order.loyalty && (
              <p className="mt-2 text-sm font-bold text-emerald-900">
                {(order.loyalty.stamps || 0) >= (order.loyalty.stampsForReward || 8)
                  ? `Your card is full: ${order.loyalty.stamps} of ${order.loyalty.stampsForReward}. Show this phone at the counter and collect ${order.loyalty.rewardName || 'your free dish'}.`
                  : `You have ${order.loyalty.stamps || 0} of ${order.loyalty.stampsForReward || 8} stamps.`}
              </p>
            )}
            <p className="mt-2 text-sm text-emerald-800">
              {order.source === 'TABLE_QR' ? 'You can leave the table.' : 'The bill is closed.'}
            </p>
            {order.queueTokenId && (
              <Link href={`/r/${slug}/join?fresh=1`} className="mt-4 inline-flex rounded-2xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white">
                Join the queue again
              </Link>
            )}
          </section>
        ) : null}
        <div id="bill" className="space-y-3">
          <VisitBill
            title={isTakeaway ? 'Takeaway bill' : 'Your bill'}
            businessName={order.business?.name}
            address={order.business?.address}
            phone={order.business?.phone}
            gstin={order.business?.gstin}
            logoUrl={order.business?.logoUrl}
            billNo={order.id.slice(-6).toUpperCase()}
            detail={isTakeaway ? 'Collect at the counter' : order.table?.name ? tableLabel(order.table.name) : 'Dine in'}
            downloadName={`bill-${order.id.slice(-6)}`}
            lines={(order.items || []).map((item: any) => ({
              id: item.id,
              name: lineName(item.menuItem?.name, item.addons),
              quantity: item.quantity,
              amount: Number(item.totalPrice || 0),
              note: item.specialNote,
            }))}
            subtotal={Number(order.subtotal || 0)}
            tax={Number(order.taxAmount || 0)}
            total={totalAmount}
            payments={order.payments || []}
          />
          <GuestVisitActions
            apiUrl={apiUrl}
            orders={[order]}
            canClose={!order.queueTokenId}
            onChanged={() => void fetchOrder()}
            onWaiter={isTakeaway ? undefined : () => void askStaff('waiter')}
          />
          {!isCompleted && order.table?.name && (
            <Link href={`/r/${slug}/table/${encodeURIComponent(order.table.name)}`} className="block rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-center text-sm font-bold text-neutral-900">
              Add more items
            </Link>
          )}
          {!isCompleted && order.queueTokenId && !order.table?.name && (
            <Link href={`/r/${slug}/table/queue?token=${order.queueTokenId}`} className="block rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-center text-sm font-bold text-neutral-900">
              Add more items
            </Link>
          )}
          {!isCompleted && isTakeaway && (
            <Link href={`/r/${slug}/table/takeaway`} className="block rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-center text-sm font-bold text-neutral-900">
              Add more items
            </Link>
          )}
        </div>

        {order.queueTokenId && !isCompleted && (
          <Link href={`/r/${slug}/join`} className="block rounded-3xl bg-orange-500 px-5 py-4 text-center text-sm font-semibold text-white">
            Back to your queue
          </Link>
        )}

        {isCompleted && (
        <div className="bg-white rounded-3xl p-6 border-2 border-orange-200/80 shadow-sm space-y-4">
          <div className="text-center">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center mx-auto mb-2">
              <Star className="w-5 h-5 fill-amber-400" />
            </div>
            <h3 className="font-semibold text-base text-neutral-900">How is your experience?</h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Share your feedback or leave a public Google review.
            </p>
          </div>

          {/* Official Google Review Button (Strictly un-gated, compliant with Google Review Guidelines) */}
          <a
            href={reviewHref(order.business?.googleReviewUrl, order.business?.googlePlaceId) || undefined}
            target="_blank"
            rel="noreferrer"
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 rounded-2xl transition-all shadow-xs flex items-center justify-center gap-2 text-xs active:scale-98"
          >
            <span>Rate us on Google Maps</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          {/* Private Feedback Form */}
          {feedbackSubmitted ? (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-4 text-center">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-1.5" />
              <p className="font-bold text-xs">Thank you for your valuable feedback!</p>
              <p className="text-[11px] text-emerald-700/80 mt-0.5">Our restaurant manager has received your note.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmitFeedback} className="space-y-3.5 pt-3 border-t border-neutral-100">
              <div className="text-center">
                <span className="block text-xs font-medium text-neutral-400 mb-2">
                  Private Rating
                </span>
                <div className="flex justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="p-1 transition-transform hover:scale-125"
                    >
                      <Star
                        className={`w-7 h-7 ${
                          star <= rating
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-neutral-200'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Review Tags */}
              <div>
                <span className="block text-xs font-medium text-neutral-400 mb-2">
                  Highlights
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Delicious Food',
                    'Super Fast',
                    'Friendly Staff',
                    'Great Ambience',
                    'Hygienic',
                    'Good Value',
                  ].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleTag(t)}
                      className={`text-xs px-3 py-1.5 rounded-full border font-semibold transition-all ${
                        tags.includes(t)
                          ? 'bg-orange-500 text-white border-orange-500 shadow-2xs'
                          : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <textarea
                  rows={2}
                  value={feedbackComment}
                  onChange={(e) => setFeedbackComment(e.target.value)}
                  placeholder="Suggestions or compliments for the team?"
                  className="w-full border border-neutral-200 rounded-xl p-3 text-xs focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 focus:outline-hidden"
                />
              </div>

              <button
                type="submit"
                disabled={submittingFeedback}
                className="w-full bg-neutral-900 hover:bg-black text-white font-semibold py-3 rounded-xl text-xs transition-colors shadow-xs"
              >
                {submittingFeedback ? 'Submitting…' : 'Send Private Feedback'}
              </button>
            </form>
          )}
        </div>
        )}
      </main>
      <ReviewPrompt
        open={reviewOpen}
        reviewUrl={reviewHref(order.business?.googleReviewUrl, order.business?.googlePlaceId)}
        stamps={order.loyalty?.stamps}
        goal={order.loyalty?.stampsForReward}
        rewardName={order.loyalty?.rewardName}
        onClose={() => setReviewOpen(false)}
      />
    </div>
  );
}
