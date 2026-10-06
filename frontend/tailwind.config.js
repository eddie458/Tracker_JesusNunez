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
        slate: { 50: '#f8faf9', 100: '#eff3f1', 200: '#dfe6e2', 300: '#c0ccc6', 400: '#87978f', 500: '#64766c', 600: '#4e6057', 700: '#374b40', 800: '#24372d', 900: '#182a21', 950: '#0e1a14' },
      },
    },
  },
  plugins: [],
};
