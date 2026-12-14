import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import { AblationStressRow, BenchmarkResults, DriftResponse, HierarchySummary } from '../types';
import { BenchmarkStaleNotice } from '../components/BenchmarkStaleNotice';
import { Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { formatINR } from '../format';
import { CountUp } from '../components/CountUp';

/** A bar split into good / watch / alert zones, with a marker at `value`. */
const Gauge: React.FC<{ value: number; max: number; zones: { upTo: number; cls: string; label: string }[] }> = ({
  value,
  max,
  zones,
}) => {
  const pos = Math.min(100, Math.max(0, (value / max) * 100));
  let start = 0;
  return (
    <div className="pt-1">
      <div className="relative h-2.5 rounded-full overflow-hidden flex">
        {zones.map((z) => {
          const width = ((Math.min(z.upTo, max) - start) / max) * 100;
          start = Math.min(z.upTo, max);
          return <div key={z.label} className={`${z.cls} h-full`} style={{ width: `${width}%` }} />;
        })}
      </div>
      <div className="relative h-0">
        <span
          className="absolute -top-[15px] w-4 h-4 -ml-2 rounded-full bg-surface border-[3px] border-fg shadow transition-all duration-700"
          style={{ left: `${pos}%` }}
        />
      </div>
      <div className="flex justify-between text-[10px] text-muted mt-2">
        {zones.map((z) => (
          <span key={z.label}>{z.label}</span>
        ))}
      </div>
    </div>
  );
};

const errorMessage = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

const policyLabel = (p: string) =>
  ({ baseline: 'Fixed rule', forecast_driven: 'Forecast-based', uncertainty_aware: 'Risk-aware' } as Record<string, string>)[
    p.toLowerCase().replace(/[\s-]+/g, '_')
  ] ?? p;

const formatCost = (v: number | undefined) =>
  v === undefined || v === null ? '—' : formatINR(Number(v), 2);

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
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 lg:space-y-8 max-w-7xl mx-auto">
      {/* Controls */}
      <div className="card p-5 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <p className="text-xs text-muted max-w-md">
          Checks whether recent demand looks different from the past, and whether the forecast keeps running too high or too low.
        </p>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            value={seriesName}
            onChange={(e) => setSeriesName(e.target.value)}
            aria-label="Series"
            className="bg-surface-2 border border-line rounded-xl px-3 py-2 text-xs text-fg focus:outline-none focus:border-accent"
          >
            <option value="Total">Total</option>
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
            className="px-4 py-2 rounded-xl btn-gloss text-xs font-semibold flex items-center gap-2 disabled:opacity-60"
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
            <div key={i} className="card p-6 rounded-xl h-56 flex items-center justify-center text-muted text-xs space-x-2">
              <Loader2 className="w-4 h-4 animate-spin text-accent" />
              <span>Checking…</span>
            </div>
          ))}
        </div>
      )}

      {driftData && (
        <div className={`grid grid-cols-1 md:grid-cols-2 gap-6 transition-opacity ${driftLoading ? 'opacity-60' : ''}`}>
          {/* PSI Card */}
          <div className="card p-6 rounded-xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="eyebrow" title="Population Stability Index (PSI)">Demand pattern change</span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-medium ${
                  driftData.psi_alert_level === 'STABLE'
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : driftData.psi_alert_level === 'MODERATE'
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                }`}
              >
                {driftData.psi_alert_level.charAt(0) + driftData.psi_alert_level.slice(1).toLowerCase()}
              </span>
            </div>

            <div className="flex items-baseline space-x-3">
              <CountUp value={driftData.psi_value} format={(n) => n.toFixed(2)} className="font-serif text-[40px] leading-none text-fg" />
              <span className="text-xs text-muted">
                last {driftData.tracking_signal_window_days || 28} days vs. before · under 0.10 is stable
              </span>
            </div>

            <Gauge
              value={driftData.psi_value}
              max={0.5}
              zones={[
                { upTo: 0.1, cls: 'bg-emerald-400/70', label: 'Stable' },
                { upTo: 0.25, cls: 'bg-amber-400/70', label: 'Some change' },
                { upTo: 0.5, cls: 'bg-rose-400/70', label: 'Big change' },
              ]}
            />

            <p className="text-xs text-fg-soft leading-relaxed bg-surface-2 p-3 rounded-xl border border-line">
              {driftData.summary}
            </p>
          </div>

          {/* Tracking Signal Card */}
          <div className="card p-6 rounded-xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="eyebrow" title="Maximum tracking signal">Forecast bias</span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-medium ${
                  !driftData.tracking_signal_alert
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                }`}
              >
                {!driftData.tracking_signal_alert ? 'Balanced' : 'Biased'}
              </span>
            </div>

            <div className="flex items-baseline space-x-3">
              <CountUp value={driftData.max_tracking_signal} format={(n) => n.toFixed(2)} className="font-serif text-[40px] leading-none text-fg" />
              <span className="text-xs text-muted">
                {driftData.tracking_signal_model ? `${driftData.tracking_signal_model} · ` : ''}alert beyond ±4
              </span>
            </div>

            <Gauge
              value={Math.abs(driftData.max_tracking_signal)}
              max={12}
              zones={[
                { upTo: 4, cls: 'bg-emerald-400/70', label: 'Balanced' },
                { upTo: 12, cls: 'bg-rose-400/70', label: 'Keeps missing one way' },
              ]}
            />

            <p className="text-xs text-fg-soft leading-relaxed bg-surface-2 p-3 rounded-xl border border-line">
              {!driftData.tracking_signal_alert
                ? 'The forecast is not consistently too high or too low.'
                : 'The forecast keeps missing in the same direction — it may need retraining.'}
            </p>
          </div>
        </div>
      )}

      {/* Ablation Stress-Testing Section */}
      <div className="card p-6 rounded-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line pb-3">
          <h3 className="text-sm font-semibold text-fg">Stress test: sudden demand spikes</h3>
          <span className="text-xs text-muted">How each reorder policy copes</span>
        </div>

        <BenchmarkStaleNotice benchmarks={benchmarks} hierarchy={hierarchy} />

        {benchLoading && (
          <div className="py-10 flex items-center justify-center text-muted text-xs space-x-2">
            <Loader2 className="w-4 h-4 animate-spin text-accent" />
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
          <div className="py-10 text-center text-xs text-muted space-y-1">
            <p>No stress-test results yet.</p>
            <p className="font-mono text-subtle">
              Run the benchmark suite (demandwise.experiments.benchmark) to generate artifacts/experiments/benchmark_results.json.
            </p>
          </div>
        )}

        {!benchLoading && !benchError && ablationData && ablationData.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="text-muted text-[11px] uppercase tracking-label border-b border-line">
                <tr>
                  <th className="p-3 font-medium">Policy</th>
                  <th className="p-3 font-medium">In stock</th>
                  <th className="p-3 font-medium">Lost sales</th>
                  <th className="p-3 font-medium">Days out of stock</th>
                  <th className="p-3 font-medium">Total cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ablationData.map((row) => {
                  const isUncertainty = row.Policy === 'uncertainty_aware';
                  return (
                    <tr
                      key={row.Policy}
                      className={`hover:bg-surface-2 ${isUncertainty ? 'bg-accent/5 font-semibold' : ''}`}
                    >
                      <td className="p-3 text-fg flex items-center space-x-2">
                        <span className={`w-2 h-2 rounded-full ${isUncertainty ? 'bg-accent' : 'bg-subtle'}`}></span>
                        <span>{policyLabel(row.Policy)}</span>

                      </td>
                      <td className="p-3 text-fg">{row['Fill Rate (%)']}%</td>
                      <td className={`p-3 ${row['Lost Sales'] > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>{row['Lost Sales']}</td>
                      <td className="p-3 text-fg-soft">{row['Stockout Days']}</td>
                      <td className="p-3 text-fg">{formatCost(row['Total Cost ($)'])}</td>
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
