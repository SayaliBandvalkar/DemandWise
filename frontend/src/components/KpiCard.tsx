import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useCountUp } from './useCountUp';

interface KpiCardProps {
  label: string;
  /** Shown as-is when `numeric` is not given. */
  value: string | number;
  /** When given, the figure counts up to this number and is shown with `format`. */
  numeric?: number | null;
  format?: (n: number) => string;
  delta?: string;
  deltaType?: 'positive' | 'negative' | 'neutral';
  icon?: React.ReactNode;
  /** Makes the whole card a button, e.g. to open the page behind the figure. */
  onClick?: () => void;
  actionLabel?: string;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  numeric,
  format,
  delta,
  deltaType = 'neutral',
  icon,
  onClick,
  actionLabel = 'Open',
}) => {
  const animated = useCountUp(numeric ?? null);
  const shown = numeric !== undefined && numeric !== null && animated !== null && format ? format(animated) : value;
  const deltaColor =
    deltaType === 'positive' ? 'text-emerald-400' : deltaType === 'negative' ? 'text-rose-400' : 'text-muted';

  const body = (
    <>
      <div className="flex items-center justify-between">
        <span className="eyebrow">{label}</span>
        {icon && (
          <div className="w-8 h-8 rounded-lg bg-accent/10 text-accent flex items-center justify-center transition-transform group-hover:scale-110">
            {icon}
          </div>
        )}
      </div>
      <div className="mt-4">
        <div className="font-serif text-[28px] leading-none text-fg tracking-tight tabular-nums">{shown}</div>
        <div className="flex items-end justify-between gap-2 mt-2.5">
          {delta ? <div className={`text-xs ${deltaColor}`}>{delta}</div> : <span />}
          {onClick && (
            <span className="text-[11px] font-medium text-accent flex items-center gap-0.5 opacity-0 -translate-x-1 transition-all group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100">
              {actionLabel} <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          )}
        </div>
      </div>
    </>
  );

  const cls = 'card p-6 rounded-xl flex flex-col justify-between min-h-[136px] text-left w-full whitespace-normal';
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} group lift`}>
      {body}
    </button>
  ) : (
    <div className={`${cls} group`}>{body}</div>
  );
};
