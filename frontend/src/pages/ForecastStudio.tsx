import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { ForecastResponse } from '../types';
import { ErrorBanner, LoadingBlock, errorMessage } from '../components/Status';
import { Play, Loader2, Target, Percent, Scale, Trophy } from 'lucide-react';
import { KpiCard } from '../components/KpiCard';
import { ChartTooltip, formatDay } from '../components/ChartTooltip';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  ReferenceArea,
} from 'recharts';
import { chart } from '../theme';

export const ForecastStudio: React.FC = () => {
  const [allSeries, setAllSeries] = useState<string[]>(['Total']);
  const [selectedSeries, setSelectedSeries] = useState('Total');
  const [models, setModels] = useState<string[]>(['LightGBM', 'ExponentialSmoothing', 'Croston_SBA', 'SeasonalNaive', 'Naive']);
  const [selectedModel, setSelectedModel] = useState('LightGBM');
  const [horizon, setHorizon] = useState(14);
  const [forecastData, setForecastData] = useState<ForecastResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ranWith, setRanWith] = useState<{ series: string; model: string; horizon: number } | null>(null);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const handleRunForecast = useCallback(async (series: string, model: string, h: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.generateForecast(series, model, h);
      setForecastData(res);
      setRanWith({ series, model, horizon: h });
    } catch (err) {
      setError(`Forecast generation failed: ${errorMessage(err)}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    Promise.all([api.getHierarchySummary(), api.getModels()])
      .then(([h, m]) => {
        setAllSeries(h.all_series);
        if (m.length) setModels(m);
      })
      .catch((e) => setOptionsError(`Could not load series/model lists: ${errorMessage(e)}`));
    // Initial forecast with the default selection
    handleRunForecast('Total', 'LightGBM', 14);
  }, [handleRunForecast]);

  // Settings differ from what the chart currently shows
  const isStale =
    !!ranWith && (ranWith.series !== selectedSeries || ranWith.horizon !== horizon || ranWith.model !== selectedModel);

  // Merge historical tail and predictions for seamless charting
  const chartData: { date: string; history?: number; actual?: number | null; forecast?: number }[] = [];
  if (forecastData) {
    forecastData.historical_tail.forEach((h) => {
      chartData.push({
        date: h.date,
        history: h.demand,
      });
    });
    forecastData.predictions.forEach((p) => {
      chartData.push({
        date: p.date,
        actual: p.actual,
        forecast: p.forecast,
      });
    });
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 lg:space-y-8 max-w-7xl mx-auto">
      {/* Controls */}
      <div className="card p-5 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] gap-5 items-end">
        <div>
          <label className="text-xs font-medium text-fg-soft block mb-1.5">Series</label>
          <select
            value={selectedSeries}
            onChange={(e) => setSelectedSeries(e.target.value)}
            className="w-full bg-surface-2 border border-line rounded-lg p-2.5 text-xs text-fg focus:outline-none focus:border-accent"
          >
            {allSeries.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-xs font-medium text-fg-soft block mb-1.5">Model</label>
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="w-full bg-surface-2 border border-line rounded-lg p-2.5 text-xs text-fg focus:outline-none focus:border-accent"
          >
            {models.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div className="pb-1">
          <div className="flex justify-between text-xs font-medium text-fg-soft mb-2">
            <span>Days ahead</span>
            <span className="text-accent tabular-nums">{horizon}</span>
          </div>
          <input
            type="range"
            min={7}
            max={28}
            step={7}
            value={horizon}
            onChange={(e) => setHorizon(Number(e.target.value))}
            className="w-full accent-accent"
          />
        </div>

        <button
          onClick={() => handleRunForecast(selectedSeries, selectedModel, horizon)}
          disabled={loading}
          className="px-5 py-2.5 rounded-xl btn-gloss font-semibold text-xs flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
          <span>{loading ? 'Forecasting…' : 'Run forecast'}</span>
        </button>
      </div>

      {optionsError && <ErrorBanner message={optionsError} onDismiss={() => setOptionsError(null)} />}
      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => handleRunForecast(selectedSeries, selectedModel, horizon)}
          onDismiss={() => setError(null)}
        />
      )}
      {isStale && !loading && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs">
          Settings changed — click <strong>Run forecast</strong> to update. Showing{' '}
          {forecastData!.model_name} on {forecastData!.series_name}, {forecastData!.horizon} days.
        </div>
      )}

      {/* Accuracy */}
      {forecastData && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Average error"
            value={`${forecastData.metrics.mae}`}
            numeric={forecastData.metrics.mae}
            format={(n) => `${n.toFixed(1)} units`}
            delta="Off by this much per day"
            icon={<Target className="w-4 h-4" />}
          />
          <KpiCard
            label="Error %"
            value={`${forecastData.metrics.wape_pct}%`}
            numeric={forecastData.metrics.wape_pct}
            format={(n) => `${n.toFixed(1)}%`}
            delta={forecastData.metrics.wape_pct <= 15 ? 'Good accuracy' : 'Room to improve'}
            deltaType={forecastData.metrics.wape_pct <= 15 ? 'positive' : 'negative'}
            icon={<Percent className="w-4 h-4" />}
          />
          <KpiCard
            label="Bias"
            value={`${forecastData.metrics.norm_bias_pct}%`}
            numeric={forecastData.metrics.norm_bias_pct}
            format={(n) => `${n > 0 ? '+' : ''}${n.toFixed(1)}%`}
            delta={
              Math.abs(forecastData.metrics.norm_bias_pct) < 5
                ? 'Balanced: not too high or low'
                : forecastData.metrics.norm_bias_pct > 0
                  ? 'Runs too high'
                  : 'Runs too low'
            }
            deltaType={Math.abs(forecastData.metrics.norm_bias_pct) < 5 ? 'positive' : 'negative'}
            icon={<Scale className="w-4 h-4" />}
          />
          <KpiCard
            label="vs. simple forecast"
            value={`${forecastData.metrics.mase}`}
            numeric={forecastData.metrics.mase}
            format={(n) => n.toFixed(2)}
            delta={forecastData.metrics.mase < 1 ? 'Beats the simple method' : 'Worse than the simple method'}
            deltaType={forecastData.metrics.mase < 1 ? 'positive' : 'negative'}
            icon={<Trophy className="w-4 h-4" />}
          />
        </div>
      )}

      {/* Main Forecast Chart */}
      <div className="card p-5 sm:p-6 rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-fg">
              {forecastData ? `Forecast vs. actual · ${forecastData.series_name}` : 'Forecast vs. actual'}
            </h3>
            <p className="text-xs text-muted mt-0.5">
              {forecastData
                ? `${forecastData.model_name} · ${forecastData.horizon} days forecast from ${forecastData.test_start_date}, compared with what actually sold.`
                : 'Choose a series and model, then run the forecast.'}
            </p>
          </div>
        </div>

        <div className={`h-80 w-full transition-opacity ${loading && forecastData ? 'opacity-50' : ''}`}>
          {!forecastData ? (
            loading ? (
              <LoadingBlock message="Forecasting…" className="h-full" />
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-muted">No forecast yet.</div>
            )
          ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} opacity={0.5} />
              {forecastData.predictions.length > 0 && (
                <ReferenceArea
                  x1={forecastData.predictions[0].date}
                  x2={forecastData.predictions[forecastData.predictions.length - 1].date}
                  fill={chart.primary}
                  fillOpacity={0.06}
                  label={{ value: 'Forecast period', position: 'insideTop', fontSize: 11, fill: chart.primary }}
                />
              )}
              <XAxis dataKey="date" stroke={chart.axis} fontSize={10} tickFormatter={(d) => d.slice(5)} />
              <YAxis stroke={chart.axis} fontSize={11} />
              <Tooltip
                cursor={{ stroke: chart.axis, strokeDasharray: '4 4' }}
                content={(p) => <ChartTooltip {...p} labelFormat={formatDay} />}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
              <Line type="monotone" dataKey="history" stroke={chart.muted} strokeWidth={1.5} dot={false} name="History" />
              <Line type="monotone" dataKey="actual" stroke={chart.positive} strokeWidth={2.5} name="Actual" dot={{ r: 2.5 }} activeDot={{ r: 5, strokeWidth: 2, stroke: '#FBF8F2' }} />
              <Line type="monotone" dataKey="forecast" stroke={chart.primary} strokeWidth={2.5} strokeDasharray="4 4" name="Forecast" dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: '#FBF8F2' }} />
            </LineChart>
          </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
};
