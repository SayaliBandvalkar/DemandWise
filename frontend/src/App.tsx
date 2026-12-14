import React, { useState } from 'react';
import { Sidebar, NavTab } from './components/Sidebar';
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
import { Login } from './pages/Login';
import { UserAdmin } from './pages/UserAdmin';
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
    title: 'Users',
    subtitle: 'Add, edit and remove the people who can sign in',
  },
};

export const App: React.FC = () => (
  <ToastProvider>
    <AuthProvider>
      <Shell />
    </AuthProvider>
  </ToastProvider>
);

const Shell: React.FC = () => {
  const { user } = useAuth();
  const [requestedTab, setActiveTab] = useState<NavTab>('overview');
  const [navOpen, setNavOpen] = useState(false);

  if (!user) return <Login />;

  // A role that cannot use the requested page lands on the overview instead.
  const activeTab: NavTab = canSeePage(user, requestedTab) ? requestedTab : 'overview';

  const selectTab = (tab: NavTab) => {
    setActiveTab(tab);
    setNavOpen(false);
    window.scrollTo({ top: 0 });
  };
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
      case 'users':
        return <UserAdmin />;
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
        <Header title={currentMeta.title} subtitle={currentMeta.subtitle} onMenuClick={() => setNavOpen(true)} />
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
