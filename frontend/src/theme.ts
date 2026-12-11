/**
 * Chart colours (Recharts needs raw values, not Tailwind classes).
 * Mirrors the CSS variables in src/index.css ("Sage & Terracotta").
 */
export const chart = {
  primary: '#C0714F', // terracotta — main series
  primarySoft: '#E0A688', // light clay
  secondary: '#7F9A79', // sage — comparison series
  tertiary: '#8E6E8C', // dusty plum
  positive: '#4F7F4B',
  negative: '#B24A3D',
  warning: '#A47825',
  muted: '#A39E92', // history / context lines
  axis: '#8A8F84',
  grid: '#E4DED2',
  text: '#2F3A31',
} as const;

export const tooltipStyle = {
  backgroundColor: '#FBF8F2',
  border: '1px solid #DED7C9',
  borderRadius: '10px',
  color: chart.text,
  fontSize: '12px',
  boxShadow: '0 10px 30px -14px rgba(47, 58, 49, 0.35)',
} as const;
