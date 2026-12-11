import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { CalibrationResponse, HierarchySummary } from '../types';
import { EmptyState, ErrorBanner, LoadingBlock, errorMessage } from '../components/Status';
import { Play, Loader2 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Cell } from 'recharts';
import { chart, tooltipStyle } from '../theme';

/** Coverage within this many percentage points of nominal counts as well calibrated. */
const COVERAGE_TOLERANCE_PP = 5;

const shortMethod = (m: string) => (m.toLowerCase().includes('conformal') ? 'Conformal' : m.toLowerCase().includes('bootstrap') ? 'Bootstrap' : m);


export const UncertaintyCalibration: React.FC = () => {
  const [data, setData] = useState<CalibrationResponse | null>(null);
  const [hierarchy, setHierarchy] = useState<HierarchySummary | null>(null);
  const [seriesName, setSeriesName] = useState('Total');
  const [horizon, setHorizon] = useState(14);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ranWith, setRanWith] = useState<{ series: string; horizon: number } | null>(null);

  const evaluate = useCallback(async (series: string, h: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.evaluateCalibration(series, h);
      setData(res);
      setRanWith({ series, horizon: h });
    } catch (e) {
      setError(`Calibration evaluation failed: ${errorMessage(e)}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    api.getHierarchySummary().then(setHierarchy).catch(() => setHierarchy(null));
    evaluate('Total', 14);
  }, [evaluate]);

  const isStale = !!ranWith && (ranWith.series !== seriesName || ranWith.horizon !== horizon);

  const chartRows = (data?.summary_metrics ?? []).map((r) => ({
    ...r,
    label: `${shortMethod(r.method)} ${(r.nominal_level * 100).toFixed(0)}%`,
    nominal_pct: r.nominal_level * 100,
  }));

  const levelGroups = hierarchy
    ? Array.from(new Set(hierarchy.all_series.map((s) => hierarchy.level_map[s]))).map((lvl) => ({
        lvl,
        items: hierarchy.all_series.filter((s) => hierarchy.level_map[s] === lvl),
      }))
    : [];

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 lg:space-y-8 max-w-7xl mx-auto">
      {/* Controls */}
      <div className="card p-5 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <p className="text-xs text-muted max-w-md">
          A forecast range should contain the real sales as often as it promises. Here two ways of building ranges are checked against
          real data.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={seriesName}
            onChange={(e) => setSeriesName(e.target.value)}
            className="bg-surface-2 border border-line rounded-lg p-2.5 text-xs text-fg max-w-[220px]"
            aria-label="Series"
          >
            {levelGroups.length === 0 ? (
              <option value="Total">Total</option>
            ) : (
              levelGroups.map(({ lvl, items }) => (
                <optgroup key={lvl} label={lvl}>
                  {items.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </optgroup>
              ))
            )}
          </select>
          <select
            value={horizon}
            onChange={(e) => setHorizon(Number(e.target.value))}
            className="bg-surface-2 border border-line rounded-lg p-2.5 text-xs text-fg"
            aria-label="Days ahead"
          >
            {[7, 14, 21, 28].map((h) => (
              <option key={h} value={h}>
                {h} days
              </option>
            ))}
          </select>
          <button
            onClick={() => evaluate(seriesName, horizon)}
            disabled={loading}
            className="px-4 py-2.5 rounded-xl btn-gloss font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{loading ? 'Checking…' : 'Check'}</span>
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => evaluate(seriesName, horizon)} onDismiss={() => setError(null)} />}
      {isStale && !loading && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs">
          Settings changed — click <strong>Check</strong> to update. Showing {ranWith!.series}, {ranWith!.horizon} days.
        </div>
      )}

      {/* Calibration Comparison Table */}
      <div className="card p-5 sm:p-6 rounded-xl space-y-4">
        <h3 className="text-sm font-semibold text-fg">
          Results
          {data && <span className="text-muted font-normal"> · {data.series_name} · {data.horizon} days</span>}
        </h3>

        {!data && loading && <LoadingBlock message="Building forecast ranges…" />}
        {!data && !loading && !error && <EmptyState title="No calibration results yet." />}

        {data && (
          <div className={`overflow-x-auto transition-opacity ${loading ? 'opacity-50' : ''}`}>
            <table className="w-full text-left text-[13px]">
              <thead className="text-muted text-[11px] uppercase tracking-label border-b border-line">
                <tr>
                  <th className="p-3 font-medium">Method</th>
                  <th className="p-3 font-medium">Promised</th>
                  <th className="p-3 font-medium">Actually covered</th>
                  <th className="p-3 font-medium">Avg range width</th>
                  <th className="p-3 font-medium" title="Winkler score: penalises wide ranges and misses">Score (lower is better)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.summary_metrics.map((row) => {
                  const nominalPct = row.nominal_level * 100;
                  const ok = row.empirical_coverage >= nominalPct - COVERAGE_TOLERANCE_PP;
                  return (
                    <tr key={`${row.method}-${row.nominal_level}`} className="hover:bg-surface-2">
                      <td className="p-3 font-semibold text-fg">{row.method}</td>
                      <td className="p-3 text-fg-soft">{nominalPct.toFixed(0)}%</td>
                      <td className={`p-3 font-semibold ${ok ? 'text-emerald-400' : 'text-rose-400'}`}>{row.empirical_coverage.toFixed(1)}%</td>
                      <td className="p-3 text-fg">{row.mean_width.toFixed(1)}</td>
                      <td className="p-3 text-fg">{row.winkler_score.toFixed(1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="text-[11px] text-subtle mt-3 font-sans">
              Green means the range kept its promise (within {COVERAGE_TOLERANCE_PP} points).
            </p>
          </div>
        )}
      </div>

      {/* Chart */}
      {data && (
        <div className="card p-5 sm:p-6 rounded-xl space-y-4">
          <h3 className="text-sm font-semibold text-fg">
            Actually covered vs. promised <span className="font-normal text-muted">· dashed lines mark 80% and 95%</span>
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartRows}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} opacity={0.5} vertical={false} />
                <XAxis dataKey="label" stroke={chart.axis} fontSize={10} interval={0} />
                <YAxis stroke={chart.axis} fontSize={11} domain={[0, 100]} unit="%" />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${Number(v).toFixed(1)}%`, 'Actually covered']} />
                <ReferenceLine y={80} stroke={chart.warning} strokeDasharray="3 3" />
                <ReferenceLine y={95} stroke={chart.positive} strokeDasharray="3 3" />
                <Bar dataKey="empirical_coverage" radius={[6, 6, 0, 0]} maxBarSize={64}>
                  {chartRows.map((r) => (
                    <Cell key={r.label} fill={r.nominal_level >= 0.95 ? chart.primary : chart.primarySoft} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};
