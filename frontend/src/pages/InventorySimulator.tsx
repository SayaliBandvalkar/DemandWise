import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { formatINR } from '../format';
import { useToast } from '../components/Toast';
import { HierarchySummary, InventorySimResponse } from '../types';
import { CheckCircle2, Loader2, Play, ShieldAlert, ShieldCheck, TrendingUp, Settings2 } from 'lucide-react';
import {
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import { chart, tooltipStyle } from '../theme';

export const InventorySimulator: React.FC = () => {
  const [skuId, setSkuId] = useState('SKU0001');
  const [storeId, setStoreId] = useState('ST001');
  const [hierarchy, setHierarchy] = useState<HierarchySummary | null>(null);

  useEffect(() => {
    api.getHierarchySummary().then(setHierarchy).catch(() => setHierarchy(null));
  }, []);

  // Bottom series are "<sku>_<store>"; ids may contain underscores, so strip the
  // matching known store suffix rather than splitting on the last underscore.
  const skuOptions = hierarchy
    ? Array.from(
        new Set(
          hierarchy.bottom_series.map((b) => {
            const store = [...hierarchy.stores].sort((x, y) => y.length - x.length).find((st) => b.endsWith(`_${st}`));
            return store ? b.slice(0, -(store.length + 1)) : b.slice(0, b.lastIndexOf('_'));
          })
        )
      ).sort()
    : [skuId];
  const storeOptions = hierarchy ? hierarchy.stores : [storeId];

  useEffect(() => {
    if (!hierarchy) return;
    if (skuOptions.length && !skuOptions.includes(skuId)) setSkuId(skuOptions[0]);
    if (storeOptions.length && !storeOptions.includes(storeId)) setStoreId(storeOptions[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hierarchy]);
  const [leadTime, setLeadTime] = useState(5);
  const [reviewPeriod, setReviewPeriod] = useState(7);
  const [serviceLevel, setServiceLevel] = useState(0.95);
  const [holdingCost, setHoldingCost] = useState(0.03);
  const [stockoutPenalty, setStockoutPenalty] = useState(12.5);
  const [orderingCost, setOrderingCost] = useState(15.0);

  const [data, setData] = useState<InventorySimResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const [approving, setApproving] = useState<string | null>(null);
  const [approved, setApproved] = useState<{ policy: string; actor: string; timestamp: string } | null>(null);
  const [approveError, setApproveError] = useState<string | null>(null);

  const handleApprove = async (p: InventorySimResponse['policies_summary'][number]) => {
    setApproving(p.policy);
    setApproveError(null);
    try {
      const res = await api.recordDecision({
        sku_id: skuId,
        store_id: storeId,
        policy: p.policy as 'Baseline' | 'Forecast Driven' | 'Uncertainty Aware',
        target_service_level: serviceLevel,
        total_cost: p.total_cost,
        fill_rate_pct: p.fill_rate_pct,
      });
      setApproved({ policy: p.policy, actor: res.actor, timestamp: res.timestamp });
      toast(`${p.policy} policy approved for ${skuId} at ${storeId}.`);
    } catch (e) {
      const msg = e instanceof Error && e.message ? e.message : 'Could not record the approval';
      setApproveError(msg);
      toast(msg, 'error');
    } finally {
      setApproving(null);
    }
  };

  const handleSimulate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.simulateInventory({
        sku_id: skuId,
        store_id: storeId,
        lead_time_days: leadTime,
        review_period_days: reviewPeriod,
        target_service_level: serviceLevel,
        holding_cost_daily: holdingCost,
        stockout_penalty: stockoutPenalty,
        ordering_cost: orderingCost,
      });
      setData(res);
      setApproved(null);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Simulation failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    handleSimulate();
  }, []);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 lg:space-y-8 max-w-7xl mx-auto">
      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center space-x-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Control Parameters Grid */}
      <div className="card p-5 sm:p-6 rounded-xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <h3 className="text-sm font-semibold text-fg">Settings</h3>
          <button
            onClick={handleSimulate}
            disabled={loading}
            className="px-5 py-2.5 rounded-xl btn-gloss font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{loading ? 'Simulating…' : 'Run simulation'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
          <div>
            <label className="block text-xs font-medium text-fg-soft mb-2">Product</label>
            <select
              value={skuId}
              onChange={(e) => setSkuId(e.target.value)}
              className="w-full bg-surface-2 border border-line rounded-xl px-3 py-2 text-xs text-fg focus:outline-none focus:border-accent"
            >
              {skuOptions.map((id) => (
                <option key={id} value={id}>{id}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-fg-soft mb-2">Store</label>
            <select
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
              className="w-full bg-surface-2 border border-line rounded-xl px-3 py-2 text-xs text-fg focus:outline-none focus:border-accent"
            >
              {storeOptions.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex justify-between text-xs text-fg-soft mb-2">
              <span>Delivery time (days)</span>
              <span className="text-accent font-mono">{leadTime}d</span>
            </div>
            <input
              type="range"
              min="1"
              max="21"
              value={leadTime}
              onChange={(e) => setLeadTime(Number(e.target.value))}
              className="w-full accent-accent bg-surface-2"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-fg-soft mb-2">
              <span>Reorder every (days)</span>
              <span className="text-accent font-mono">{reviewPeriod}d</span>
            </div>
            <input
              type="range"
              min="1"
              max="14"
              value={reviewPeriod}
              onChange={(e) => setReviewPeriod(Number(e.target.value))}
              className="w-full accent-accent bg-surface-2"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-fg-soft mb-2">
              <span>Target in-stock rate</span>
              <span className="text-accent font-mono">{(serviceLevel * 100).toFixed(0)}%</span>
            </div>
            <input
              type="range"
              min="0.80"
              max="0.99"
              step="0.01"
              value={serviceLevel}
              onChange={(e) => setServiceLevel(Number(e.target.value))}
              className="w-full accent-accent bg-surface-2"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-fg-soft mb-2">
              <span>Storage cost (₹/unit/day)</span>
              <span className="text-accent font-mono">{formatINR(holdingCost, 2)}</span>
            </div>
            <input
              type="range"
              min="0.01"
              max="0.20"
              step="0.01"
              value={holdingCost}
              onChange={(e) => setHoldingCost(Number(e.target.value))}
              className="w-full accent-accent bg-surface-2"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-fg-soft mb-2">
              <span>Lost-sale cost (₹/unit)</span>
              <span className="text-rose-400 font-mono">{formatINR(stockoutPenalty, 2)}</span>
            </div>
            <input
              type="range"
              min="2.0"
              max="50.0"
              step="1.0"
              value={stockoutPenalty}
              onChange={(e) => setStockoutPenalty(Number(e.target.value))}
              className="w-full accent-accent bg-surface-2"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-fg-soft mb-2">
              <span>Cost per order (₹)</span>
              <span className="text-accent font-mono">{formatINR(orderingCost, 2)}</span>
            </div>
            <input
              type="range"
              min="5.0"
              max="50.0"
              step="2.5"
              value={orderingCost}
              onChange={(e) => setOrderingCost(Number(e.target.value))}
              className="w-full accent-accent bg-surface-2"
            />
          </div>
        </div>
      </div>

      {/* Policy Comparison Cards */}
      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {data.policies_summary.map((p, idx) => {
              // Backend sends display names ("Uncertainty Aware"); accept snake_case too.
              const key = p.policy.toLowerCase().replace(/[\s-]+/g, '_');
              const isUncertainty = key === 'uncertainty_aware';
              const isForecast = key === 'forecast_driven';
              const PolicyIcon = isUncertainty ? ShieldCheck : isForecast ? TrendingUp : Settings2;
              return (
                <div
                  key={idx}
                  className={`card p-5 sm:p-6 rounded-xl transition-transform duration-200 hover:-translate-y-1 ${isUncertainty ? '!border-accent/40' : ''}`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <span className={`eyebrow flex items-center gap-2 ${isUncertainty ? '!text-accent' : ''}`}>
                      <PolicyIcon className="w-3.5 h-3.5" strokeWidth={1.75} />
                      {isUncertainty ? 'Risk-aware' : isForecast ? 'Forecast-based' : 'Fixed rule'}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] border ${
                      p.fill_rate_pct >= serviceLevel * 98 ? 'border-emerald-500/30 text-emerald-300' : 'border-amber-500/30 text-amber-300'
                    }`}>
                      {p.fill_rate_pct.toFixed(1)}% in stock
                    </span>
                  </div>

                  <div className="font-serif text-[26px] leading-tight text-fg mb-4">
                    {formatINR(p.total_cost, 2)}
                    <span className="font-sans text-xs font-normal text-muted block mt-1">Total cost</span>
                  </div>

                  <div className="space-y-2.5 text-xs border-t border-line pt-4 text-fg-soft">
                    <div className="flex justify-between">
                      <span className="text-muted">Units delivered</span>
                      <span className="tabular-nums text-fg">{p.fulfilled_units.toFixed(0)} / {p.total_demand.toFixed(0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Lost sales</span>
                      <span className={`tabular-nums ${p.lost_sales > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                        {p.lost_sales.toFixed(1)} units ({p.stockout_days} days)
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Orders placed</span>
                      <span className="tabular-nums text-fg">{p.orders_placed}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleApprove(p)}
                    disabled={approving !== null}
                    className={`mt-5 w-full px-4 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-60 ${
                      approved?.policy === p.policy ? 'btn-soft' : isUncertainty ? 'btn-gloss' : 'btn-soft'
                    }`}
                  >
                    {approving === p.policy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : approved?.policy === p.policy ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : null}
                    {approved?.policy === p.policy ? 'Approved' : 'Approve this policy'}
                  </button>
                </div>
              );
            })}
          </div>

          {approved && (
            <div className="card p-4 rounded-xl flex items-start gap-3 text-sm text-fg-soft">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <span className="text-fg font-medium">{approved.policy}</span> approved for {skuId} at {storeId} by{' '}
                {approved.actor} on {new Date(approved.timestamp).toLocaleString()}. It is saved in the Audit Trail.
              </span>
            </div>
          )}
          {approveError && (
            <div className="card p-4 rounded-xl text-sm text-rose-400">{approveError}</div>
          )}

          {/* Daily Trajectory Recharts Chart */}
          <div className="card p-5 sm:p-6 rounded-xl space-y-4">
            <h3 className="text-sm font-semibold text-fg">Daily stock level</h3>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.daily_trajectory}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                  <XAxis dataKey="date" stroke={chart.axis} tick={{ fontSize: 10 }} />
                  <YAxis stroke={chart.axis} tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} iconType="plainline" />
                  <Area
                    type="monotone"
                    dataKey="ending_stock"
                    name="Stock on hand"
                    stroke={chart.primary}
                    fillOpacity={0.16}
                    fill={chart.primary}
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="actual_demand"
                    name="Demand"
                    stroke={chart.warning}
                    strokeWidth={1.5}
                    dot={false}
                  />
                  <Line
                    type="stepAfter"
                    dataKey="lost_sales"
                    name="Lost Sales"
                    stroke={chart.negative}
                    strokeWidth={2}
                  />
                  <Line
                    type="stepAfter"
                    dataKey="orders_arrived"
                    name="Deliveries"
                    stroke={chart.positive}
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
