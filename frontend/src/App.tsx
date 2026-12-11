import React, { useState } from 'react';
import { Sidebar, NavTab } from './components/Sidebar';
import { Header } from './components/Header';

import { ExecutiveOverview } from './pages/ExecutiveOverview';
import { DataManagement } from './pages/DataManagement';
import { HierarchyExplorer } from './pages/HierarchyExplorer';
import { ForecastStudio } from './pages/ForecastStudio';
import { ReconciliationLab } from './pages/ReconciliationLab';
import { UncertaintyCalibration } from './pages/UncertaintyCalibration';
import { InventorySimulator } from './pages/InventorySimulator';
import { ModelEvaluation } from './pages/ModelEvaluation';
import { ExperimentsMonitoring } from './pages/ExperimentsMonitoring';
import { AuditTrail } from './pages/AuditTrail';

const tabMetadata: Record<NavTab, { title: string; subtitle: string }> = {
  overview: {
    title: 'Overview',
    subtitle: 'Sales, revenue and key results at a glance',
  },
  data: {
    title: 'Data',
    subtitle: 'Upload and check your sales data',
  },
  hierarchy: {
    title: 'Hierarchy',
    subtitle: 'How products and stores add up to the total',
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
};

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [navOpen, setNavOpen] = useState(false);

  const selectTab = (tab: NavTab) => {
    setActiveTab(tab);
    setNavOpen(false);
    window.scrollTo({ top: 0 });
  };
  const currentMeta = tabMetadata[activeTab];

  const renderActivePage = () => {
    switch (activeTab) {
      case 'overview':
        return <ExecutiveOverview />;
      case 'data':
        return <DataManagement />;
      case 'hierarchy':
        return <HierarchyExplorer />;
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
        return <ExecutiveOverview />;
    }
  };

  return (
    <div className="flex min-h-screen bg-bg text-fg font-sans selection:bg-accent-soft selection:text-fg">
      {/* Left navigation: static on desktop, slide-out drawer on phones and tablets */}
      <Sidebar activeTab={activeTab} onSelectTab={selectTab} open={navOpen} onClose={() => setNavOpen(false)} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <Header title={currentMeta.title} subtitle={currentMeta.subtitle} onMenuClick={() => setNavOpen(true)} />
        <main className="flex-1 min-w-0">
          {renderActivePage()}
        </main>
      </div>
    </div>
  );
};

export default App;
