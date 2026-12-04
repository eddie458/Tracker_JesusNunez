// A role from src/tokens.css. color-mix keeps opacity modifiers such as bg-signal/10 working.
const role = (name) => `color-mix(in srgb, var(--${name}) calc(<alpha-value> * 100%), transparent)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        // Type roles, set by the chosen pairing. font-sans is the text face.
        sans: ['var(--font-text)'],
        text: ['var(--font-text)'],
        heading: ['var(--font-heading)'],
        figures: ['var(--font-figures)'],
        // The wordmark keeps the Timetable face whatever pairing is chosen.
        brand: ['Barlow Condensed', 'Barlow', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Colour roles, which follow the palette and day or night mode.
        canvas: role('canvas'),
        surface: { DEFAULT: role('surface'), 2: role('surface-2') },
        ink: { DEFAULT: role('ink'), 2: role('ink-2'), 3: role('ink-3') },
        rule: { DEFAULT: role('rule'), 2: role('rule-2') },
        page: { DEFAULT: role('page'), 'ink-3': role('page-ink-3') },
        // What sits on a page's band. The band itself is a gradient, drawn by .page-band.
        band: {
          ink: role('band-ink'), 'ink-2': role('band-ink-2'), mark: role('band-mark'), now: role('band-now'),
          rule: role('band-rule'), hover: role('band-hover'), action: role('band-action'), 'action-hover': role('band-action-hover'),
        },
        'on-band-action': role('on-band-action'),
        rail: {
          DEFAULT: role('rail'), ink: role('rail-ink'), 'ink-2': role('rail-ink-2'), rule: role('rail-rule'),
          signal: role('rail-signal'), 'on-signal': role('on-rail-signal'),
        },
        signal: {
          DEFAULT: role('signal'), hover: role('signal-hover'), soft: role('signal-soft'), ink: role('signal-ink'),
          inverse: role('signal-inverse'),
        },
        'on-signal': role('on-signal'),
        danger: role('danger'),
        'on-danger': role('on-danger'),
        warn: role('warn'),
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
