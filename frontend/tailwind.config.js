/** @type {import('tailwindcss').Config} */

/*
 * DemandWise design tokens — "dark & elegant".
 * Graphite surfaces, a single soft-gold accent, warm neutral text, and muted
 * status colours (sage / terracotta / ochre). Chart colours live in
 * src/theme.ts and mirror these values.
 */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        serif: ['"Fraunces Variable"', 'Fraunces', 'Georgia', 'Cambria', 'serif'],
        mono: ['"JetBrains Mono Variable"', '"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      colors: {
        // Surfaces (darkest → lightest)
        ink: {
          950: '#0E0F11',
          900: '#131417',
          800: '#1A1C20',
          700: '#22252A',
          600: '#2D3137',
          500: '#3A3F46',
        },
        // Single accent
        gold: {
          DEFAULT: '#C8A96A',
          accent: '#B08E4F',
          soft: '#E3CFA3',
        },
        // Warm off-white instead of pure white (also used for hairline borders via white/x)
        white: '#F4F1EA',
        // Warm neutral greys
        slate: {
          100: '#F2F0EB',
          200: '#E4E1DA',
          300: '#CBC7BE',
          400: '#9C978D',
          500: '#77736B',
          700: '#45423D',
          800: '#2E2C29',
        },
        // Muted status colours
        emerald: { 300: '#B7CDB0', 400: '#8FB088', 500: '#6F9468' },
        rose: { 200: '#F0CFC8', 300: '#E3A99D', 400: '#D08A7C', 500: '#B86B5C' },
        amber: { 300: '#E6C98E', 400: '#D9B26A', 500: '#C0954A' },
        violet: { 400: '#A99BC4' },
        purple: { 400: '#A99BC4', 500: '#8C7DAA' },
      },
      letterSpacing: {
        label: '0.08em',
      },
    },
  },
  plugins: [],
};
