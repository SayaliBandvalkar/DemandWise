import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { BenchmarkResults, DatasetSummary, HierarchySummary, MonthlyTrendPoint } from '../types';
import { KpiCard } from '../components/KpiCard';
import { ErrorBanner, LoadingBlock, errorMessage, DATASET_CHANGED_EVENT } from '../components/Status';
import { BenchmarkStaleNotice } from '../components/BenchmarkStaleNotice';
import { WorkflowCard } from '../components/WorkflowCard';
import type { NavTab } from '../components/Sidebar';
import { Activity, IndianRupee, Package, AlertTriangle, TrendingUp, TrendingDown, Store, Boxes, Database, CalendarRange, ShieldCheck, Zap } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { chart, tooltipStyle } from '../theme';
import { formatINR } from '../format';
import { useAuth } from '../auth/AuthContext';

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

const fmtInt = (n: number) => Math.round(n).toLocaleString('en-IN');
/** '2023-01-01' → 'Jan 2023'. */
const monthYear = (iso: string) => {
  const [y, m] = iso.split('-').map(Number);
  return m ? `${MONTH_NAMES[m - 1]} ${y}` : iso;
};
const fmtMoney = (n: number) => formatINR(Math.round(n));
/** Short rupee figure for chart axes: ₹4.5L, ₹1.2Cr. */
const fmtMoneyShort = (n: number) =>
  n >= 1e7 ? `₹${(n / 1e7).toFixed(1)}Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)}L` : n >= 1e3 ? `₹${(n / 1e3).toFixed(0)}k` : `₹${n}`;

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/** A small fact in the welcome banner. */
const Fact: React.FC<{ icon: React.ReactNode; children: React.ReactNode }> = ({ icon, children }) => (
  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-nav-fg/[0.08] border border-nav-fg/10 text-xs text-nav-fg">
    <span className="text-nav-accent">{icon}</span>
    {children}
  </span>
);

/** One figure above the chart. */
const ChartStat: React.FC<{ label: string; value: string; note?: React.ReactNode }> = ({ label, value, note }) => (
  <div className="px-4 py-3 rounded-xl bg-surface-2 border border-line">
    <div className="eyebrow">{label}</div>
    <div className="font-serif text-lg text-fg mt-1 tabular-nums leading-tight">{value}</div>
    {note && <div className="text-[11px] text-muted mt-0.5">{note}</div>}
  </div>
);

/** A labelled horizontal bar out of 100, for comparing two results. */
const CompareBar: React.FC<{ label: string; value: number; strong?: boolean; target?: number }> = ({ label, value, strong, target }) => (
  <div>
    <div className="flex justify-between text-xs mb-1">
      <span className={strong ? 'text-fg font-medium' : 'text-muted'}>{label}</span>
      <span className={`tabular-nums ${strong ? 'text-fg font-semibold' : 'text-muted'}`}>{value.toFixed(1)}%</span>
    </div>
    <div className="relative h-2.5 rounded-full bg-surface-2 overflow-hidden">
      <div className={`h-full rounded-full grow-x ${strong ? 'bg-accent' : 'bg-line-strong'}`} style={{ width: `${Math.min(100, value)}%` }} />
      {target !== undefined && <span className="absolute top-0 bottom-0 w-0.5 bg-fg/60" style={{ left: `${target}%` }} aria-hidden />}
    </div>
  </div>
);

export const ExecutiveOverview: React.FC<{ onNavigate: (tab: NavTab) => void }> = ({ onNavigate }) => {
  const [summary, setSummary] = useState<DatasetSummary | null>(null);
  const [trend, setTrend] = useState<MonthlyTrendPoint[] | null>(null);
  const [hierarchy, setHierarchy] = useState<HierarchySummary | null>(null);
  const [benchmarks, setBenchmarks] = useState<BenchmarkResults | null>(null);
  const [metric, setMetric] = useState<'units' | 'revenue'>('units');
  const { user } = useAuth();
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

  // Figures from complete months only, so a half-finished month never looks like a drop.
  const complete = (trend ?? []).filter((p) => p.days >= daysInMonth(p.month));
  const last = complete[complete.length - 1];
  const prev = complete[complete.length - 2];
  const lastChange = last && prev ? pctChange(last[metric], prev[metric]) : null;
  const unitsChange = last && prev ? pctChange(last.units, prev.units) : null;
  const peak = chartData.reduce<(typeof chartData)[number] | null>((b, p) => (!b || p[metric] > b[metric] ? p : b), null);
  const avg = complete.length ? complete.reduce((a, p) => a + p[metric], 0) / complete.length : null;
  const fmtMetric = (n: number) => (metric === 'units' ? `${fmtInt(n)} units` : fmtMoney(n));
  const lastTwelve = (key: 'units' | 'revenue') => complete.slice(-12).map((p) => p[key]);
  const lastMonthName = last ? monthLabel(last).replace('*', '') : '';

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 lg:space-y-8 max-w-7xl mx-auto">
      {errors.length > 0 && <ErrorBanner message={`Some data could not be loaded — ${errors.join(' · ')}`} onRetry={load} />}
      <section className="relative overflow-hidden rounded-3xl bg-nav text-nav-fg p-6 sm:p-8 shadow-[0_24px_48px_-28px_rgba(40,56,45,0.7)]">
        <span className="absolute -top-24 -right-16 w-72 h-72 rounded-full bg-nav-accent/10" aria-hidden />
        <span className="absolute -bottom-28 right-40 w-56 h-56 rounded-full bg-nav-muted/10" aria-hidden />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0">
            <div className="text-xs uppercase tracking-label text-nav-muted">
              {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </div>
            <h2 className="font-serif text-3xl sm:text-4xl text-nav-fg mt-2">
              {greeting()}, <span className="text-nav-accent">{user?.name?.split(' ')[0] ?? 'there'}</span>
            </h2>
            {summary && (
              <div className="flex flex-wrap gap-2 mt-4">
                <Fact icon={<Store className="w-3.5 h-3.5" />}>{summary.num_stores} stores</Fact>
                <Fact icon={<Boxes className="w-3.5 h-3.5" />}>{summary.num_skus} products</Fact>
                <Fact icon={<Database className="w-3.5 h-3.5" />}>{fmtInt(summary.total_records)} sales records</Fact>
                <Fact icon={<CalendarRange className="w-3.5 h-3.5" />}>
                  {monthYear(summary.date_min)} – {monthYear(summary.date_max)}
                </Fact>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {last && unitsChange !== null && (
              <div className="px-4 py-3 rounded-2xl bg-nav-fg/[0.07] border border-nav-fg/10">
                <div className="text-[11px] uppercase tracking-label text-nav-muted">{lastMonthName} units</div>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="font-serif text-2xl tabular-nums">{fmtInt(last.units)}</span>
                  <span
                    className={`inline-flex items-center gap-0.5 text-xs font-medium ${unitsChange >= 0 ? 'text-nav-muted' : 'text-nav-accent'}`}
                  >
                    {unitsChange >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                    {unitsChange >= 0 ? '+' : ''}
                    {unitsChange.toFixed(1)}%
                  </span>
                </div>
                <div className="text-[11px] text-nav-muted mt-0.5">vs the month before</div>
              </div>
            )}
            <button
              onClick={() => onNavigate('forecast')}
              className="px-5 py-2.5 rounded-xl btn-gloss text-sm font-medium flex items-center gap-2"
            >
              <TrendingUp className="w-4 h-4" /> New forecast
            </button>
          </div>
        </div>
      </section>

      <WorkflowCard onNavigate={onNavigate} />
      <BenchmarkStaleNotice benchmarks={benchmarks} hierarchy={hierarchy} />

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <KpiCard
          label="Units sold"
          value={summary ? fmtInt(summary.total_units) : '—'}
          numeric={summary?.total_units}
          format={fmtInt}
          onClick={() => onNavigate('data')}
          actionLabel="See data"
          delta={summary ? `${monthYear(summary.date_min)} – ${monthYear(summary.date_max)}` : undefined}
          deltaType="neutral"
          tone="accent"
          spark={lastTwelve('units')}
          icon={<Package className="w-4 h-4" />}
        />
        <KpiCard
          label="Revenue"
          value={summary ? fmtMoney(summary.total_revenue) : '—'}
          numeric={summary?.total_revenue}
          format={fmtMoney}
          onClick={() => setMetric('revenue')}
          actionLabel="Show on chart"
          delta={summary ? `${summary.gross_margin_pct.toFixed(1)}% gross margin` : undefined}
          deltaType={summary && summary.gross_margin_pct >= 0 ? 'positive' : 'negative'}
          tone="sage"
          spark={lastTwelve('revenue')}
          icon={<IndianRupee className="w-4 h-4" />}
        />
        <KpiCard
          label="Forecast mismatch"
          value={unreconciled ? `${unreconciled.Max_Coherence_Error.toFixed(2)} units` : '—'}
          numeric={unreconciled?.Max_Coherence_Error}
          format={(n) => `${n.toFixed(2)} units`}
          onClick={() => onNavigate('reconciliation')}
          actionLabel="Fix it"
          delta={
            unreconciled && bestCoherent
              ? `Fixed to 0 by reconciliation`
              : 'Run the benchmarks to compute'
          }
          deltaType="neutral"
          tone="warning"
          icon={<AlertTriangle className="w-4 h-4" />}
        />
        <KpiCard
          label="Fill rate"
          value={invAware ? `${invAware['Fill Rate (%)'].toFixed(1)}%` : '—'}
          numeric={invAware?.['Fill Rate (%)']}
          format={(n) => `${n.toFixed(1)}%`}
          onClick={() => onNavigate('inventory')}
          actionLabel="Plan stock"
          delta={
            invAware && invBase
              ? `Baseline ${invBase['Fill Rate (%)'].toFixed(1)}%`
              : 'Run the benchmarks to compute'
          }
          deltaType={invAware && invBase ? (invAware['Fill Rate (%)'] >= invBase['Fill Rate (%)'] ? 'positive' : 'negative') : 'neutral'}
          tone="positive"
          progress={invAware?.['Fill Rate (%)']}
          icon={<Activity className="w-4 h-4" />}
        />
      </div>

      {/* Main Trend Chart */}
      <div className="card p-6 rounded-2xl">
        <div className="flex flex-wrap items-start sm:items-center justify-between gap-x-4 gap-y-2 mb-5">
          <div>
            <h2 className="text-lg font-medium text-fg tracking-tight">Monthly {metric === 'units' ? 'demand' : 'revenue'}</h2>
            <p className="text-xs text-muted mt-1">
              {metric === 'units' ? 'Units sold' : 'Sales in rupees'} across all stores
              {hasPartial && ' · * month not yet complete'}
            </p>
          </div>
          <div role="tablist" aria-label="Chart measure" className="inline-flex p-1 rounded-xl bg-surface-2 border border-line">
            {(['units', 'revenue'] as const).map((m) => (
              <button
                key={m}
                role="tab"
                aria-selected={metric === m}
                onClick={() => setMetric(m)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  metric === m ? 'btn-gloss' : 'text-fg-soft hover:text-fg'
                }`}
              >
                {m === 'units' ? 'Units' : 'Revenue'}
              </button>
            ))}
          </div>
        </div>

        {chartData.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
            <ChartStat label="Best month" value={peak ? fmtMetric(peak[metric]) : '—'} note={peak?.label.replace('*', '')} />
            <ChartStat label="Monthly average" value={avg !== null ? fmtMetric(avg) : '—'} note={`${complete.length} complete months`} />
            <ChartStat
              label="Latest month"
              value={last ? fmtMetric(last[metric]) : '—'}
              note={
                lastChange !== null ? (
                  <span className={lastChange >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                    {lastChange >= 0 ? '+' : ''}
                    {lastChange.toFixed(1)}% vs month before · {lastMonthName}
                  </span>
                ) : undefined
              }
            />
          </div>
        )}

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
                  tickFormatter={(val) =>
                    metric === 'revenue' ? fmtMoneyShort(val) : val >= 1000 ? `${(val / 1000).toFixed(0)}k` : `${val}`
                  }
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ stroke: chart.axis, strokeDasharray: '4 4' }}
                  formatter={(value, _name, item) => [
                    `${fmtInt(Number(value))} units · ${fmtMoney(Number(item?.payload?.revenue ?? 0))} revenue`,
                    `${item?.payload?.days ?? '?'} days of data`,
                  ]}
                />
                {avg !== null && (
                  <ReferenceLine
                    y={avg}
                    stroke={chart.muted}
                    strokeDasharray="5 5"
                    label={{ value: 'average', position: 'insideTopRight', fill: chart.axis, fontSize: 11 }}
                  />
                )}
                <Area
                  key={metric}
                  type="monotone"
                  dataKey={metric}
                  stroke={metric === 'units' ? chart.primary : chart.secondary}
                  strokeWidth={2.5}
                  fillOpacity={0.14}
                  fill={metric === 'units' ? chart.primary : chart.secondary}
                  activeDot={{ r: 6, strokeWidth: 3, stroke: '#FBF8F2' }}
                  animationDuration={700}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Key results, in plain words */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <button type="button" onClick={() => onNavigate('uncertainty')} className="card lift p-6 rounded-2xl text-left whitespace-normal">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-accent/10 text-accent flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="eyebrow">Forecast ranges</div>
              <div className="text-sm text-fg-soft">How often 95% ranges held the actual sales</div>
            </div>
          </div>
          {conformal95 && bootstrap95 ? (
            <div className="mt-5 space-y-3">
              <CompareBar label="DemandWise ranges" value={conformal95.Empirical_Coverage * 100} strong target={95} />
              <CompareBar label="Simple method" value={bootstrap95.Empirical_Coverage * 100} target={95} />
              <p className="text-[11px] text-muted">The dark mark is the 95% target.</p>
            </div>
          ) : (
            <p className="text-sm text-muted mt-4">Run the benchmarks to see how reliable the forecast ranges are.</p>
          )}
        </button>
        <button type="button" onClick={() => onNavigate('inventory')} className="card lift p-6 rounded-2xl text-left whitespace-normal">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sage/15 text-sage flex items-center justify-center">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <div className="eyebrow">Stock policy under stress</div>
              <div className="text-sm text-fg-soft">Fill rate during demand spikes</div>
            </div>
          </div>
          {stressAware && stressBase ? (
            <div className="mt-5 space-y-3">
              <CompareBar label="Smart reorder policy" value={stressAware['Fill Rate (%)']} strong />
              <CompareBar label="Baseline policy" value={stressBase['Fill Rate (%)']} />
              <p className="text-[11px] text-muted">
                Cost {pctChange(stressAware['Total Cost ($)'], stressBase['Total Cost ($)']) >= 0 ? '+' : ''}
                {pctChange(stressAware['Total Cost ($)'], stressBase['Total Cost ($)']).toFixed(1)}% against the baseline.
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted mt-4">Run the benchmarks to see how the reorder policies cope with demand spikes.</p>
          )}
        </button>
      </div>
    </div>
  );
};
