import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { ReconciliationResponse } from '../types';
import { EmptyState, ErrorBanner, LoadingBlock, errorMessage } from '../components/Status';
import { ArrowRight, CheckCircle2, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { CountUp } from '../components/CountUp';

const METHOD_INFO: Record<string, { name: string; desc: string }> = {
  unreconciled: { name: 'No fix', desc: 'The raw forecasts, before any fixing' },
  bottom_up: { name: 'Add up from items', desc: 'Forecast each product in each store, then add them up' },
  top_down: { name: 'Split the total', desc: 'Forecast the total, then split it by past sales share' },
  mint_shrink: { name: 'Smart blend', desc: 'Combine all levels, trusting the more reliable ones more' },
};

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
  const prettyMethod = (m: string) => METHOD_INFO[m]?.name ?? m.replace(/_/g, ' ');

  // The plain-English answer: the most accurate method that makes every level add up.
  const raw = data?.methods.find((m) => m.method === 'unreconciled');
  const best = [...(data?.methods ?? [])]
    .filter((m) => m.is_coherent)
    .sort((a, b) => a.total_series_mae - b.total_series_mae)[0];

  const fmt = (n: number) => Math.round(n).toLocaleString();
  const improvement = raw && best && raw.total_series_mae > 0 ? ((raw.total_series_mae - best.total_series_mae) / raw.total_series_mae) * 100 : 0;
  // Fixes first (most accurate on top), the raw forecasts last as the reference.
  const ranked = [...(data?.methods ?? [])].sort(
    (a, b) => Number(a.method === 'unreconciled') - Number(b.method === 'unreconciled') || a.total_series_mae - b.total_series_mae
  );
  const maxErr = Math.max(1, ...ranked.map((m) => m.total_series_mae));

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Settings */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-fg-soft">
        <span>Forecast model</span>
        <select
          aria-label="Forecast model"
          value={baseModel}
          onChange={(e) => setBaseModel(e.target.value)}
          className="bg-surface border border-line rounded-lg px-3 py-2 text-xs text-fg"
        >
          <option value="lightgbm">LightGBM</option>
          <option value="exponential_smoothing">Exponential Smoothing</option>
          <option value="seasonal_naive">Seasonal Naive</option>
          <option value="naive">Naive</option>
        </select>
        <span>Days ahead</span>
        <select
          aria-label="Days ahead"
          value={horizon}
          onChange={(e) => setHorizon(Number(e.target.value))}
          className="bg-surface border border-line rounded-lg px-3 py-2 text-xs text-fg"
        >
          {[7, 14, 21, 28].map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        <button
          onClick={() => runReconciliation(baseModel, horizon)}
          disabled={loading}
          className="px-4 py-2 rounded-lg btn-gloss font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          <span>{loading ? 'Updating…' : 'Update'}</span>
        </button>
        {isStale && !loading && <span className="text-amber-400">Settings changed — press Update</span>}
      </div>

      {error && <ErrorBanner message={error} onRetry={() => runReconciliation(baseModel, horizon)} onDismiss={() => setError(null)} />}
      {!data && loading && <LoadingBlock message="Forecasting every level and fixing the totals…" />}
      {!data && !loading && !error && (
        <div className="card rounded-xl">
          <EmptyState title="No results yet." />
        </div>
      )}

      {data && raw && best && (
        <div className={`space-y-6 transition-opacity ${loading ? 'opacity-50' : ''}`}>
          {/* The problem and the fix, in one picture */}
          <div className="card p-6 sm:p-8 rounded-2xl">
            <h2 className="text-xl sm:text-2xl text-fg">Do the store forecasts add up to the total?</h2>
            <p className="text-sm text-muted mt-1">
              Each store and product is forecast on its own, so their sum rarely matches the company total. This page fixes that.
            </p>

            <div className="mt-6 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4">
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-5 transition-transform hover:-translate-y-0.5">
                <div className="flex items-center gap-2 text-rose-400 text-sm font-semibold">
                  <XCircle className="w-4 h-4" /> Before
                </div>
                <div className="font-serif text-4xl text-fg mt-2">
                  <CountUp value={raw.max_coherence_error} format={fmt} /> units
                </div>
                <div className="text-sm text-fg-soft mt-1">missing or extra — the parts did not add up to the total</div>
              </div>
              <span className="w-10 h-10 rounded-full bg-surface-2 border border-line flex items-center justify-center mx-auto">
                <ArrowRight className="w-5 h-5 text-accent rotate-90 md:rotate-0" />
              </span>
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-5 transition-transform hover:-translate-y-0.5">
                <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold">
                  <CheckCircle2 className="w-4 h-4" /> After
                </div>
                <div className="font-serif text-4xl text-fg mt-2">0 units</div>
                <div className="text-sm text-fg-soft mt-1">every store, region and product adds up exactly</div>
              </div>
            </div>

            <p className="mt-6 text-sm text-fg-soft leading-relaxed">
              Fixed with <strong className="text-fg">{prettyMethod(best.method)}</strong>.{' '}
              {improvement > 0.5 ? (
                <>
                  It also made the company-wide forecast <strong className="text-fg">
                    <CountUp value={improvement} format={(n) => n.toFixed(0)} />% more accurate
                  </strong>{' '}
                  (off by {fmt(best.total_series_mae)} units a day instead of {fmt(raw.total_series_mae)}).
                </>
              ) : (
                <>The company-wide forecast is off by about {fmt(best.total_series_mae)} units a day.</>
              )}
            </p>
          </div>

          {/* Compare the fixes */}
          <div className="card p-6 sm:p-8 rounded-2xl">
            <h2 className="text-lg text-fg">Which fix works best?</h2>
            <p className="text-sm text-muted mt-1">
              Shorter bar = closer to real sales. The number is how far the company total was off, on average, per day.
            </p>

            <ul className="mt-5 space-y-2">
              {ranked.map((m, i) => {
                const isBest = m.method === best.method;
                const isRaw = m.method === 'unreconciled';
                return (
                  <li key={m.method} className="group rounded-xl -mx-3 px-3 py-2 transition-colors hover:bg-surface-2/70">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-semibold ${isRaw ? 'text-muted' : 'text-fg'}`}>{prettyMethod(m.method)}</span>
                        {isBest && <span className="text-[11px] px-2 py-0.5 rounded-full btn-gloss">Best</span>}
                        {!m.is_coherent && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full border border-rose-500/30 text-rose-400">Doesn't add up</span>
                        )}
                      </div>
                      <span className="text-sm tabular-nums text-fg">{fmt(m.total_series_mae)} units off</span>
                    </div>
                    <div className="text-xs text-muted mt-0.5">{METHOD_INFO[m.method]?.desc}</div>
                    <div className="mt-2 h-2.5 rounded-full bg-surface-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full grow-x ${isBest ? 'bg-accent' : isRaw ? 'bg-subtle' : 'bg-sage'}`}
                        style={{ width: `${(m.total_series_mae / maxErr) * 100}%`, animationDelay: `${i * 120}ms` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>

            <p className="mt-6 text-xs text-subtle">
              Tested on the last {data.horizon} days, which the model did not see, using {data.base_model} forecasts.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
