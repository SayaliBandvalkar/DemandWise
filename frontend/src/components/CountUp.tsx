import React from 'react';
import { useCountUp } from './useCountUp';

/** A number that counts up to `value` when it appears or changes. */
export const CountUp: React.FC<{ value: number; format?: (n: number) => string; className?: string }> = ({
  value,
  format = (n) => Math.round(n).toLocaleString('en-IN'),
  className,
}) => {
  const shown = useCountUp(value);
  return <span className={`tabular-nums ${className ?? ''}`}>{format(shown ?? value)}</span>;
};
