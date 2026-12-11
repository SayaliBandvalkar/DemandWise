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
      ? { cls: 'border-emerald-500/25 text-emerald-300', icon: <ShieldCheck className="w-3.5 h-3.5" />, text: 'Data validated' }
      : quality === 'invalid'
      ? {
          cls: 'border-rose-500/30 text-rose-300',
          icon: <AlertTriangle className="w-3.5 h-3.5" />,
          text: `Validation Failed${issueCount ? ` (${issueCount})` : ''}`,
        }
      : quality === 'unavailable'
      ? { cls: 'border-amber-500/30 text-amber-300', icon: <AlertTriangle className="w-3.5 h-3.5" />, text: 'Validation unavailable' }
      : { cls: 'border-white/10 text-slate-400', icon: <ShieldCheck className="w-3.5 h-3.5" />, text: 'Validating…' };

  return (
    <header className="bg-ink-900/85 backdrop-blur-md border-b border-white/[0.06] px-10 h-[76px] flex items-center justify-between sticky top-0 z-30">
      <div className="min-w-0">
        <h1 className="text-[22px] font-medium text-white leading-tight truncate">{title}</h1>
        {subtitle && <p className="text-xs text-slate-400 mt-0.5 truncate">{subtitle}</p>}
      </div>

      <div className="flex items-center gap-2.5 text-xs shrink-0 pl-6">
        {/* Active dataset indicator */}
        <div
          className="px-3 py-1.5 rounded-full border border-white/10 flex items-center gap-2 text-slate-300 max-w-[260px]"
          title="Active dataset"
        >
          <Database className="w-3.5 h-3.5 text-gold shrink-0" strokeWidth={1.75} />
          <span className="font-mono text-[11px] text-slate-200 truncate">{datasetName ?? 'No dataset loaded'}</span>
        </div>

        {/* Data validation badge (live result of /datasets/quality) */}
        <div className={`px-3 py-1.5 rounded-full border flex items-center gap-1.5 ${badge.cls}`}>
          {badge.icon}
          <span>{badge.text}</span>
        </div>
      </div>
    </header>
  );
};
