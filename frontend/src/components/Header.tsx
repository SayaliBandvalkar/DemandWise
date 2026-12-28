import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Database, Menu, ShieldCheck, type LucideIcon } from 'lucide-react';
import { LogoMark } from './Logo';
import { api } from '../api/client';
import { DATASET_CHANGED_EVENT } from './Status';

interface HeaderProps {
  title: string;
  subtitle?: string;
  /** Opens the navigation drawer on phones and tablets. */
  onMenuClick?: () => void;
  /** Page icon and the section it belongs to, e.g. Modelling. */
  icon?: LucideIcon;
  section?: string;
}

type QualityState = 'checking' | 'valid' | 'invalid' | 'unavailable';

export const Header: React.FC<HeaderProps> = ({ title, subtitle, onMenuClick, icon: Icon, section }) => {
  // Shadow once the page scrolls, and a thin bar showing how far down you are.
  const [scrolled, setScrolled] = useState(false);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setScrolled(window.scrollY > 4);
      setProgress(max > 0 ? Math.min(1, window.scrollY / max) : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [title]);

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
      : { cls: 'border-line text-muted', icon: <ShieldCheck className="w-3.5 h-3.5" />, text: 'Validating…' };

  return (
    <header
      className={`bg-bg/90 backdrop-blur-md border-b sticky top-0 z-30 transition-shadow duration-300 ${
        scrolled ? 'border-line-strong shadow-[0_8px_24px_-16px_rgba(47,58,49,0.45)]' : 'border-line'
      }`}
    >
      {/* Same width and padding as the page content, so the title lines up with it */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 lg:h-[76px] flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onMenuClick}
          className="lg:hidden -ml-1.5 p-2 rounded-lg text-fg-soft hover:text-fg hover:bg-surface-2 shrink-0"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        {Icon ? (
          <span
            key={title}
            className="pop-in hidden sm:flex w-10 h-10 lg:w-11 lg:h-11 rounded-xl btn-gloss items-center justify-center shrink-0"
          >
            <Icon className="w-5 h-5" strokeWidth={1.9} />
          </span>
        ) : (
          <LogoMark size={28} className="lg:hidden shrink-0 hidden sm:block" />
        )}
        <div className="min-w-0">
          {section && section !== title && (
            <div className="hidden sm:block text-[10px] font-semibold uppercase tracking-[0.16em] text-accent/80 leading-none mb-1">
              {section}
            </div>
          )}
          <h1 className="text-lg sm:text-xl lg:text-[22px] font-medium text-fg leading-tight truncate">{title}</h1>
          {subtitle && <p className="hidden sm:block text-xs text-muted mt-0.5 truncate">{subtitle}</p>}
        </div>
      </div>

      <div className="flex items-center gap-2 lg:gap-2.5 text-xs shrink-0">
        {/* Active dataset indicator */}
        <div
          className="hidden md:flex px-3 py-1.5 rounded-full border border-line bg-surface/70 items-center gap-2 text-fg-soft max-w-[200px] xl:max-w-[260px] transition-colors hover:border-line-strong"
          title="Active dataset"
        >
          <Database className="w-3.5 h-3.5 text-accent shrink-0" strokeWidth={1.75} />
          <span className="font-mono text-[11px] text-fg truncate">{datasetName ?? 'No dataset loaded'}</span>
        </div>

        {/* Data validation badge (live result of /datasets/quality) */}
        <div
          className={`p-2 sm:px-3 sm:py-1.5 rounded-full border bg-surface/70 flex items-center gap-1.5 ${badge.cls}`}
          title={badge.text}
        >
          {badge.icon}
          <span className="hidden sm:inline">{badge.text}</span>
        </div>
      </div>
      </div>
      {/* Reading progress */}
      <div
        aria-hidden="true"
        className="absolute left-0 bottom-[-1px] h-[2px] bg-accent origin-left transition-transform duration-150"
        style={{ width: '100%', transform: `scaleX(${progress})` }}
      />
    </header>
  );
};
