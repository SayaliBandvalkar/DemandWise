import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import { AblationStressRow, BenchmarkResults, DriftResponse, HierarchySummary } from '../types';
import { BenchmarkStaleNotice } from '../components/BenchmarkStaleNotice';
import { Activity, Flame, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';

const errorMessage = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

const policyLabel = (p: string) =>
  ({ baseline: 'Static Baseline', forecast_driven: 'Forecast-Driven', uncertainty_aware: 'Uncertainty-Aware' } as Record<string, string>)[
    p.toLowerCase().replace(/[\s-]+/g, '_')
  ] ?? p;

const formatCost = (v: number | undefined) =>
  v === undefined || v === null ? '—' : `$${Number(v).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

export const ExperimentsMonitoring: React.FC = () => {
  const [seriesName, setSeriesName] = useState('Total');
  const [hierarchy, setHierarchy] = useState<HierarchySummary | null>(null);

  const [driftData, setDriftData] = useState<DriftResponse | null>(null);
  const [driftLoading, setDriftLoading] = useState(false);
  const [driftError, setDriftError] = useState<string | null>(null);

  const [ablationData, setAblationData] = useState<AblationStressRow[] | null>(null);
  const [benchmarks, setBenchmarks] = useState<BenchmarkResults | null>(null);
  const [benchLoading, setBenchLoading] = useState(false);
  const [benchError, setBenchError] = useState<string | null>(null);

  // Series options come from the live hierarchy so they always match backend series names.
  useEffect(() => {
    api
      .getHierarchySummary()
      .then(setHierarchy)
      .catch(() => setHierarchy(null)); // Fall back to "Total" only.
  }, []);

  const fetchDrift = useCallback(async (series: string) => {
    setDriftLoading(true);
    setDriftError(null);
    try {
      setDriftData(await api.getDrift(series));
    } catch (e) {
      setDriftError(errorMessage(e, 'Drift check failed'));
    } finally {
      setDriftLoading(false);
    }
  }, []);

  const fetchBenchmarks = useCallback(async () => {
    setBenchLoading(true);
    setBenchError(null);
    try {
      const res = await api.getBenchmarks();
      setBenchmarks(res);
      setAblationData(res?.ablation_stress_test ?? []);
    } catch (e) {
      setBenchError(errorMessage(e, 'Failed to load benchmark results'));
    } finally {
      setBenchLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDrift(seriesName);
  }, [seriesName, fetchDrift]);

  useEffect(() => {
    fetchBenchmarks();
  }, [fetchBenchmarks]);

  const regions = hierarchy?.all_series.filter((s) => hierarchy.level_map[s] === 'region') ?? [];
  const stores = hierarchy?.all_series.filter((s) => hierarchy.level_map[s] === 'store') ?? [];

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="card p-6 rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-medium text-white flex items-center space-x-2">
            <Activity className="w-5 h-5 text-gold" />
            <span>Experiments, Concept Drift & Model Monitoring</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Real-time tracking signal surveillance, distribution shift detection via Population Stability Index (PSI), and stress-test ablation experiments.
          </p>
        </div>

        <div className="flex items-center space-x-3 shrink-0">
          <select
            value={seriesName}
            onChange={(e) => setSeriesName(e.target.value)}
            className="bg-ink-800 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-gold"
          >
            <option value="Total">Total (Top Level)</option>
            {regions.length > 0 && (
              <optgroup label="Regions">
                {regions.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </optgroup>
            )}
            {stores.length > 0 && (
              <optgroup label="Stores">
                {stores.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </optgroup>
            )}
          </select>

          <button
            onClick={() => fetchDrift(seriesName)}
            disabled={driftLoading}
            className="px-3 py-2 rounded-xl bg-ink-800 border border-white/10 text-gold text-xs font-bold flex items-center space-x-1.5 hover:bg-ink-700 transition disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${driftLoading ? 'animate-spin' : ''}`} />
            <span>Check</span>
          </button>
        </div>
      </div>

      {driftError && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center space-x-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{driftError}</span>
        </div>
      )}

      {/* Drift & Surveillance Cards */}
      {!driftData && driftLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[0, 1].map((i) => (
            <div key={i} className="card p-6 rounded-xl h-56 flex items-center justify-center text-slate-400 text-xs space-x-2">
              <Loader2 className="w-4 h-4 animate-spin text-gold" />
              <span>Running drift diagnostics…</span>
            </div>
          ))}
        </div>
      )}

      {driftData && (
        <div className={`grid grid-cols-1 md:grid-cols-2 gap-6 transition-opacity ${driftLoading ? 'opacity-60' : ''}`}>
          {/* PSI Card */}
          <div className="card p-6 rounded-xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="eyebrow">
                Population Stability Index (PSI)
              </span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                  driftData.psi_alert_level === 'STABLE'
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : driftData.psi_alert_level === 'MODERATE'
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                }`}
              >
                {driftData.psi_alert_level}
              </span>
            </div>

            <div className="flex items-baseline space-x-3">
              <span className="font-serif text-[40px] leading-none text-white tabular-nums">{driftData.psi_value.toFixed(4)}</span>
              <span className="text-xs text-slate-400">
                {driftData.series_name} · Baseline vs last {driftData.tracking_signal_window_days || 28} days
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed bg-ink-800/80 p-3 rounded-xl border border-white/5">
              {driftData.summary}
            </p>

            <div className="pt-2 border-t border-white/10 flex justify-between text-[11px] text-slate-400">
              <span>Thresholds:</span>
              <span className="text-emerald-400">&lt; 0.10 Stable</span>
              <span className="text-amber-400">0.10 - 0.25 Moderate</span>
              <span className="text-rose-400">&gt; 0.25 Severe</span>
            </div>
          </div>

          {/* Tracking Signal Card */}
          <div className="card p-6 rounded-xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="eyebrow">
                Max Tracking Signal (TS)
              </span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                  !driftData.tracking_signal_alert
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                }`}
              >
                {!driftData.tracking_signal_alert ? 'In Control' : 'Bias Alert'}
              </span>
            </div>

            <div className="flex items-baseline space-x-3">
              <span className="font-serif text-[40px] leading-none text-white tabular-nums">{driftData.max_tracking_signal.toFixed(2)}</span>
              <span className="text-xs text-slate-400">
                {driftData.tracking_signal_model ? `${driftData.tracking_signal_model} · ` : ''}Threshold: ±4.0 MADs
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed bg-ink-800/80 p-3 rounded-xl border border-white/5">
              {!driftData.tracking_signal_alert
                ? 'Cumulative forecast errors remain balanced around zero. No persistent over- or under-forecasting bias detected.'
                : 'Cumulative forecast error has exceeded 4 mean absolute deviations, indicating systematic model bias.'}
            </p>

            <div className="pt-2 border-t border-white/10 flex justify-between text-[11px] text-slate-400">
              <span>Formula: TS = Σ(y_t - ŷ_t) / MAD_t</span>
              <span className="text-gold font-mono">Control Limits: [-4.0, +4.0]</span>
            </div>
          </div>
        </div>
      )}

      {/* Ablation Stress-Testing Section */}
      <div className="card p-6 rounded-xl space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="text-sm font-semibold text-white flex items-center space-x-2">
            <Flame className="w-4 h-4 text-amber-400" />
            <span>Ablation Stress-Testing (Intermittent & Shock Regimes)</span>
          </h3>
          <span className="text-xs text-slate-400">Controlled perturbation stress tests under synthetic demand spikes</span>
        </div>

        <BenchmarkStaleNotice benchmarks={benchmarks} hierarchy={hierarchy} />

        {benchLoading && (
          <div className="py-10 flex items-center justify-center text-slate-400 text-xs space-x-2">
            <Loader2 className="w-4 h-4 animate-spin text-gold" />
            <span>Loading benchmark results…</span>
          </div>
        )}

        {!benchLoading && benchError && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center justify-between">
            <span className="flex items-center space-x-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{benchError}</span>
            </span>
            <button onClick={fetchBenchmarks} className="underline font-bold">Retry</button>
          </div>
        )}

        {!benchLoading && !benchError && ablationData && ablationData.length === 0 && (
          <div className="py-10 text-center text-xs text-slate-400 space-y-1">
            <p>No ablation results available yet.</p>
            <p className="font-mono text-slate-500">
              Run the benchmark suite (demandwise.experiments.benchmark) to generate artifacts/experiments/benchmark_results.json.
            </p>
          </div>
        )}

        {!benchLoading && !benchError && ablationData && ablationData.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="text-slate-400 text-[11px] uppercase tracking-label border-b border-white/10">
                <tr>
                  <th className="p-3 font-medium">Replenishment Policy</th>
                  <th className="p-3 font-medium">Total Demand</th>
                  <th className="p-3 font-medium">Fulfilled Units</th>
                  <th className="p-3 font-medium">Lost Sales</th>
                  <th className="p-3 font-medium">Fill Rate (%)</th>
                  <th className="p-3 font-medium">Stockout Days</th>
                  <th className="p-3 font-medium">Orders Placed</th>
                  <th className="p-3 font-medium">Holding Cost</th>
                  <th className="p-3 font-medium">Stockout Cost</th>
                  <th className="p-3 font-medium">Ordering Cost</th>
                  <th className="p-3 font-medium">Total Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {ablationData.map((row) => {
                  const isUncertainty = row.Policy === 'uncertainty_aware';
                  return (
                    <tr
                      key={row.Policy}
                      className={`hover:bg-ink-700/40 ${isUncertainty ? 'bg-gold/10 font-semibold border-l-2 border-gold' : ''}`}
                    >
                      <td className="p-3 text-white flex items-center space-x-2">
                        <span className={`w-2 h-2 rounded-full ${isUncertainty ? 'bg-gold' : 'bg-slate-500'}`}></span>
                        <span>{policyLabel(row.Policy)}</span>
                        {isUncertainty && (
                          <span className="ml-1 px-1.5 py-0.5 rounded bg-gold/20 text-gold text-[10px] uppercase tracking-wider">
                            Proposed
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-slate-300">{row['Total Demand']}</td>
                      <td className="p-3 text-slate-200">{row['Fulfilled Units']}</td>
                      <td className={`p-3 ${row['Lost Sales'] > 0 ? 'text-rose-400 font-bold' : 'text-emerald-400'}`}>
                        {row['Lost Sales']}
                      </td>
                      <td className="p-3 font-bold text-gold">{row['Fill Rate (%)']}%</td>
                      <td className="p-3 text-slate-300">{row['Stockout Days']}</td>
                      <td className="p-3 text-slate-300">{row['Orders Placed']}</td>
                      <td className="p-3 text-slate-300">{formatCost(row['Holding Cost ($)'])}</td>
                      <td className="p-3 text-slate-300">{formatCost(row['Stockout Cost ($)'])}</td>
                      <td className="p-3 text-slate-300">{formatCost(row['Ordering Cost ($)'])}</td>
                      <td className="p-3 text-amber-300 font-bold">{formatCost(row['Total Cost ($)'])}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
