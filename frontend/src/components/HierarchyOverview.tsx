import React, { useCallback, useEffect, useState } from 'react';
import { Network } from 'lucide-react';
import { api } from '../api/client';
import { HierarchySummary } from '../types';
import { DATASET_CHANGED_EVENT, ErrorBanner, LoadingBlock, errorMessage } from './Status';

/** How the active dataset is organised: its levels plus the regions, stores and categories in it. */
export const HierarchyOverview: React.FC = () => {
  const [hierarchy, setHierarchy] = useState<HierarchySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setHierarchy(await api.getHierarchySummary());
    } catch (e) {
      setError(errorMessage(e, 'Failed to load the dataset structure'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(DATASET_CHANGED_EVENT, load);
    return () => window.removeEventListener(DATASET_CHANGED_EVENT, load);
  }, [load]);

  if (error && !hierarchy) return <ErrorBanner message={error} onRetry={load} />;
  if (loading && !hierarchy) return <LoadingBlock message="Loading structure…" />;
  if (!hierarchy) return null;

  const groups = [
    { title: 'Regions', items: hierarchy.regions },
    { title: 'Stores', items: hierarchy.stores },
    { title: 'Categories', items: hierarchy.categories },
  ];

  return (
    <section className={`space-y-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
      <div>
        <h2 className="text-lg font-medium text-fg">Structure</h2>
        <p className="text-xs text-muted mt-1">
          {hierarchy.m_total_series} series across {hierarchy.levels.length} levels: {hierarchy.levels.join(' › ')}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {groups.map((group) => (
          <div key={group.title} className="card p-5 rounded-xl space-y-3">
            <h3 className="text-sm font-semibold text-fg flex items-center justify-between border-b border-line pb-2">
              <span className="flex items-center gap-2">
                <Network className="w-4 h-4 text-accent" />
                <span>{group.title}</span>
              </span>
              <span className="text-xs text-muted tabular-nums">{group.items.length}</span>
            </h3>
            <div className="space-y-1 text-xs max-h-64 overflow-y-auto">
              {group.items.length === 0 ? (
                <div className="text-subtle">None</div>
              ) : (
                group.items.map((item) => (
                  <div key={item} className="px-3 py-2 rounded-md bg-surface-2 text-fg">
                    {item}
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
