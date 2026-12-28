import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Logo } from './Logo';
import { useAuth } from '../auth/AuthContext';
import { canSeePage } from '../auth/access';
import {
  Activity,
  Database,
  TrendingUp,
  Scale,
  Target,
  Package,
  Award,
  ShieldAlert,
  FileCheck2,
  LogOut,
  ShieldCheck,
  X,
  type LucideIcon,
} from 'lucide-react';

export type NavTab =
  | 'overview'
  | 'data'
  | 'forecast'
  | 'reconciliation'
  | 'uncertainty'
  | 'inventory'
  | 'evaluation'
  | 'monitoring'
  | 'audit'
  | 'users';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  /** Drawer state below the lg breakpoint; ignored on desktop where the sidebar is always shown. */
  open?: boolean;
  onClose?: () => void;
}

const navGroups: { heading: string; items: { id: NavTab; label: string; icon: LucideIcon }[] }[] = [
  {
    heading: 'Overview',
    items: [{ id: 'overview', label: 'Overview', icon: Activity }],
  },
  {
    heading: 'Data',
    items: [
      { id: 'data', label: 'Data', icon: Database },
    ],
  },
  {
    heading: 'Modelling',
    items: [
      { id: 'forecast', label: 'Forecast', icon: TrendingUp },
      { id: 'reconciliation', label: 'Reconciliation', icon: Scale },
      { id: 'uncertainty', label: 'Uncertainty', icon: Target },
    ],
  },
  {
    heading: 'Decisions',
    items: [
      { id: 'inventory', label: 'Inventory', icon: Package },
      { id: 'evaluation', label: 'Model Evaluation', icon: Award },
    ],
  },
  {
    heading: 'Governance',
    items: [
      { id: 'monitoring', label: 'Drift & Monitoring', icon: ShieldAlert },
      { id: 'audit', label: 'Audit Trail', icon: FileCheck2 },
    ],
  },
  {
    // Administrators only: hidden from everyone else by canSeePage.
    heading: 'Admin',
    items: [{ id: 'users', label: 'Admin panel', icon: ShieldCheck }],
  },
];

/** The section and icon of a page, for the header. */
/** Every planning page (everything but the admin console), for the console's Website menu. */
export const planningPages = (): { id: NavTab; label: string; icon: LucideIcon }[] =>
  navGroups.flatMap((g) => g.items).filter((i) => i.id !== 'users');

export function navInfo(tab: NavTab): { group: string; icon: LucideIcon } | null {
  for (const g of navGroups) {
    const item = g.items.find((i) => i.id === tab);
    if (item) return { group: g.heading, icon: item.icon };
  }
  return null;
}

const HEALTH_POLL_MS = 30_000;

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, onSelectTab, open = false, onClose }) => {
  const { user, signOut } = useAuth();
  // Only the pages this user can open (the Admin group is for administrators).
  const visibleGroups = navGroups
    .map((g) => ({ ...g, items: g.items.filter((i) => canSeePage(user, i.id)) }))
    .filter((g) => g.items.length > 0);
  const [backend, setBackend] = useState<{ state: 'checking' | 'up' | 'down'; version?: string }>({ state: 'checking' });

  useEffect(() => {
    let cancelled = false;
    const check = () =>
      api
        .getHealth()
        .then((h) => !cancelled && setBackend({ state: h.status === 'healthy' ? 'up' : 'down', version: h.version }))
        .catch(() => !cancelled && setBackend((b) => ({ state: 'down', version: b.version })));
    check();
    const id = window.setInterval(check, HEALTH_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  const dotCls = backend.state === 'up' ? 'bg-emerald-400' : backend.state === 'down' ? 'bg-rose-400' : 'bg-nav-muted';
  const statusText =
    backend.state === 'up' ? (backend.version ? `v${backend.version}` : 'online') : backend.state === 'down' ? 'offline' : '…';
  const statusLabel = backend.state === 'up' ? 'Online' : backend.state === 'down' ? 'Offline' : 'Connecting…';

  // Close the drawer with Escape and stop the page behind it from scrolling.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return (
    <>
    {/* Backdrop behind the drawer (phones and tablets only) */}
    <div
      className={`fixed inset-0 z-40 bg-fg/40 backdrop-blur-[2px] transition-opacity lg:hidden ${
        open ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
      onClick={onClose}
      aria-hidden="true"
    />
    <aside
      className={`fixed inset-y-0 left-0 z-50 w-72 isolate max-w-[85vw] transition-transform duration-200 ease-out lg:sticky lg:top-0 lg:z-auto lg:w-64 lg:max-w-none lg:translate-x-0 ${
        open ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
      } bg-nav border-r border-nav-fg/10 flex flex-col justify-between shrink-0 h-[100dvh] lg:h-screen overflow-y-auto overflow-x-hidden`}
    >
      {/* soft solid circles for depth, as on the sign-in page (no gradients) */}
      <span aria-hidden="true" className="pointer-events-none absolute -top-20 -right-24 w-56 h-56 rounded-full bg-nav-accent/[0.07]" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-24 -left-28 w-64 h-64 rounded-full bg-nav-muted/[0.06]" />
      <div className="relative">
        {/* Brand */}
        <div className="px-6 h-16 lg:h-[76px] flex items-center justify-between border-b border-nav-fg/10">
          <Logo size={32} variant="onDark" />
          <button
            onClick={onClose}
            className="lg:hidden -mr-2 p-2 rounded-md text-nav-muted hover:text-nav-fg hover:bg-nav-fg/10"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="px-3 py-5 space-y-5" aria-label="Main">
          {visibleGroups.map((group) => (
            <div key={group.heading}>
              <div className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-nav-muted/70">{group.heading}</div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => onSelectTab(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`group relative w-full flex items-center gap-3 pl-3 pr-3 py-1.5 rounded-xl text-sm lg:text-[13px] transition-all duration-200 ${
                        isActive
                          ? 'bg-nav-accent/[0.14] text-nav-fg font-medium shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]'
                          : 'text-nav-fg/75 hover:text-nav-fg hover:bg-nav-fg/[0.06] hover:translate-x-0.5'
                      }`}
                    >
                      <span
                        className={`absolute -left-3 top-2 bottom-2 w-[3px] rounded-r-full transition-all ${
                          isActive ? 'bg-nav-accent' : 'bg-transparent'
                        }`}
                      />
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                          isActive
                            ? 'bg-nav-accent text-nav shadow-[0_4px_12px_-4px_rgb(var(--nav-accent)/0.7)]'
                            : 'bg-nav-fg/[0.06] text-nav-muted group-hover:text-nav-fg group-hover:bg-nav-fg/10'
                        }`}
                      >
                        <item.icon className="w-[15px] h-[15px]" strokeWidth={isActive ? 2 : 1.75} />
                      </span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="relative">
      {/* Signed-in user */}
      {user && (
        <div className="mx-3 mb-3 p-3 rounded-2xl bg-nav-fg/[0.06] border border-nav-fg/[0.08] flex items-center gap-3 transition-colors hover:bg-nav-fg/[0.09]">
          <div className="w-9 h-9 rounded-full bg-nav-accent text-nav flex items-center justify-center text-sm font-bold shrink-0 ring-2 ring-nav-accent/30 ring-offset-2 ring-offset-nav">
            {user.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] text-nav-fg truncate">{user.name}</div>
            <div className="text-[11px] text-nav-muted truncate">{user.role_label}</div>
          </div>
          <button
            onClick={signOut}
            className="p-2 rounded-md text-nav-muted hover:text-nav-fg hover:bg-nav-fg/10"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Backend status */}
      <div className="px-6 py-4 border-t border-nav-fg/10 flex items-center justify-between text-[11px]">
        <span className="flex items-center gap-2 text-nav-muted">
          <span className="relative flex w-2 h-2">
            {backend.state === 'up' && <span className={`absolute inset-0 rounded-full ${dotCls} opacity-60 animate-ping`} />}
            <span className={`relative w-2 h-2 rounded-full ${dotCls}`} />
          </span>
          {statusLabel}
        </span>
        <span className="font-mono text-nav-muted/80" title={`FastAPI backend ${backend.state}`}>
          {statusText}
        </span>
      </div>
      </div>
    </aside>
    </>
  );
};
