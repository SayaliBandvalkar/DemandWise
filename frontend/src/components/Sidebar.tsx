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
  UserCog,
  X,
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

const ICON = 'w-[15px] h-[15px]';

const navGroups: { heading: string; items: { id: NavTab; label: string; icon: React.ReactNode }[] }[] = [
  {
    heading: 'Overview',
    items: [{ id: 'overview', label: 'Overview', icon: <Activity className={ICON} strokeWidth={1.75} /> }],
  },
  {
    heading: 'Data',
    items: [
      { id: 'data', label: 'Data', icon: <Database className={ICON} strokeWidth={1.75} /> },
    ],
  },
  {
    heading: 'Modelling',
    items: [
      { id: 'forecast', label: 'Forecast', icon: <TrendingUp className={ICON} strokeWidth={1.75} /> },
      { id: 'reconciliation', label: 'Reconciliation', icon: <Scale className={ICON} strokeWidth={1.75} /> },
      { id: 'uncertainty', label: 'Uncertainty', icon: <Target className={ICON} strokeWidth={1.75} /> },
    ],
  },
  {
    heading: 'Decisions',
    items: [
      { id: 'inventory', label: 'Inventory', icon: <Package className={ICON} strokeWidth={1.75} /> },
      { id: 'evaluation', label: 'Model Evaluation', icon: <Award className={ICON} strokeWidth={1.75} /> },
    ],
  },
  {
    heading: 'Governance',
    items: [
      { id: 'monitoring', label: 'Drift & Monitoring', icon: <ShieldAlert className={ICON} strokeWidth={1.75} /> },
      { id: 'audit', label: 'Audit Trail', icon: <FileCheck2 className={ICON} strokeWidth={1.75} /> },
    ],
  },
  {
    // Administrators only: hidden from everyone else by canSeePage.
    heading: 'Admin',
    items: [{ id: 'users', label: 'Users', icon: <UserCog className={ICON} strokeWidth={1.75} /> }],
  },
];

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
      className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] transition-transform duration-200 ease-out lg:sticky lg:top-0 lg:z-auto lg:w-64 lg:max-w-none lg:translate-x-0 ${
        open ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
      } bg-nav border-r border-nav-fg/10 flex flex-col justify-between shrink-0 h-[100dvh] lg:h-screen overflow-y-auto`}
    >
      <div>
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
        <nav className="px-3 py-5 space-y-6" aria-label="Main">
          {visibleGroups.map((group) => (
            <div key={group.heading}>
              <div className="px-3 mb-2 text-[10px] font-medium uppercase tracking-[0.14em] text-nav-muted/80">{group.heading}</div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => onSelectTab(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`group relative w-full flex items-center gap-3 pl-4 pr-3 py-2 rounded-md text-sm lg:text-[13px] transition-colors ${
                        isActive
                          ? 'bg-nav-fg/10 text-nav-fg'
                          : 'text-nav-fg/75 hover:text-nav-fg hover:bg-nav-fg/[0.06]'
                      }`}
                    >
                      <span
                        className={`absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full transition-colors ${
                          isActive ? 'bg-nav-accent' : 'bg-transparent'
                        }`}
                      />
                      <span className={isActive ? 'text-nav-accent' : 'text-nav-muted group-hover:text-nav-fg'}>{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div>
      {/* Signed-in user */}
      {user && (
        <div className="mx-3 mb-3 p-3 rounded-xl bg-nav-fg/[0.06] flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-nav-accent/20 text-nav-accent flex items-center justify-center text-sm font-semibold shrink-0">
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
          <span className={`w-1.5 h-1.5 rounded-full ${dotCls}`} />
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
