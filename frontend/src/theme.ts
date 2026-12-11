/**
 * Chart colours (Recharts needs raw values, not Tailwind classes).
 * Mirrors the tokens in tailwind.config.js.
 */
export const chart = {
  primary: '#C8A96A', // gold — main series
  primarySoft: '#E3CFA3',
  secondary: '#7E9CB8', // muted steel blue — comparison series
  tertiary: '#A99BC4', // dusty mauve
  positive: '#8FB088', // sage
  negative: '#D08A7C', // terracotta
  warning: '#D9B26A', // ochre
  muted: '#9C978D', // history / context lines
  axis: '#77736B',
  grid: '#2D3137',
  text: '#F4F1EA',
} as const;

export const tooltipStyle = {
  backgroundColor: '#1A1C20',
  border: '1px solid rgba(200, 169, 106, 0.3)',
  borderRadius: '10px',
  color: chart.text,
  fontSize: '12px',
  boxShadow: '0 10px 30px -12px rgba(0, 0, 0, 0.7)',
} as const;
