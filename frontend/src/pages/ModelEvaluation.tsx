import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import { BenchmarkResults, HierarchySummary } from '../types';
import { EmptyState, ErrorBanner, LoadingBlock, errorMessage } from '../components/Status';
import { BenchmarkStaleNotice } from '../components/BenchmarkStaleNotice';
import { CheckCircle, Trophy, XCircle } from 'lucide-react';
import { ChartTooltip } from '../components/ChartTooltip';
import { CountUp } from '../components/CountUp';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Cell,
} from 'recharts';
import { chart } from '../theme';

export const ModelEvaluation: React.FC = () => {
  const [benchmarks, setBenchmarks] = useState<BenchmarkResults | null>(null);
  const [hierarchy, setHierarchy] = useState<HierarchySummary | null>(null);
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
    // Context for the staleness notice; non-critical.
    api.getHierarchySummary().then(setHierarchy).catch(() => undefined);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Rank by Total MASE (lower is better)
  const modelsData = [...(benchmarks?.models_benchmark ?? [])].sort((a, b) => a.Total_MASE - b.Total_MASE);
  const ds = benchmarks?.dataset;

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 lg:space-y-8 max-w-7xl mx-auto">
      {error && <ErrorBanner message={error} onRetry={loadData} />}
      <BenchmarkStaleNotice benchmarks={benchmarks} hierarchy={hierarchy} />
      {loading && !benchmarks && <LoadingBlock message="Loading benchmark results…" />}
      {!loading && !error && modelsData.length === 0 && (
        <div className="card rounded-xl">
          <EmptyState
            title="No model results yet."
            hint="python -m demandwise.experiments.benchmark → artifacts/experiments/benchmark_results.json"
          />
        </div>
      )}

      {modelsData.length > 0 && (
      <>
      {/* Winner */}
      <div className="card p-5 sm:p-6 rounded-xl flex flex-wrap items-center gap-4">
        <span className="w-12 h-12 rounded-2xl btn-gloss flex items-center justify-center shrink-0">
          <Trophy className="w-6 h-6" />
        </span>
        <div className="flex-1 min-w-[200px]">
          <div className="eyebrow">Best model</div>
          <div className="font-serif text-2xl text-fg mt-0.5">{modelsData[0].Model}</div>
        </div>
        <div className="text-right">
          <div className="font-serif text-3xl text-emerald-400">
            <CountUp value={Math.max(0, (1 - modelsData[0].Total_MASE) * 100)} format={(n) => `${n.toFixed(0)}%`} />
          </div>
          <div className="text-xs text-muted">smaller errors than a simple forecast</div>
        </div>
      </div>

      {/* Leaderboard Table */}
      <div className="card p-5 sm:p-6 rounded-xl space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="text-sm font-semibold text-fg">Model ranking</h3>
          <span className="text-xs text-muted">
            {ds ? `Tested on the last ${ds.horizon} days of ${ds.total_series} series` : 'Tested on held-out days'}
            {benchmarks?.timestamp && ` · updated ${benchmarks.timestamp.slice(0, 10)}`}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="text-muted text-[11px] uppercase tracking-label border-b border-line">
              <tr>
                <th className="p-3 font-medium">Model</th>
                <th className="p-3 font-medium" title="MASE: forecast error relative to a naive forecast">Score</th>
                <th className="p-3 font-medium" title="WAPE">Error %</th>
                <th className="p-3 font-medium" title="MAE, in units">Avg error</th>
                <th className="p-3 font-medium">Time</th>
                <th className="p-3 font-medium">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {modelsData.map((row, idx) => {
                const isBest = idx === 0;
                return (
                  <tr key={row.Model} className={`transition-colors hover:bg-surface-2 ${isBest ? 'bg-accent/5' : ''}`}>
                    <td className="p-3 font-semibold text-fg flex items-center space-x-2">
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                        idx === 0 ? 'bg-amber-400/20 text-amber-300' : 'bg-surface-3 text-muted'
                      }`}>
                        {idx + 1}
                      </span>
                      <span>{row.Model}</span>
                      {isBest && (
                        <span className="text-[10px] border border-accent/40 text-accent px-1.5 py-0.5 rounded-full whitespace-nowrap">
                          Best
                        </span>
                      )}
                    </td>
                    <td className={`p-3 font-bold ${row.Total_MASE < 1.0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {row.Total_MASE.toFixed(3)}
                    </td>
                    <td className="p-3 text-fg">{row.Total_WAPE_Pct.toFixed(1)}%</td>
                    <td className="p-3 text-fg-soft">{row.Total_MAE.toFixed(2)}</td>
                    <td className="p-3 text-muted">{row.Runtime_Sec < 1 ? '<1s' : `${row.Runtime_Sec.toFixed(1)}s`}</td>
                    <td className="p-3">
                      {row.Total_MASE < 1.0 ? (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap text-emerald-300 text-[11px] border border-emerald-500/30 px-2 py-0.5 rounded-full">
                          <CheckCircle className="w-3 h-3" />
                          <span>Beats simple</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap text-rose-300 text-[11px] border border-rose-500/30 px-2 py-0.5 rounded-full">
                          <XCircle className="w-3 h-3" />
                          <span>Worse than simple</span>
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

      {/* Chart */}
      <div className="card p-5 sm:p-6 rounded-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-fg">Score vs. simple forecast <span className="font-normal text-muted">· lower is better, below 1 wins</span></h3>
          <div className="flex items-center gap-3 text-[11px] text-fg-soft">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: chart.primary }} />Best</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: chart.secondary }} />Beats simple</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: chart.muted }} />Worse</span>
          </div>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={modelsData}>
              <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} vertical={false} />
              <XAxis dataKey="Model" stroke={chart.axis} tick={{ fontSize: 10 }} />
              <YAxis stroke={chart.axis} tick={{ fontSize: 10 }} />
              <Tooltip
                cursor={{ fill: chart.grid, opacity: 0.45 }}
                content={(p) => <ChartTooltip {...p} format={(v) => v.toFixed(3)} />}
              />
              <ReferenceLine
                y={1.0}
                stroke={chart.negative}
                strokeDasharray="4 4"
                label={{ value: 'Simple forecast', position: 'insideTopRight', fontSize: 11, fill: chart.negative }}
              />
              <Bar dataKey="Total_MASE" radius={[6, 6, 0, 0]} name="Score" maxBarSize={64} animationDuration={800}>
                {modelsData.map((row, i) => (
                  <Cell
                    key={row.Model}
                    fill={i === 0 ? chart.primary : row.Total_MASE < 1 ? chart.secondary : chart.muted}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      </>
      )}

    </div>
  );
};
