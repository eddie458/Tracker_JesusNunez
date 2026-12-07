// Screenshots of every page in day and night: the baseline each redesign stage is compared against.
// `npm run test:visual` compares the app with it; after an intended visual change,
// `npm run test:visual:update` rewrites it. The app runs against the fictional mock API.
//
// The night projects in playwright.config.js ask for a dark colour scheme, and the app's mode
// follows the system until someone picks one, so the same tests cover both modes.
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { DETAIL_COLUMNS, SUMMARY_COLUMNS } from '../src/utils/payroll.js';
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
  { name: 'administration-time-off', path: '/admin?tab=time-off', role: 'admin' },
  { name: 'time-off', path: '/time-off', role: 'admin' },
  { name: 'person', path: '/users/2', role: 'admin' },
  { name: 'person-time-off', path: '/users/2?tab=time-off', role: 'admin' },
  { name: 'employee-dashboard', path: '/', role: 'employee' },
  { name: 'employee-time-off', path: '/time-off', role: 'employee' },
  { name: 'employee-statement', path: '/time-off/statement', role: 'employee' },
  { name: 'viewer-people', path: '/viewer', role: 'viewer' },
  { name: 'viewer-person', path: '/users/2', role: 'viewer' },
  { name: 'viewer-person-time-off', path: '/users/2?tab=time-off', role: 'viewer' },
  { name: 'viewer-account', path: '/account', role: 'viewer' },
];

// The pages each role reaches from the navigation: the rail on desktop, the bottom bar and More on
// phones, where the dashboard is called Today.
const DASHBOARD = ['Dashboard', '/', 'Today'];
const DESTINATIONS = {
  admin: [['Tasks', '/tasks'], ['Notes', '/notes'], ['Time off', '/time-off'], ['Administration', '/admin'], ['Account', '/account'], DASHBOARD],
  employee: [['Tasks', '/tasks'], ['Notes', '/notes'], ['Time off', '/time-off'], ['Account', '/account'], DASHBOARD],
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

// The calendar moves a month at a time and asks for a year's rest days when it reaches that year.
// Three rest days move to a Monday: February 2, March 16 and November 16 in 2026, and February 1,
// March 15 and November 15 in 2027.
test('time off months', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/time-off', { role: 'employee' });
  const restDays = year => page.getByRole('region', { name: `Official rest days in ${year}` }).locator('time');
  const dates = year => restDays(year).evaluateAll(times => times.map(time => time.dateTime));
  await expect(page.getByRole('heading', { name: 'December 2026', level: 2 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'This month' })).toBeDisabled();
  await expect(page.getByRole('link', { name: 'Manage time off' })).toHaveCount(0);
  await expect(restDays(2026)).toHaveCount(7);
  expect(await dates(2026)).toEqual(['2026-01-01', '2026-02-02', '2026-03-16', '2026-05-01', '2026-09-16', '2026-11-16', '2026-12-25']);
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page.getByRole('heading', { name: 'January 2027', level: 2 })).toBeVisible();
  await expect(restDays(2027)).toHaveCount(7);
  expect(await dates(2027)).toEqual(['2027-01-01', '2027-02-01', '2027-03-15', '2027-05-01', '2027-09-16', '2027-11-15', '2027-12-25']);
  await expect(page.getByText('Constitution Day, for February 5')).toBeVisible();
  await page.getByRole('button', { name: 'This month' }).click();
  await expect(page.getByRole('heading', { name: 'December 2026', level: 2 })).toBeVisible();
  expect(problems).toEqual([]);
});

test('manage time off', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/time-off', { role: 'admin' });
  await page.getByRole('link', { name: 'Manage time off' }).click();
  await expect(page).toHaveURL(/\/admin\?tab=time-off$/);
  await expect(page.getByRole('tab', { name: 'Time off' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Adjust vacation days or banked time for Alex Rivera' })).toBeVisible();
  expect(problems).toEqual([]);
});

// Before an administrator adds someone's start date there is nothing to count, and the page says so.
test('time off without a start date', { tag: '@day-only' }, async ({ page, baseURL }) => {
  await page.route('**/api/time-off/summary*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), employment: null, vacation: null, adjustments: [], requests: [] } });
  });
  await page.route('**/api/time-off/calendar*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), events: [], requests: [] } });
  });
  const problems = await open(page, baseURL, '/time-off', { role: 'employee' });
  await expect(page.getByText('Your start date isn’t in Tracker yet.', { exact: false })).toBeVisible();
  await expect(page.getByText('Vacation left')).toHaveCount(0);
  await expect(page).toHaveScreenshot('time-off-no-start-date.png', { fullPage: true });
  expect(problems).toEqual([]);
});

// Someone's start date, working days, working day's length and rule. The mock API is read-only, so
// the save is answered here.
test('time off details panel', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin?tab=time-off', { role: 'admin' });
  await page.route('**/api/time-off/people/2', route => (route.request().method() === 'PUT'
    ? route.fulfill({ json: {} })
    : route.fallback()));
  await page.getByRole('button', { name: 'Edit details for Marta Okafor' }).click();
  const panel = page.getByRole('dialog', { name: 'Edit time off details' });
  await expect(panel.getByLabel('Start date', { exact: true })).toHaveValue('2023-10-14');
  await panel.getByText('Sat', { exact: true }).click();
  await expect(panel.getByRole('checkbox', { name: 'Saturday' })).toBeChecked();
  await panel.getByText('From the first day, a year ahead').click();
  await expect(panel.getByText('Monday to Saturday. The other days show as days off on their calendar.')).toBeVisible();
  await panel.getByRole('combobox', { name: /^Working day/ }).selectOption({ label: '7½ hours, a mixed shift' });
  await expect(page).toHaveScreenshot('panel-time-off-details.png');
  const [request] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/people/2') && request.method() === 'PUT'),
    panel.getByRole('button', { name: 'Save details' }).click(),
  ]);
  expect(request.postDataJSON()).toEqual({ start_date: '2023-10-14', work_days: [1, 2, 3, 4, 5, 6], day_minutes: 450, vacation_rule: 'from_start' });
  await expect(page.getByText('Saved the time off details for Marta Okafor.')).toBeVisible();
  expect(problems).toEqual([]);
});

// Setting what's left records the difference, with the reason the person sees. The mock API is
// read-only, so the save is answered here.
test('adjust vacation panel', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin?tab=time-off', { role: 'admin' });
  await page.route('**/api/time-off/people/1/adjustments', route => route.fulfill({ status: 201, json: { adjustment: { id: 99, days: -4 } } }));
  await page.getByRole('button', { name: 'Adjust vacation days or banked time for Alex Rivera' }).click();
  const panel = page.getByRole('dialog', { name: 'Adjust time off' });
  await expect(panel.getByText('Days taken before Tracker')).toBeVisible();
  await panel.getByText('Set what’s left').click();
  await panel.getByRole('spinbutton', { name: 'Days left' }).fill('5');
  await panel.getByRole('textbox', { name: 'Reason' }).fill('Days taken in November');
  await expect(panel.getByRole('status')).toHaveText('Records −4 days, so Alex will have 5 days left.');
  await expect(page).toHaveScreenshot('panel-time-off-adjust.png');
  const [request] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/people/1/adjustments')),
    panel.getByRole('button', { name: 'Save adjustment' }).click(),
  ]);
  expect(request.postDataJSON()).toEqual({ left: 5, effective_date: '2026-12-03', reason: 'Days taken in November' });
  await expect(page.getByText('Adjusted the vacation days for Alex Rivera.')).toBeVisible();
  expect(problems).toEqual([]);
});

test('vacation rule panel', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin?tab=time-off', { role: 'admin' });
  await page.route('**/api/time-off/policy', route => route.fulfill({ json: { company_rule: 'from_start' } }));
  await page.getByRole('button', { name: 'Change when vacation days start' }).click();
  const panel = page.getByRole('dialog', { name: 'When vacation days start' });
  await expect(panel.getByRole('button', { name: 'Save rule' })).toBeDisabled();
  await panel.getByText('From the first day, a year ahead').click();
  const [request] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/policy')),
    panel.getByRole('button', { name: 'Save rule' }).click(),
  ]);
  expect(request.postDataJSON()).toEqual({ vacation_rule: 'from_start' });
  await expect(page.getByText('Saved when vacation days start.')).toBeVisible();
  expect(problems).toEqual([]);
});

// Someone without a start date yet: their row's cells stay in line with the columns at every width,
// and Add start date opens an empty form.
test('time off without start dates', { tag: '@desktop-only' }, async ({ page, baseURL }) => {
  await page.route('**/api/time-off/people', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.people.push({ id: 9, name: 'Lucía Fernández', role: 'employee', employment: null, vacation: null });
    await route.fulfill({ response, json });
  });
  const problems = await open(page, baseURL, '/admin?tab=time-off', { role: 'admin' });
  await expect(page.getByText('1 person needs a start date')).toBeVisible();
  const table = page.getByRole('table', { name: 'Start dates and vacation days' });
  for (const width of [700, 900, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const columns = await table.evaluate(element => [...element.rows].map(row => [...row.cells]
      .filter(cell => getComputedStyle(cell).display !== 'none')
      .reduce((count, cell) => count + cell.colSpan, 0)));
    expect(new Set(columns).size, `columns at ${width}px: ${columns}`).toBe(1);
  }
  await page.getByRole('button', { name: 'Add a start date for Lucía Fernández' }).click();
  const panel = page.getByRole('dialog', { name: 'Add a start date' });
  await expect(panel.getByLabel('Start date', { exact: true })).toHaveValue('');
  await expect(panel.getByText('Monday to Friday. The other days show as days off on their calendar.')).toBeVisible();
  await expect(panel.getByRole('radio', { name: /^The company’s rule/ })).toBeChecked();
  await expect(panel.getByRole('button', { name: 'Save details' })).toBeDisabled();
  expect(problems).toEqual([]);
});

// A vacation request: the API counts the working days it uses, leaving out days off, and the
// request then waits for approval. The mock API is read-only, so sending is answered here.
test('request time off', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/time-off', { role: 'employee' });
  await page.route('**/api/time-off/requests', route => (route.request().method() === 'POST'
    ? route.fulfill({ status: 201, json: { request: { id: 99 } } })
    : route.fallback()));
  await page.getByRole('button', { name: 'Request time off' }).click();
  const panel = page.getByRole('dialog', { name: 'Request time off' });
  await expect(panel.getByRole('button', { name: 'Send request' })).toBeDisabled();
  await panel.getByLabel('First day').fill('2026-12-28');
  await panel.getByLabel('Last day').fill('2027-01-01');
  const count = panel.getByRole('status');
  await expect(count).toContainText('3 working days, which leaves you 2 days of your 5.');
  await expect(count).toContainText("Leaves out New Year's Eve (Dec 31) and New Year's Day (Jan 1).");
  await panel.getByLabel('Reason').fill('Family visit');
  await expect(page).toHaveScreenshot('panel-request-time-off.png');
  const [request] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/requests') && request.method() === 'POST'),
    panel.getByRole('button', { name: 'Send request' }).click(),
  ]);
  expect(request.postDataJSON()).toEqual({ type: 'vacation', start_date: '2026-12-28', end_date: '2027-01-01', note: 'Family visit' });
  await expect(page.getByText('Request sent. An administrator approves it.')).toBeVisible();
  expect(problems).toEqual([]);
});

// A permission: its kind says whether it's paid and how long it usually lasts, part of a day is
// counted in hours, and the count says why a request can't be sent.
test('request a permission', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/time-off', { role: 'employee' });
  await page.route('**/api/time-off/requests', route => (route.request().method() === 'POST'
    ? route.fulfill({ status: 201, json: { request: { id: 99 } } })
    : route.fallback()));
  await page.getByRole('button', { name: 'Request time off' }).click();
  const panel = page.getByRole('dialog', { name: 'Request time off' });
  await panel.getByText('Permission', { exact: true }).click();
  await panel.getByLabel('Kind of permission').selectOption({ label: 'Paternity' });
  await expect(panel.getByText('Paid. Uses no vacation days. Usually 5 working days.')).toBeVisible();
  await panel.getByLabel('First day').fill('2027-02-01');
  await panel.getByLabel('Last day').fill('2027-02-09');
  const count = panel.getByRole('status');
  await expect(count).toContainText('6 working days away. Paid. Uses no vacation days.');
  await expect(count).toContainText('Leaves out Constitution Day (Feb 1) and 2 days you don’t work.');
  await expect(count).toContainText('Paternity is usually 5 working days, and this is 6.');
  await expect(panel.getByRole('button', { name: 'Send request' })).toBeEnabled();

  await panel.getByLabel('Kind of permission').selectOption({ label: 'Medical appointment' });
  await panel.getByText('Part of a day', { exact: true }).click();
  await panel.getByLabel('Date', { exact: true }).fill('2026-12-08');
  await panel.getByLabel('From', { exact: true }).fill('11:00');
  await panel.getByLabel('To', { exact: true }).fill('13:00');
  await expect(count).toContainText('You’ve already asked for time off on Tuesday 8 December 2026.');
  await expect(panel.getByRole('button', { name: 'Send request' })).toBeDisabled();
  await panel.getByLabel('From', { exact: true }).fill('12:00');
  await expect(count).toContainText('1h away. Paid. Uses no vacation days.');
  const [request] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/requests') && request.method() === 'POST'),
    panel.getByRole('button', { name: 'Send request' }).click(),
  ]);
  expect(request.postDataJSON()).toEqual({ type: 'permission', kind_id: 2, start_date: '2026-12-08', start_time: '12:00', end_time: '13:00' });
  expect(problems).toEqual([]);
});

// A request can be cancelled until it starts, and its days go back to the balance. The mock API is
// read-only, so the cancel is answered here.
test('cancel a request', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/time-off', { role: 'employee' });
  await page.route('**/api/time-off/requests/4/cancel', route => route.fulfill({ json: { request: { id: 4, status: 'cancelled' } } }));
  const requests = page.getByRole('region', { name: 'Requests' });
  // The taken and the declined ones can't be cancelled.
  await expect(requests.getByRole('button', { name: /^Cancel / })).toHaveCount(4);
  await requests.getByRole('button', { name: /^Cancel vacation, Dec 21/ }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Cancel this request?' });
  await expect(dialog).toContainText('Its 3 days go back to your balance.');
  const [request] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/requests/4/cancel')),
    dialog.getByRole('button', { name: 'Cancel request' }).click(),
  ]);
  expect(request.method()).toBe('POST');
  await expect(page.getByText('Request cancelled.')).toBeVisible();
  expect(problems).toEqual([]);
});

// Requests and overtime waiting for approval show on the Time off tab, which says how many there
// are. Approving takes one click; declining asks first. The mock API is read-only, so the decisions
// are answered here.
test('approve and decline requests', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin?tab=time-off', { role: 'admin' });
  await page.route(/\/api\/time-off\/requests\/\d+\/(approve|decline)$/, route => route.fulfill({ json: { request: {} } }));
  await expect(page.getByRole('tab', { name: /^Time off\W+3 waiting for approval$/ })).toBeVisible();
  const waiting = page.getByRole('table', { name: 'Requests and overtime waiting for approval' });
  await expect(waiting.getByRole('row')).toHaveCount(4);
  await expect(waiting).toContainText('5 days of vacation left after this');
  await expect(waiting).toContainText('“Dentist”');
  const [approval] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/requests/5/approve')),
    waiting.getByRole('button', { name: /^Approve Marta Okafor’s request for Dec 8/ }).click(),
  ]);
  expect(approval.method()).toBe('POST');
  await expect(page.getByText('Approved Marta’s request for Dec 8, 2026, 10:00–12:00.')).toBeVisible();

  await waiting.getByRole('button', { name: /^Decline Marta Okafor’s request for Jan 4/ }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Decline Marta’s request?' });
  await expect(dialog).toContainText('Vacation, Jan 4 – 5, 2027. Marta sees it as declined and can ask again.');
  const [decline] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/requests/6/decline')),
    dialog.getByRole('button', { name: 'Decline request' }).click(),
  ]);
  expect(decline.method()).toBe('POST');
  await expect(page.getByText(/^Declined Marta’s request for Jan 4/)).toBeVisible();
  expect(problems).toEqual([]);
});

// Overtime waits for approval with what it comes to and where it goes past the law's limits. The
// mock API is read-only, so the decisions are answered here.
test('approve and decline overtime', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin?tab=time-off', { role: 'admin' });
  await page.route(/\/api\/time-off\/overtime\/\d+\/(approve|decline)$/, route => route.fulfill({ json: { overtime: {} } }));
  const waiting = page.getByRole('table', { name: 'Requests and overtime waiting for approval' });
  const entry = waiting.getByRole('row').filter({ hasText: 'Overtime, saved as time off, 4h 30m' });
  await expect(entry).toContainText('Tue, Dec 1, 2026, 18:00–22:30 · 4h 30m at double pay');
  await expect(entry).toContainText('Adds 9h to their banked time');
  await expect(entry).toContainText('More than the 4 hours of overtime a day the law allows');
  await expect(entry).toContainText('More than the 12 hours of work a day the law allows, counting the working day');
  const [approval] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/overtime/5/approve')),
    waiting.getByRole('button', { name: 'Approve Marta Okafor’s overtime on Dec 1, 18:00–22:30' }).click(),
  ]);
  expect(approval.method()).toBe('POST');
  await expect(page.getByText('Approved Marta’s overtime on Dec 1, 18:00–22:30.')).toBeVisible();

  await waiting.getByRole('button', { name: 'Decline Marta Okafor’s overtime on Dec 1, 18:00–22:30' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Decline Marta’s overtime?' });
  await expect(dialog).toContainText('4h 30m on Dec 1, 18:00–22:30. Marta sees it as declined and can log it again.');
  const [decline] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/overtime/5/decline')),
    dialog.getByRole('button', { name: 'Decline overtime' }).click(),
  ]);
  expect(decline.method()).toBe('POST');
  await expect(page.getByText('Declined Marta’s overtime on Dec 1, 18:00–22:30.')).toBeVisible();
  expect(problems).toEqual([]);
});

// The law's overtime limits by the date they start, and how the company saves overtime as time off.
// The mock API is read-only, so the saves are answered here.
test('overtime limits and saving', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin?tab=time-off', { role: 'admin' });
  await page.route('**/api/time-off/overtime-limits/2', route => route.fulfill({
    json: { limits: { id: 2, starts_on: '2027-01-01', week_hours: 46, double_hours: 9, triple_hours: 4, day_hours: 4, week_days: 4 } },
  }));
  await page.route('**/api/time-off/policy', route => route.fulfill({ json: { company_rule: 'after_year', overtime_saving: 'hour_for_hour' } }));
  const policy = page.getByRole('region', { name: 'Policy' });
  await expect(policy).toContainText('48 hours a week now · 46 from January 1, 2027');
  await expect(policy).toContainText('On · 2 hours off per double-rate hour, 3 per triple-rate hour');
  const limits = page.getByRole('table', { name: 'Overtime limits by the date they start' });
  await expect(limits.getByRole('row')).toHaveCount(6);
  await expect(limits.getByRole('row').nth(1)).toContainText('May 1, 2026In force');
  await limits.getByRole('button', { name: 'Edit the limits from Jan 1, 2027' }).click();
  const panel = page.getByRole('dialog', { name: 'Edit overtime limits' });
  await expect(panel.getByLabel('Starts on')).toHaveValue('2027-01-01');
  await panel.getByRole('spinbutton', { name: 'Double pay' }).fill('41');
  await expect(panel.getByRole('button', { name: 'Save limits' })).toBeDisabled();
  await panel.getByRole('spinbutton', { name: 'Double pay' }).fill('9');
  await expect(page).toHaveScreenshot('panel-overtime-limits.png');
  const [saved] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/overtime-limits/2')),
    panel.getByRole('button', { name: 'Save limits' }).click(),
  ]);
  expect(saved.method()).toBe('PUT');
  expect(saved.postDataJSON()).toEqual({ starts_on: '2027-01-01', week_hours: 46, double_hours: 9, triple_hours: 4, day_hours: 4, week_days: 4 });
  await expect(page.getByText('Saved the overtime limits from January 1, 2027.')).toBeVisible();

  await policy.getByRole('button', { name: 'Change how overtime is saved as time off' }).click();
  const saving = page.getByRole('dialog', { name: 'Overtime saved as time off' });
  await expect(saving.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await saving.getByText('Hour for hour', { exact: true }).click();
  const [changed] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/policy')),
    saving.getByRole('button', { name: 'Save', exact: true }).click(),
  ]);
  expect(changed.postDataJSON()).toEqual({ overtime_saving: 'hour_for_hour' });
  await expect(page.getByText('Saved how overtime is saved as time off.')).toBeVisible();
  expect(problems).toEqual([]);
});

// Overtime of your own: Tracker suggests the days the logged tasks went past the working day, less
// any overtime already logged, and as the fields change the API splits the week into double and
// triple pay and works out what saving it would add. The mock API is read-only, so logging is
// answered here.
test('log overtime', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/time-off', { role: 'admin' });
  await page.route('**/api/time-off/overtime', route => (route.request().method() === 'POST'
    ? route.fulfill({ status: 201, json: { overtime: { id: 99 } } })
    : route.fallback()));
  await expect(page.getByText('Your logged tasks went past your working day on 5 days in the last two weeks.')).toBeVisible();
  await page.getByRole('button', { name: 'Log overtime' }).click();
  const panel = page.getByRole('dialog', { name: 'Log overtime' });
  const spotted = panel.getByRole('region', { name: 'From your logged tasks' });
  await expect(spotted.getByRole('listitem')).toHaveCount(3);
  await expect(spotted).toContainText('On Tuesday, December 1 you logged 10h 55m, 2h 55m more than your working day. You’ve logged 1h 30m of it as overtime.');
  await spotted.getByRole('button', { name: 'Use 17:35–20:05, 2h 30m' }).click();
  await expect(panel.getByLabel('Date', { exact: true })).toHaveValue('2026-11-30');
  await expect(panel.getByText('For your task Interview synthesis')).toBeVisible();
  await panel.getByText('Save as time off', { exact: true }).click();
  await expect(panel.getByRole('status')).toHaveText('2h 30m of overtime on Monday, November 30. This week: 4h of 9h at double pay.');
  await expect(panel.getByText('Adds 5h to your banked time, at the pay rate.')).toBeVisible();
  await expect(page).toHaveScreenshot('panel-log-overtime.png');
  const [request] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/overtime') && request.method() === 'POST'),
    panel.getByRole('button', { name: 'Log overtime' }).click(),
  ]);
  expect(request.postDataJSON()).toEqual({ date: '2026-11-30', start_time: '17:35', end_time: '20:05', compensation: 'saved', task_id: expect.any(Number) });
  await expect(page.getByText('Overtime logged. An administrator approves it.')).toBeVisible();
  expect(problems).toEqual([]);
});

// A week's overtime splits at the limits in force on its Monday: in 2026 the first 9 hours are paid
// double and the rest triple. Overtime saved as time off adds to banked time once it's approved, 2
// hours off per double-rate hour and 3 per triple-rate one. Overtime can be cancelled while it
// waits; the mock API is read-only, so the cancel is answered here.
test('overtime and banked time', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/time-off', { role: 'employee' });
  await page.route('**/api/time-off/overtime/5/cancel', route => route.fulfill({ json: { overtime: { id: 5, status: 'cancelled' } } }));
  const overtime = page.getByRole('region', { name: 'Overtime', exact: true });
  const lastWeek = overtime.getByRole('region', { name: 'Week of Nov 23 – 29' });
  await expect(lastWeek).toContainText('9h double · 2h triple');
  await expect(lastWeek.getByRole('listitem')).toHaveCount(4);
  await expect(lastWeek.getByRole('listitem').first()).toContainText('Saved as time off, adds 6h · 2h at triple pay');
  const bank = page.getByRole('table', { name: 'How your banked time adds up' });
  await expect(bank.getByRole('row', { name: 'Saved from approved overtime +12h' })).toBeVisible();
  await expect(bank.getByRole('row', { name: /^Overtime banked before Tracker .*\+1h 30m$/ })).toBeVisible();
  await expect(bank.getByRole('row', { name: 'Used −8h' })).toBeVisible();
  await expect(bank.getByRole('row', { name: 'Left after requests 5h 30m' })).toBeVisible();
  await expect(page.getByText('9h more once an administrator approves the overtime you saved.')).toBeVisible();

  // Approved overtime can't be cancelled by the person.
  await expect(overtime.getByRole('button', { name: /^Cancel overtime/ })).toHaveCount(1);
  await overtime.getByRole('button', { name: 'Cancel overtime, Tue, Dec 1, 18:00–22:30' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Cancel this overtime?' });
  await expect(dialog).toContainText('4h 30m on Tuesday, December 1, 18:00–22:30.');
  const [cancel] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/overtime/5/cancel')),
    dialog.getByRole('button', { name: 'Cancel overtime' }).click(),
  ]);
  expect(cancel.method()).toBe('POST');
  await expect(page.getByText('Overtime cancelled.')).toBeVisible();
  expect(problems).toEqual([]);
});

// Payroll for a pay period, the fortnight holding today to begin with: approved overtime by rate,
// work on official rest days, vacation and premium days, permissions and banked time taken, by
// person, in two files. What still waits for approval is left out, and the section says so.
test('payroll export', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin?tab=time-off', { role: 'admin' });
  const payroll = page.getByRole('region', { name: 'Payroll' });
  const header = columns => `﻿${columns.map(column => `"${column}"`).join(',')}`;
  const download = async (name) => {
    const [file] = await Promise.all([page.waitForEvent('download'), payroll.getByRole('button', { name }).click()]);
    return [file.suggestedFilename(), (await readFile(await file.path(), 'utf8')).split('\r\n')];
  };
  await expect(payroll.getByText('December 1 – 15, 2026', { exact: true })).toBeVisible();
  await expect(payroll).toContainText('1 request and 1 entry of overtime in this period wait for approval.');
  expect(await download('Download summary')).toEqual(['payroll-summary-2026-12-01-to-2026-12-15.csv', [
    header(SUMMARY_COLUMNS),
    '"Alex Rivera","Yes",2019-06-17,1.50,1,0.00,0,0.00,0.00,0,0.00,2,2,0,0.00,0,0.00,0.00,0',
    '"Marta Okafor","Yes",2023-10-14,0.00,0,0.00,0,0.00,0.00,0,0.00,0,0,0,0.00,0,0.00,8.00,1',
    '',
  ]]);

  // The fortnight before: Marta's overtime, paid and saved, and her paid permission, and Alex's work
  // on Revolution Day.
  await payroll.getByRole('button', { name: 'Previous fortnight' }).click();
  await expect(payroll.getByText('November 16 – 30, 2026', { exact: true })).toBeVisible();
  await expect(payroll.getByText(/wait for approval/)).toHaveCount(0);
  await payroll.getByText('Each item (6)').click();
  await expect(payroll.getByRole('table', { name: 'Each item from November 16 – 30, 2026' }).getByRole('row')).toHaveCount(7);
  expect(await download('Download each item')).toEqual(['payroll-details-2026-11-16-to-2026-11-30.csv', [
    header(DETAIL_COLUMNS),
    '"Alex Rivera","Work on an official rest day",2026-11-16,2026-11-16,"Revolution Day",,,,5.25,,,,,,',
    '"Marta Okafor","Permission",2026-11-20,2026-11-20,"Medical appointment",09:00,11:00,,2.00,,,,,"Yes",',
    '"Marta Okafor","Overtime",2026-11-23,2026-11-23,,18:00,21:00,,3.00,3.00,0.00,"Paid",,,',
    '"Marta Okafor","Overtime",2026-11-24,2026-11-24,,18:00,21:00,,3.00,3.00,0.00,"Saved as time off",6.00,,',
    '"Marta Okafor","Overtime",2026-11-25,2026-11-25,,18:00,21:00,,3.00,3.00,0.00,"Paid",,,',
    '"Marta Okafor","Overtime",2026-11-26,2026-11-26,,18:00,20:00,,2.00,0.00,2.00,"Saved as time off",6.00,,',
    '',
  ]]);

  // Any dates, up to a year at a time.
  await payroll.getByText('Custom', { exact: true }).click();
  await payroll.getByLabel('To', { exact: true }).fill('2026-11-01');
  await expect(payroll.getByText('The period ends before it starts.')).toBeVisible();
  await expect(payroll.getByRole('button', { name: 'Download summary' })).toBeDisabled();
  await payroll.getByLabel('To', { exact: true }).fill('2026-12-31');
  await expect(payroll.getByRole('table', { name: 'Payroll from November 16 – December 31, 2026' })).toBeVisible();
  await expect(payroll.getByRole('button', { name: 'Download summary' })).toBeEnabled();
  expect(problems).toEqual([]);
});

// When the vacation premium is paid decides the premium days payroll counts, and the employer's
// name goes on the yearly statements. The mock API is read-only, so the saves are answered here.
test('vacation premium and employer', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin?tab=time-off', { role: 'admin' });
  await page.route('**/api/time-off/policy', route => route.fulfill({ json: {} }));
  const policy = request => request.url().endsWith('/api/time-off/policy') && request.method() === 'PUT';
  await page.getByRole('button', { name: 'Change when the vacation premium is paid' }).click();
  const premium = page.getByRole('dialog', { name: 'Vacation premium' });
  await premium.getByText('On each anniversary', { exact: true }).click();
  await expect(page).toHaveScreenshot('panel-vacation-premium.png');
  const [chosen] = await Promise.all([page.waitForRequest(policy), premium.getByRole('button', { name: 'Save' }).click()]);
  expect(chosen.postDataJSON()).toEqual({ vacation_premium: 'on_anniversary' });
  await expect(page.getByText('Saved when the vacation premium is paid.')).toBeVisible();

  await page.getByRole('button', { name: 'Change the employer’s name on the yearly statements' }).click();
  const employer = page.getByRole('dialog', { name: 'Employer’s name' });
  await expect(employer.getByRole('textbox', { name: 'Name' })).toHaveValue('Ejemplo Consultores S.C.');
  await employer.getByRole('textbox', { name: 'Name' }).fill('  Ejemplo Servicios S.A. de C.V. ');
  const [named] = await Promise.all([page.waitForRequest(policy), employer.getByRole('button', { name: 'Save' }).click()]);
  expect(named.postDataJSON()).toEqual({ employer: 'Ejemplo Servicios S.A. de C.V.' });
  await expect(page.getByText('Saved the employer’s name for the yearly statements.')).toBeVisible();
  expect(problems).toEqual([]);
});

// Banked time is adjusted in hours, by the quarter hour, with a reason the person sees. The mock
// API is read-only, so the save is answered here.
test('adjust banked time', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin?tab=time-off', { role: 'admin' });
  await page.route('**/api/time-off/people/2/bank-adjustments', route => route.fulfill({ status: 201, json: { adjustment: { id: 99, minutes: 90 } } }));
  await page.getByRole('button', { name: 'Adjust vacation days or banked time for Marta Okafor' }).click();
  const panel = page.getByRole('dialog', { name: 'Adjust time off' });
  await panel.getByText('Banked time', { exact: true }).click();
  await expect(panel.getByText('Overtime banked before Tracker')).toBeVisible();
  await panel.getByText('Add', { exact: true }).click();
  await panel.getByRole('spinbutton', { name: 'Hours' }).fill('1.5');
  await panel.getByRole('textbox', { name: 'Reason' }).fill('Overtime from the October launch');
  await expect(panel.getByRole('status')).toHaveText('Marta will have 7h of banked time left.');
  await expect(page).toHaveScreenshot('panel-time-off-adjust-bank.png');
  const [request] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/people/2/bank-adjustments')),
    panel.getByRole('button', { name: 'Save adjustment' }).click(),
  ]);
  expect(request.postDataJSON()).toEqual({ minutes: 90, effective_date: '2026-12-03', reason: 'Overtime from the October launch' });
  await expect(page.getByText('Adjusted the banked time for Marta Okafor.')).toBeVisible();
  expect(problems).toEqual([]);
});

// The year at a glance: twelve small months, read out as a list of each month's days, and a month's
// name opens it.
test('time off year', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/time-off', { role: 'employee' });
  await page.getByText('Year', { exact: true }).click();
  await expect(page.getByRole('heading', { name: '2026', exact: true, level: 2 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'This year' })).toBeDisabled();
  await expect(page.getByRole('region', { name: 'December 2026' }).getByRole('listitem')).toHaveText([
    'Tuesday, December 1: Overtime, 18:00–22:30, 4h 30m saved as time off, adds 9h, waiting for approval',
    'Tuesday, December 8: Medical appointment, Dec 8, 10:00–12:00, 2h, waiting for approval',
    'Monday, December 14: Banked time, Dec 14, 1 day, approved',
    'Monday, December 21: Vacation, Dec 21 – 24, 3 days, approved',
    'Thursday, December 24: Christmas Eve, company day off',
    'Friday, December 25: Christmas Day, official rest day',
    "Thursday, December 31: New Year's Eve, company day off",
  ]);
  await expect(page.getByRole('region', { name: 'August 2026' })).toContainText('Nothing this month.');
  await expect(page).toHaveScreenshot('time-off-year.png', { fullPage: true });
  await page.getByRole('button', { name: 'Next year' }).click();
  await expect(page.getByRole('heading', { name: '2027', exact: true, level: 2 })).toBeVisible();
  await page.getByRole('button', { name: 'January 2027' }).click();
  await expect(page.getByRole('heading', { name: 'January 2027', level: 2 })).toBeFocused();
  await expect(page.getByRole('radio', { name: 'Month' })).toBeChecked();
  expect(problems).toEqual([]);
});

// The article 81 statement, in Spanish and English side by side, for the latest year of service or
// another, to print.
test('yearly statement', { tag: '@day-only' }, async ({ page, baseURL, isMobile }) => {
  const problems = await open(page, baseURL, '/time-off', { role: 'employee' });
  await page.evaluate(() => { window.print = () => { window.printed = true; }; });
  await page.getByRole('link', { name: 'Yearly statement' }).click();
  await expect(page).toHaveURL(/\/time-off\/statement$/);
  const spanish = page.getByRole('region', { name: 'Español' });
  const english = page.getByRole('region', { name: 'English' });
  await expect(spanish).toHaveAttribute('lang', 'es-MX');
  await expect(spanish.getByRole('heading', { name: 'Constancia de antigüedad y vacaciones', level: 2 })).toBeVisible();
  await expect(spanish.getByText('3 años y 1 mes', { exact: true })).toBeVisible();
  await expect(spanish.getByText('3.º, cumplido el 14 de octubre de 2026', { exact: true })).toBeVisible();
  await expect(english.getByText('16 days', { exact: true })).toBeVisible();
  await expect(english.getByText('April 14, 2027, within six months of completing the year of service', { exact: true })).toBeVisible();
  if (!isMobile) {
    await page.emulateMedia({ media: 'print' });
    await expect(page).toHaveScreenshot('statement-print.png', { fullPage: true });
    await page.emulateMedia({ media: 'screen' });
  }

  const years = page.getByRole('combobox', { name: 'Year of service' });
  await expect(years.getByRole('option')).toHaveText(['1st year of service', '2nd year of service', '3rd year of service', '4th year of service']);
  await years.selectOption('1');
  await expect(page).toHaveURL(/\/time-off\/statement\?year=1$/);
  await expect(spanish.getByText('1.º, cumplido el 14 de octubre de 2024', { exact: true })).toBeVisible();
  await expect(english.getByText('12 days', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Print' }).click();
  expect(await page.evaluate(() => window.printed)).toBe(true);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/time-off$/);
  expect(problems).toEqual([]);
});

// From Administration, a person's page has their time off on its own tab. An administrator can
// cancel their approved overtime, and the back link returns to the tab they came from. The mock
// API is read-only, so the cancel is answered here.
test('person time off', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin?tab=time-off', { role: 'admin' });
  await page.route('**/api/time-off/overtime/2/cancel', route => route.fulfill({ json: { overtime: { id: 2, status: 'cancelled' } } }));
  await page.getByRole('link', { name: 'Marta Okafor', exact: true }).click();
  await expect(page).toHaveURL(/\/users\/2\?tab=time-off$/);
  await expect(page.getByRole('tab', { name: 'Time off' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'Time off' })).toContainText('16 days for their 3rd year of service');
  await expect(page.getByRole('link', { name: 'Yearly statement' })).toHaveAttribute('href', '/time-off/statement?user=2');
  const overtime = page.getByRole('region', { name: 'Overtime', exact: true });
  await expect(overtime.getByRole('button', { name: /^Cancel overtime/ })).toHaveCount(5);
  await overtime.getByRole('button', { name: 'Cancel overtime, Tue, Nov 24, 18:00–21:00' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Cancel Marta Okafor’s overtime?' });
  await expect(dialog).toContainText('3h on Tuesday, November 24, 18:00–21:00. The 6h it added to their banked time come off.');
  const [cancel] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/overtime/2/cancel')),
    dialog.getByRole('button', { name: 'Cancel overtime' }).click(),
  ]);
  expect(cancel.method()).toBe('POST');
  await expect(page.getByText('Overtime cancelled.')).toBeVisible();

  await page.getByRole('tab', { name: 'Dashboard' }).click();
  await expect(page).toHaveURL(/\/users\/2$/);
  await expect(page.getByRole('tabpanel', { name: 'Dashboard' }).getByRole('heading', { name: 'Entries' })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Administration', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\?tab=time-off$/);
  expect(problems).toEqual([]);
});

// Viewers read the time off of the people assigned to them, without the reasons, and change nothing.
test('viewer reads time off', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/viewer', { role: 'viewer' });
  await page.getByRole('link', { name: /^Marta Okafor/ }).click();
  await page.getByRole('tab', { name: 'Time off' }).click();
  await expect(page).toHaveURL(/\/users\/2\?tab=time-off$/);
  const requests = page.getByRole('region', { name: 'Requests' });
  await expect(requests.getByRole('listitem').first()).toContainText('Vacation');
  await expect(requests).not.toContainText('Medical appointment');
  await expect(page.getByRole('button', { name: /^Cancel/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Yearly statement' })).toHaveCount(0);
  expect(problems).toEqual([]);
});

// Banked time is spent in hours, or a working day's length for each whole day, and the count says
// when there isn't enough. The mock API is read-only, so sending is answered here.
test('request banked time', async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/time-off', { role: 'employee' });
  await page.route('**/api/time-off/requests', route => (route.request().method() === 'POST'
    ? route.fulfill({ status: 201, json: { request: { id: 99 } } })
    : route.fallback()));
  await page.getByRole('button', { name: 'Request time off' }).click();
  const panel = page.getByRole('dialog', { name: 'Request time off' });
  await panel.getByText('Banked time', { exact: true }).click();
  await panel.getByLabel('First day').fill('2026-12-11');
  const count = panel.getByRole('status');
  await expect(count).toHaveText('That’s 8h, and you have 5h 30m of banked time left.');
  await expect(panel.getByRole('button', { name: 'Send request' })).toBeDisabled();
  await panel.getByText('Part of a day', { exact: true }).click();
  await panel.getByLabel('Date', { exact: true }).fill('2026-12-11');
  await panel.getByLabel('From', { exact: true }).fill('14:00');
  await panel.getByLabel('To', { exact: true }).fill('18:00');
  await expect(count).toHaveText('4h of banked time, which leaves you 1h 30m of your 5h 30m.');
  await expect(page).toHaveScreenshot('panel-request-banked-time.png');
  const [request] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/requests') && request.method() === 'POST'),
    panel.getByRole('button', { name: 'Send request' }).click(),
  ]);
  expect(request.postDataJSON()).toEqual({ type: 'banked', start_date: '2026-12-11', start_time: '14:00', end_time: '18:00' });
  await expect(page.getByText('Request sent. An administrator approves it.')).toBeVisible();
  expect(problems).toEqual([]);
});

// A day off for everyone, or up to 31 in a row, and removing one. The mock API is read-only, so the
// changes are answered here.
test('company days off', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin?tab=time-off', { role: 'admin' });
  await page.route('**/api/time-off/days-off', route => (route.request().method() === 'POST'
    ? route.fulfill({ status: 201, json: { days_off: [{ id: 9, date: '2027-03-19', name: 'Founders’ Day', kind: 'company' }] } })
    : route.fallback()));
  await page.route('**/api/time-off/days-off/1', route => route.fulfill({ json: { ok: true } }));
  const table = page.getByRole('table', { name: 'Days off in 2026 and 2027' });
  await expect(table.getByRole('row')).toHaveCount(5);
  await page.getByRole('button', { name: 'Add day off' }).click();
  const panel = page.getByRole('dialog', { name: 'Add a day off' });
  await panel.getByLabel('Name').fill('Founders’ Day');
  await panel.getByLabel('First day').fill('2027-03-01');
  await panel.getByLabel('Last day').fill('2027-04-15');
  await expect(panel.getByText('That’s 46 days. Add at most 31 at a time.')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Add day off' })).toBeDisabled();
  await panel.getByLabel('First day').fill('2027-03-19');
  await panel.getByLabel('Last day').fill('2027-03-19');
  await expect(page).toHaveScreenshot('panel-day-off.png');
  const [added] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/days-off') && request.method() === 'POST'),
    panel.getByRole('button', { name: 'Add day off' }).click(),
  ]);
  expect(added.postDataJSON()).toEqual({ start_date: '2027-03-19', end_date: '2027-03-19', name: 'Founders’ Day', kind: 'company' });
  await expect(page.getByText('Added Founders’ Day, Friday, March 19, 2027.')).toBeVisible();

  await table.getByRole('button', { name: 'Remove Christmas Eve, Thu, Dec 24, 2026' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Remove Christmas Eve?' });
  await expect(dialog).toContainText('Thursday, December 24, 2026 stops being a day off, so vacation on it uses a day again.');
  const [removed] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/days-off/1')),
    dialog.getByRole('button', { name: 'Remove day off' }).click(),
  ]);
  expect(removed.method()).toBe('DELETE');
  await expect(page.getByText('Removed Christmas Eve, Thursday, December 24, 2026.')).toBeVisible();
  expect(problems).toEqual([]);
});

// Kinds of permission: a change sends the kind whole, and a new one starts paid, using no vacation
// days. Retired kinds come last. The mock API is read-only, so the saves are answered here.
test('kinds of permission', { tag: '@day-only' }, async ({ page, baseURL }) => {
  const problems = await open(page, baseURL, '/admin?tab=time-off', { role: 'admin' });
  await page.route('**/api/time-off/kinds/4', route => route.fulfill({ json: { kind: { id: 4, name: 'Paternity' } } }));
  await page.route('**/api/time-off/kinds', route => (route.request().method() === 'POST'
    ? route.fulfill({ status: 201, json: { kind: { id: 9, name: 'Jury service' } } })
    : route.fallback()));
  const table = page.getByRole('table', { name: 'Kinds of permission' });
  await expect(table.getByRole('row').last()).toContainText('Moving dayRetired');
  await table.getByRole('button', { name: 'Edit Paternity' }).click();
  const panel = page.getByRole('dialog', { name: 'Edit kind of permission' });
  await expect(panel.getByRole('textbox', { name: 'Name' })).toHaveValue('Paternity');
  await panel.getByRole('spinbutton', { name: 'Days' }).fill('400');
  await expect(panel.getByText('Enter a whole number of days from 1 to 366, or leave it empty.')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Save kind' })).toBeDisabled();
  await panel.getByRole('spinbutton', { name: 'Days' }).fill('10');
  await expect(page).toHaveScreenshot('panel-permission-kind.png');
  const [saved] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/kinds/4')),
    panel.getByRole('button', { name: 'Save kind' }).click(),
  ]);
  expect(saved.method()).toBe('PUT');
  expect(saved.postDataJSON()).toEqual({
    name: 'Paternity', paid: true, uses: 'none', days: 10, day_unit: 'working', note: 'Article 132 of the Ley Federal del Trabajo', active: true,
  });
  await expect(page.getByText('Saved Paternity.')).toBeVisible();

  await page.getByRole('button', { name: 'Add kind' }).click();
  const adding = page.getByRole('dialog', { name: 'Add a kind of permission' });
  await expect(adding.getByText('Offered', { exact: true })).toHaveCount(0);
  await adding.getByRole('textbox', { name: 'Name' }).fill('Jury service');
  const [created] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith('/api/time-off/kinds') && request.method() === 'POST'),
    adding.getByRole('button', { name: 'Add kind' }).click(),
  ]);
  expect(created.postDataJSON()).toEqual({ name: 'Jury service', paid: true, uses: 'none', days: null, day_unit: null, note: null, active: true });
  await expect(page.getByText('Jury service was added.')).toBeVisible();
  expect(problems).toEqual([]);
});

// Who's away: a row for each person from tablet widths, and the time off as a list on phones.
test('team time off', async ({ page, baseURL, isMobile }) => {
  const problems = await open(page, baseURL, '/time-off', { role: 'employee' });
  await page.getByText('Team', { exact: true }).click();
  await expect(page.getByRole('heading', { name: /^December 2026\W+who’s away$/, level: 2 })).toBeVisible();
  const person = name => (isMobile ? page.getByRole('listitem').filter({ hasText: name }) : page.getByRole('row', { name: new RegExp(`^${name}`) }));
  if (isMobile) {
    await expect(person('Alex Rivera')).toContainText('Dec 14 – 18Alex Rivera Vacation, approved, 5 days');
  } else {
    await expect(person('Alex Rivera').getByRole('cell', { name: 'Vacation, approved' })).toHaveCount(5);
  }
  await expect(person('Marta Okafor').first()).toContainText('Medical appointment, 10:00–12:00, waiting for approval');
  await expect(page).toHaveScreenshot('time-off-team.png', { fullPage: true });
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page.getByRole('heading', { name: /^January 2027\W+who’s away$/, level: 2 })).toBeVisible();
  await expect(person('Marta Okafor')).toContainText('Vacation, waiting for approval');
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
  await expect(panel.getByRole('checkbox', { name: 'Read time off' })).not.toBeChecked();
  await expect(panel.getByRole('checkbox', { name: 'Log overtime' })).not.toBeChecked();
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
