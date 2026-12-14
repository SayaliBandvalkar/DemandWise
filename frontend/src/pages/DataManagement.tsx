import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { DataQualityResult, DatasetSummary } from '../types';
import { ErrorBanner, LoadingBlock, errorMessage, notifyDatasetChanged } from '../components/Status';
import { HierarchyOverview } from '../components/HierarchyOverview';
import { UploadCloud, RefreshCw, CheckCircle2, AlertCircle, AlertTriangle, Info, FileSpreadsheet, Package, Store, CalendarRange } from 'lucide-react';
import { KpiCard } from '../components/KpiCard';
import { useToast } from '../components/Toast';

const countCls = (n: number | undefined) => (n ? 'text-rose-400' : 'text-emerald-400');

export const DataManagement: React.FC = () => {
  const toast = useToast();
  const [dragging, setDragging] = useState(false);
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
      toast('Sample data loaded.');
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
    if (file) await uploadFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (uploading || generating) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setActionError('Please drop a .csv file.');
      return;
    }
    uploadFile(file);
  };

  const uploadFile = async (file: File) => {
    setActionError(null);
    setActionSuccess(null);
    setUploading(true);

    try {
      await api.uploadDataset(file);
      setActionSuccess(`Successfully uploaded and validated ${file.name}`);
      toast(`${file.name} uploaded and checked.`);
      notifyDatasetChanged();
      await loadData();
    } catch (err) {
      setActionError(errorMessage(err, 'Upload failed'));
    } finally {
      setUploading(false);
    }
  };

  const errorIssues = quality?.issues.filter((i) => i.severity === 'ERROR') ?? [];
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
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 lg:space-y-8 max-w-7xl mx-auto">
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
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`card p-6 sm:p-8 rounded-xl border-dashed border-2 transition-all text-center ${
          dragging ? '!border-accent bg-accent/5 scale-[1.01]' : 'border-line hover:border-accent/40'
        }`}
      >
        <span
          className={`w-14 h-14 rounded-2xl bg-accent/10 flex items-center justify-center mx-auto mb-3 transition-transform ${
            dragging ? 'scale-110 -translate-y-1' : ''
          }`}
        >
          <UploadCloud className="w-7 h-7 text-accent" />
        </span>
        <h3 className="text-sm font-semibold text-fg">{dragging ? 'Drop the file to upload it' : 'Drag a CSV here, or choose a file'}</h3>
        <p className="text-xs text-muted mt-1 max-w-md mx-auto">
          A CSV with columns: date, sku_id, category, store_id, region, units_sold, unit_price, unit_cost
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        <label
          className={`inline-block px-4 py-2 rounded-lg btn-gloss text-xs font-semibold ${
            uploading || generating ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          {uploading ? 'Uploading…' : 'Choose CSV file'}
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            onChange={handleFileUpload}
            disabled={uploading || generating}
            className="hidden"
          />
        </label>
          <button
            onClick={handleGenerate}
            disabled={generating || uploading}
            className="px-4 py-2 rounded-lg btn-soft text-fg-soft text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
            <span>{generating ? 'Creating…' : 'Use sample data'}</span>
          </button>
        </div>
      </div>

      {loadError && <ErrorBanner message={loadError} onRetry={loadData} />}
      {loading && !summary && !loadError && <LoadingBlock message="Loading dataset…" />}

      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Sales records"
            value={summary.total_records}
            numeric={summary.total_records}
            format={(n) => Math.round(n).toLocaleString('en-IN')}
            delta="One row per product, store and day"
            icon={<FileSpreadsheet className="w-4 h-4" />}
          />
          <KpiCard
            label="Products"
            value={summary.num_skus}
            numeric={summary.num_skus}
            format={(n) => Math.round(n).toString()}
            delta={`${summary.num_categories} categories`}
            icon={<Package className="w-4 h-4" />}
          />
          <KpiCard
            label="Stores"
            value={summary.num_stores}
            numeric={summary.num_stores}
            format={(n) => Math.round(n).toString()}
            delta={`${summary.num_regions} regions`}
            icon={<Store className="w-4 h-4" />}
          />
          <KpiCard
            label="Days with no sales"
            value={`${summary.zero_demand_percentage}%`}
            numeric={summary.zero_demand_percentage}
            format={(n) => `${n.toFixed(1)}%`}
            delta={`${summary.date_min} – ${summary.date_max}`}
            icon={<CalendarRange className="w-4 h-4" />}
          />
        </div>
      )}

      {/* Dataset Metadata & Quality Diagnostics Grid */}
      {(summary || quality) && (
        <div className={`grid grid-cols-1 md:grid-cols-2 gap-6 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {/* Active Dataset Stats */}
          <div className="card p-6 rounded-xl space-y-4">
            <h3 className="text-sm font-semibold text-fg tracking-tight border-b border-line pb-3">Current dataset</h3>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="col-span-2">
                <span className="text-muted block">File</span>
                <span className="font-mono text-fg break-all">{summary?.source_name || '-'}</span>
              </div>
              <div>
                <span className="text-muted block">Rows</span>
                <span className="font-semibold text-fg text-sm">{summary ? summary.total_records.toLocaleString() : '-'}</span>
              </div>
              <div>
                <span className="text-muted block">Dates</span>
                <span className="font-semibold text-fg">{summary ? `${summary.date_min} – ${summary.date_max}` : '-'}</span>
              </div>
              <div>
                <span className="text-muted block">Structure</span>
                <span className="font-semibold text-fg">
                  {summary
                    ? `${summary.num_regions} regions · ${summary.num_stores} stores · ${summary.num_categories} categories · ${summary.num_skus} SKUs`
                    : '-'}
                </span>
              </div>
              <div>
                <span className="text-muted block">Product × store series</span>
                <span className="font-semibold text-fg text-sm">
                  {summary ? `${summary.num_skus * summary.num_stores} series` : '-'}
                </span>
              </div>
              <div>
                <span className="text-muted block">Days with no sales</span>
                <span className="font-semibold text-fg">{summary ? `${summary.zero_demand_percentage}%` : '-'}</span>
              </div>
            </div>
          </div>

          {/* Validation Scorecard */}
          <div className="card p-6 rounded-xl space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h3 className="text-sm font-semibold text-fg tracking-tight">Data checks</h3>
              {quality && (
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                    quality.is_valid
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {quality.is_valid ? (integrityOk ? 'All good' : 'Passed with warnings') : 'Needs attention'}
                </span>
              )}
            </div>

            {quality ? (
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-line">
                  <span className="text-muted">Negative quantities</span>
                  <span className={`font-mono font-semibold ${countCls(quality.negative_quantity_count)}`}>
                    {quality.negative_quantity_count}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-line">
                  <span className="text-muted">Duplicate rows</span>
                  <span className={`font-mono font-semibold ${countCls(quality.duplicate_rows_count)}`}>
                    {quality.duplicate_rows_count}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-line">
                  <span className="text-muted">Missing dates</span>
                  <span className={`font-mono font-semibold ${countCls(quality.missing_dates_count)}`}>
                    {quality.missing_dates_count}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-muted">Missing values</span>
                  <span className={`font-mono font-semibold ${countCls(missingValueTotal)}`}>{missingValueTotal}</span>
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
                            : 'bg-surface-2 border-line text-fg-soft'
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
              <p className="text-xs text-muted">Checks unavailable.</p>
            )}
          </div>
        </div>
      )}

      {/* Dataset structure (formerly the Hierarchy page) */}
      <HierarchyOverview />
    </div>
  );
};
