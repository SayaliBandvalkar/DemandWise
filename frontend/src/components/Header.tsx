import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Database, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import { DATASET_CHANGED_EVENT } from './Status';

interface HeaderProps {
  title: string;
  subtitle?: string;
}

type QualityState = 'checking' | 'valid' | 'invalid' | 'unavailable';

export const Header: React.FC<HeaderProps> = ({ title, subtitle }) => {
  const [datasetName, setDatasetName] = useState<string | null>(null);
  const [quality, setQuality] = useState<QualityState>('checking');
  const [issueCount, setIssueCount] = useState(0);

  const refresh = useCallback(() => {
    api
      .getDatasetSummary()
      .then((s) => setDatasetName(s.source_name || s.file_path.split(/[\\/]/).pop() || s.name))
      .catch(() => setDatasetName(null));
    setQuality('checking');
    api
      .getDataQuality()
      .then((q) => {
        setQuality(q.is_valid ? 'valid' : 'invalid');
        setIssueCount(q.issues.filter((i) => i.severity === 'ERROR').length);
      })
      .catch(() => setQuality('unavailable'));
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener(DATASET_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(DATASET_CHANGED_EVENT, refresh);
  }, [refresh]);

  const badge =
    quality === 'valid'
      ? { cls: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400', icon: <ShieldCheck className="w-3.5 h-3.5" />, text: 'Data Validated' }
      : quality === 'invalid'
      ? {
          cls: 'bg-rose-500/10 border-rose-500/30 text-rose-400',
          icon: <AlertTriangle className="w-3.5 h-3.5" />,
          text: `Validation Failed${issueCount ? ` (${issueCount})` : ''}`,
        }
      : quality === 'unavailable'
      ? { cls: 'bg-amber-500/10 border-amber-500/30 text-amber-400', icon: <AlertTriangle className="w-3.5 h-3.5" />, text: 'Validation Unavailable' }
      : { cls: 'bg-navy-800 border-white/10 text-slate-400', icon: <ShieldCheck className="w-3.5 h-3.5" />, text: 'Validating…' };

  return (
    <header className="bg-navy-900/80 backdrop-blur-md border-b border-white/10 px-8 py-4 flex items-center justify-between sticky top-0 z-30">
      <div>
        <h1 className="text-xl font-bold text-white tracking-tight flex items-center space-x-3">
          <span>{title}</span>
        </h1>
        {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
      </div>

      <div className="flex items-center space-x-3 text-xs">
        {/* Active dataset indicator */}
        <div
          className="px-3 py-1.5 rounded-lg bg-navy-800 border border-white/10 flex items-center space-x-2 text-slate-300 max-w-[260px]"
          title="Active dataset"
        >
          <Database className="w-3.5 h-3.5 text-cyan shrink-0" />
          <span className="font-mono text-[11px] text-slate-200 truncate">{datasetName ?? 'No dataset loaded'}</span>
        </div>

        {/* Data validation badge (live result of /datasets/quality) */}
        <div className={`px-3 py-1.5 rounded-lg border flex items-center space-x-1.5 font-medium ${badge.cls}`}>
          {badge.icon}
          <span>{badge.text}</span>
        </div>
      </div>
    </header>
  );
};
