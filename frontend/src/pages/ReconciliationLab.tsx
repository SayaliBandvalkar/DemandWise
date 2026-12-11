import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { ReconciliationResponse } from '../types';
import { EmptyState, ErrorBanner, LoadingBlock, errorMessage } from '../components/Status';
import { Scale, Play, CheckCircle2, Loader2 } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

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
  const prettyMethod = (m: string) => m.replace(/_/g, ' ');

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Control Banner */}
      <div className="glass-panel p-6 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center space-x-2">
            <Scale className="w-5 h-5 text-cyan" />
            <span>Reconciliation Lab</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Reconcile uncoordinated base forecasts via{' '}
            <span className="font-mono text-slate-200">
              ỹ<sub>t</sub> = S · P · ŷ<sub>t</sub>
            </span>{' '}
            to guarantee exact hierarchical summation coherence.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <select
            value={baseModel}
            onChange={(e) => setBaseModel(e.target.value)}
            className="bg-navy-800 border border-white/10 rounded-lg p-2.5 text-xs text-white"
          >
            <option value="lightgbm">LightGBM Regressor</option>
            <option value="exponential_smoothing">Exponential Smoothing</option>
            <option value="seasonal_naive">Seasonal Naive</option>
            <option value="naive">Naive</option>
          </select>
          <label className="flex items-center space-x-2 text-xs text-slate-300">
            <span>Horizon</span>
            <select
              value={horizon}
              onChange={(e) => setHorizon(Number(e.target.value))}
              className="bg-navy-800 border border-white/10 rounded-lg p-2.5 text-xs text-white"
            >
              {[7, 14, 21, 28].map((h) => (
                <option key={h} value={h}>
                  {h} days
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => runReconciliation(baseModel, horizon)}
            disabled={loading}
            className="px-4 py-2.5 rounded-xl bg-cyan text-navy-950 font-bold text-xs flex items-center space-x-2 hover:bg-cyan/90 transition disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{loading ? 'Reconciling...' : 'Run Reconciliation'}</span>
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => runReconciliation(baseModel, horizon)} onDismiss={() => setError(null)} />}
      {isStale && !loading && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs">
          Settings changed — click <strong>Run Reconciliation</strong> to update. Results below use base model{' '}
          {ranWith!.model.replace(/_/g, ' ')} over a {ranWith!.horizon}-day horizon.
        </div>
      )}

      {/* Comparative Matrix Table */}
      <div className="glass-panel p-6 rounded-2xl space-y-4">
        <h3 className="text-sm font-bold text-white border-b border-white/10 pb-3 flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>
            Coherence & Accuracy Evaluation Across Methods
            {data && <span className="text-slate-400 font-normal"> · {data.base_model} base · {data.horizon}-day horizon</span>}
          </span>
        </h3>

        {!data && loading && <LoadingBlock message="Fitting base forecasts across the hierarchy and reconciling…" />}
        {!data && !loading && !error && <EmptyState title="No reconciliation results yet." />}

        {data && (
        <div className={`overflow-x-auto transition-opacity ${loading ? 'opacity-50' : ''}`}>
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-navy-800 text-slate-300 border-b border-white/10">
              <tr>
                <th className="p-3">Method</th>
                <th className="p-3">Coherent?</th>
                <th className="p-3">Max Coherence Error</th>
                <th className="p-3">Total Series MAE</th>
                <th className="p-3">Avg Bottom MAE</th>
                <th className="p-3">Total WAPE (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data?.methods.map((row) => (
                <tr key={row.method} className="hover:bg-navy-700/40">
                  <td className="p-3 font-semibold text-white capitalize">{prettyMethod(row.method)}</td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        row.is_coherent ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
                      }`}
                    >
                      {row.is_coherent ? 'YES' : 'NO'}
                    </span>
                  </td>
                  <td className={`p-3 ${row.max_coherence_error > 0.001 ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}`}>
                    {row.max_coherence_error.toFixed(4)}
                  </td>
                  <td className="p-3 text-slate-200">{row.total_series_mae.toFixed(2)}</td>
                  <td className="p-3 text-slate-200">{row.avg_bottom_mae.toFixed(2)}</td>
                  <td className="p-3 text-cyan font-bold">{row.total_wape_pct.toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* Visual Comparison Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass-panel p-6 rounded-2xl">
          <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">
            Max Coherence Discrepancy by Method (Lower is Better)
          </h4>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.methods || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#17375E" opacity={0.5} />
                <XAxis dataKey="method" stroke="#64748B" fontSize={11} tickFormatter={prettyMethod} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F2744',
                    borderColor: 'rgba(0, 229, 255, 0.4)',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="max_coherence_error" fill="#00E5FF" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel p-6 rounded-2xl">
          <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">
            Total Enterprise MAE (Top-Level Accuracy)
          </h4>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.methods || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#17375E" opacity={0.5} />
                <XAxis dataKey="method" stroke="#64748B" fontSize={11} tickFormatter={prettyMethod} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F2744',
                    borderColor: 'rgba(0, 229, 255, 0.4)',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="total_series_mae" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
