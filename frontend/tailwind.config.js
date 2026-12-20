/** @type {import('tailwindcss').Config} */

// Semantic colours backed by the CSS variables in src/assets/tokens.css.
const token = (name) => `rgb(var(--color-${name}) / <alpha-value>)`;
const tokens = (names) => Object.fromEntries(names.map((name) => [name, token(name)]));

export default {
  content: ['./index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        ...tokens([
          'canvas',
          'rail',
          'sunken',
          'surface',
          'raised',
          'raised-hover',
          'field',
          'line',
          'line-strong',
          'line-control',
          'fg',
          'fg-secondary',
          'muted',
          'subtle',
          'faint',
          'accent',
          'accent-hover',
          'accent-fg',
          'danger',
          'warning',
          'success',
          'rpm',
          'load',
          'coolant',
          'map-casing',
        ]),
        speed: {
          1: token('speed-1'),
          2: token('speed-2'),
          3: token('speed-3'),
          4: token('speed-4'),
          5: token('speed-5'),
        },
      },
      fontFamily: {
        sans: 'var(--font-sans)',
        mono: 'var(--font-mono)',
      },
      // Sharp corners (R5): chips 3px, controls 4px, cards 6px; only dots and avatars stay round.
      borderRadius: {
        sm: 'var(--radius-sm)',
        DEFAULT: 'var(--radius)',
        md: 'var(--radius)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-lg)',
        '2xl': 'var(--radius-lg)',
        '3xl': 'var(--radius-lg)',
      },
      boxShadow: {
        sm: 'var(--shadow-sm)',
        DEFAULT: 'var(--shadow)',
        md: 'var(--shadow)',
        lg: 'var(--shadow-lg)',
        xl: 'var(--shadow-lg)',
        '2xl': 'var(--shadow-lg)',
      },
    },
  },
  plugins: [],
};
