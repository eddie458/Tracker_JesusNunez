const themePalette = (name) => Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map(shade => [shade, `rgb(var(--${name}-${shade}) / <alpha-value>)`]));

// A role from src/tokens.css. color-mix keeps opacity modifiers such as bg-signal/10 working.
const role = (name) => `color-mix(in srgb, var(--${name}) calc(<alpha-value> * 100%), transparent)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--app-font)'],
        display: ['var(--app-font)'],
        // Redesign type roles, set by the chosen pairing.
        text: ['var(--font-text)'],
        heading: ['var(--font-heading)'],
        figures: ['var(--font-figures)'],
      },
      boxShadow: { card: '0 2px 4px -2px rgba(28, 45, 40, 0.04)' },
      colors: {
        slate: themePalette('neutral'),
        // Existing teal utility names are the app's semantic accent palette.
        teal: themePalette('accent'),
        // Redesign colour roles, which follow the palette and day or night mode.
        canvas: role('canvas'),
        surface: { DEFAULT: role('surface'), 2: role('surface-2') },
        ink: { DEFAULT: role('ink'), 2: role('ink-2'), 3: role('ink-3') },
        rule: { DEFAULT: role('rule'), 2: role('rule-2') },
        rail: {
          DEFAULT: role('rail'), ink: role('rail-ink'), 'ink-2': role('rail-ink-2'), rule: role('rail-rule'),
          signal: role('rail-signal'), 'on-signal': role('on-rail-signal'),
        },
        signal: { DEFAULT: role('signal'), soft: role('signal-soft'), ink: role('signal-ink'), inverse: role('signal-inverse') },
        'on-signal': role('on-signal'),
        danger: role('danger'),
        'on-danger': role('on-danger'),
        ok: role('ok'),
        scrim: role('scrim'),
        'no-project': role('no-project'),
      },
      borderRadius: {
        // Named by use: badges and chips; buttons, fields and menus; dialogs and sheets.
        chip: '4px',
        control: '8px',
        sheet: '14px',
      },
      spacing: {
        // Row height in lists and tables, 52px or 40px with compact density.
        row: 'var(--row)',
      },
    },
  },
  plugins: [],
};
