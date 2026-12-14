import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { CalibrationResponse, HierarchySummary } from '../types';
import { EmptyState, ErrorBanner, LoadingBlock, errorMessage } from '../components/Status';
import { CheckCircle2, ChevronDown, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { chart, tooltipStyle } from '../theme';

/** Coverage within this many percentage points of nominal counts as well calibrated. */
const COVERAGE_TOLERANCE_PP = 5;

const METHODS = {
  conformal: { name: 'Calibrated ranges', desc: 'Sized from how wrong recent forecasts really were' },
  bootstrap: { name: 'Simple ranges', desc: 'Sized from how well the model fitted the past' },
};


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

  const [view, setView] = useState<'conformal' | 'bootstrap'>('conformal');

  const fmt = (n: number) => Math.max(0, Math.round(n)).toLocaleString();
  const niceDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  // For each range type: which test days had real sales inside the 95% range?
  const dayChecks = (pts: CalibrationResponse['conformal_intervals'] = []) =>
    pts.map((p) => ({ date: p.date, inside: p.actual >= p.lower_95 && p.actual <= p.upper_95 }));
  const trust = [
    { key: 'conformal' as const, days: dayChecks(data?.conformal_intervals) },
    { key: 'bootstrap' as const, days: dayChecks(data?.bootstrap_intervals) },
  ];
  const keepsPromise = (days: { inside: boolean }[]) =>
    days.length > 0 && (days.filter((d) => d.inside).length / days.length) * 100 >= 95 - COVERAGE_TOLERANCE_PP;

  // A concrete example: the first forecast day, using the calibrated range.
  const example = data?.conformal_intervals?.[0];

  // Band chart: the 95% range as a shaded band, the forecast as a dashed line, real sales as dots.
  const points = (view === 'conformal' ? data?.conformal_intervals : data?.bootstrap_intervals) ?? [];
  const bandRows = points.map((p) => ({
    date: p.date.slice(5),
    range: [p.lower_95, p.upper_95] as [number, number],
    forecast: p.point_forecast,
    actual: p.actual,
    inside: p.actual >= p.lower_95 && p.actual <= p.upper_95,
  }));
  const insideCount = bandRows.filter((r) => r.inside).length;

  const levelGroups = hierarchy
    ? Array.from(new Set(hierarchy.all_series.map((s) => hierarchy.level_map[s]))).map((lvl) => ({
        lvl,
        items: hierarchy.all_series.filter((s) => hierarchy.level_map[s] === lvl),
      }))
    : [];

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Settings */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-fg-soft">
        <span>Forecast for</span>
        <select
          value={seriesName}
          onChange={(e) => setSeriesName(e.target.value)}
          className="bg-surface border border-line rounded-lg px-3 py-2 text-xs text-fg max-w-[220px]"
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
        <span>Test on last</span>
        <select
          value={horizon}
          onChange={(e) => setHorizon(Number(e.target.value))}
          className="bg-surface border border-line rounded-lg px-3 py-2 text-xs text-fg"
          aria-label="Days to test"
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
          className="px-4 py-2 rounded-lg btn-gloss font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          <span>{loading ? 'Updating…' : 'Update'}</span>
        </button>
        {isStale && !loading && <span className="text-amber-400">Settings changed — press Update</span>}
      </div>

      {error && <ErrorBanner message={error} onRetry={() => evaluate(seriesName, horizon)} onDismiss={() => setError(null)} />}
      {!data && loading && <LoadingBlock message="Building forecast ranges…" />}
      {!data && !loading && !error && (
        <div className="card rounded-xl">
          <EmptyState title="No results yet." />
        </div>
      )}

      {data && example && (
        <div className={`space-y-6 transition-opacity ${loading ? 'opacity-50' : ''}`}>
          {/* 1. What to expect */}
          <div className="card p-6 sm:p-8 rounded-2xl">
            <h2 className="text-xl sm:text-2xl text-fg">How sure is the forecast?</h2>
            <p className="text-sm text-muted mt-1">
              A forecast is never exact, so we also give a range that real sales should fall inside.
            </p>

            <div className="mt-6 rounded-xl bg-surface-2 border border-line p-5 sm:p-6">
              <div className="text-sm text-fg-soft">
                Example · {data.series_name} on {niceDate(example.date)}
              </div>
              <div className="mt-2 text-lg sm:text-xl text-fg leading-snug">
                We expect about <strong className="font-semibold">{fmt(example.point_forecast)} units</strong>. Real sales should land
                between <strong className="font-semibold">{fmt(example.lower_95)}</strong> and{' '}
                <strong className="font-semibold">{fmt(example.upper_95)}</strong>
                <span className="text-muted text-base"> — we are 95% sure.</span>
              </div>

              {/* Range bar */}
              <div className="mt-6 px-1">
                <div className="relative h-3 rounded-full bg-accent/20">
                  {(() => {
                    const lo = Math.max(0, example.lower_95);
                    const span = Math.max(1, example.upper_95 - lo);
                    const pos = (v: number) => `${Math.min(100, Math.max(0, ((v - lo) / span) * 100))}%`;
                    return (
                      <>
                        <span
                          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded-full btn-gloss"
                          style={{ left: pos(example.point_forecast) }}
                          title="Forecast"
                        />
                        <span
                          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full ring-2 ring-surface ${
                            example.actual >= example.lower_95 && example.actual <= example.upper_95 ? 'bg-emerald-400' : 'bg-rose-400'
                          }`}
                          style={{ left: pos(example.actual) }}
                          title="Real sales"
                        />
                      </>
                    );
                  })()}
                </div>
                <div className="flex justify-between text-xs text-muted mt-2 tabular-nums">
                  <span>{fmt(example.lower_95)} low</span>
                  <span>high {fmt(example.upper_95)}</span>
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-fg-soft mt-3">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-accent" /> Forecast: {fmt(example.point_forecast)}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-emerald-400" /> What really sold: {fmt(example.actual)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Can you trust it? */}
          <div className="card p-6 sm:p-8 rounded-2xl">
            <h2 className="text-lg text-fg">Can you trust the range?</h2>
            <p className="text-sm text-muted mt-1">
              We checked the last {data.horizon} days, which the model had not seen. Each dot is one day:{' '}
              <span className="text-emerald-400 font-medium">green</span> means real sales landed inside the range,{' '}
              <span className="text-rose-400 font-medium">red</span> means they fell outside. A 95% range should be green almost every day.
            </p>

            <div className="mt-6 space-y-5">
              {trust.map(({ key, days }) => {
                const inside = days.filter((d) => d.inside).length;
                const ok = keepsPromise(days);
                return (
                  <div key={key} className="rounded-xl border border-line p-4 sm:p-5 transition-colors hover:border-line-strong hover:bg-surface-2/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-fg flex items-center gap-2">
                          {METHODS[key].name}
                          {key === 'conformal' && <span className="text-[11px] px-2 py-0.5 rounded-full btn-gloss">Used by DemandWise</span>}
                        </div>
                        <div className="text-xs text-muted mt-0.5">{METHODS[key].desc}</div>
                      </div>
                      <div className={`flex items-center gap-1.5 text-sm font-semibold ${ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {ok ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                        {inside} of {days.length} days inside {ok ? '— trustworthy' : '— too narrow'}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {days.map((d, i) => (
                        <span key={d.date} className="relative group/dot">
                          <span
                            tabIndex={0}
                            aria-label={`${niceDate(d.date)}: ${d.inside ? 'inside' : 'outside'} the range`}
                            className={`pop-in block w-4 h-4 rounded-full cursor-help transition-transform hover:scale-125 focus:scale-125 focus:outline-none ${
                              d.inside ? 'bg-emerald-400' : 'bg-rose-400'
                            }`}
                            style={{ animationDelay: `${i * 35}ms` }}
                          />
                          <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 rounded-md bg-fg text-bg text-[11px] whitespace-nowrap opacity-0 translate-y-1 transition-all group-hover/dot:opacity-100 group-hover/dot:translate-y-0 group-focus-within/dot:opacity-100 z-10">
                            {niceDate(d.date)} · {d.inside ? 'inside' : 'outside'}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Day by day (optional detail) */}
          <details className="card rounded-2xl group">
            <summary className="p-6 sm:px-8 cursor-pointer list-none flex items-center justify-between text-sm font-semibold text-fg">
              See every day on a chart
              <ChevronDown className="w-4 h-4 text-muted transition-transform group-open:rotate-180" />
            </summary>
            <div className="px-6 sm:px-8 pb-6 sm:pb-8 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted">
                  {insideCount} of {bandRows.length} days inside the shaded range.
                </p>
                <div className="flex gap-2" role="group" aria-label="Range type">
                  {(['conformal', 'bootstrap'] as const).map((k) => (
                    <button
                      key={k}
                      onClick={() => setView(k)}
                      aria-pressed={view === k}
                      className={`px-3 py-1.5 rounded-lg text-xs ${view === k ? 'btn-gloss font-semibold' : 'btn-soft text-fg-soft'}`}
                    >
                      {METHODS[k].name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={bandRows} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} opacity={0.5} vertical={false} />
                    <XAxis dataKey="date" stroke={chart.axis} fontSize={10} />
                    <YAxis stroke={chart.axis} fontSize={11} />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v, name) =>
                        Array.isArray(v) ? [`${fmt(Number(v[0]))} – ${fmt(Number(v[1]))}`, name] : [fmt(Number(v)), name]
                      }
                    />
                    <Area dataKey="range" name="95% range" stroke="none" fill={chart.primary} fillOpacity={0.16} isAnimationActive={false} />
                    <Line dataKey="forecast" name="Forecast" stroke={chart.primary} strokeWidth={2} strokeDasharray="5 4" dot={false} />
                    <Line
                      dataKey="actual"
                      name="Real sales"
                      stroke="none"
                      dot={(props: { cx?: number; cy?: number; index?: number }) => {
                        const row = bandRows[props.index ?? 0];
                        return (
                          <circle
                            key={props.index}
                            cx={props.cx}
                            cy={props.cy}
                            r={4}
                            fill={row?.inside ? chart.positive : chart.negative}
                            stroke="#FBF8F2"
                            strokeWidth={1.5}
                          />
                        );
                      }}
                      activeDot={{ r: 5 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-fg-soft">
                <span className="flex items-center gap-1.5">
                  <span className="w-4 h-2.5 rounded-sm bg-accent/20" /> 95% range
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-4 border-t-2 border-dashed border-accent" /> Forecast
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Real sales, inside
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400" /> Real sales, outside
                </span>
              </div>
            </div>
          </details>
        </div>
      )}
    </div>
  );
};
