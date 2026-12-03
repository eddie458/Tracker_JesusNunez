// Screenshots of every page in day and night: the baseline each redesign stage is compared against.
// `npm run test:visual` compares the app with it; after an intended visual change,
// `npm run test:visual:update` rewrites it. The app runs against the fictional mock API.
//
// The night projects in playwright.config.js ask for a dark colour scheme, and the app's mode
// follows the system until someone picks one, so the same tests cover both modes.
import { test, expect } from '@playwright/test';
import { PAIRINGS, THEMES, LAST_PAIRING_KEY, LAST_THEME_KEY } from '../src/utils/themes.js';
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
  { name: 'viewer-account', path: '/account', role: 'viewer' },
];

// The pages each role reaches from the navigation: the rail on desktop, the bottom bar and More on
// phones.
const DESTINATIONS = {
  admin: [['Tasks', '/tasks'], ['Notes', '/notes'], ['Administration', '/admin'], ['Account', '/account'], ['Dashboard', '/']],
  employee: [['Tasks', '/tasks'], ['Notes', '/notes'], ['Account', '/account'], ['Dashboard', '/']],
  viewer: [['Account', '/account'], ['People', '/viewer']],
};

// Opens a page signed in as `role` (signed out without one) with an optional saved palette and
// font pairing, and returns the API and script errors seen along the way.
async function open(page, baseURL, path, { role, theme, pairing } = {}) {
  const problems = [];
  page.on('pageerror', (error) => problems.push(`Script error: ${error.message}`));
  page.on('response', (response) => {
    const { pathname } = new URL(response.url());
    if (!pathname.startsWith('/api/') || response.status() < 400) return;
    if (!role && pathname === '/api/auth/me') return; // Signed out on purpose.
    problems.push(`${response.status()} ${response.request().method()} ${pathname}`);
  });
  if (role) await page.context().addCookies([{ name: ROLE_COOKIE, value: role, url: baseURL }]);
  if (theme || pairing) {
    await page.addInitScript((saved) => {
      for (const [key, value] of saved) if (value) localStorage.setItem(key, value);
    }, [[LAST_THEME_KEY, theme], [LAST_PAIRING_KEY, pairing]]);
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

for (const [role, destinations] of Object.entries(DESTINATIONS)) {
  test(`${role} navigation reaches every page`, { tag: '@day-only' }, async ({ page, baseURL }) => {
    const problems = await open(page, baseURL, role === 'viewer' ? '/viewer' : '/', { role });
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    for (const [label, path] of destinations) {
      const link = nav.getByRole('link', { name: label, exact: true });
      if (await link.isVisible()) {
        await link.click();
      } else {
        await nav.getByRole('button', { name: 'More' }).click();
        await page.getByRole('dialog', { name: 'More' }).getByRole('link', { name: label }).click();
      }
      await expect(page).toHaveURL(new URL(path, baseURL).href);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    expect(problems).toEqual([]);
  });
}

test('rail keyboard focus', { tag: '@desktop-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/tasks', { role: 'admin' });
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Tasks', exact: true })).toBeFocused();
  await expect(page.getByRole('banner')).toHaveScreenshot('rail-focus.png');
  // Skip to content moves focus past the rail.
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
  expect(problems).toEqual([]);
});

test('more sheet', { tag: '@phone-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/', { role: 'admin' });
  await page.getByRole('button', { name: 'More' }).click();
  await expect(page.getByRole('dialog', { name: 'More' })).toBeVisible();
  await expect(page).toHaveScreenshot('more-sheet.png');
  expect(problems).toEqual([]);
});

test('filters sheet', { tag: '@phone-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/?group_by=week', { role: 'admin' });
  await page.getByRole('button', { name: /^Filters/ }).click();
  await expect(page.getByRole('dialog', { name: 'Filters' })).toBeVisible();
  await expect(page).toHaveScreenshot('filters-sheet.png');
  expect(problems).toEqual([]);
});

test('custom dates', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/tasks', { role: 'admin' });
  await page.getByRole('combobox', { name: 'Dates' }).selectOption('custom');
  await expect(page).toHaveURL(/\?from=2026-11-04&to=2026-12-03$/);
  await page.getByLabel('From').fill('2026-11-30');
  await expect(page).toHaveURL(/\?from=2026-11-30&to=2026-12-03$/);
  await expect(page.getByText('in these dates')).toBeVisible();
  await expect(page).toHaveScreenshot('custom-dates.png');
  expect(problems).toEqual([]);
});

// The shared dialog, confirmation and undo toast, which only appear after a click. On phones the
// task form opens from Log in the bottom bar.
test('task form dialog', async ({ page, baseURL, isMobile }) => {
  const problems = await open(page, baseURL, '/tasks', { role: 'admin' });
  await page.getByRole('button', { name: isMobile ? 'Log time' : 'New task' }).click();
  await expect(page.getByRole('dialog', { name: 'New task' })).toBeVisible();
  await expect(page).toHaveScreenshot('dialog-task-form.png');
  expect(problems).toEqual([]);
});

test('confirmation dialog', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin', { role: 'admin' });
  await page.getByRole('button', { name: 'Deactivate', exact: true }).first().click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expect(page).toHaveScreenshot('dialog-confirm.png');
  expect(problems).toEqual([]);
});

test('undo toast', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/tasks', { role: 'admin' });
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
  await expect(page).toHaveScreenshot('toast-undo.png');
  // Undo before the delay runs out, so the read-only mock API is never asked to delete.
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(problems).toEqual([]);
});

// Every palette and font pairing on one page, so a change in how they are applied shows up.
// Palettes run in day and night; a pairing only changes type, so day is enough.
test.describe('appearance choices', { tag: '@desktop-only' }, () => {
  for (const theme of THEMES) {
    test(`${theme.name} palette`, async ({ page, baseURL }) => {
      const problems = await open(page, baseURL, '/', { role: 'admin', theme: theme.id });
      await expect(page).toHaveScreenshot(`palette-${theme.id}.png`);
      expect(problems).toEqual([]);
    });
  }
  for (const pairing of PAIRINGS) {
    test(`${pairing.name} fonts`, { tag: '@day-only' }, async ({ page, baseURL }) => {
      const problems = await open(page, baseURL, '/', { role: 'admin', pairing: pairing.id });
      await expect(page).toHaveScreenshot(`fonts-${pairing.id}.png`);
      expect(problems).toEqual([]);
    });
  }
});
