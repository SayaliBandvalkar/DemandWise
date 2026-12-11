import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { CalibrationResponse, HierarchySummary } from '../types';
import { EmptyState, ErrorBanner, LoadingBlock, errorMessage } from '../components/Status';
import { Target, Play, ShieldCheck, Loader2 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Cell } from 'recharts';
import { chart, tooltipStyle } from '../theme';

/** Coverage within this many percentage points of nominal counts as well calibrated. */
const COVERAGE_TOLERANCE_PP = 5;

const shortMethod = (m: string) => (m.toLowerCase().includes('conformal') ? 'Conformal' : m.toLowerCase().includes('bootstrap') ? 'Bootstrap' : m);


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

  const chartRows = (data?.summary_metrics ?? []).map((r) => ({
    ...r,
    label: `${shortMethod(r.method)} ${(r.nominal_level * 100).toFixed(0)}%`,
    nominal_pct: r.nominal_level * 100,
  }));

  const levelGroups = hierarchy
    ? Array.from(new Set(hierarchy.all_series.map((s) => hierarchy.level_map[s]))).map((lvl) => ({
        lvl,
        items: hierarchy.all_series.filter((s) => hierarchy.level_map[s] === lvl),
      }))
    : [];

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Banner */}
      <div className="card p-6 rounded-xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-medium text-white flex items-center space-x-2">
            <Target className="w-5 h-5 text-gold" />
            <span>Uncertainty Quantification & Conformal Calibration</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Compare distribution-free Split Conformal Prediction against in-sample Residual Bootstrap intervals at 80% and 95% nominal
            levels (LightGBM point forecasts).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={seriesName}
            onChange={(e) => setSeriesName(e.target.value)}
            className="bg-ink-800 border border-white/10 rounded-lg p-2.5 text-xs text-white max-w-[220px]"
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
          <select
            value={horizon}
            onChange={(e) => setHorizon(Number(e.target.value))}
            className="bg-ink-800 border border-white/10 rounded-lg p-2.5 text-xs text-white"
            aria-label="Horizon"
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
            className="px-4 py-2.5 rounded-xl bg-gold text-ink-950 font-bold text-xs flex items-center space-x-2 hover:bg-gold/90 transition disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{loading ? 'Evaluating...' : 'Evaluate Calibration'}</span>
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => evaluate(seriesName, horizon)} onDismiss={() => setError(null)} />}
      {isStale && !loading && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs">
          Settings changed — click <strong>Evaluate Calibration</strong> to update. Results below are for {ranWith!.series} over a{' '}
          {ranWith!.horizon}-day horizon.
        </div>
      )}

      {/* Calibration Comparison Table */}
      <div className="card p-6 rounded-xl space-y-4">
        <h3 className="text-sm font-semibold text-white border-b border-white/10 pb-3 flex items-center space-x-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>
            Empirical Calibration Performance
            {data && (
              <span className="text-slate-400 font-normal">
                {' '}
                · {data.series_name} · {data.horizon}-day horizon
              </span>
            )}
          </span>
        </h3>

        {!data && loading && <LoadingBlock message="Fitting model and computing prediction intervals…" />}
        {!data && !loading && !error && <EmptyState title="No calibration results yet." />}

        {data && (
          <div className={`overflow-x-auto transition-opacity ${loading ? 'opacity-50' : ''}`}>
            <table className="w-full text-left text-[13px]">
              <thead className="text-slate-400 text-[11px] uppercase tracking-label border-b border-white/10">
                <tr>
                  <th className="p-3 font-medium">Interval Method</th>
                  <th className="p-3 font-medium">Nominal Level</th>
                  <th className="p-3 font-medium">Empirical Coverage</th>
                  <th className="p-3 font-medium">Coverage Error (Δ)</th>
                  <th className="p-3 font-medium">Mean Width</th>
                  <th className="p-3 font-medium">Winkler Score (Lower is Better)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.summary_metrics.map((row) => {
                  const nominalPct = row.nominal_level * 100;
                  const ok = row.empirical_coverage >= nominalPct - COVERAGE_TOLERANCE_PP;
                  return (
                    <tr key={`${row.method}-${row.nominal_level}`} className="hover:bg-ink-700/40">
                      <td className="p-3 font-semibold text-white">{row.method}</td>
                      <td className="p-3 text-gold">{nominalPct.toFixed(0)}%</td>
                      <td className={`p-3 font-bold ${ok ? 'text-emerald-400' : 'text-rose-400'}`}>{row.empirical_coverage.toFixed(1)}%</td>
                      <td className="p-3 text-slate-300">
                        {row.coverage_error > 0 ? '+' : ''}
                        {row.coverage_error.toFixed(1)} pp
                      </td>
                      <td className="p-3 text-slate-200">{row.mean_width.toFixed(2)}</td>
                      <td className="p-3 text-gold font-bold">{row.winkler_score.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="text-[11px] text-slate-500 mt-3 font-sans">
              Coverage is shown green when within {COVERAGE_TOLERANCE_PP} percentage points of (or above) the nominal level. Test windows
              are short ({data.horizon} points), so coverage moves in steps of {(100 / Math.max(1, data.horizon)).toFixed(1)} pp.
            </p>
          </div>
        )}
      </div>

      {/* Visual Chart Comparison */}
      {data && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="card p-6 rounded-xl">
            <h4 className="eyebrow !text-slate-300 mb-1">Empirical Coverage vs. Nominal Confidence</h4>
            <p className="text-[11px] text-slate-400 mb-4">Dashed lines mark the 80% and 95% nominal targets.</p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} opacity={0.5} />
                  <XAxis dataKey="label" stroke={chart.axis} fontSize={10} interval={0} />
                  <YAxis stroke={chart.axis} fontSize={11} domain={[0, 100]} unit="%" />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${Number(v).toFixed(1)}%`, 'Empirical coverage']} />
                  <ReferenceLine y={80} stroke={chart.warning} strokeDasharray="3 3" label={{ value: '80%', fill: chart.warning, fontSize: 10, position: 'right' }} />
                  <ReferenceLine y={95} stroke={chart.positive} strokeDasharray="3 3" label={{ value: '95%', fill: chart.positive, fontSize: 10, position: 'right' }} />
                  <Bar dataKey="empirical_coverage" radius={[4, 4, 0, 0]} name="Empirical Coverage (%)">
                    {chartRows.map((r) => (
                      <Cell key={r.label} fill={r.nominal_level >= 0.95 ? chart.primary : chart.primarySoft} fillOpacity={r.nominal_level >= 0.95 ? 1 : 0.6} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card p-6 rounded-xl">
            <h4 className="eyebrow !text-slate-300 mb-1">Winkler Interval Score (Lower is Better)</h4>
            <p className="text-[11px] text-slate-400 mb-4">Penalises both interval width and misses outside the interval.</p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} opacity={0.5} />
                  <XAxis dataKey="label" stroke={chart.axis} fontSize={10} interval={0} />
                  <YAxis stroke={chart.axis} fontSize={11} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v) => [Number(v).toFixed(2), 'Winkler score']} />
                  <Bar dataKey="winkler_score" fill={chart.tertiary} radius={[4, 4, 0, 0]} name="Winkler Penalty Score" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
