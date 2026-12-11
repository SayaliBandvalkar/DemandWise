import React from 'react';

interface KpiCardProps {
  label: string;
  value: string | number;
  delta?: string;
  deltaType?: 'positive' | 'negative' | 'neutral';
  icon?: React.ReactNode;
}

export const KpiCard: React.FC<KpiCardProps> = ({ label, value, delta, deltaType = 'neutral', icon }) => {
  const deltaColor =
    deltaType === 'positive' ? 'text-emerald-400' : deltaType === 'negative' ? 'text-rose-400' : 'text-slate-400';

  return (
    <div className="card p-6 rounded-xl flex flex-col justify-between min-h-[136px]">
      <div className="flex items-center justify-between">
        <span className="eyebrow">{label}</span>
        {icon && <div className="text-gold/80">{icon}</div>}
      </div>
      <div className="mt-4">
        <div className="font-serif text-[28px] leading-none text-white tracking-tight">{value}</div>
        {delta && <div className={`text-xs mt-2.5 ${deltaColor}`}>{delta}</div>}
      </div>
    </div>
  );
};
