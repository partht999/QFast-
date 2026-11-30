'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Boxes,
  ChefHat,
  ChevronsLeft,
  ChevronsRight,
  CreditCard,
  Gift,
  LayoutGrid,
  ListOrdered,
  LogOut,
  MenuSquare,
  MoreHorizontal,
  Receipt,
  Settings,
  ShoppingBag,
  Star,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { BrandMark } from '@/components/brand-mark';
import { PlanBoard } from '@/components/plan-board';
import { getApiUrl } from '@/lib/api';
import { isFoodBusiness } from '@/lib/business-links';
import { Role, WorkspaceProvider, useWorkspace } from '@/lib/session';
import { Button, Spinner, cx } from '@/components/ui/primitives';

type NavItem = { label: string; href: string; icon: typeof LayoutGrid; roles?: Role[]; food?: boolean };

const ALL: Role[] = ['OWNER', 'MANAGER', 'CASHIER', 'WAITER', 'KITCHEN_STAFF', 'SUPER_ADMIN'];
const MANAGERS: Role[] = ['OWNER', 'MANAGER', 'SUPER_ADMIN'];
const FRONT: Role[] = ['OWNER', 'MANAGER', 'CASHIER', 'WAITER', 'SUPER_ADMIN'];

const GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Service',
    items: [
      { label: 'Overview', href: '/dashboard', icon: LayoutGrid, roles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN'] },
      { label: 'Point of sale', href: '/dashboard/pos', icon: ShoppingBag, roles: FRONT, food: true },
      { label: 'Orders', href: '/dashboard/orders', icon: Receipt, roles: FRONT, food: true },
      { label: 'Kitchen', href: '/dashboard/kds', icon: ChefHat, roles: ['OWNER', 'MANAGER', 'CASHIER', 'KITCHEN_STAFF', 'SUPER_ADMIN'], food: true },
      { label: 'Tables', href: '/dashboard/tables', icon: Utensils, roles: FRONT, food: true },
      { label: 'Queue', href: '/dashboard/queue', icon: ListOrdered, roles: FRONT },
    ],
  },
  {
    label: 'Catalog',
    items: [
      { label: 'Menu', href: '/dashboard/menu', icon: MenuSquare, roles: MANAGERS, food: true },
      { label: 'Inventory', href: '/dashboard/inventory', icon: Boxes, roles: ['OWNER', 'MANAGER', 'CASHIER', 'KITCHEN_STAFF', 'SUPER_ADMIN'], food: true },
    ],
  },
  {
    label: 'Guests',
    items: [
      { label: 'Reviews', href: '/dashboard/reviews', icon: Star, roles: MANAGERS },
      { label: 'Loyalty', href: '/dashboard/loyalty', icon: Gift, roles: MANAGERS, food: true },
    ],
  },
  {
    label: 'Business',
    items: [
      { label: 'Reports', href: '/dashboard/analytics', icon: BarChart3, roles: MANAGERS },
      { label: 'Staff', href: '/dashboard/staff', icon: Users, roles: MANAGERS },
      { label: 'Plan', href: '/dashboard/billing', icon: CreditCard, roles: MANAGERS },
      { label: 'Settings', href: '/dashboard/settings', icon: Settings, roles: MANAGERS },
    ],
  },
];

const FULL_BLEED = new Set(['/dashboard/pos']);
const TITLES: Record<string, string> = {
  '/dashboard/bills': 'Bills',
  '/dashboard/onboarding': 'Set up',
};

function isActive(pathname: string, href: string) {
  return href === '/dashboard' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceProvider>
      <Shell>{children}</Shell>
    </WorkspaceProvider>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { workspace, workspaces, loading, unauthenticated, switchTo } = useWorkspace();
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [email, setEmail] = useState('');

  useEffect(() => {
    try {
      setEmail(localStorage.getItem('userEmail') || '');
      setCollapsed(localStorage.getItem('qfast.nav.collapsed') === '1');
    } catch {}
  }, []);
  useEffect(() => setMoreOpen(false), [pathname]);
  useEffect(() => {
    if (unauthenticated) router.replace('/auth/login');
  }, [unauthenticated, router]);

  const role = (workspace?.myRole || 'OWNER') as Role;
  const food = !workspace || isFoodBusiness(workspace.type);
  const groups = useMemo(
    () =>
      GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => (item.roles || ALL).includes(role) && (!item.food || food)),
      })).filter((group) => group.items.length),
    [role, food],
  );
  const flat = groups.flatMap((group) => group.items);
  const planStatus = workspace?.subscriptions?.[0]?.status;

  useEffect(() => {
    if (!workspace || planStatus === 'LAPSED') return;
    const allowed = flat.some((item) => isActive(pathname, item.href)) || pathname in TITLES;
    if (!allowed && flat[0]) router.replace(flat[0].href);
  }, [workspace, pathname, planStatus, flat, router]);

  const signOut = () => {
    const token = localStorage.getItem('accessToken');
    const finish = () => {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('userEmail');
      router.push('/auth/login');
    };
    if (!token) return finish();
    void fetch(`${getApiUrl()}/api/v1/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).finally(finish);
  };

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      try {
        localStorage.setItem('qfast.nav.collapsed', value ? '0' : '1');
      } catch {}
      return !value;
    });
  };

  if (loading || unauthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <Spinner label="Opening your workspace" />
      </div>
    );
  }

  if (planStatus === 'LAPSED') {
    return (
      <div className="min-h-screen bg-bg px-4 py-8 text-fg">
        <div className="mx-auto max-w-5xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <BrandMark href="/dashboard" size="sm" />
              <h1 className="mt-4 text-2xl font-semibold">Your plan has expired</h1>
              <p className="mt-1 max-w-xl text-sm text-fg-muted">Ordering, the queue and the kitchen screen are paused until a plan is active. Your data is kept.</p>
            </div>
            <Button onClick={signOut}>Sign out</Button>
          </div>
          <PlanBoard />
        </div>
      </div>
    );
  }

  if (pathname === '/dashboard/kds') return <div className="min-h-screen">{children}</div>;

  const current = flat.find((item) => isActive(pathname, item.href));
  const title = current?.label || TITLES[pathname] || 'Dashboard';
  const fullBleed = FULL_BLEED.has(pathname);
  const primary = flat.slice(0, 4);
  const more = flat.slice(4);

  return (
    <div className="flex h-screen overflow-hidden bg-bg text-fg">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <aside className={cx('hidden flex-col border-r border-line bg-surface md:flex', collapsed ? 'w-16' : 'w-56')}>
        <div className={cx('flex h-14 items-center border-b border-line', collapsed ? 'justify-center' : 'px-4')}>
          <BrandMark href="/dashboard" size="sm" showWordmark={!collapsed} label="QFast dashboard" />
        </div>
        {!collapsed && workspace && (
          <div className="border-b border-line px-3 py-3">
            {workspaces.length > 1 ? (
              <label className="block">
                <span className="sr-only">Outlet</span>
                <select
                  value={workspace.id}
                  onChange={(event) => switchTo(event.target.value)}
                  className="h-9 w-full rounded-control border border-line bg-surface-2 px-2 text-sm font-medium text-fg"
                >
                  {workspaces.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="flex items-center gap-2 px-1">
                {workspace.logoUrl ? (
                  <img src={workspace.logoUrl} alt="" className="h-7 w-7 rounded object-cover" />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded bg-accent-soft text-xs font-semibold text-accent-hover">{workspace.name[0]}</span>
                )}
                <span className="truncate text-sm font-medium">{workspace.name}</span>
              </div>
            )}
          </div>
        )}
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-2 py-3">
          {groups.map((group) => (
            <div key={group.label} className="mb-4">
              {!collapsed && <p className="mb-1 px-2 text-2xs font-medium uppercase tracking-wider text-fg-subtle">{group.label}</p>}
              <ul className="space-y-px">
                {group.items.map(({ label, href, icon: Icon }) => {
                  const active = isActive(pathname, href);
                  return (
                    <li key={href}>
                      <Link
                        href={href}
                        aria-current={active ? 'page' : undefined}
                        title={collapsed ? label : undefined}
                        className={cx(
                          'flex h-8 items-center gap-2.5 rounded-control px-2 text-sm transition-colors',
                          collapsed && 'justify-center',
                          active ? 'bg-accent-soft font-medium text-accent-hover' : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
                        )}
                      >
                        <Icon aria-hidden className="h-4 w-4 shrink-0" strokeWidth={active ? 2.2 : 1.8} />
                        {!collapsed && label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-line p-2">
          {!collapsed && (
            <div className="mb-1 px-2 py-1.5">
              <p className="truncate text-xs font-medium text-fg">{email || 'Signed in'}</p>
              <p className="text-2xs text-fg-subtle">{role.replace('_', ' ').toLowerCase()}</p>
            </div>
          )}
          <div className={cx('flex gap-1', collapsed && 'flex-col')}>
            <button type="button" onClick={signOut} className="flex h-8 flex-1 items-center justify-center gap-2 rounded-control text-xs text-fg-muted hover:bg-surface-2 hover:text-fg" aria-label="Sign out">
              <LogOut className="h-4 w-4" aria-hidden />
              {!collapsed && 'Sign out'}
            </button>
            <button type="button" onClick={toggleCollapsed} className="flex h-8 w-8 items-center justify-center rounded-control text-fg-subtle hover:bg-surface-2 hover:text-fg" aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}>
              {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4 md:h-14 md:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <span className="md:hidden">
              <BrandMark href="/dashboard" size="sm" showWordmark={false} label="QFast dashboard" />
            </span>
            <h1 className="truncate text-sm font-semibold">{title}</h1>
          </div>
          <div className="flex items-center gap-3 text-xs text-fg-subtle">
            {planStatus === 'TRIALING' && workspace?.subscriptions?.[0]?.trialEndsAt && (
              <Link href="/dashboard/billing" className="hidden rounded-control border border-line px-2 py-1 hover:text-fg sm:inline">
                Trial ends {new Date(workspace.subscriptions[0].trialEndsAt!).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
              </Link>
            )}
            <span className="hidden truncate md:inline">{workspace?.name}</span>
          </div>
        </header>
        <main id="main" className={cx('min-h-0 flex-1 overflow-y-auto', fullBleed ? 'pb-16 md:pb-0' : 'px-4 py-5 pb-24 sm:px-6 md:pb-8 lg:px-8')}>
          {children}
        </main>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface md:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {moreOpen && (
          <div className="absolute inset-x-2 bottom-full mb-2 max-h-[70vh] overflow-y-auto rounded-panel border border-line bg-surface p-2 shadow-overlay">
            {more.map(({ label, href, icon: Icon }) => (
              <Link key={href} href={href} className={cx('flex h-11 items-center gap-3 rounded-control px-3 text-sm', isActive(pathname, href) ? 'bg-accent-soft text-accent-hover' : 'text-fg')}>
                <Icon className="h-4 w-4" aria-hidden />
                {label}
              </Link>
            ))}
            <button type="button" onClick={signOut} className="flex h-11 w-full items-center gap-3 rounded-control px-3 text-sm text-fg-muted">
              <LogOut className="h-4 w-4" aria-hidden /> Sign out
            </button>
          </div>
        )}
        <div className="grid" style={{ gridTemplateColumns: `repeat(${primary.length + 1}, minmax(0, 1fr))` }}>
          {primary.map(({ label, href, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={cx('flex h-14 flex-col items-center justify-center gap-0.5 text-2xs', active ? 'font-medium text-accent-hover' : 'text-fg-subtle')}>
                <Icon className="h-5 w-5" aria-hidden />
                {label === 'Point of sale' ? 'POS' : label}
              </Link>
            );
          })}
          <button type="button" aria-expanded={moreOpen} onClick={() => setMoreOpen((open) => !open)} className="flex h-14 flex-col items-center justify-center gap-0.5 text-2xs text-fg-subtle">
            {moreOpen ? <X className="h-5 w-5" aria-hidden /> : <MoreHorizontal className="h-5 w-5" aria-hidden />}
            More
          </button>
        </div>
      </nav>
    </div>
  );
}
