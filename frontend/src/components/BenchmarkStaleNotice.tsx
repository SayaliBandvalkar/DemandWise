import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { BenchmarkResults, HierarchySummary } from '../types';

/**
 * True when the stored benchmark results were produced on a hierarchy of a
 * different shape than the one currently loaded (e.g. after an upload).
 */
export const isBenchmarkStale = (b: BenchmarkResults | null, h: HierarchySummary | null) =>
  !!(b?.dataset && h && (b.dataset.total_series !== h.m_total_series || b.dataset.bottom_series !== h.k_bottom_series));

export const BenchmarkStaleNotice: React.FC<{ benchmarks: BenchmarkResults | null; hierarchy: HierarchySummary | null }> = ({
  benchmarks,
  hierarchy,
}) => {
  if (!isBenchmarkStale(benchmarks, hierarchy)) return null;
  const d = benchmarks!.dataset!;
  return (
    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs flex items-start space-x-2">
      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
      <span>
        These benchmark results were generated on a different dataset ({d.total_series} series / {d.bottom_series} bottom) than
        the one currently loaded ({hierarchy!.m_total_series} / {hierarchy!.k_bottom_series}). Re-run the benchmark suite{' '}
        <code className="font-mono">python -m demandwise.experiments.benchmark</code> to refresh them.
      </span>
    </div>
  );
};
