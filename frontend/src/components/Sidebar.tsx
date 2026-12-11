import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Logo } from './Logo';
import {
  Activity,
  Layers,
  Database,
  TrendingUp,
  Scale,
  Target,
  Package,
  Award,
  ShieldAlert,
  FileCheck2,
} from 'lucide-react';

export type NavTab =
  | 'overview'
  | 'data'
  | 'hierarchy'
  | 'forecast'
  | 'reconciliation'
  | 'uncertainty'
  | 'inventory'
  | 'evaluation'
  | 'monitoring'
  | 'audit';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

const ICON = 'w-[15px] h-[15px]';

const navGroups: { heading: string; items: { id: NavTab; label: string; icon: React.ReactNode }[] }[] = [
  {
    heading: 'Overview',
    items: [{ id: 'overview', label: 'Executive Overview', icon: <Activity className={ICON} strokeWidth={1.75} /> }],
  },
  {
    heading: 'Data',
    items: [
      { id: 'data', label: 'Data Management', icon: <Database className={ICON} strokeWidth={1.75} /> },
      { id: 'hierarchy', label: 'Hierarchy Explorer', icon: <Layers className={ICON} strokeWidth={1.75} /> },
    ],
  },
  {
    heading: 'Modelling',
    items: [
      { id: 'forecast', label: 'Forecast Studio', icon: <TrendingUp className={ICON} strokeWidth={1.75} /> },
      { id: 'reconciliation', label: 'Reconciliation Lab', icon: <Scale className={ICON} strokeWidth={1.75} /> },
      { id: 'uncertainty', label: 'Uncertainty & Calibration', icon: <Target className={ICON} strokeWidth={1.75} /> },
    ],
  },
  {
    heading: 'Decisions',
    items: [
      { id: 'inventory', label: 'Inventory Simulator', icon: <Package className={ICON} strokeWidth={1.75} /> },
      { id: 'evaluation', label: 'Model Evaluation', icon: <Award className={ICON} strokeWidth={1.75} /> },
    ],
  },
  {
    heading: 'Governance',
    items: [
      { id: 'monitoring', label: 'Experiments & Drift', icon: <ShieldAlert className={ICON} strokeWidth={1.75} /> },
      { id: 'audit', label: 'Audit Trail', icon: <FileCheck2 className={ICON} strokeWidth={1.75} /> },
    ],
  },
];

const HEALTH_POLL_MS = 30_000;

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, onSelectTab }) => {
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
  const statusLabel = backend.state === 'up' ? 'Engine online' : backend.state === 'down' ? 'Engine offline' : 'Connecting…';

  return (
    <aside className="w-64 bg-nav border-r border-nav-fg/10 flex flex-col justify-between shrink-0 h-screen sticky top-0 overflow-y-auto">
      <div>
        {/* Brand */}
        <div className="px-6 h-[76px] flex items-center border-b border-nav-fg/10">
          <Logo size={32} variant="onDark" />
        </div>

        {/* Navigation */}
        <nav className="px-3 py-5 space-y-6" aria-label="Main">
          {navGroups.map((group) => (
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
                      className={`group relative w-full flex items-center gap-3 pl-4 pr-3 py-2 rounded-md text-[13px] transition-colors ${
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
    </aside>
  );
};
