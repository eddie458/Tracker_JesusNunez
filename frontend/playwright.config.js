import { defineConfig } from '@playwright/test';

// Screenshot tests run the app against the mock API (mock/api.js) on their own port, so they
// never touch the PHP backend, the database or a dev server already running on 5173.
const port = 5179;

export default defineConfig({
  testDir: './e2e',
  snapshotPathTemplate: '{testDir}/__screenshots__/{platform}/{projectName}/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${port}`,
    // Uses the installed Google Chrome, so no separate browser download is needed.
    channel: 'chrome',
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    reducedMotion: 'reduce',
  },
  expect: {
    // Chrome's text anti-aliasing varies slightly between runs, by up to about 1,700 pixels on
    // one screenshot. Real changes (a colour, a font, spacing) differ by far more than this allows.
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixels: 2500 },
  },
  // Each size runs in day and night. The app follows the system's colour scheme until someone
  // picks a mode, so the night projects only need a dark scheme.
  projects: [
    { name: 'desktop', grepInvert: /@phone-only/, use: { viewport: { width: 1280, height: 800 } } },
    { name: 'phone', grepInvert: /@desktop-only/, use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'desktop-night', grepInvert: /@phone-only|@day-only/, use: { viewport: { width: 1280, height: 800 }, colorScheme: 'dark' } },
    { name: 'phone-night', grepInvert: /@desktop-only|@day-only/, use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: 'dark' } },
  ],
  webServer: {
    command: `npm run dev:mock -- --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    // The mock API's entries end on this date; e2e/pages.spec.js starts the browser clock on it.
    env: { MOCK_TODAY: '2026-12-03' },
  },
});
