/** Money is shown in Indian rupees with Indian digit grouping (e.g. ₹67,90,486). */
export const formatINR = (n: number, decimals = 0) =>
  `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
