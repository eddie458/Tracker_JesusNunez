const themePalette = (name) => Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map(shade => [shade, `rgb(var(--${name}-${shade}) / <alpha-value>)`]));

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: { card: '0 2px 4px -2px rgba(28, 45, 40, 0.04)' },
      colors: {
        slate: themePalette('neutral'),
        // Existing teal utility names are the app's semantic accent palette.
        teal: themePalette('accent'),
      },
    },
  },
  plugins: [],
};
