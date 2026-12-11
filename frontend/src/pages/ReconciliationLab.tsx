import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { ReconciliationResponse } from '../types';
import { EmptyState, ErrorBanner, LoadingBlock, errorMessage } from '../components/Status';
import { Play, Loader2 } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { chart, tooltipStyle } from '../theme';

export const ReconciliationLab: React.FC = () => {
  const [data, setData] = useState<ReconciliationResponse | null>(null);
  const [baseModel, setBaseModel] = useState('lightgbm');
  const [horizon, setHorizon] = useState(14);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ranWith, setRanWith] = useState<{ model: string; horizon: number } | null>(null);

  const runReconciliation = useCallback(async (model: string, h: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.runReconciliation(model, h);
      setData(res);
      setRanWith({ model, horizon: h });
    } catch (e) {
      setError(`Reconciliation failed: ${errorMessage(e)}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    runReconciliation('lightgbm', 14);
  }, [runReconciliation]);

  const isStale = !!ranWith && (ranWith.model !== baseModel || ranWith.horizon !== horizon);
  const prettyMethod = (m: string) =>
    ({ unreconciled: 'Unreconciled', bottom_up: 'Bottom-Up', top_down: 'Top-Down', mint_shrink: 'MinT Shrink' } as Record<string, string>)[m] ??
    m.replace(/_/g, ' ');

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 lg:space-y-8 max-w-7xl mx-auto">
      {/* Controls */}
      <div className="card p-5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-xs text-muted max-w-md">
          Forecasts made separately for each store and product rarely add up to the total. Each method below fixes that.
        </p>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            aria-label="Forecast model"
            value={baseModel}
            onChange={(e) => setBaseModel(e.target.value)}
            className="bg-surface-2 border border-line rounded-lg p-2.5 text-xs text-fg"
          >
            <option value="lightgbm">LightGBM</option>
            <option value="exponential_smoothing">Exponential Smoothing</option>
            <option value="seasonal_naive">Seasonal Naive</option>
            <option value="naive">Naive</option>
          </select>
          <label className="flex items-center space-x-2 text-xs text-fg-soft">
            <span>Days ahead</span>
            <select
              value={horizon}
              onChange={(e) => setHorizon(Number(e.target.value))}
              className="bg-surface-2 border border-line rounded-lg p-2.5 text-xs text-fg"
            >
              {[7, 14, 21, 28].map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => runReconciliation(baseModel, horizon)}
            disabled={loading}
            className="px-4 py-2.5 rounded-xl btn-gloss font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{loading ? 'Running…' : 'Run'}</span>
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => runReconciliation(baseModel, horizon)} onDismiss={() => setError(null)} />}
      {isStale && !loading && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs">
          Settings changed — click <strong>Run</strong> to update. Showing {ranWith!.model.replace(/_/g, ' ')}, {ranWith!.horizon} days.
        </div>
      )}

      {/* Comparative Matrix Table */}
      <div className="card p-5 sm:p-6 rounded-xl space-y-4">
        <h3 className="text-sm font-semibold text-fg">
          Methods compared
          {data && <span className="text-muted font-normal"> · {data.base_model} · {data.horizon} days</span>}
        </h3>

        {!data && loading && <LoadingBlock message="Forecasting every level and reconciling…" />}
        {!data && !loading && !error && <EmptyState title="No reconciliation results yet." />}

        {data && (
        <div className={`overflow-x-auto transition-opacity ${loading ? 'opacity-50' : ''}`}>
          <table className="w-full text-left text-[13px]">
            <thead className="text-muted text-[11px] uppercase tracking-label border-b border-line">
              <tr>
                <th className="p-3 font-medium">Method</th>
                <th className="p-3 font-medium">Adds up</th>
                <th className="p-3 font-medium" title="Largest gap between a level and the sum of its parts">Largest gap</th>
                <th className="p-3 font-medium" title="Mean absolute error of the total">Total error</th>
                <th className="p-3 font-medium" title="Mean absolute error per product × store">Item error</th>
                <th className="p-3 font-medium" title="WAPE of the total">Error %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data?.methods.map((row) => (
                <tr key={row.method} className="hover:bg-surface-2">
                  <td className="p-3 font-semibold text-fg">{prettyMethod(row.method)}</td>
                  <td className="p-3">
                    <span className={row.is_coherent ? 'text-emerald-400' : 'text-rose-400'}>
                      {row.is_coherent ? 'Yes' : 'No'}
                    </span>
                  </td>
                  <td className={`p-3 tabular-nums ${row.max_coherence_error > 0.001 ? 'text-rose-400' : 'text-fg-soft'}`}>
                    {row.max_coherence_error > 0.001 ? row.max_coherence_error.toFixed(2) : '0'}
                  </td>
                  <td className="p-3 text-fg">{row.total_series_mae.toFixed(2)}</td>
                  <td className="p-3 text-fg">{row.avg_bottom_mae.toFixed(2)}</td>
                  <td className="p-3 text-fg">{row.total_wape_pct.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* Chart */}
      {data && (
        <div className="card p-5 sm:p-6 rounded-xl space-y-4">
          <h3 className="text-sm font-semibold text-fg">Total error by method <span className="font-normal text-muted">· lower is better</span></h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.methods}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} opacity={0.5} vertical={false} />
                <XAxis dataKey="method" stroke={chart.axis} fontSize={11} tickFormatter={prettyMethod} />
                <YAxis stroke={chart.axis} fontSize={11} />
                <Tooltip contentStyle={tooltipStyle} labelFormatter={(m) => prettyMethod(String(m))} formatter={(v) => [Number(v).toFixed(2), 'Total error']} />
                <Bar dataKey="total_series_mae" fill={chart.primary} radius={[6, 6, 0, 0]} maxBarSize={64} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};
