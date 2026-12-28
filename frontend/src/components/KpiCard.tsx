import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useCountUp } from './useCountUp';

type Tone = 'accent' | 'sage' | 'warning' | 'positive';

const TONE: Record<Tone, { chip: string; bar: string }> = {
  accent: { chip: 'bg-accent/10 text-accent', bar: 'bg-accent' },
  sage: { chip: 'bg-sage/15 text-sage', bar: 'bg-sage' },
  warning: { chip: 'bg-amber-500/15 text-amber-500', bar: 'bg-amber-500' },
  positive: { chip: 'bg-emerald-500/15 text-emerald-500', bar: 'bg-emerald-500' },
};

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
  /** Colour of the icon, the top stripe and the small chart. */
  tone?: Tone;
  /** Small bar chart under the figure, e.g. one bar per month. */
  spark?: number[];
  /** A 0–100 bar under the figure, e.g. a fill rate. */
  progress?: number;
  /** Makes the whole card a button, e.g. to open the page behind the figure. */
  onClick?: () => void;
  actionLabel?: string;
}

const Spark: React.FC<{ values: number[]; bar: string }> = ({ values, bar }) => {
  const max = Math.max(...values, 0) || 1;
  return (
    <div className="flex items-end gap-[3px] h-8" aria-hidden>
      {values.map((v, i) => (
        <div
          key={i}
          className={`flex-1 rounded-sm grow-y ${bar} ${i === values.length - 1 ? '' : 'opacity-30'}`}
          style={{ height: `${Math.max(8, (v / max) * 100)}%`, animationDelay: `${i * 25}ms` }}
        />
      ))}
    </div>
  );
};

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  numeric,
  format,
  delta,
  deltaType = 'neutral',
  icon,
  tone = 'accent',
  spark,
  progress,
  onClick,
  actionLabel = 'Open',
}) => {
  const animated = useCountUp(numeric ?? null);
  const shown = numeric !== undefined && numeric !== null && animated !== null && format ? format(animated) : value;
  const deltaColor =
    deltaType === 'positive' ? 'text-emerald-400' : deltaType === 'negative' ? 'text-rose-400' : 'text-muted';
  const t = TONE[tone];

  const body = (
    <>
      <span className={`absolute inset-x-0 top-0 h-1 ${t.bar}`} aria-hidden />
      <div className="flex items-center justify-between">
        <span className="eyebrow">{label}</span>
        {icon && (
          <div className={`w-9 h-9 rounded-xl ${t.chip} flex items-center justify-center transition-transform group-hover:scale-110 group-hover:-rotate-6`}>
            {icon}
          </div>
        )}
      </div>
      <div className="mt-3 flex-1 flex flex-col">
        <div className="font-serif text-[30px] leading-none text-fg tracking-tight tabular-nums">{shown}</div>
        {spark && spark.length > 1 && (
          <div className="mt-3">
            <Spark values={spark} bar={t.bar} />
          </div>
        )}
        {progress !== undefined && (
          <div className="mt-3 h-2 rounded-full bg-surface-2 overflow-hidden" aria-hidden>
            <div className={`h-full rounded-full grow-x ${t.bar}`} style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
          </div>
        )}
        <div className="flex items-end justify-between gap-2 mt-auto pt-2.5">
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

  const cls =
    'card relative overflow-hidden p-6 pt-7 rounded-2xl flex flex-col min-h-[168px] text-left w-full whitespace-normal';
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} group lift`}>
      {body}
    </button>
  ) : (
    <div className={`${cls} group`}>{body}</div>
  );
};
