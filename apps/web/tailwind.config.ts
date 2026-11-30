import type { Config } from 'tailwindcss';

/*
 * QFast palette.
 *  ink    – warm near-black to paper. Replaces every grey family, so pages built
 *           with gray/neutral/slate/stone all land on the same warm neutrals.
 *  ember  – the one brand accent (primary actions, focus, selection). Also
 *           answers to `orange` and `brand` so older classes follow it.
 *  basil  – "ready", "paid", "seated". Also answers to `green` and `emerald`.
 * Status red and marigold (amber) are kept for warnings and errors only.
 */
const ink = {
  50: '#FAF7F2',
  100: '#F3EEE6',
  200: '#E7E0D5',
  300: '#D3CABD',
  400: '#A69C8F',
  500: '#7C7266',
  600: '#5C534A',
  700: '#463F38',
  800: '#2D2823',
  900: '#1D1915',
  950: '#120F0C',
};

const ember = {
  50: '#FFF4EE',
  100: '#FFE5D6',
  200: '#FFC6A8',
  300: '#FF9F71',
  400: '#F77A45',
  500: '#EA5A24',
  600: '#D4461A',
  700: '#AF3615',
  800: '#8C2D16',
  900: '#722816',
  950: '#3E120A',
};

const basil = {
  50: '#EEF7F1',
  100: '#D5ECDD',
  200: '#ABD8BC',
  300: '#78BD95',
  400: '#4A9E6F',
  500: '#2F8356',
  600: '#236A45',
  700: '#1D5539',
  800: '#19442F',
  900: '#153828',
  950: '#0A1F15',
};

const marigold = {
  50: '#FFF9EB',
  100: '#FEEFC7',
  200: '#FDDD8A',
  300: '#FBC74D',
  400: '#F2B33D',
  500: '#DC9218',
  600: '#B87011',
  700: '#925212',
  800: '#784216',
  900: '#663816',
  950: '#3A1C07',
};

const config: Config = {
  content: ['./src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        gray: ink,
        slate: ink,
        neutral: ink,
        stone: ink,
        zinc: ink,
        ink,
        orange: ember,
        brand: ember,
        ember,
        green: basil,
        emerald: basil,
        basil,
        amber: marigold,
        yellow: marigold,
        marigold,
        bg: 'rgb(var(--bg) / <alpha-value>)',
        surface: { DEFAULT: 'rgb(var(--surface) / <alpha-value>)', 2: 'rgb(var(--surface-2) / <alpha-value>)' },
        line: { DEFAULT: 'rgb(var(--line) / <alpha-value>)', strong: 'rgb(var(--line-strong) / <alpha-value>)' },
        fg: {
          DEFAULT: 'rgb(var(--fg) / <alpha-value>)',
          muted: 'rgb(var(--fg-muted) / <alpha-value>)',
          subtle: 'rgb(var(--fg-subtle) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--accent) / <alpha-value>)',
          hover: 'rgb(var(--accent-hover) / <alpha-value>)',
          soft: 'rgb(var(--accent-soft) / <alpha-value>)',
          fg: 'rgb(var(--accent-fg) / <alpha-value>)',
        },
        success: { DEFAULT: 'rgb(var(--success) / <alpha-value>)', soft: 'rgb(var(--success-soft) / <alpha-value>)' },
        warning: { DEFAULT: 'rgb(var(--warning) / <alpha-value>)', soft: 'rgb(var(--warning-soft) / <alpha-value>)' },
        danger: { DEFAULT: 'rgb(var(--danger) / <alpha-value>)', soft: 'rgb(var(--danger-soft) / <alpha-value>)' },
        info: { DEFAULT: 'rgb(var(--info) / <alpha-value>)', soft: 'rgb(var(--info-soft) / <alpha-value>)' },
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-sans)', 'ui-sans-serif', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem' }],
      },
      fontWeight: {
        // Heavy weights read as shouting in a working tool; cap them.
        medium: '500',
        semibold: '600',
        bold: '600',
        extrabold: '650',
        black: '700',
      },
      letterSpacing: {
        tightish: '-0.012em',
        display: '-0.025em',
      },
      borderRadius: {
        // Restrained radii: soft, not bubbly. Older rounded-2xl/3xl classes follow.
        lg: '0.5rem',
        xl: '0.625rem',
        '2xl': '0.75rem',
        '3xl': '1rem',
        control: '0.5rem',
        panel: '0.75rem',
      },
      boxShadow: {
        panel: 'var(--shadow-panel)',
        overlay: 'var(--shadow-overlay)',
        lift: '0 1px 0 rgb(29 25 21 / 0.04), 0 8px 24px -12px rgb(29 25 21 / 0.18)',
        sm: '0 1px 2px rgb(29 25 21 / 0.05)',
        DEFAULT: '0 1px 2px rgb(29 25 21 / 0.06), 0 1px 1px rgb(29 25 21 / 0.03)',
        md: '0 4px 12px -4px rgb(29 25 21 / 0.10)',
        lg: '0 10px 28px -10px rgb(29 25 21 / 0.16)',
        xl: '0 18px 40px -14px rgb(29 25 21 / 0.20)',
        '2xl': '0 24px 56px -18px rgb(29 25 21 / 0.24)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'rise-in': { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        'pop-in': { from: { opacity: '0', transform: 'translate(-50%, -48%) scale(0.97)' }, to: { opacity: '1', transform: 'translate(-50%, -50%) scale(1)' } },
        'slide-in-right': { from: { transform: 'translateX(24px)', opacity: '0' }, to: { transform: 'translateX(0)', opacity: '1' } },
        'slide-up': { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        'tick': { '0%': { transform: 'scale(1)' }, '40%': { transform: 'scale(1.18)' }, '100%': { transform: 'scale(1)' } },
        marquee: { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(-50%)' } },
        'tour-progress': { from: { width: '0%' }, to: { width: '100%' } },
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-8px)' } },
        'toast-cycle': { '0%': { opacity: '0', transform: 'translateY(8px)' }, '6%,30%': { opacity: '1', transform: 'translateY(0)' }, '36%,100%': { opacity: '0', transform: 'translateY(-6px)' } },
        'pulse-ring': { '0%': { boxShadow: '0 0 0 0 rgb(234 90 36 / 0.45)' }, '100%': { boxShadow: '0 0 0 10px rgb(234 90 36 / 0)' } },
      },
      animation: {
        'fade-in': 'fade-in 160ms ease-out',
        'rise-in': 'rise-in 220ms cubic-bezier(0.2, 0.7, 0.2, 1)',
        'pop-in': 'pop-in 180ms cubic-bezier(0.2, 0.7, 0.2, 1)',
        'slide-in-right': 'slide-in-right 220ms cubic-bezier(0.2, 0.7, 0.2, 1)',
        'slide-up': 'slide-up 240ms cubic-bezier(0.2, 0.7, 0.2, 1)',
        tick: 'tick 220ms ease-out',
        'pulse-ring': 'pulse-ring 1.6s ease-out infinite',
        marquee: 'marquee 40s linear infinite',
        float: 'float 6s ease-in-out infinite',
        'toast-cycle': 'toast-cycle 12s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;
