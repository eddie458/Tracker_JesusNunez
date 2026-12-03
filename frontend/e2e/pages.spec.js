// Screenshots of every page: the baseline each redesign stage is compared against.
// `npm run test:visual` compares the app with it; after an intended visual change,
// `npm run test:visual:update` rewrites it. The app runs against the fictional mock API.
import { test, expect } from '@playwright/test';
import { FONTS, THEMES, LAST_FONT_KEY, LAST_THEME_KEY } from '../src/utils/themes.js';
import { ROLE_COOKIE } from '../mock/api.js';

// 14:10 on the last day of the mock API's entries (MOCK_TODAY in playwright.config.js).
const NOW = new Date('2026-12-03T14:10:00Z');

const PAGES = [
  { name: 'sign-in', path: '/login' },
  { name: 'dashboard', path: '/', role: 'admin' },
  { name: 'tasks', path: '/tasks', role: 'admin' },
  { name: 'notes', path: '/notes', role: 'admin' },
  { name: 'account', path: '/account', role: 'admin' },
  { name: 'administration', path: '/admin', role: 'admin' },
  { name: 'person', path: '/users/2', role: 'admin' },
  { name: 'employee-dashboard', path: '/', role: 'employee' },
  { name: 'viewer-people', path: '/viewer', role: 'viewer' },
  { name: 'viewer-person', path: '/users/2', role: 'viewer' },
];

// Opens a page signed in as `role` (signed out without one) with an optional saved palette and
// font, and returns the API and script errors seen along the way.
async function open(page, baseURL, path, { role, theme, font } = {}) {
  const problems = [];
  page.on('pageerror', (error) => problems.push(`Script error: ${error.message}`));
  page.on('response', (response) => {
    const { pathname } = new URL(response.url());
    if (!pathname.startsWith('/api/') || response.status() < 400) return;
    if (!role && pathname === '/api/auth/me') return; // Signed out on purpose.
    problems.push(`${response.status()} ${response.request().method()} ${pathname}`);
  });
  if (role) await page.context().addCookies([{ name: ROLE_COOKIE, value: role, url: baseURL }]);
  if (theme || font) {
    await page.addInitScript((saved) => {
      for (const [key, value] of saved) if (value) localStorage.setItem(key, value);
    }, [[LAST_THEME_KEY, theme], [LAST_FONT_KEY, font]]);
  }
  // The clock starts at NOW and keeps running: a frozen clock would stall the charts' throttled
  // resize handling and leave them at whatever width they had when they first rendered.
  await page.clock.install({ time: NOW });
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await page.evaluate(async () => { await document.fonts.ready; });
  return problems;
}

for (const { name, path, role } of PAGES) {
  test(`${name} page`, async ({ page, baseURL }) => {
    const problems = await open(page, baseURL, path, { role });
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
    expect(problems).toEqual([]);
  });
}

test('appearance menu', { tag: '@desktop-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/', { role: 'admin' });
  await page.getByRole('button', { name: /Appearance/ }).click();
  await expect(page.locator('aside')).toHaveScreenshot('appearance-menu.png');
  expect(problems).toEqual([]);
});

test('navigation menu', { tag: '@phone-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/', { role: 'admin' });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page).toHaveScreenshot('navigation-menu.png');
  expect(problems).toEqual([]);
});

// Every palette and font on one page, so a change in how they are applied shows up.
test.describe('appearance choices', { tag: '@desktop-only' }, () => {
  for (const theme of THEMES) {
    test(`${theme.name} palette`, async ({ page, baseURL }) => {
      const problems = await open(page, baseURL, '/', { role: 'admin', theme: theme.id });
      await expect(page).toHaveScreenshot(`palette-${theme.id}.png`);
      expect(problems).toEqual([]);
    });
  }
  for (const font of FONTS) {
    test(`${font.name} font`, async ({ page, baseURL }) => {
      const problems = await open(page, baseURL, '/', { role: 'admin', font: font.id });
      await expect(page).toHaveScreenshot(`font-${font.id}.png`);
      expect(problems).toEqual([]);
    });
  }
});
