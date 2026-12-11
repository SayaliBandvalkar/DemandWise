import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { BenchmarkResults, DatasetSummary, HierarchySummary, MonthlyTrendPoint } from '../types';
import { KpiCard } from '../components/KpiCard';
import { ErrorBanner, LoadingBlock, errorMessage, DATASET_CHANGED_EVENT } from '../components/Status';
import { BenchmarkStaleNotice } from '../components/BenchmarkStaleNotice';
import { WorkflowCard } from '../components/WorkflowCard';
import type { NavTab } from '../components/Sidebar';
import { Activity, IndianRupee, Package, AlertTriangle } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { chart, tooltipStyle } from '../theme';
import { formatINR } from '../format';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const daysInMonth = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};

const monthLabel = (p: MonthlyTrendPoint) => {
  const [y, m] = p.month.split('-').map(Number);
  const partial = p.days < daysInMonth(p.month);
  return `${MONTH_NAMES[m - 1]} ${String(y).slice(2)}${partial ? '*' : ''}`;
};

const fmtInt = (n: number) => Math.round(n).toLocaleString();
const fmtMoney = (n: number) => formatINR(Math.round(n));

export const ExecutiveOverview: React.FC<{ onNavigate: (tab: NavTab) => void }> = ({ onNavigate }) => {
  const [summary, setSummary] = useState<DatasetSummary | null>(null);
  const [trend, setTrend] = useState<MonthlyTrendPoint[] | null>(null);
  const [hierarchy, setHierarchy] = useState<HierarchySummary | null>(null);
  const [benchmarks, setBenchmarks] = useState<BenchmarkResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);

  const load = useCallback(() => {
    setLoading(true);
    setErrors([]);
    const errs: string[] = [];
    const track = <T,>(p: Promise<T>, set: (v: T) => void, label: string) =>
      p.then(set).catch((e) => {
        errs.push(`${label}: ${errorMessage(e)}`);
      });
    Promise.all([
      track(api.getDatasetSummary(), setSummary, 'Dataset summary'),
      track(api.getDatasetTrend(), setTrend, 'Demand trend'),
      track(api.getHierarchySummary(), setHierarchy, 'Hierarchy'),
      track(api.getBenchmarks(), setBenchmarks, 'Benchmark results'),
    ]).finally(() => {
      setErrors(errs);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(DATASET_CHANGED_EVENT, load);
    return () => window.removeEventListener(DATASET_CHANGED_EVENT, load);
  }, [load]);

  if (loading && !summary) {
    return <LoadingBlock message="Connecting to DemandWise FastAPI Engine…" className="min-h-[400px]" />;
  }

  // --- Derived, data-backed figures -------------------------------------------------
  const recon = benchmarks?.reconciliation_benchmark ?? [];
  const unreconciled = recon.find((r) => r.Method === 'unreconciled');
  const bestCoherent = recon
    .filter((r) => r.Is_Coherent)
    .reduce<(typeof recon)[number] | null>((best, r) => (!best || r.Total_Series_MAE < best.Total_Series_MAE ? r : best), null);

  const inv = benchmarks?.inventory_benchmark ?? [];
  const invAware = inv.find((r) => r.Policy === 'uncertainty_aware');
  const invBase = inv.find((r) => r.Policy === 'baseline');

  const conformal95 = benchmarks?.calibration_summary?.find((r) => r.Method === 'conformal' && r.Nominal_Level === 0.95);
  const bootstrap95 = benchmarks?.calibration_summary?.find((r) => r.Method === 'bootstrap' && r.Nominal_Level === 0.95);

  const stress = benchmarks?.ablation_stress_test ?? [];
  const stressAware = stress.find((r) => r.Policy === 'uncertainty_aware');
  const stressBase = stress.find((r) => r.Policy === 'baseline');

  const chartData = (trend ?? []).map((p) => ({ ...p, label: monthLabel(p) }));
  const hasPartial = (trend ?? []).some((p) => p.days < daysInMonth(p.month));

  const pctChange = (a: number, b: number) => (b ? ((a - b) / b) * 100 : 0);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 lg:space-y-8 max-w-7xl mx-auto">
      {errors.length > 0 && <ErrorBanner message={`Some data could not be loaded — ${errors.join(' · ')}`} onRetry={load} />}
      <WorkflowCard onNavigate={onNavigate} />
      <BenchmarkStaleNotice benchmarks={benchmarks} hierarchy={hierarchy} />

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <KpiCard
          label="Units sold"
          value={summary ? fmtInt(summary.total_units) : '—'}
          delta={
            summary
              ? `${summary.date_min} → ${summary.date_max}`
              : undefined
          }
          deltaType="neutral"
          icon={<Package className="w-4 h-4" />}
        />
        <KpiCard
          label="Revenue"
          value={summary ? fmtMoney(summary.total_revenue) : '—'}
          delta={summary ? `${summary.gross_margin_pct.toFixed(1)}% gross margin` : undefined}
          deltaType={summary && summary.gross_margin_pct >= 0 ? 'positive' : 'negative'}
          icon={<IndianRupee className="w-4 h-4" />}
        />
        <KpiCard
          label="Forecast mismatch"
          value={unreconciled ? `${unreconciled.Max_Coherence_Error.toFixed(2)} units` : '—'}
          delta={
            unreconciled && bestCoherent
              ? `Fixed to 0 by reconciliation`
              : 'Run the benchmarks to compute'
          }
          deltaType="neutral"
          icon={<AlertTriangle className="w-4 h-4" />}
        />
        <KpiCard
          label="Fill rate"
          value={invAware ? `${invAware['Fill Rate (%)'].toFixed(1)}%` : '—'}
          delta={
            invAware && invBase
              ? `Baseline ${invBase['Fill Rate (%)'].toFixed(1)}%`
              : 'Run the benchmarks to compute'
          }
          deltaType={invAware && invBase ? (invAware['Fill Rate (%)'] >= invBase['Fill Rate (%)'] ? 'positive' : 'negative') : 'neutral'}
          icon={<Activity className="w-4 h-4" />}
        />
      </div>

      {/* Main Trend Chart */}
      <div className="card p-6 rounded-xl">
        <div className="flex flex-wrap items-start sm:items-center justify-between gap-x-4 gap-y-2 mb-6">
          <div>
            <h2 className="text-lg font-medium text-fg tracking-tight">Monthly demand</h2>
            <p className="text-xs text-muted mt-1">
              Units sold across all stores
              {hasPartial && ' · * month not yet complete'}
            </p>
          </div>
        </div>

        <div className="h-72 w-full">
          {chartData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-muted">No sales data yet.</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} opacity={0.5} />
                <XAxis dataKey="label" stroke={chart.axis} fontSize={11} />
                <YAxis
                  stroke={chart.axis}
                  fontSize={11}
                  tickFormatter={(val) => (val >= 1000 ? `${(val / 1000).toFixed(0)}k` : `${val}`)}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value, _name, item) => [
                    `${fmtInt(Number(value))} units · ${fmtMoney(Number(item?.payload?.revenue ?? 0))} revenue`,
                    `${item?.payload?.days ?? '?'} days of data`,
                  ]}
                />
                <Area type="monotone" dataKey="units" stroke={chart.primary} strokeWidth={2.5} fillOpacity={0.14} fill={chart.primary} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Key results, in plain words */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="card p-5 rounded-xl">
          <div className="eyebrow">Forecast ranges</div>
          <p className="text-sm text-fg-soft mt-2 leading-relaxed">
            {conformal95 && bootstrap95 ? (
              <>
                The 95% ranges captured <span className="text-fg font-semibold">{(conformal95.Empirical_Coverage * 100).toFixed(1)}%</span>{' '}
                of actual sales, against {(bootstrap95.Empirical_Coverage * 100).toFixed(1)}% with the simple method.
              </>
            ) : (
              'Run the benchmarks to see how reliable the forecast ranges are.'
            )}
          </p>
        </div>
        <div className="card p-5 rounded-xl">
          <div className="eyebrow">Stock policy under stress</div>
          <p className="text-sm text-fg-soft mt-2 leading-relaxed">
            {stressAware && stressBase ? (
              <>
                The smart reorder policy kept a <span className="text-fg font-semibold">{stressAware['Fill Rate (%)'].toFixed(1)}%</span>{' '}
                fill rate during demand spikes (baseline {stressBase['Fill Rate (%)'].toFixed(1)}%), costing{' '}
                {pctChange(stressAware['Total Cost ($)'], stressBase['Total Cost ($)']) >= 0 ? '+' : ''}
                {pctChange(stressAware['Total Cost ($)'], stressBase['Total Cost ($)']).toFixed(1)}% vs baseline.
              </>
            ) : (
              'Run the benchmarks to see how the reorder policies cope with demand spikes.'
            )}
          </p>
        </div>
      </div>
    </div>
  );
};
