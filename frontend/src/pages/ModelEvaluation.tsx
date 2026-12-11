import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import { BenchmarkResults, DatasetSummary, HierarchySummary } from '../types';
import { EmptyState, ErrorBanner, LoadingBlock, errorMessage } from '../components/Status';
import { BenchmarkStaleNotice } from '../components/BenchmarkStaleNotice';
import { Award, BarChart3, BookOpen, CheckCircle, Cpu, XCircle } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  ReferenceLine,
} from 'recharts';
import { chart, tooltipStyle } from '../theme';

export const ModelEvaluation: React.FC = () => {
  const [benchmarks, setBenchmarks] = useState<BenchmarkResults | null>(null);
  const [hierarchy, setHierarchy] = useState<HierarchySummary | null>(null);
  const [summary, setSummary] = useState<DatasetSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setBenchmarks(await api.getBenchmarks());
    } catch (e) {
      setError(errorMessage(e, 'Failed to load benchmarks'));
    } finally {
      setLoading(false);
    }
    // Context for staleness / sparsity notes; non-critical.
    api.getHierarchySummary().then(setHierarchy).catch(() => undefined);
    api.getDatasetSummary().then(setSummary).catch(() => undefined);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Rank by Total MASE (lower is better)
  const modelsData = [...(benchmarks?.models_benchmark ?? [])].sort((a, b) => a.Total_MASE - b.Total_MASE);
  const ds = benchmarks?.dataset;

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="card p-6 rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-start space-x-4">
          <div>
            <h2 className="text-xl font-medium text-white flex items-center space-x-2">
              <Award className="w-5 h-5 text-gold" />
              <span>Master Model Evaluation & Accuracy Leaderboard</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Empirical benchmarking of baseline, intermittent, statistical, and gradient-boosted time series architectures
              {ds ? ` across all ${ds.total_series} hierarchy series (${ds.bottom_series} bottom-level).` : '.'}
              {benchmarks?.timestamp && (
                <span className="text-slate-500"> Generated {benchmarks.timestamp.slice(0, 16).replace('T', ' ')}.</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-gold px-3 py-1.5 rounded-full border border-gold/30 whitespace-nowrap shrink-0">
          <Cpu className="w-4 h-4" />
          <span>
            {ds ? `Horizon: ${ds.horizon} days · holdout after ${ds.train_days} training days` : 'Holdout evaluation'}
          </span>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadData} />}
      <BenchmarkStaleNotice benchmarks={benchmarks} hierarchy={hierarchy} />
      {loading && !benchmarks && <LoadingBlock message="Loading benchmark results…" />}
      {!loading && !error && modelsData.length === 0 && (
        <div className="card rounded-xl">
          <EmptyState
            title="No model benchmark results available yet."
            hint="python -m demandwise.experiments.benchmark → artifacts/experiments/benchmark_results.json"
          />
        </div>
      )}

      {modelsData.length > 0 && (
      <>
      {/* Leaderboard Table */}
      <div className="card p-6 rounded-xl space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="text-sm font-semibold text-white flex items-center space-x-2">
            <BarChart3 className="w-4 h-4 text-gold" />
            <span>Cross-Model Accuracy Comparison</span>
          </h3>
          <span className="text-xs text-slate-400">Ranked by Total-series MASE · scaled against the in-sample naive random walk</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="text-slate-400 text-[11px] uppercase tracking-label border-b border-white/10">
              <tr>
                <th className="p-3 font-medium">Rank & Model</th>
                <th className="p-3 font-medium">Total MASE</th>
                <th className="p-3 font-medium">Total WAPE (%)</th>
                <th className="p-3 font-medium">Total MAE</th>
                <th className="p-3 font-medium">Total RMSE</th>
                <th className="p-3 font-medium">Avg Bottom MAE</th>
                <th className="p-3 font-medium">Runtime (s)</th>
                <th className="p-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {modelsData.map((row, idx) => {
                const isBest = idx === 0;
                return (
                  <tr key={row.Model} className={`hover:bg-ink-700/40 ${isBest ? 'bg-gold/5' : ''}`}>
                    <td className="p-3 font-semibold text-white flex items-center space-x-2">
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                        idx === 0 ? 'bg-amber-400/20 text-amber-300' : 'bg-slate-800 text-slate-400'
                      }`}>
                        {idx + 1}
                      </span>
                      <span>{row.Model}</span>
                      {isBest && (
                        <span className="text-[10px] border border-gold/40 text-gold px-1.5 py-0.5 rounded whitespace-nowrap tracking-label">
                          BEST
                        </span>
                      )}
                    </td>
                    <td className={`p-3 font-bold ${row.Total_MASE < 1.0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {row.Total_MASE.toFixed(3)}
                    </td>
                    <td className="p-3 text-slate-200">{row.Total_WAPE_Pct.toFixed(2)}%</td>
                    <td className="p-3 text-slate-300">{row.Total_MAE.toFixed(2)}</td>
                    <td className="p-3 text-slate-300">{row.Total_RMSE.toFixed(2)}</td>
                    <td className="p-3 text-gold">{row.Avg_Bottom_MAE.toFixed(2)}</td>
                    <td className="p-3 text-slate-400">{row.Runtime_Sec.toFixed(3)}s</td>
                    <td className="p-3">
                      {row.Total_MASE < 1.0 ? (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap text-emerald-300 text-[11px] border border-emerald-500/30 px-2 py-0.5 rounded-full">
                          <CheckCircle className="w-3 h-3" />
                          <span>Beats Naive</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap text-rose-300 text-[11px] border border-rose-500/30 px-2 py-0.5 rounded-full">
                          <XCircle className="w-3 h-3" />
                          <span>Worse than Naive</span>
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

      {/* Visual Bar Charts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="card p-6 rounded-xl space-y-4">
          <h3 className="text-sm font-semibold text-white flex items-center justify-between">
            <span>Mean Absolute Scaled Error (MASE)</span>
            <span className="text-xs font-mono text-gold">MASE &lt; 1.0 beats Naive</span>
          </h3>
          <p className="text-xs text-slate-400">
            Scale-independent metric dividing forecast error by in-sample one-step naive error. Lower is better.
          </p>
          <div className="h-64 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modelsData}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                <XAxis dataKey="Model" stroke={chart.axis} tick={{ fontSize: 10 }} />
                <YAxis stroke={chart.axis} tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={tooltipStyle}
                />
                <ReferenceLine y={1.0} stroke={chart.negative} strokeDasharray="4 4" label={{ value: 'Naive Benchmark (1.0)', fill: chart.negative, fontSize: 10 }} />
                <Bar dataKey="Total_MASE" fill={chart.primary} radius={[6, 6, 0, 0]} name="Total MASE" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-6 rounded-xl space-y-4">
          <h3 className="text-sm font-semibold text-white flex items-center justify-between">
            <span>Weighted Absolute Percentage Error (WAPE %)</span>
            <span className="text-xs font-mono text-gold">Lower is better</span>
          </h3>
          <p className="text-xs text-slate-400">
            Total absolute deviation divided by total demand volume, avoiding division by zero on intermittent SKUs.
          </p>
          <div className="h-64 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modelsData}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                <XAxis dataKey="Model" stroke={chart.axis} tick={{ fontSize: 10 }} />
                <YAxis stroke={chart.axis} tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={tooltipStyle}
                />
                <Bar dataKey="Total_WAPE_Pct" fill={chart.secondary} radius={[6, 6, 0, 0]} name="Total WAPE %" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      </>
      )}

      {/* Metric Theory Card */}
      <div className="card p-6 rounded-xl space-y-3 border-l-4 border-l-gold">
        <h4 className="text-xs font-bold uppercase tracking-wider text-gold flex items-center space-x-2">
          <BookOpen className="w-4 h-4" />
          <span>Scientific Metric Justification (Hyndman & Koehler, 2006)</span>
        </h4>
        <div className="text-xs text-slate-300 space-y-2 leading-relaxed">
          <p>
            Standard percentage metrics such as MAPE are mathematically undefined or produce explosive infinities when series exhibit
            intermittent zero demand
            {summary
              ? ` (zero-demand days make up ${summary.zero_demand_percentage}% of records in the active dataset).`
              : ', which is common in bottom-level SKU series.'}
          </p>
          <p className="font-mono bg-ink-800 p-3 rounded-xl border border-white/10 text-gold">
            MASE = ( (1/h) * Σ |y_t - ŷ_t| ) / ( (1/(T-1)) * Σ |y_t - y_t-1| )
          </p>
          <p>
            DemandWise utilizes <strong>MASE</strong> and <strong>RMSSE</strong> as primary performance criteria because they normalize absolute forecast errors by the in-sample mean absolute step of a naive random walk. A score below 1.0 proves superior predictive power over the baseline.
          </p>
        </div>
      </div>
    </div>
  );
};
