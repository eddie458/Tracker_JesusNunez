// Screenshots of every page in day and night: the baseline each redesign stage is compared against.
// `npm run test:visual` compares the app with it; after an intended visual change,
// `npm run test:visual:update` rewrites it. The app runs against the fictional mock API.
//
// The night projects in playwright.config.js ask for a dark colour scheme, and the app's mode
// follows the system until someone picks one, so the same tests cover both modes.
import { test, expect } from '@playwright/test';
import { PAIRINGS, THEMES } from '../src/utils/themes.js';
import { open } from './support.js';

// The first of today's entries, by the row's name: "08:30 to 10:30, Query performance tuning, …".
const FIRST_ENTRY = '08:30 to 10:30, Query performance tuning';

const PAGES = [
  { name: 'sign-in', path: '/login' },
  { name: 'dashboard', path: '/', role: 'admin' },
  { name: 'tasks', path: '/tasks', role: 'admin' },
  { name: 'notes', path: '/notes', role: 'admin' },
  { name: 'note', path: '/notes?note=6', role: 'admin' },
  { name: 'account', path: '/account', role: 'admin' },
  { name: 'account-appearance', path: '/account?tab=appearance', role: 'admin' },
  { name: 'account-integrations', path: '/account?tab=integrations', role: 'admin' },
  { name: 'administration', path: '/admin', role: 'admin' },
  { name: 'administration-projects', path: '/admin?tab=projects', role: 'admin' },
  { name: 'administration-access', path: '/admin?tab=access', role: 'admin' },
  { name: 'person', path: '/users/2', role: 'admin' },
  { name: 'employee-dashboard', path: '/', role: 'employee' },
  { name: 'viewer-people', path: '/viewer', role: 'viewer' },
  { name: 'viewer-person', path: '/users/2', role: 'viewer' },
  { name: 'viewer-account', path: '/account', role: 'viewer' },
];

// The pages each role reaches from the navigation: the rail on desktop, the bottom bar and More on
// phones, where the dashboard is called Today.
const DASHBOARD = ['Dashboard', '/', 'Today'];
const DESTINATIONS = {
  admin: [['Tasks', '/tasks'], ['Notes', '/notes'], ['Administration', '/admin'], ['Account', '/account'], DASHBOARD],
  employee: [['Tasks', '/tasks'], ['Notes', '/notes'], ['Account', '/account'], DASHBOARD],
  viewer: [['Account', '/account'], ['People', '/viewer']],
};

for (const { name, path, role } of PAGES) {
  test(`${name} page`, async ({ page, baseURL }) => {
    const problems = await open(page, baseURL, path, { role });
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
    expect(problems).toEqual([]);
  });
}

for (const [role, destinations] of Object.entries(DESTINATIONS)) {
  test(`${role} navigation reaches every page`, { tag: '@day-only' }, async ({ page, baseURL, isMobile }) => {
    const problems = await open(page, baseURL, role === 'viewer' ? '/viewer' : '/', { role });
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    for (const [desktopLabel, path, phoneLabel] of destinations) {
      const label = isMobile && phoneLabel ? phoneLabel : desktopLabel;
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

// The entry panels, confirmation and undo toast, which only appear after a click. Log time is in
// the page's header on desktop and in the bottom bar on phones; either opens the same panel.
test('log time panel', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/tasks', { role: 'admin' });
  await page.getByRole('button', { name: 'Log time' }).click();
  await expect(page.getByRole('dialog', { name: 'Log time' })).toBeVisible();
  await expect(page).toHaveScreenshot('panel-log-time.png');
  expect(problems).toEqual([]);
});

test('entry panel', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/tasks', { role: 'admin' });
  await page.getByRole('button', { name: FIRST_ENTRY }).click();
  const panel = page.getByRole('dialog', { name: 'Edit entry' });
  await expect(panel).toBeVisible();
  await expect(panel.getByText('No overlap with other entries')).toBeVisible();
  await expect(page).toHaveScreenshot('panel-entry.png');
  expect(problems).toEqual([]);
});

test('read-only entry', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/users/2', { role: 'viewer' });
  await page.getByRole('button', { name: FIRST_ENTRY }).first().click();
  await expect(page.getByRole('dialog', { name: 'Entry' })).toBeVisible();
  await expect(page).toHaveScreenshot('panel-read-only.png');
  expect(problems).toEqual([]);
});

// Quick add starts where today's last entry ended (13:45) and runs to now, in that entry's project.
// The mock API is read-only, so the save is answered here.
test('quick add', { tag: '@desktop-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/tasks', { role: 'admin' });
  await page.route('**/api/tasks', route => (route.request().method() === 'POST'
    ? route.fulfill({ status: 201, json: { task: { id: 999 } } })
    : route.fallback()));
  const form = page.getByRole('form', { name: 'Quick add' });
  await expect(form.getByLabel('Start')).toHaveValue('13:45');
  await expect(form.getByLabel('End')).toHaveValue('14:10');
  await form.getByLabel('What are you working on?').fill('Review release notes');
  const [request] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/tasks') && request.method() === 'POST'),
    form.getByRole('button', { name: 'Add' }).click(),
  ]);
  expect(request.postDataJSON()).toEqual({
    name: 'Review release notes', date: '2026-12-03', start_time: '13:45', end_time: '14:10', project_id: 1, notes: null,
  });
  await expect(page.getByText('Logged “Review release notes”, 25m.')).toBeVisible();
  expect(problems).toEqual([]);
});

test('search', async ({ page, baseURL, isMobile }) => {
  const problems = await open(page, baseURL, '/tasks', { role: 'admin' });
  if (isMobile) await page.getByRole('button', { name: 'Search entries' }).click();
  await page.getByRole('searchbox', { name: 'Search entries' }).fill('pagination');
  await expect(page).toHaveURL(/\?q=pagination$/);
  await expect(page.getByText('matching, in the last 30 days')).toBeVisible();
  await expect(page).toHaveScreenshot('tasks-search.png');
  expect(problems).toEqual([]);
});

test('compact density', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/tasks', { role: 'admin', density: 'compact' });
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
  await expect(page).toHaveScreenshot('tasks-compact.png');
  expect(problems).toEqual([]);
});

test('weekly report dialog', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/', { role: 'admin' });
  await page.getByRole('button', { name: 'Weekly report', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Weekly report' });
  await expect(dialog.getByRole('combobox', { name: 'Week' })).toHaveValue('2026-11-30');
  await expect(page).toHaveScreenshot('dialog-weekly-report.png');
  expect(problems).toEqual([]);
});

test('chart tables', { tag: '@desktop-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/', { role: 'admin' });
  for (const name of ['Hours per day', 'Weekly totals']) {
    await page.getByRole('group', { name: `Show ${name.toLowerCase()} as` }).getByRole('button', { name: 'Table' }).click();
    await expect(page.getByRole('table', { name })).toBeVisible();
  }
  await expect(page.getByRole('row', { name: /November 4, 2026/ }).first()).toBeVisible();
  await page.getByRole('heading', { name: 'Hours per day' }).scrollIntoViewIfNeeded();
  await expect(page).toHaveScreenshot('chart-tables.png');
  expect(problems).toEqual([]);
});

// Choosing someone in Administration shows their details beside the table, or below it on phones,
// where the details take focus. You can't deactivate yourself, so Marta is chosen first.
test('confirmation dialog', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin', { role: 'admin' });
  await expect(page.getByRole('button', { name: 'Deactivate Alex Rivera' })).toHaveCount(0);
  await page.getByRole('button', { name: /^Marta Okafor/ }).click();
  await expect(page.getByRole('heading', { name: 'Marta Okafor', level: 2 })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Marta Okafor' }).getByText('Sam Chen', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Deactivate Marta Okafor' }).click();
  await expect(page.getByRole('alertdialog', { name: 'Deactivate Marta Okafor?' })).toBeVisible();
  await expect(page).toHaveScreenshot('dialog-confirm.png');
  expect(problems).toEqual([]);
});

test('person details on phones', { tag: '@phone-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin', { role: 'admin' });
  await page.getByRole('button', { name: /^Marta Okafor/ }).click();
  await expect(page.getByRole('heading', { name: 'Marta Okafor', level: 2 })).toBeFocused();
  expect(problems).toEqual([]);
});

// A preset that looks like another project's colour is flagged before saving.
test('project colour warning', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin?tab=projects', { role: 'admin' });
  await page.getByRole('button', { name: 'Edit Client portal' }).click();
  const panel = page.getByRole('dialog', { name: 'Edit project' });
  await panel.getByText('Cobalt', { exact: true }).click();
  await expect(panel.getByRole('radio', { name: 'Cobalt' })).toBeChecked();
  await expect(panel.getByRole('status')).toContainText('Looks like Data pipeline.');
  await expect(panel.getByRole('textbox', { name: 'Colour, hex code' })).toHaveValue('#0021b9');
  await expect(page).toHaveScreenshot('panel-project.png');
  expect(problems).toEqual([]);
});

test('viewer access panel', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin?tab=access', { role: 'admin' });
  await page.getByRole('button', { name: 'Change access for Sam Chen' }).click();
  const panel = page.getByRole('dialog', { name: 'Viewer access' });
  await expect(panel.getByRole('checkbox', { name: /Marta Okafor/ })).toBeChecked();
  await expect(page).toHaveScreenshot('panel-viewer-access.png');
  expect(problems).toEqual([]);
});

// On phones the notes list and the reader are separate views; the reader takes focus and links back.
test('note reader on phones', { tag: '@phone-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/notes', { role: 'admin' });
  await page.getByRole('link', { name: 'Checkout QA summary' }).click();
  await expect(page).toHaveURL(/\/notes\?note=6$/);
  await expect(page.getByRole('heading', { name: 'Checkout QA summary', level: 2 })).toBeFocused();
  await page.getByRole('link', { name: 'All notes' }).click();
  await expect(page.getByRole('link', { name: 'Checkout QA summary' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('notes by source', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/notes', { role: 'admin' });
  const sources = page.getByRole('radiogroup', { name: 'Show notes from' });
  await sources.getByText('Manual', { exact: false }).click();
  await expect(page.getByRole('link', { name: 'Checkout QA summary' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Weekly planning' })).toBeVisible();
  expect(problems).toEqual([]);
});

// A new token's secret is shown once, in the panel. The mock API is read-only, so the save is
// answered here.
test('new token panel', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/account?tab=integrations', { role: 'admin' });
  await page.route('**/api/integrations/tokens', route => (route.request().method() === 'POST'
    ? route.fulfill({ status: 201, json: { secret: 'ttk_sample_0f3a9c2e7b5d41e8a6c0' } })
    : route.fallback()));
  await page.getByRole('button', { name: 'New token' }).click();
  const panel = page.getByRole('dialog', { name: 'New token' });
  await panel.getByRole('textbox', { name: 'Name' }).fill('Claude Work');
  await panel.getByRole('checkbox', { name: 'Read tasks' }).check();
  await panel.getByRole('checkbox', { name: 'Edit tasks' }).check();
  await expect(page).toHaveScreenshot('panel-token.png');
  const [request] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/integrations/tokens') && request.method() === 'POST'),
    panel.getByRole('button', { name: 'Create token' }).click(),
  ]);
  expect(request.postDataJSON()).toEqual({ label: 'Claude Work', scopes: ['notes:create', 'tasks:read', 'tasks:update'], expires_in_days: 30, project_ids: null });
  const created = page.getByRole('dialog', { name: 'Token created' });
  await expect(created.getByRole('textbox', { name: 'Secret' })).toBeFocused();
  await expect(created.getByRole('textbox', { name: 'Secret' })).toHaveValue('ttk_sample_0f3a9c2e7b5d41e8a6c0');
  await created.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: 'New token' })).toBeFocused();
  expect(problems).toEqual([]);
});

// The new passwords must match before anything is sent.
test('password change', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/account', { role: 'admin' });
  await page.getByLabel('Current password').fill('fictional-old');
  await page.getByLabel('New password', { exact: true }).fill('fictional-new-1');
  await page.getByLabel('New password again').fill('fictional-new-2');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('alert')).toHaveText('The new passwords don’t match.');
  expect(problems).toEqual([]);
});

// Delete is in the entry's panel; the entry leaves the list at once, with Undo in a toast.
test('undo toast', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/tasks', { role: 'admin' });
  await page.getByRole('button', { name: FIRST_ENTRY }).click();
  await page.getByRole('dialog', { name: 'Edit entry' }).getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
  await expect(page.getByRole('button', { name: FIRST_ENTRY })).toHaveCount(0);
  await expect(page).toHaveScreenshot('toast-undo.png');
  // Undo before the delay runs out, so the read-only mock API is never asked to delete.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: FIRST_ENTRY })).toBeVisible();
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
