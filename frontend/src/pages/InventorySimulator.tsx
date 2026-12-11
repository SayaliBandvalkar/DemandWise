import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { HierarchySummary, InventorySimResponse, PolicySummary } from '../types';
import { Loader2, Package, Play, ShieldAlert, DollarSign, TrendingDown, RefreshCw, BarChart2, ShieldCheck, TrendingUp, Settings2 } from 'lucide-react';
import {
  LineChart,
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
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="card p-6 rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-medium text-white flex items-center space-x-2">
            <Package className="w-5 h-5 text-gold" />
            <span>Downstream Inventory Decision Simulation</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Evaluate (s, S) replenishment policies across Baseline, Forecast-Driven, and Uncertainty-Aware safety stock models.
          </p>
        </div>

        <button
          onClick={handleSimulate}
          disabled={loading}
          className="px-5 py-2.5 rounded-xl bg-gold text-ink-950 font-bold text-xs flex items-center space-x-2 hover:bg-gold/90 transition disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
          <span>{loading ? 'Simulating Policy Runs...' : 'Run Simulation'}</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center space-x-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Control Parameters Grid */}
      <div className="card p-6 rounded-xl space-y-6">
        <h3 className="text-xs font-bold text-white uppercase tracking-wider border-b border-white/10 pb-3 flex items-center space-x-2">
          <RefreshCw className="w-4 h-4 text-gold" />
          <span>Simulation Parameters & Operational Costs</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-2">Target SKU</label>
            <select
              value={skuId}
              onChange={(e) => setSkuId(e.target.value)}
              className="w-full bg-ink-800 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-gold"
            >
              {skuOptions.map((id) => (
                <option key={id} value={id}>{id}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-2">Store Location</label>
            <select
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
              className="w-full bg-ink-800 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-gold"
            >
              {storeOptions.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-300 mb-2">
              <span>Lead Time (Days)</span>
              <span className="text-gold font-mono">{leadTime}d</span>
            </div>
            <input
              type="range"
              min="1"
              max="21"
              value={leadTime}
              onChange={(e) => setLeadTime(Number(e.target.value))}
              className="w-full accent-gold bg-ink-800"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-300 mb-2">
              <span>Review Period (Days)</span>
              <span className="text-gold font-mono">{reviewPeriod}d</span>
            </div>
            <input
              type="range"
              min="1"
              max="14"
              value={reviewPeriod}
              onChange={(e) => setReviewPeriod(Number(e.target.value))}
              className="w-full accent-gold bg-ink-800"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-300 mb-2">
              <span>Target Service Level</span>
              <span className="text-gold font-mono">{(serviceLevel * 100).toFixed(0)}%</span>
            </div>
            <input
              type="range"
              min="0.80"
              max="0.99"
              step="0.01"
              value={serviceLevel}
              onChange={(e) => setServiceLevel(Number(e.target.value))}
              className="w-full accent-gold bg-ink-800"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-300 mb-2">
              <span>Holding Cost ($/unit/day)</span>
              <span className="text-gold font-mono">${holdingCost.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0.01"
              max="0.20"
              step="0.01"
              value={holdingCost}
              onChange={(e) => setHoldingCost(Number(e.target.value))}
              className="w-full accent-gold bg-ink-800"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-300 mb-2">
              <span>Stockout Penalty ($/unit)</span>
              <span className="text-rose-400 font-mono">${stockoutPenalty.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="2.0"
              max="50.0"
              step="1.0"
              value={stockoutPenalty}
              onChange={(e) => setStockoutPenalty(Number(e.target.value))}
              className="w-full accent-gold bg-ink-800"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-300 mb-2">
              <span>Fixed Order Cost ($/order)</span>
              <span className="text-gold font-mono">${orderingCost.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="5.0"
              max="50.0"
              step="2.5"
              value={orderingCost}
              onChange={(e) => setOrderingCost(Number(e.target.value))}
              className="w-full accent-gold bg-ink-800"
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
                  className={`card relative p-6 rounded-xl ${isUncertainty ? '!border-gold/40' : ''}`}
                >
                  {isUncertainty && <span className="absolute inset-x-6 top-0 h-px bg-gold/70" aria-hidden />}
                  <div className="flex items-center justify-between mb-4">
                    <span className={`eyebrow flex items-center gap-2 ${isUncertainty ? '!text-gold' : ''}`}>
                      <PolicyIcon className="w-3.5 h-3.5" strokeWidth={1.75} />
                      {isUncertainty ? 'Uncertainty-Aware' : isForecast ? 'Forecast-Driven' : 'Static Baseline'}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] border ${
                      p.fill_rate_pct >= serviceLevel * 98 ? 'border-emerald-500/30 text-emerald-300' : 'border-amber-500/30 text-amber-300'
                    }`}>
                      {p.fill_rate_pct.toFixed(1)}% Fill Rate
                    </span>
                  </div>

                  <div className="font-serif text-[26px] leading-tight text-white mb-4">
                    ${p.total_cost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    <span className="font-sans text-xs font-normal text-slate-400 block mt-1">Total incurred cost</span>
                  </div>

                  <div className="space-y-2.5 text-xs border-t border-white/10 pt-4 text-slate-300">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Fulfilled Demand:</span>
                      <span className="tabular-nums text-white">{p.fulfilled_units.toFixed(0)} / {p.total_demand.toFixed(0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Lost Sales (Stockouts):</span>
                      <span className={`tabular-nums ${p.lost_sales > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                        {p.lost_sales.toFixed(1)} units ({p.stockout_days} days)
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Orders Placed:</span>
                      <span className="tabular-nums text-white">{p.orders_placed}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Holding Costs:</span>
                      <span className="tabular-nums text-gold">${p.holding_cost.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Stockout Costs:</span>
                      <span className="tabular-nums text-rose-400">${p.stockout_cost.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Daily Trajectory Recharts Chart */}
          <div className="card p-6 rounded-xl space-y-4">
            <h3 className="text-sm font-semibold text-white flex items-center space-x-2">
              <BarChart2 className="w-4 h-4 text-gold" />
              <span>Simulated Daily On-Hand Stock & Pipeline Trajectory</span>
            </h3>
            <p className="text-xs text-slate-400">
              Daily discrete-event inventory trace showing actual demand consumption, arrivals of lead-time orders, and safety stock buffers.
            </p>

            <div className="h-80 w-full pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.daily_trajectory}>
                  <defs>
                    <linearGradient id="stockGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={chart.primary} stopOpacity={0.4} />
                      <stop offset="95%" stopColor={chart.primary} stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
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
                    name="On-Hand Ending Stock"
                    stroke={chart.primary}
                    fillOpacity={1}
                    fill="url(#stockGrad)"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="actual_demand"
                    name="Actual Daily Demand"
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
                    name="Orders Arrived"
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
