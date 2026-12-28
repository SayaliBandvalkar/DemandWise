import React, { useEffect, useState } from 'react';
import { Megaphone, Wrench } from 'lucide-react';
import { Sidebar, NavTab, navInfo } from './components/Sidebar';
import { Header } from './components/Header';

import { ExecutiveOverview } from './pages/ExecutiveOverview';
import { DataManagement } from './pages/DataManagement';
import { ForecastStudio } from './pages/ForecastStudio';
import { ReconciliationLab } from './pages/ReconciliationLab';
import { UncertaintyCalibration } from './pages/UncertaintyCalibration';
import { InventorySimulator } from './pages/InventorySimulator';
import { ModelEvaluation } from './pages/ModelEvaluation';
import { ExperimentsMonitoring } from './pages/ExperimentsMonitoring';
import { AuditTrail } from './pages/AuditTrail';
import { Login, onAdminPath } from './pages/Login';
import { AdminConsole } from './pages/AdminPanel';
import { api, SiteSettings } from './api/client';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { ToastProvider } from './components/Toast';
import { canSeePage } from './auth/access';

const tabMetadata: Record<NavTab, { title: string; subtitle: string }> = {
  overview: {
    title: 'Overview',
    subtitle: 'Sales, revenue and key results at a glance',
  },
  data: {
    title: 'Data',
    subtitle: 'Upload, check and explore your sales data',
  },
  forecast: {
    title: 'Forecast',
    subtitle: 'Predict demand for any product, store or region',
  },
  reconciliation: {
    title: 'Reconciliation',
    subtitle: 'Make forecasts add up across every level',
  },
  uncertainty: {
    title: 'Uncertainty',
    subtitle: 'How trustworthy the forecast ranges are',
  },
  inventory: {
    title: 'Inventory',
    subtitle: 'Test reorder policies before using them',
  },
  evaluation: {
    title: 'Model Evaluation',
    subtitle: 'Which forecasting model works best',
  },
  monitoring: {
    title: 'Drift & Monitoring',
    subtitle: 'Spot changes in demand and forecast bias',
  },
  audit: {
    title: 'Audit Trail',
    subtitle: 'A tamper-proof record of every action',
  },
  users: {
    title: 'Admin panel',
    subtitle: 'Control users, sign-up, maintenance and announcements. Only administrators see this page.',
  },
};

export const App: React.FC = () => (
  <ToastProvider>
    <AuthProvider>
      <Shell />
    </AuthProvider>
  </ToastProvider>
);

/** Site-wide notices: the admin's announcement, and a maintenance reminder for administrators. */
const SiteBanner: React.FC<{ isAdmin: boolean; onOpenAdmin: () => void }> = ({ isAdmin, onOpenAdmin }) => {
  const [site, setSite] = useState<SiteSettings | null>(null);
  const [hidden, setHidden] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      api
        .getSiteInfo()
        .then((s) => alive && setSite(s))
        .catch(() => undefined);
    load();
    const timer = window.setInterval(load, 60_000);
    window.addEventListener('focus', load);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
    };
  }, []);
  if (!site) return null;
  return (
    <>
      {isAdmin && site.maintenance && (
        <div className="bg-amber-500 text-white text-xs sm:text-sm px-4 py-2 flex items-center justify-center gap-2 text-center">
          <Wrench className="w-4 h-4 shrink-0" />
          <span>Maintenance mode is on: only administrators can use DemandWise.</span>
          <button onClick={onOpenAdmin} className="underline font-medium whitespace-nowrap">
            Change
          </button>
        </div>
      )}
      {site.announcement && hidden !== site.announcement && (
        <div className="bg-nav text-nav-fg text-xs sm:text-sm px-4 py-2 flex items-center justify-center gap-2 text-center">
          <Megaphone className="w-4 h-4 shrink-0 text-nav-accent" />
          <span className="min-w-0">{site.announcement}</span>
          <button
            onClick={() => setHidden(site.announcement)}
            className="ml-2 text-nav-muted hover:text-nav-fg"
            aria-label="Hide announcement"
          >
            ×
          </button>
        </div>
      )}
    </>
  );
};

const Shell: React.FC = () => {
  const { user } = useAuth();
  // At /admin the app opens on the admin panel, and only for an administrator.
  const [adminPath, setAdminPath] = useState(onAdminPath);
  const [requestedTab, setActiveTab] = useState<NavTab>(() => (onAdminPath() ? 'users' : 'overview'));
  const [navOpen, setNavOpen] = useState(false);

  // An administrator who signs in (or comes back signed in) goes straight to the admin console.
  const [seenUser, setSeenUser] = useState<string | null>(null);
  const userKey = user ? user.username : null;
  if (userKey !== seenUser) {
    setSeenUser(userKey);
    if (user?.role === 'admin') {
      setActiveTab('users');
      setAdminPath(true);
      if (window.location.pathname !== '/admin') window.history.replaceState(null, '', '/admin');
    }
  }

  // Signed out, or signed in with an ordinary account at /admin: show the sign-in page.
  if (!user || (adminPath && user.role !== 'admin')) {
    return <Login onAdminSignedIn={() => setActiveTab('users')} onLeaveAdmin={() => setAdminPath(false)} />;
  }

  // A role that cannot use the requested page lands on the overview instead.
  const activeTab: NavTab = canSeePage(user, requestedTab) ? requestedTab : 'overview';

  const selectTab = (tab: NavTab) => {
    // The admin console lives at /admin; everything else at /.
    const path = tab === 'users' ? '/admin' : '/';
    if (window.location.pathname !== path) window.history.replaceState(null, '', path);
    setAdminPath(tab === 'users');
    setActiveTab(tab);
    setNavOpen(false);
    window.scrollTo({ top: 0 });
  };

  // Administrators get a console of their own, with no planning pages in its sidebar.
  if (activeTab === 'users') return <AdminConsole onExit={(tab) => selectTab(tab ?? 'overview')} />;

  const currentMeta = tabMetadata[activeTab];

  const renderActivePage = () => {
    switch (activeTab) {
      case 'overview':
        return <ExecutiveOverview onNavigate={selectTab} />;
      case 'data':
        return <DataManagement />;
      case 'forecast':
        return <ForecastStudio />;
      case 'reconciliation':
        return <ReconciliationLab />;
      case 'uncertainty':
        return <UncertaintyCalibration />;
      case 'inventory':
        return <InventorySimulator />;
      case 'evaluation':
        return <ModelEvaluation />;
      case 'monitoring':
        return <ExperimentsMonitoring />;
      case 'audit':
        return <AuditTrail />;
      default:
        return <ExecutiveOverview onNavigate={selectTab} />;
    }
  };

  return (
    <div className="flex min-h-screen bg-bg text-fg font-sans selection:bg-accent-soft selection:text-fg">
      {/* Left navigation: static on desktop, slide-out drawer on phones and tablets */}
      <Sidebar activeTab={activeTab} onSelectTab={selectTab} open={navOpen} onClose={() => setNavOpen(false)} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <SiteBanner isAdmin={user.role === 'admin'} onOpenAdmin={() => selectTab('users')} />
        <Header
          title={currentMeta.title}
          subtitle={currentMeta.subtitle}
          icon={navInfo(activeTab)?.icon}
          section={navInfo(activeTab)?.group}
          onMenuClick={() => setNavOpen(true)}
        />
        <main className="flex-1 min-w-0" key={user.username}>
          <div key={activeTab} className="page-enter">
            {renderActivePage()}
          </div>
        </main>
      </div>
    </div>
  );
};

export default App;
