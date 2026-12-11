/** @type {import('tailwindcss').Config} */

/*
 * DemandWise design tokens — "Sage & Terracotta".
 *
 * Colours are semantic (what a colour is FOR, not what it looks like) and read
 * from CSS variables defined in src/index.css. To change the palette, edit the
 * variables there; no component needs to change. Chart colours live in
 * src/theme.ts and mirror these values.
 */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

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
        // Page & surfaces
        bg: v('bg'), // page background (linen)
        surface: {
          DEFAULT: v('surface'), // cards (ivory)
          2: v('surface-2'), // inputs, subtle fills, table header
          3: v('surface-3'), // hover fills
        },
        line: {
          DEFAULT: v('line'), // hairline borders / dividers
          strong: v('line-strong'),
        },
        // Text
        fg: {
          DEFAULT: v('fg'), // primary text & headings (forest ink)
          soft: v('fg-soft'), // secondary body text
        },
        muted: v('muted'), // labels, captions
        subtle: v('subtle'), // least important text
        // Brand accent
        accent: {
          DEFAULT: v('accent'), // terracotta
          strong: v('accent-strong'),
          soft: v('accent-soft'),
        },
        'on-accent': v('on-accent'), // text on accent fills
        sage: v('sage'),
        // Sidebar
        nav: {
          DEFAULT: v('nav'), // deep sage background
          fg: v('nav-fg'),
          muted: v('nav-muted'),
          accent: v('nav-accent'),
        },
        // Status colours, tuned to stay readable on light surfaces
        emerald: { 300: v('positive'), 400: v('positive'), 500: v('positive') },
        rose: { 200: v('negative'), 300: v('negative'), 400: v('negative'), 500: v('negative') },
        amber: { 300: v('warning'), 400: v('warning'), 500: v('warning') },
        violet: { 400: v('tertiary') },
        purple: { 400: v('tertiary'), 500: v('tertiary') },
      },
      letterSpacing: {
        label: '0.08em',
      },
    },
  },
  plugins: [],
};
