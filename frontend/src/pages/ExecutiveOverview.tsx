import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { BenchmarkResults, DatasetSummary, HierarchySummary, MonthlyTrendPoint } from '../types';
import { KpiCard } from '../components/KpiCard';
import { ErrorBanner, LoadingBlock, errorMessage, DATASET_CHANGED_EVENT } from '../components/Status';
import { BenchmarkStaleNotice } from '../components/BenchmarkStaleNotice';
import { Activity, DollarSign, Package, AlertTriangle } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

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
const fmtMoney = (n: number) => `$${Math.round(n).toLocaleString()}`;

export const ExecutiveOverview: React.FC = () => {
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
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {errors.length > 0 && <ErrorBanner message={`Some data could not be loaded — ${errors.join(' · ')}`} onRetry={load} />}
      <BenchmarkStaleNotice benchmarks={benchmarks} hierarchy={hierarchy} />

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <KpiCard
          label="Total Demand Volume"
          value={summary ? `${fmtInt(summary.total_units)} units` : '—'}
          delta={
            summary
              ? `${summary.date_min} → ${summary.date_max} · ${hierarchy ? `${hierarchy.k_bottom_series} SKU×store series` : ''}`
              : undefined
          }
          deltaType="neutral"
          icon={<Package className="w-4 h-4" />}
        />
        <KpiCard
          label="Total Retail Revenue"
          value={summary ? fmtMoney(summary.total_revenue) : '—'}
          delta={summary ? `Gross Margin: ${summary.gross_margin_pct.toFixed(1)}%` : undefined}
          deltaType={summary && summary.gross_margin_pct >= 0 ? 'positive' : 'negative'}
          icon={<DollarSign className="w-4 h-4" />}
        />
        <KpiCard
          label="Unreconciled Incoherence"
          value={unreconciled ? `${unreconciled.Max_Coherence_Error.toFixed(2)} units` : '—'}
          delta={
            unreconciled && bestCoherent
              ? `Max gap · reduced to 0 via ${bestCoherent.Method.replace(/_/g, ' ')}`
              : 'Run benchmark suite to compute'
          }
          deltaType="neutral"
          icon={<AlertTriangle className="w-4 h-4" />}
        />
        <KpiCard
          label="Simulated Fill Rate"
          value={invAware ? `${invAware['Fill Rate (%)'].toFixed(2)}%` : '—'}
          delta={
            invAware && invBase
              ? `Uncertainty-aware policy · baseline ${invBase['Fill Rate (%)'].toFixed(2)}%`
              : 'Run benchmark suite to compute'
          }
          deltaType={invAware && invBase ? (invAware['Fill Rate (%)'] >= invBase['Fill Rate (%)'] ? 'positive' : 'negative') : 'neutral'}
          icon={<Activity className="w-4 h-4" />}
        />
      </div>

      {/* Main Trend Chart */}
      <div className="glass-panel p-6 rounded-2xl">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">Enterprise Hierarchical Demand Dynamics</h2>
            <p className="text-xs text-slate-400 mt-1">
              Monthly consolidated retail volume across all stores
              {hasPartial && ' · * partial month (incomplete data)'}
            </p>
          </div>
          <div className="flex items-center space-x-2 text-xs">
            <span className="flex items-center space-x-1.5 text-cyan font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan inline-block" />
              <span>Units sold</span>
            </span>
          </div>
        </div>

        <div className="h-72 w-full">
          {chartData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">No demand data available.</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="cyanArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00E5FF" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#00E5FF" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#17375E" opacity={0.5} />
                <XAxis dataKey="label" stroke="#64748B" fontSize={11} />
                <YAxis
                  stroke="#64748B"
                  fontSize={11}
                  tickFormatter={(val) => (val >= 1000 ? `${(val / 1000).toFixed(0)}k` : `${val}`)}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F2744',
                    borderColor: 'rgba(0, 229, 255, 0.4)',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                  formatter={(value, _name, item) => [
                    `${fmtInt(Number(value))} units · ${fmtMoney(Number(item?.payload?.revenue ?? 0))} revenue`,
                    `${item?.payload?.days ?? '?'} days of data`,
                  ]}
                />
                <Area type="monotone" dataKey="units" stroke="#00E5FF" strokeWidth={2.5} fillOpacity={1} fill="url(#cyanArea)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* System Highlights Banner (all figures computed from live data / benchmark artifacts) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="glass-panel p-5 rounded-xl border-l-4 border-l-cyan">
          <div className="text-xs font-bold text-white uppercase tracking-wider">Hierarchical Summing</div>
          <p className="text-xs text-slate-300 mt-2 leading-relaxed">
            {hierarchy ? (
              <>
                Structural summing matrix S &isin; &#123;0, 1&#125;
                <sup>
                  {hierarchy.m_total_series} &times; {hierarchy.k_bottom_series}
                </sup>{' '}
                guarantees exact linear reconciliation from {hierarchy.k_bottom_series} SKU-stores up to the enterprise total.
              </>
            ) : (
              'Hierarchy unavailable.'
            )}
          </p>
        </div>
        <div className="glass-panel p-5 rounded-xl border-l-4 border-l-emerald-400">
          <div className="text-xs font-bold text-white uppercase tracking-wider">Conformal Calibration</div>
          <p className="text-xs text-slate-300 mt-2 leading-relaxed">
            {conformal95 && bootstrap95 ? (
              <>
                At a 95% nominal level, Split Conformal Prediction achieved {(conformal95.Empirical_Coverage * 100).toFixed(1)}%
                empirical coverage versus {(bootstrap95.Empirical_Coverage * 100).toFixed(1)}% for the in-sample residual bootstrap.
              </>
            ) : (
              'Run the benchmark suite to compute interval coverage.'
            )}
          </p>
        </div>
        <div className="glass-panel p-5 rounded-xl border-l-4 border-l-violet-400">
          <div className="text-xs font-bold text-white uppercase tracking-wider">Uncertainty-Aware Inventory</div>
          <p className="text-xs text-slate-300 mt-2 leading-relaxed">
            {stressAware && stressBase ? (
              <>
                Under the zero-inflation &amp; demand-spike stress test, the uncertainty-aware policy reached a{' '}
                {stressAware['Fill Rate (%)'].toFixed(1)}% fill rate (baseline {stressBase['Fill Rate (%)'].toFixed(1)}%) at a total cost
                of ${stressAware['Total Cost ($)'].toFixed(2)} ({pctChange(stressAware['Total Cost ($)'], stressBase['Total Cost ($)']) >= 0 ? '+' : ''}
                {pctChange(stressAware['Total Cost ($)'], stressBase['Total Cost ($)']).toFixed(1)}% vs baseline).
              </>
            ) : (
              'Run the benchmark suite to compute policy stress-test results.'
            )}
          </p>
        </div>
      </div>
    </div>
  );
};
