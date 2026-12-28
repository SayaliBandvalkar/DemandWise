import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Megaphone,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldX,
  SlidersHorizontal,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import { api, AdminOverview, SiteSettings } from '../api/client';
import type { AuditLogRecord } from '../types';
import { useAuth } from '../auth/AuthContext';
import { Logo } from '../components/Logo';
import { ErrorBanner, LoadingBlock, errorMessage } from '../components/Status';
import { useToast } from '../components/Toast';
import { useCountUp } from '../components/useCountUp';
import { UserAdmin } from './UserAdmin';
import { planningPages, type NavTab } from '../components/Sidebar';

type Section = 'dashboard' | 'users' | 'controls' | 'activity';

const SECTIONS: { id: Section; label: string; title: string; hint: string; icon: React.ElementType }[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    title: 'Dashboard',
    hint: 'How the website is doing right now',
    icon: LayoutDashboard,
  },
  { id: 'users', label: 'Users', title: 'Users', hint: 'Add, edit, sign out and remove accounts', icon: Users },
  {
    id: 'controls',
    label: 'Site controls',
    title: 'Site controls',
    hint: 'Sign-up, maintenance, announcement and sessions',
    icon: SlidersHorizontal,
  },
  {
    id: 'activity',
    label: 'Activity',
    title: 'Activity',
    hint: 'Sign-ins and every change an administrator made',
    icon: Activity,
  },
];

function when(ts: string | null | undefined): string {
  if (!ts) return 'Never';
  const d = new Date(ts);
  return Number.isNaN(d.getTime())
    ? ts
    : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** One sign-in or admin change. */
const EventRow: React.FC<{ r: AuditLogRecord }> = ({ r }) => {
  const failed = r.event_type === 'AUTH' && r.status === 'WARNING';
  const Icon = failed ? ShieldX : r.event_type === 'AUTH' ? LogIn : ShieldCheck;
  return (
    <li className="py-3 flex items-center gap-3">
      <span
        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
          failed
            ? 'bg-rose-500/15 text-rose-500'
            : r.event_type === 'AUTH'
              ? 'bg-emerald-500/15 text-emerald-600'
              : 'bg-accent/15 text-accent'
        }`}
      >
        <Icon className="w-4 h-4" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm text-fg truncate">{r.action}</span>
        <span className="block text-[11px] text-muted truncate">by {r.actor}</span>
      </span>
      <span className="text-[11px] text-muted whitespace-nowrap">{when(r.timestamp)}</span>
    </li>
  );
};

/** An on/off switch with a label and a plain explanation. */
const Toggle: React.FC<{
  checked: boolean;
  onChange: (v: boolean) => void;
  busy?: boolean;
  title: string;
  hint: string;
  icon: React.ElementType;
  danger?: boolean;
}> = ({ checked, onChange, busy, title, hint, icon: Icon, danger }) => (
  <div className="flex items-start gap-4 py-4">
    <span
      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
        checked ? (danger ? 'bg-amber-500/15 text-amber-500' : 'bg-accent/15 text-accent') : 'bg-surface-2 text-subtle'
      }`}
    >
      <Icon className="w-5 h-5" />
    </span>
    <div className="flex-1 min-w-0">
      <div className="text-sm font-semibold text-fg">{title}</div>
      <p className="text-xs text-muted mt-0.5 leading-relaxed">{hint}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={title}
      disabled={busy}
      onClick={() => onChange(!checked)}
      className={`relative w-12 h-7 rounded-full shrink-0 transition-colors disabled:opacity-60 ${
        checked ? (danger ? 'bg-amber-500' : 'bg-accent') : 'bg-line-strong'
      }`}
    >
      <span
        className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 flex items-center justify-center ${
          checked ? 'translate-x-5' : ''
        }`}
      >
        {busy && <Loader2 className="w-3 h-3 animate-spin text-muted" />}
      </span>
    </button>
  </div>
);

// ---------------------------------------------------------------- Dashboard

/** One figure in the dashboard's top strip. */
const Stat: React.FC<{ label: string; value: number; tone?: 'bad' }> = ({ label, value, tone }) => {
  const shown = useCountUp(value) ?? value;
  return (
    <div className="px-5 py-4">
      <div className={`font-serif text-3xl leading-none ${tone === 'bad' && value > 0 ? 'text-rose-500' : 'text-fg'}`}>
        {Math.round(shown).toLocaleString('en-IN')}
      </div>
      <div className="mt-1.5 text-xs text-muted">{label}</div>
    </div>
  );
};

const DashboardSection: React.FC<{
  data: AdminOverview;
  onSaved: (s: SiteSettings) => void;
  go: (s: Section) => void;
}> = ({ data, onSaved, go }) => {
  const toast = useToast();
  const [busy, setBusy] = useState<keyof SiteSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState<AuditLogRecord[] | null>(null);

  useEffect(() => {
    api
      .getAuditLogs(60)
      .then((all) => setRecent(all.filter((r) => r.event_type === 'AUTH' || r.event_type === 'USER_ADMIN').slice(0, 6)))
      .catch(() => setRecent([]));
  }, []);

  const flip = async (key: 'allow_signup' | 'maintenance', value: boolean, done: string) => {
    setBusy(key);
    setError(null);
    try {
      onSaved(await api.updateSiteSettings({ [key]: value }));
      toast(done);
    } catch (e) {
      setError(errorMessage(e, 'Could not save the setting'));
    } finally {
      setBusy(null);
    }
  };

  const s = data.settings;
  return (
    <div className="space-y-6">
      {/* The numbers, once */}
      <div className="card rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-line overflow-hidden">
        <Stat label="Accounts" value={data.users} />
        <Stat label="Administrators" value={data.admins} />
        <Stat label="Active in the last 7 days" value={data.active_last_7_days} />
        <Stat label="Failed sign-ins, last 24 hours" value={data.failed_sign_ins_24h} tone="bad" />
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Website switches, usable right here */}
        <div className="card rounded-xl px-5 sm:px-6 py-2 divide-y divide-line">
          <div className="pt-3 pb-1 text-sm font-semibold text-fg">Website</div>
          <Toggle
            title="Allow new accounts"
            hint={s.allow_signup ? 'Anyone can create an account.' : 'Only administrators can add accounts.'}
            icon={UserPlus}
            checked={s.allow_signup}
            busy={busy === 'allow_signup'}
            onChange={(v) => flip('allow_signup', v, v ? 'Sign-up is open.' : 'Sign-up is closed.')}
          />
          <Toggle
            title="Maintenance mode"
            hint={s.maintenance ? 'Only administrators can sign in.' : 'Everyone can sign in.'}
            icon={Wrench}
            danger
            checked={s.maintenance}
            busy={busy === 'maintenance'}
            onChange={(v) => flip('maintenance', v, v ? 'Maintenance mode is on.' : 'The website is open again.')}
          />
          <div className="flex items-start gap-4 py-4">
            <span className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-surface-2 text-subtle">
              <Megaphone className="w-5 h-5" />
            </span>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-fg">Announcement</div>
              <p className="text-xs text-muted mt-0.5 truncate">{s.announcement || 'None showing.'}</p>
            </div>
            <button
              onClick={() => go('controls')}
              className="px-3 py-1.5 rounded-lg btn-soft text-xs font-medium flex items-center gap-1.5"
            >
              <Pencil className="w-3.5 h-3.5" /> Edit
            </button>
          </div>
        </div>

        {/* What happened lately */}
        <div className="card rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-fg">Recent activity</div>
            <button
              onClick={() => go('activity')}
              className="text-xs text-accent font-medium hover:underline flex items-center gap-1"
            >
              See all <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {!recent && <LoadingBlock />}
          {recent && recent.length === 0 && <p className="py-6 text-center text-sm text-muted">Nothing yet.</p>}
          {recent && recent.length > 0 && (
            <ul className="mt-1 divide-y divide-line">
              {recent.map((r) => (
                <EventRow key={r.id} r={r} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- Site controls

const ControlsSection: React.FC<{ settings: SiteSettings; onSaved: (s: SiteSettings) => void }> = ({
  settings,
  onSaved,
}) => {
  const toast = useToast();
  const [busy, setBusy] = useState<keyof SiteSettings | 'signout' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState(settings.announcement);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const save = async (key: keyof SiteSettings, value: SiteSettings[keyof SiteSettings], done: string) => {
    setBusy(key);
    setError(null);
    try {
      const saved = await api.updateSiteSettings({ [key]: value });
      onSaved(saved);
      setMessage(saved.announcement);
      toast(done);
    } catch (e) {
      setError(errorMessage(e, 'Could not save the setting'));
    } finally {
      setBusy(null);
    }
  };

  const signOutEveryone = async () => {
    setBusy('signout');
    setError(null);
    try {
      const { signed_out } = await api.signOutEveryone();
      toast(`Signed out ${signed_out} account${signed_out === 1 ? '' : 's'}. You are still signed in.`);
      setConfirmSignOut(false);
    } catch (e) {
      setError(errorMessage(e, 'Could not sign everyone out'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <div className="card px-5 sm:px-6 py-2 rounded-xl divide-y divide-line">
        <Toggle
          title="Allow new accounts"
          hint="When on, anyone can use Create account on the sign-in page. When off, only you can add people (Users tab)."
          icon={UserPlus}
          checked={settings.allow_signup}
          busy={busy === 'allow_signup'}
          onChange={(v) =>
            save('allow_signup', v, v ? 'Sign-up is open.' : 'Sign-up is closed. Only you can add accounts.')
          }
        />
        <Toggle
          title="Maintenance mode"
          hint="Only administrators can sign in. Everyone else is signed out and sees a maintenance message until you turn it off."
          icon={Wrench}
          danger
          checked={settings.maintenance}
          busy={busy === 'maintenance'}
          onChange={(v) =>
            save(
              'maintenance',
              v,
              v ? 'Maintenance mode is on. Only administrators can sign in.' : 'The website is open again.',
            )
          }
        />
      </div>

      <div className="card p-5 sm:p-6 rounded-xl space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-fg">
          <Megaphone className="w-4 h-4 text-accent" /> Announcement
        </div>
        <p className="text-xs text-muted">Shown to everyone at the top of every page, and on the sign-in page.</p>
        <textarea
          value={message}
          maxLength={280}
          rows={3}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="e.g. Stock count on Friday: please finish your plans by Thursday."
          className="w-full bg-surface-2 border border-line rounded-xl px-3 py-2.5 text-sm text-fg focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/15 resize-y"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-muted">{message.length} / 280</span>
          <div className="flex gap-2">
            {settings.announcement && (
              <button
                onClick={() => save('announcement', '', 'Announcement removed.')}
                disabled={busy !== null}
                className="px-3 py-1.5 rounded-lg btn-soft text-xs font-medium disabled:opacity-50"
              >
                Remove
              </button>
            )}
            <button
              onClick={() =>
                save('announcement', message, message.trim() ? 'Announcement published.' : 'Announcement removed.')
              }
              disabled={busy !== null || message.trim() === settings.announcement}
              className="px-3 py-1.5 rounded-lg btn-gloss text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
            >
              {busy === 'announcement' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Megaphone className="w-3.5 h-3.5" />
              )}
              Publish
            </button>
          </div>
        </div>
      </div>

      <div className="card p-5 sm:p-6 rounded-xl border-rose-500/30">
        <div className="text-sm font-semibold text-rose-500">Sessions</div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted max-w-xl">
            Sign out every other account at once, for example after changing passwords. Your own session stays. To sign
            out one person, use Sign out on their row in the Users tab.
          </p>
          {confirmSignOut ? (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-fg-soft">Sign everyone else out?</span>
              <button
                onClick={signOutEveryone}
                disabled={busy === 'signout'}
                className="px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-500 font-medium disabled:opacity-50"
              >
                {busy === 'signout' ? 'Signing out…' : 'Yes, sign out'}
              </button>
              <button onClick={() => setConfirmSignOut(false)} className="px-3 py-1.5 rounded-lg btn-soft font-medium">
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmSignOut(true)}
              className="px-3 py-1.5 rounded-lg btn-soft text-xs font-medium text-rose-500 flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign out everyone else
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- Activity

type Filter = 'all' | 'signin' | 'failed' | 'accounts';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'signin', label: 'Sign-ins' },
  { id: 'failed', label: 'Failed sign-ins' },
  { id: 'accounts', label: 'Admin changes' },
];

const ActivitySection: React.FC = () => {
  const [records, setRecords] = useState<AuditLogRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    setError(null);
    try {
      const all = await api.getAuditLogs(200);
      setRecords(all.filter((r) => r.event_type === 'AUTH' || r.event_type === 'USER_ADMIN'));
    } catch (e) {
      setError(errorMessage(e, 'Could not load the activity'));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (records ?? []).filter((r) => {
      if (filter === 'signin' && !(r.event_type === 'AUTH' && r.status !== 'WARNING')) return false;
      if (filter === 'failed' && !(r.event_type === 'AUTH' && r.status === 'WARNING')) return false;
      if (filter === 'accounts' && r.event_type !== 'USER_ADMIN') return false;
      return !q || `${r.action} ${r.actor}`.toLowerCase().includes(q);
    });
  }, [records, filter, query]);

  return (
    <div className="card p-5 sm:p-6 rounded-xl space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-surface-2 border border-line">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filter === f.id ? 'btn-gloss' : 'text-fg-soft hover:text-fg'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <label className="relative flex-1 min-w-[180px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-subtle" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or action"
            className="w-full bg-surface-2 border border-line rounded-xl pl-9 pr-3 py-2 text-sm text-fg focus:outline-none focus:border-accent"
          />
        </label>
        <button onClick={load} className="p-2 rounded-lg btn-soft" aria-label="Refresh">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {!records && !error && <LoadingBlock />}
      {records && shown.length === 0 && <p className="text-sm text-muted py-6 text-center">Nothing matches.</p>}
      {records && shown.length > 0 && (
        <ul className="divide-y divide-line">
          {shown.slice(0, 100).map((r) => (
            <EventRow key={r.id} r={r} />
          ))}
        </ul>
      )}
      {shown.length > 100 && (
        <p className="text-xs text-muted">Showing the newest 100. See the Audit Trail for everything.</p>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- console

/**
 * The admin console: a screen of its own, with only admin sections in its sidebar.
 * `onExit` opens a planning page (the overview when none is given).
 */
export const AdminConsole: React.FC<{ onExit: (tab?: NavTab) => void }> = ({ onExit }) => {
  const { user, signOut } = useAuth();
  const [section, setSection] = useState<Section>('dashboard');
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await api.getAdminOverview());
    } catch (e) {
      setError(errorMessage(e, 'Could not load the admin console'));
    }
  }, []);

  // Fresh numbers each time you open the dashboard or the controls.
  useEffect(() => {
    if (section === 'dashboard' || section === 'controls') load();
  }, [section, load]);

  const go = (s: Section) => {
    setSection(s);
    window.scrollTo({ top: 0 });
  };
  const meta = SECTIONS.find((x) => x.id === section)!;
  const saved = (s: SiteSettings) => setData((d) => (d ? { ...d, settings: s } : d));

  return (
    <div className="min-h-screen bg-bg text-fg font-sans lg:flex">
      {/* Admin sidebar: desktop */}
      <aside className="hidden lg:flex sticky top-0 h-screen w-60 shrink-0 bg-nav text-nav-fg flex-col justify-between isolate overflow-hidden">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-24 w-56 h-56 rounded-full bg-nav-accent/[0.07]"
        />
        <div className="relative">
          <div className="px-6 h-[76px] flex items-center border-b border-nav-fg/10">
            <Logo size={30} variant="onDark" />
          </div>
          <div className="px-6 pt-5 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-nav-accent">
            Admin console
          </div>
          <nav className="px-3 space-y-0.5" aria-label="Admin">
            {SECTIONS.map(({ id, label, icon: Icon }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  onClick={() => go(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`group w-full flex items-center gap-3 px-3 py-1.5 rounded-xl text-[13px] transition-all ${
                    active
                      ? 'bg-nav-accent/[0.14] text-nav-fg font-medium'
                      : 'text-nav-fg/75 hover:text-nav-fg hover:bg-nav-fg/[0.06] hover:translate-x-0.5'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      active ? 'bg-nav-accent text-nav' : 'bg-nav-fg/[0.06] text-nav-muted group-hover:text-nav-fg'
                    }`}
                  >
                    <Icon className="w-[15px] h-[15px]" />
                  </span>
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Administrators can open every page of the website from here */}
          <div className="px-6 pt-6 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-nav-muted/70">
            Website
          </div>
          <nav className="px-3 space-y-0.5" aria-label="Website pages">
            {planningPages().map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => onExit(id)}
                className="group w-full flex items-center gap-3 px-3 py-1 rounded-xl text-[13px] text-nav-fg/70 hover:text-nav-fg hover:bg-nav-fg/[0.06] hover:translate-x-0.5 transition-all"
              >
                <Icon className="w-[15px] h-[15px] text-nav-muted group-hover:text-nav-fg" />
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="relative p-3 space-y-2">
          <button
            onClick={() => onExit()}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl border border-nav-fg/15 text-[13px] text-nav-fg/85 hover:text-nav-fg hover:bg-nav-fg/[0.06]"
          >
            Open the planning app <ArrowRight className="w-4 h-4" />
          </button>
          {user && (
            <div className="p-3 rounded-2xl bg-nav-fg/[0.06] flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-nav-accent text-nav flex items-center justify-center text-sm font-bold shrink-0">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] truncate">{user.name}</div>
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
        </div>
      </aside>

      <div className="flex-1 min-w-0">
        {/* Phones and tablets: a top bar with the same sections */}
        <div className="lg:hidden sticky top-0 z-30 bg-nav text-nav-fg">
          <div className="px-4 h-14 flex items-center justify-between gap-3">
            <Logo size={26} variant="onDark" />
            <div className="flex items-center gap-1">
              <button
                onClick={() => onExit()}
                className="p-2 rounded-md text-nav-muted hover:text-nav-fg"
                aria-label="Open the planning app"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <button
                onClick={signOut}
                className="p-2 rounded-md text-nav-muted hover:text-nav-fg"
                aria-label="Sign out"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
          <nav className="flex gap-1 px-3 pb-2 overflow-x-auto" aria-label="Admin">
            {SECTIONS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => go(id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap ${
                  section === id ? 'bg-nav-accent text-nav font-semibold' : 'text-nav-fg/80'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {label}
              </button>
            ))}
          </nav>
        </div>

        <main className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-10 space-y-6">
          <div key={section} className="rise-in">
            <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-accent/80">Admin console</div>
            <h1 className="mt-1 font-serif text-2xl sm:text-3xl text-fg">{meta.title}</h1>
            <p className="mt-1 text-sm text-muted">{meta.hint}</p>
          </div>

          {data?.settings.maintenance && section !== 'controls' && (
            <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-sm text-amber-600">
              <Wrench className="w-4 h-4 shrink-0" />
              <span className="flex-1">Maintenance mode is on: only administrators can use DemandWise.</span>
            </div>
          )}

          <div key={`body-${section}`} className="rise-in">
            {section === 'users' && <UserAdmin embedded />}
            {section === 'activity' && <ActivitySection />}
            {(section === 'dashboard' || section === 'controls') && (
              <>
                {error && <ErrorBanner message={error} onRetry={load} />}
                {!data && !error && <LoadingBlock />}
                {data && section === 'dashboard' && <DashboardSection data={data} onSaved={saved} go={go} />}
                {data && section === 'controls' && <ControlsSection settings={data.settings} onSaved={saved} />}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
