import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { DataQualityResult, DatasetSummary } from '../types';
import { ErrorBanner, LoadingBlock, errorMessage, notifyDatasetChanged } from '../components/Status';
import { Database, UploadCloud, RefreshCw, CheckCircle2, AlertCircle, AlertTriangle, Info } from 'lucide-react';

const countCls = (n: number | undefined) => (n ? 'text-rose-400' : 'text-emerald-400');

export const DataManagement: React.FC = () => {
  const [summary, setSummary] = useState<DatasetSummary | null>(null);
  const [quality, setQuality] = useState<DataQualityResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [s, q] = await Promise.all([api.getDatasetSummary(), api.getDataQuality()]);
      setSummary(s);
      setQuality(q);
    } catch (e) {
      setLoadError(errorMessage(e, 'Failed to load dataset information'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerate = async () => {
    const skus = summary?.num_skus ?? 12;
    const stores = summary?.num_stores ?? 4;
    const regions = Math.min(summary?.num_regions ?? 2, stores);
    const ok = window.confirm(
      `This replaces the active dataset (${summary?.source_name || 'retail_hierarchy.csv'}) with a new synthetic ` +
        `sample: ${skus} SKUs × ${stores} stores across ${regions} regions, one year of daily data.\n\n` +
        'Store, region and SKU names and the date range will differ from the current data, and stored benchmark ' +
        'results will no longer match until the benchmark suite is re-run.\n\nContinue?'
    );
    if (!ok) return;

    setGenerating(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await api.generateDemo(skus, stores, regions, 42);
      setActionSuccess(`Generated a synthetic dataset with ${skus} SKUs, ${stores} stores and ${regions} regions.`);
      notifyDatasetChanged();
      await loadData();
    } catch (e) {
      setActionError(`Generation failed: ${errorMessage(e)}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset so selecting the same file again still triggers onChange.
    e.target.value = '';
    if (!file) return;
    setActionError(null);
    setActionSuccess(null);
    setUploading(true);

    try {
      await api.uploadDataset(file);
      setActionSuccess(`Successfully uploaded and validated ${file.name}`);
      notifyDatasetChanged();
      await loadData();
    } catch (err) {
      setActionError(errorMessage(err, 'Upload failed'));
    } finally {
      setUploading(false);
    }
  };

  const errorIssues = quality?.issues.filter((i) => i.severity === 'ERROR') ?? [];
  const otherIssues = quality?.issues.filter((i) => i.severity !== 'ERROR') ?? [];
  const missingValueTotal = quality ? Object.values(quality.missing_values).reduce((a, b) => a + b, 0) : 0;
  const integrityOk =
    !!quality &&
    quality.is_valid &&
    errorIssues.length === 0 &&
    quality.negative_quantity_count === 0 &&
    quality.duplicate_rows_count === 0 &&
    quality.missing_dates_count === 0 &&
    missingValueTotal === 0;

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Top Banner & Generation Actions */}
      <div className="glass-panel p-6 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center space-x-2">
            <Database className="w-5 h-5 text-cyan" />
            <span>Dataset Controls & Ingestion</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Manage the active retail hierarchy dataset or replace it with a deterministic synthetic sample.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={handleGenerate}
            disabled={generating || uploading}
            className="px-4 py-2.5 rounded-lg bg-navy-700 hover:bg-navy-600 border border-white/10 text-cyan text-xs font-semibold flex items-center space-x-2 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
            <span>{generating ? 'Generating…' : 'Generate Synthetic Sample'}</span>
          </button>
        </div>
      </div>

      {actionError && <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />}
      {actionSuccess && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400 text-xs flex items-center justify-between">
          <span className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{actionSuccess}</span>
          </span>
          <button onClick={() => setActionSuccess(null)} aria-label="Dismiss" className="hover:text-emerald-300">
            ✕
          </button>
        </div>
      )}

      {/* Upload Zone */}
      <div className="glass-panel p-6 rounded-2xl border-dashed border-2 border-white/10 hover:border-cyan/40 transition-all text-center">
        <UploadCloud className="w-8 h-8 text-cyan mx-auto mb-2" />
        <h3 className="text-sm font-bold text-white">Upload Custom Retail CSV</h3>
        <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
          File must contain mandatory fields:{' '}
          <code>date, sku_id, category, store_id, region, units_sold, unit_price, unit_cost</code>
        </p>
        <label
          className={`mt-4 inline-block px-4 py-2 rounded-lg bg-cyan text-navy-950 text-xs font-bold transition ${
            uploading || generating ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-cyan/90'
          }`}
        >
          {uploading ? 'Uploading & validating…' : 'Browse CSV File'}
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            onChange={handleFileUpload}
            disabled={uploading || generating}
            className="hidden"
          />
        </label>
      </div>

      {loadError && <ErrorBanner message={loadError} onRetry={loadData} />}
      {loading && !summary && !loadError && <LoadingBlock message="Loading dataset diagnostics…" />}

      {/* Dataset Metadata & Quality Diagnostics Grid */}
      {(summary || quality) && (
        <div className={`grid grid-cols-1 md:grid-cols-2 gap-6 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {/* Active Dataset Stats */}
          <div className="glass-panel p-6 rounded-2xl space-y-4">
            <h3 className="text-sm font-bold text-white tracking-tight border-b border-white/10 pb-3">Active Dataset Properties</h3>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="col-span-2">
                <span className="text-slate-400 block">Source:</span>
                <span className="font-mono text-white break-all">{summary?.source_name || '-'}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Total Records:</span>
                <span className="font-semibold text-white text-sm">{summary ? summary.total_records.toLocaleString() : '-'}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Date Range:</span>
                <span className="font-semibold text-white">{summary ? `${summary.date_min} to ${summary.date_max}` : '-'}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Hierarchy Shape:</span>
                <span className="font-semibold text-white">
                  {summary
                    ? `${summary.num_regions} regions · ${summary.num_stores} stores · ${summary.num_categories} categories · ${summary.num_skus} SKUs`
                    : '-'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Bottom SKU x Store Series:</span>
                <span className="font-semibold text-cyan text-sm">
                  {summary ? `${summary.num_skus * summary.num_stores} series` : '-'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Zero-Demand Sparsity:</span>
                <span className="font-semibold text-white">{summary ? `${summary.zero_demand_percentage}%` : '-'}</span>
              </div>
            </div>
          </div>

          {/* Validation Scorecard */}
          <div className="glass-panel p-6 rounded-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-sm font-bold text-white tracking-tight">Data Quality & Schema Diagnostics</h3>
              {quality && (
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                    quality.is_valid
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {quality.is_valid ? 'Schema Validated' : 'Validation Error'}
                </span>
              )}
            </div>

            {quality ? (
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-400">Negative Quantity Violations:</span>
                  <span className={`font-mono font-semibold ${countCls(quality.negative_quantity_count)}`}>
                    {quality.negative_quantity_count}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-400">Duplicate Primary Keys:</span>
                  <span className={`font-mono font-semibold ${countCls(quality.duplicate_rows_count)}`}>
                    {quality.duplicate_rows_count}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-400">Missing Date Slots:</span>
                  <span className={`font-mono font-semibold ${countCls(quality.missing_dates_count)}`}>
                    {quality.missing_dates_count}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-400">Missing Values:</span>
                  <span className={`font-mono font-semibold ${countCls(missingValueTotal)}`}>{missingValueTotal}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-400">Integrity Status:</span>
                  <span className={`font-semibold ${integrityOk ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {integrityOk
                      ? 'All checks passed'
                      : `${errorIssues.length} error(s), ${otherIssues.length} warning(s)`}
                  </span>
                </div>

                {quality.issues.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {quality.issues.map((issue, i) => (
                      <li
                        key={i}
                        className={`flex items-start space-x-2 p-2 rounded-lg border ${
                          issue.severity === 'ERROR'
                            ? 'bg-rose-500/10 border-rose-500/20 text-rose-300'
                            : issue.severity === 'WARNING'
                            ? 'bg-amber-500/10 border-amber-500/20 text-amber-300'
                            : 'bg-navy-800/60 border-white/5 text-slate-300'
                        }`}
                      >
                        {issue.severity === 'ERROR' ? (
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        ) : issue.severity === 'WARNING' ? (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        ) : (
                          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        )}
                        <span>
                          {issue.field && <span className="font-mono">{issue.field}: </span>}
                          {issue.message}
                          {issue.count !== undefined && ` (${issue.count})`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Quality diagnostics unavailable.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
