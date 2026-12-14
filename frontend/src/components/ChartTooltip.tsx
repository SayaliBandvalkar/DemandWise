import React from 'react';

interface Entry {
  name?: unknown;
  value?: unknown;
  color?: string;
  stroke?: string;
  fill?: string;
  dataKey?: unknown;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: readonly Entry[];
  label?: unknown;
  /** Format each value (default: whole numbers with Indian digit grouping). */
  format?: (value: number, entry: Entry) => string;
  /** Format the heading (the x value). */
  labelFormat?: (label: string) => string;
}

const defaultFormat = (v: number) => Math.round(v).toLocaleString('en-IN');

/** Tidy tooltip used by every chart: a heading, then one coloured row per series. */
export const ChartTooltip: React.FC<ChartTooltipProps> = ({ active, payload, label, format = defaultFormat, labelFormat }) => {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p) => p.value !== null && p.value !== undefined && p.value !== '');
  if (!rows.length) return null;
  return (
    <div className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs shadow-[0_10px_30px_-14px_rgba(47,58,49,0.35)] min-w-[150px]">
      {label !== undefined && (
        <div className="font-semibold text-fg mb-1.5">{labelFormat ? labelFormat(String(label)) : String(label)}</div>
      )}
      <div className="space-y-1">
        {rows.map((p) => {
          const raw = p.value;
          const text = Array.isArray(raw)
            ? raw.map((v) => (typeof v === 'number' ? format(v, p) : String(v))).join(' – ')
            : typeof raw === 'number'
              ? format(raw, p)
              : String(raw);
          return (
            <div key={String(p.dataKey ?? p.name)} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-fg-soft">
                <span className="w-2 h-2 rounded-full" style={{ background: p.color || p.stroke || p.fill }} />
                {String(p.name ?? '')}
              </span>
              <span className="font-medium text-fg tabular-nums">{text}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** '2023-12-04' → '4 Dec 2023'. */
export const formatDay = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};
