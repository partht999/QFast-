'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  Boxes,
  Check,
  ChefHat,
  Copy,
  Download,
  ExternalLink,
  Plus,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { getApiUrl } from '@/lib/api';
import { lineName } from '@/lib/order-line';
import { downloadQrCode, generateQrDataUrl } from '@/lib/qr';
import { getBusinessPublicPath, isFoodBusiness } from '@/lib/business-links';
import { describePayments } from '@/lib/payment';
import { BUSINESS_TYPES } from '@/lib/business-types';
import { VisitBill } from '@/components/visit-bill';
import { useToast } from '@/components/ui/toast';
import { Dialog } from '@/components/ui/dialog';
import { Badge, Button, Empty, ErrorNotice, Panel, PanelHeader, Skeleton } from '@/components/ui/primitives';
import { StatusBadge } from '@/components/orders/order-actions';
import { money } from '@/lib/format';
import { TodayReport, TodayReportData } from '@/components/today-report';

export default function DashboardPage() {
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [selectedBusiness, setSelectedBusiness] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [today, setToday] = useState<TodayReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [siteOrigin, setSiteOrigin] = useState('');
  const [entranceQrDataUrl, setEntranceQrDataUrl] = useState('');
  const [qrDownloading, setQrDownloading] = useState(false);
  const [qrError, setQrError] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [selectedOrderDetails, setSelectedOrderDetails] = useState<any | null>(null);
  const isFetching = useRef(false);
  const router = useRouter();
  const toast = useToast();

  const apiUrl = getApiUrl();

  const fetchDashboardData = async () => {
    if (isFetching.current) return;
    isFetching.current = true;
    setRefreshing(true);

    const token = localStorage.getItem('accessToken');
    if (!token) {
      router.replace('/auth/login');
      isFetching.current = false;
      setRefreshing(false);
      return;
    }

    try {
      const [userRes, bizRes] = await Promise.all([
        fetch(`${apiUrl}/api/v1/users/me`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${apiUrl}/api/v1/business`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (userRes.status === 401 || bizRes.status === 401) {
        localStorage.clear();
        router.replace('/auth/login');
        return;
      }

      if (!bizRes.ok) throw new Error('Could not load your organization details.');
      const bizData = await bizRes.json();

      const bizArray = Array.isArray(bizData) ? bizData : [];
      setBusinesses(bizArray);

      if (bizArray.length > 0) {
        const curBiz = bizArray[0];
        setSelectedBusiness(curBiz);

        const headers = { Authorization: `Bearer ${token}` };
        const [statsRes, todayRes] = await Promise.all([
          fetch(`${apiUrl}/api/v1/orders/overview/${curBiz.id}`, { headers }),
          fetch(`${apiUrl}/api/v1/business/${curBiz.id}/today`, { headers }),
        ]);
        if (!statsRes.ok) throw new Error('Organization details loaded, but live metrics are unavailable.');
        setStats(await statsRes.json());
        setToday(todayRes.ok ? await todayRes.json() : null);
      } else {
        setSelectedBusiness(null);
        setStats(null);
        setToday(null);
      }
      setError('');
      setLastUpdated(new Date());
    } catch (err) {
      console.error('Failed to load dashboard:', err);
      setError(
        err instanceof Error
          ? err.message
          : 'Could not connect to Qfast. Check your connection and try again.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
      isFetching.current = false;
    }
  };

  useEffect(() => {
    setSiteOrigin(window.location.origin);
    void fetchDashboardData();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void fetchDashboardData();
    }, 15000);
    return () => window.clearInterval(interval);
  }, []);

  const entranceUrl = selectedBusiness && siteOrigin
    ? `${siteOrigin}${getBusinessPublicPath(selectedBusiness.slug, selectedBusiness.type)}`
    : '';
  const foodBusiness = isFoodBusiness(selectedBusiness?.type);

  useEffect(() => {
    let cancelled = false;
    setEntranceQrDataUrl('');
    if (!entranceUrl) return;

    generateQrDataUrl(entranceUrl)
      .then((dataUrl) => {
        if (!cancelled) setEntranceQrDataUrl(dataUrl);
      })
      .catch((err) => {
        console.error('Failed to generate entrance QR code:', err);
        if (!cancelled) setQrError('Could not generate the entrance QR code. Please refresh and try again.');
      });

    return () => {
      cancelled = true;
    };
  }, [entranceUrl]);

  const handleDownloadEntranceQr = async () => {
    if (!entranceUrl || qrDownloading) return;
    setQrDownloading(true);
    setQrError('');
    try {
      await downloadQrCode(
        entranceUrl,
        `${selectedBusiness?.slug || 'restaurant'}-entrance-queue-qr.png`,
      );
    } catch (err) {
      console.error('Failed to download entrance QR code:', err);
      setQrError('Could not download the entrance QR code. Please try again.');
    } finally {
      setQrDownloading(false);
    }
  };

  const handleCopyLink = async () => {
    if (!entranceUrl) return;
    try {
      await navigator.clipboard.writeText(entranceUrl);
      setCopiedLink(true);
      toast.success('Waitlist link copied!', 'Share this URL with guests or add to your website.');
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      toast.error('Copy failed', 'Please copy URL from the browser bar.');
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-5" aria-busy="true" aria-label="Loading overview">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-28" />
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  const whereLabel = (order: any) =>
    order.table?.name
      ? order.table.name
      : order.source === 'QUEUE_PREORDER' || order.queueToken
        ? `Queue #${order.queueToken?.tokenNumber || ''}`
        : order.serviceType === 'DELIVERY'
          ? 'Delivery'
          : 'Takeaway';
  const occupancy = stats?.totalTables > 0 ? Math.round((stats.occupiedTables / stats.totalTables) * 100) : 0;
  const greeting = (() => {
    const hour = new Date().getHours();
    return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  })();

  return (
    <div className="mx-auto w-full max-w-6xl">
      {error && (
        <div className="mb-5">
          <ErrorNotice message={error} onRetry={() => void fetchDashboardData()} />
        </div>
      )}

      {businesses.length === 0 ? (
        <div className="mx-auto max-w-xl py-16 text-center">
          <h1 className="text-3xl font-semibold">Welcome to QFast</h1>
          <p className="mt-3 text-[15px] leading-7 text-fg-muted">
            Create your business profile to open a live queue. Restaurants also get the point of sale, kitchen screen, tables and stock. Setup takes about two minutes.
          </p>
          <Link href="/dashboard/onboarding" className="press mt-7 inline-flex h-12 items-center gap-2 rounded-lg bg-ink-900 px-5 text-[15px] font-medium text-white hover:bg-ink-800">
            Set up your business <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm text-fg-subtle">
                {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
              </p>
              <h1 className="mt-1 text-2xl font-semibold leading-tight sm:text-[28px]">
                {greeting}, {selectedBusiness?.name}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              {lastUpdated && (
                <span className="hidden text-xs text-fg-subtle sm:inline" aria-live="polite">
                  Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
              <Button size="sm" variant="ghost" onClick={() => void fetchDashboardData()} disabled={refreshing} aria-label="Refresh">
                <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden />
              </Button>
              {foodBusiness && (
                <Link href="/dashboard/pos" className="press inline-flex h-9 items-center gap-2 rounded-control bg-accent px-3.5 text-sm font-medium text-white hover:bg-accent-hover">
                  <Plus className="h-4 w-4" aria-hidden /> New order
                </Link>
              )}
            </div>
          </div>

          {/* Today, in one strip */}
          <Panel className="grid grid-cols-2 divide-line sm:grid-cols-3 lg:grid-cols-5 lg:divide-x">
            {foodBusiness && (
              <Metric label="Sales today" value={money(stats?.todayRevenue ?? 0)} hint={`${stats?.todayCompletedOrders ?? 0} bills closed`} strong />
            )}
            {foodBusiness && <Metric label="Orders today" value={stats?.todayTotalOrders ?? 0} hint={`${stats?.activeOrdersCount ?? 0} still open`} href="/dashboard/orders" />}
            <Metric label={foodBusiness ? 'Waiting for a table' : 'Waiting now'} value={stats?.waitingQueueCount ?? 0} hint={foodBusiness ? 'parties in the queue' : 'people in the queue'} href="/dashboard/queue" />
            {foodBusiness && (
              <Metric
                label="Tables in use"
                value={`${stats?.occupiedTables ?? 0}/${stats?.totalTables ?? 0}`}
                hint={stats?.totalTables ? `${occupancy}% of the floor` : 'No tables yet'}
                href="/dashboard/tables"
                bar={occupancy}
              />
            )}
            {foodBusiness && <Metric label="In the kitchen" value={stats?.activeOrdersCount ?? 0} hint="tickets open" href="/dashboard/kds" />}
          </Panel>

          <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_320px]">
            <div className="min-w-0 space-y-5">
              {foodBusiness && (
                <Panel>
                  <PanelHeader
                    title="Latest orders"
                    description="The ten most recent bills. Open one for its items and bill."
                    actions={
                      <Link href="/dashboard/orders" className="inline-flex items-center gap-1 text-sm font-medium text-fg-muted hover:text-fg">
                        All orders <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    }
                  />
                  {!stats?.recentOrders?.length ? (
                    <Empty
                      icon={<Receipt className="h-7 w-7" />}
                      title="No orders yet today"
                      description="Orders from the POS, table QR codes and the takeaway link appear here as they come in."
                      action={
                        <Link href="/dashboard/pos" className="text-sm font-medium text-accent-hover hover:underline">
                          Take the first order
                        </Link>
                      }
                    />
                  ) : (
                    <ul className="divide-y divide-line">
                      {stats.recentOrders.map((order: any) => {
                        const paid = describePayments(order.payments, Number(order.totalAmount || 0)).paid;
                        const closed = ['COMPLETED', 'CANCELLED', 'REJECTED'].includes(order.status);
                        return (
                          <li key={order.id}>
                            <button
                              type="button"
                              onClick={() => setSelectedOrderDetails(order)}
                              className="flex w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-surface-2/60"
                            >
                              <span className="w-12 shrink-0 text-xs tabular text-fg-subtle">
                                {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-fg">
                                  {whereLabel(order)}
                                  <span className="font-normal text-fg-subtle"> · {order.customerName || 'Guest'}</span>
                                </span>
                                <span className="block text-xs text-fg-subtle">
                                  {order.items?.length || 0} items · #{order.id.slice(-6).toUpperCase()}
                                </span>
                              </span>
                              <StatusBadge status={order.status} />
                              <span className="hidden w-14 sm:block">
                                {!['CANCELLED', 'REJECTED'].includes(order.status) && (
                                  <Badge tone={paid ? 'success' : closed ? 'neutral' : 'accent'}>{paid ? 'Paid' : 'Due'}</Badge>
                                )}
                              </span>
                              <span className="tabular w-24 shrink-0 text-right text-sm font-medium">{money(order.totalAmount)}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Panel>
              )}
              {today && <TodayReport report={today} foodBusiness={foodBusiness} />}
            </div>

            <aside className="space-y-5">
              {foodBusiness && (
                <Panel className="p-2">
                  <p className="px-2 pb-1 pt-1.5 text-xs font-medium text-fg-subtle">Go to</p>
                  {[
                    { href: '/dashboard/pos', icon: ShoppingBag, label: 'Point of sale', hint: 'Take an order' },
                    { href: '/dashboard/kds', icon: ChefHat, label: 'Kitchen screen', hint: 'Live tickets' },
                    { href: '/dashboard/queue', icon: Users, label: 'Queue board', hint: 'Call the next party' },
                    { href: '/dashboard/inventory', icon: Boxes, label: 'Inventory', hint: 'Stock and purchases' },
                  ].map(({ href, icon: Icon, label, hint }) => (
                    <Link key={href} href={href} className="group flex items-center gap-3 rounded-control px-2 py-2 transition-colors hover:bg-surface-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-control bg-surface-2 text-fg-muted group-hover:bg-white group-hover:text-accent">
                        <Icon className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="flex-1">
                        <span className="block text-sm font-medium">{label}</span>
                        <span className="block text-xs text-fg-subtle">{hint}</span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-fg-subtle transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </Link>
                  ))}
                </Panel>
              )}

              <Panel>
                <PanelHeader title="Entrance QR" description="Print it for the door. Guests join the queue from it." />
                <div className="flex items-center gap-4 p-4">
                  <div className="shrink-0 rounded-control border border-line bg-white p-1.5">
                    {entranceQrDataUrl ? (
                      <img src={entranceQrDataUrl} alt={`Queue QR code for ${selectedBusiness?.name || 'your business'}`} className="h-24 w-24" />
                    ) : (
                      <Skeleton className="h-24 w-24" />
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <Button size="sm" variant="primary" onClick={() => void handleDownloadEntranceQr()} disabled={!entranceQrDataUrl} loading={qrDownloading}>
                      <Download className="h-3.5 w-3.5" aria-hidden /> Download
                    </Button>
                    <Button size="sm" onClick={() => void handleCopyLink()}>
                      {copiedLink ? <Check className="h-3.5 w-3.5 text-success" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
                      {copiedLink ? 'Copied' : 'Copy link'}
                    </Button>
                    <a
                      href={getBusinessPublicPath(selectedBusiness?.slug, selectedBusiness?.type)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 items-center justify-center gap-1.5 text-xs font-medium text-fg-muted hover:text-fg"
                    >
                      Open guest page <ExternalLink className="h-3 w-3" aria-hidden />
                    </a>
                  </div>
                </div>
                {qrError && <p className="px-4 pb-3 text-xs text-danger">{qrError}</p>}
              </Panel>

              <Link href="/dashboard/billing" className="block rounded-panel border border-dashed border-line-strong px-4 py-3 text-sm text-fg-muted transition-colors hover:border-ink-400 hover:text-fg">
                <span className="font-medium text-fg">{selectedBusiness?.subscriptions?.[0]?.plan?.name || 'Free'} plan</span>
                {selectedBusiness?.subscriptions?.[0]?.status === 'TRIALING' && selectedBusiness?.subscriptions?.[0]?.trialEndsAt
                  ? ` · trial until ${new Date(selectedBusiness.subscriptions[0].trialEndsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
                  : ''}
                <span className="block text-xs text-fg-subtle">
                  {BUSINESS_TYPES.find((type) => type.value === selectedBusiness?.type)?.label || 'Business'} · /{selectedBusiness?.slug}
                </span>
              </Link>
            </aside>
          </div>
        </>
      )}

      <Dialog
        open={Boolean(selectedOrderDetails)}
        onClose={() => setSelectedOrderDetails(null)}
        title={selectedOrderDetails ? `Order #${selectedOrderDetails.id.slice(-6).toUpperCase()}` : 'Order'}
        description={
          selectedOrderDetails
            ? `${whereLabel(selectedOrderDetails)} · ${selectedOrderDetails.customerName || 'Guest'} · ${new Date(selectedOrderDetails.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`
            : undefined
        }
        footer={
          selectedOrderDetails && (
            <Link href="/dashboard/orders" className="text-sm font-medium text-fg-muted hover:text-fg">
              Open in Orders to take payment or make changes
            </Link>
          )
        }
      >
        {selectedOrderDetails && (
          <div className="space-y-4">
            {selectedOrderDetails.specialInstructions && (
              <p className="rounded-control bg-warning-soft px-3 py-2 text-sm text-warning">Note: {selectedOrderDetails.specialInstructions}</p>
            )}
            <VisitBill
              title="Bill"
              businessName={selectedBusiness?.name}
              address={selectedBusiness?.address}
              phone={selectedBusiness?.phone}
              gstin={selectedBusiness?.gstin}
              logoUrl={selectedBusiness?.logoUrl}
              billNo={selectedOrderDetails.id.slice(-6).toUpperCase()}
              detail={whereLabel(selectedOrderDetails)}
              downloadName={`invoice-${selectedOrderDetails.id.slice(-6)}`}
              lines={(selectedOrderDetails.items || []).map((item: any) => ({
                id: item.id,
                name: lineName(item.menuItem?.name, item.addons),
                quantity: item.quantity,
                amount: Number(item.totalPrice || item.unitPrice * item.quantity || 0),
                note: item.specialNote,
              }))}
              subtotal={Number(selectedOrderDetails.subtotal || 0)}
              tax={Number(selectedOrderDetails.taxAmount || 0)}
              total={Number(selectedOrderDetails.totalAmount || 0)}
              payments={selectedOrderDetails.payments || []}
            />
          </div>
        )}
      </Dialog>
    </div>
  );
}

function Metric({ label, value, hint, href, strong, bar }: { label: string; value: React.ReactNode; hint?: string; href?: string; strong?: boolean; bar?: number }) {
  const body = (
    <>
      <p className="text-xs text-fg-subtle">{label}</p>
      <p className="tabular mt-1.5 truncate font-display text-[22px] font-semibold leading-none tracking-tightish text-fg sm:text-[26px]">{value}</p>
      {bar !== undefined && (
        <span className="mt-2.5 block h-1 overflow-hidden rounded-full bg-surface-2" aria-hidden>
          <span className="block h-full rounded-full bg-basil-500 transition-all" style={{ width: `${bar}%` }} />
        </span>
      )}
      {hint && <p className="mt-2 text-xs text-fg-subtle">{hint}</p>}
    </>
  );
  const base = `block min-w-0 border-b border-line px-4 py-4 last:border-b-0 sm:px-5 lg:border-b-0 ${strong ? 'col-span-2 sm:col-span-1' : ''}`;
  return href ? (
    <Link href={href} className={`${base} transition-colors hover:bg-surface-2/60`}>
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  );
}
