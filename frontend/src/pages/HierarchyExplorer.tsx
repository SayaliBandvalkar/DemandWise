import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { HierarchySummary, SummingMatrixData } from '../types';
import { ErrorBanner, LoadingBlock, errorMessage } from '../components/Status';
import { Layers, Network, Table } from 'lucide-react';

const MAX_PREVIEW_NODES = 4;

export const HierarchyExplorer: React.FC = () => {
  const [hierarchy, setHierarchy] = useState<HierarchySummary | null>(null);
  const [matrixData, setMatrixData] = useState<SummingMatrixData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [levelFilter, setLevelFilter] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, sm] = await Promise.all([api.getHierarchySummary(), api.getSummingMatrix()]);
      setHierarchy(h);
      setMatrixData(sm);
    } catch (e) {
      setError(errorMessage(e, 'Failed to load hierarchy'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Row index -> contributing bottom series names, derived from the non-zero entries of S.
  const contributors = useMemo(() => {
    const map = new Map<number, string[]>();
    if (!matrixData) return map;
    for (const [r, c] of matrixData.non_zero_coordinates) {
      const list = map.get(r) ?? [];
      list.push(matrixData.bottom_names[c]);
      map.set(r, list);
    }
    return map;
  }, [matrixData]);

  const levels = useMemo(
    () => (hierarchy ? Array.from(new Set(hierarchy.all_series.map((s) => hierarchy.level_map[s]))) : []),
    [hierarchy]
  );

  if (loading && !hierarchy) return <LoadingBlock message="Loading hierarchy…" className="min-h-[400px]" />;

  if (error && !hierarchy) {
    return (
      <div className="p-8 max-w-7xl mx-auto">
        <ErrorBanner message={error} onRetry={load} />
      </div>
    );
  }

  const rows = (matrixData?.series_names ?? hierarchy?.all_series ?? [])
    .map((name, idx) => ({ name, idx, level: hierarchy?.level_map[name] ?? '' }))
    .filter((r) => levelFilter === 'all' || r.level === levelFilter);

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {error && <ErrorBanner message={error} onRetry={load} />}

      {/* Top Banner */}
      <div className="card p-6 rounded-xl">
        <h2 className="text-xl font-medium text-fg flex items-center space-x-2">
          <Layers className="w-5 h-5 text-accent" />
          <span>Mathematical Hierarchy & Summing Matrix S</span>
        </h2>
        <p className="text-xs text-muted mt-1">
          Structural summing mapping satisfying <span className="font-mono text-fg">y<sub>t</sub> = S · b<sub>t</sub></span>,
          where <span className="font-mono text-fg">b<sub>t</sub> ∈ ℝ<sup>k</sup></span> are the bottom-level series and{' '}
          <span className="font-mono text-fg">y<sub>t</sub> ∈ ℝ<sup>m</sup></span> is every series in the hierarchy.
        </p>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
          <div className="p-4 bg-surface-2 rounded-xl border border-line">
            <span className="eyebrow">Total Series (m)</span>
            <div className="font-serif text-[26px] leading-tight text-fg mt-1">{hierarchy?.m_total_series ?? '-'}</div>
          </div>
          <div className="p-4 bg-surface-2 rounded-xl border border-line">
            <span className="eyebrow">Bottom Series (k)</span>
            <div className="font-serif text-[26px] leading-tight text-accent mt-1">{hierarchy?.k_bottom_series ?? '-'}</div>
          </div>
          <div className="p-4 bg-surface-2 rounded-xl border border-line">
            <span className="eyebrow">Matrix S Dimensions</span>
            <div className="font-serif text-xl leading-tight text-fg mt-1">
              {matrixData ? `${matrixData.shape[0]} × ${matrixData.shape[1]}` : '-'}
            </div>
          </div>
          <div className="p-4 bg-surface-2 rounded-xl border border-line">
            <span className="eyebrow">Hierarchy Depth</span>
            <div className="font-serif text-[26px] leading-tight text-emerald-400 mt-1">
              {hierarchy ? `${hierarchy.levels.length} Tiers` : '-'}
            </div>
            {hierarchy && <div className="text-[10px] text-muted mt-1 truncate">{hierarchy.levels.join(' › ')}</div>}
          </div>
        </div>
      </div>

      {/* Hierarchy Tree Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          { title: 'Regional Aggregates', items: hierarchy?.regions ?? [], color: 'text-accent' },
          { title: 'Store Aggregates', items: hierarchy?.stores ?? [], color: 'text-violet-400' },
          { title: 'Product Categories', items: hierarchy?.categories ?? [], color: 'text-emerald-400' },
        ].map((group) => (
          <div key={group.title} className="card p-6 rounded-xl space-y-3">
            <h3 className="text-sm font-semibold text-fg flex items-center justify-between border-b border-line pb-2">
              <span className="flex items-center space-x-2">
                <Network className={`w-4 h-4 ${group.color}`} />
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

      {/* Summing Matrix Visualizer */}
      <div className="card p-6 rounded-xl space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-fg flex items-center space-x-2">
              <Table className="w-4 h-4 text-accent" />
              <span>Summing Matrix S Aggregation Mappings</span>
            </h3>
            <p className="text-xs text-muted mt-1">
              Each row of S and the bottom SKU × store nodes that sum into it ({rows.length} of {matrixData?.shape[0] ?? 0} rows shown).
            </p>
          </div>
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="bg-surface-2 border border-line rounded-lg px-3 py-2 text-xs text-fg focus:outline-none focus:border-accent"
          >
            <option value="all">All levels</option>
            {levels.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto max-h-96 border border-line rounded-xl">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-surface-2 text-muted text-[11px] uppercase tracking-label sticky top-0 border-b border-line">
              <tr>
                <th className="p-3 font-medium">Series Name (Row)</th>
                <th className="p-3 font-medium">Level</th>
                <th className="p-3 font-medium">Contributing Bottom Nodes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ name, idx, level }) => {
                const nodes = contributors.get(idx) ?? [];
                const isIdentity = level === 'bottom' && nodes.length === 1 && nodes[0] === name;
                return (
                  <tr key={name} className="hover:bg-surface-2">
                    <td className="p-3 font-semibold text-fg">{name}</td>
                    <td className="p-3 text-accent">{level}</td>
                    <td className="p-3 text-muted">
                      {isIdentity ? (
                        'Self (identity row)'
                      ) : (
                        <span title={nodes.join(', ')}>
                          <span className="text-fg font-semibold">{nodes.length}</span> bottom series
                          {nodes.length > 0 && (
                            <span className="text-subtle">
                              {' '}
                              — {nodes.slice(0, MAX_PREVIEW_NODES).join(', ')}
                              {nodes.length > MAX_PREVIEW_NODES ? ', …' : ''}
                            </span>
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
