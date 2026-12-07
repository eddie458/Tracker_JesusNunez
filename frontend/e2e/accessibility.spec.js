// Accessibility checks with axe: the WCAG 2.1 A and AA rules on every page and the panels and
// dialogs they open, on desktop and phone, in day and night. A failure lists each rule broken and
// the elements that break it. A last sweep checks text contrast with each of the 8 palettes.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { THEMES } from '../src/utils/themes.js';
import { open } from './support.js';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
// Rows are named by what they show: "08:30 to 10:30, Query performance tuning, Data pipeline, 2 hours".
const FIRST_ENTRY = '08:30 to 10:30, Query performance tuning';

const CHECKS = [
  { name: 'dashboard', path: '/', role: 'admin' },
  {
    name: 'dashboard charts as tables', path: '/', role: 'admin',
    act: async (page) => {
      for (const name of ['hours per day', 'weekly totals']) {
        await page.getByRole('group', { name: `Show ${name} as` }).getByRole('button', { name: 'Table' }).click();
      }
    },
  },
  { name: 'weekly report', path: '/', role: 'admin', act: page => page.getByRole('button', { name: 'Weekly report', exact: true }).click(), dialog: 'Weekly report' },
  { name: 'tasks', path: '/tasks', role: 'admin' },
  { name: 'log time panel', path: '/tasks', role: 'admin', act: page => page.getByRole('button', { name: 'Log time' }).click(), dialog: 'Log time' },
  { name: 'entry panel', path: '/tasks', role: 'admin', act: page => page.getByRole('button', { name: FIRST_ENTRY }).click(), dialog: 'Edit entry' },
  { name: 'person dashboard', path: '/users/2', role: 'admin' },
  { name: 'read-only person dashboard', path: '/users/2', role: 'viewer' },
  { name: 'read-only entry', path: '/users/2', role: 'viewer', act: page => page.getByRole('button', { name: FIRST_ENTRY }).first().click(), dialog: 'Entry' },
  { name: 'person time off', path: '/users/2?tab=time-off', role: 'admin' },
  { name: 'read-only person time off', path: '/users/2?tab=time-off', role: 'viewer' },
  { name: 'sign in', path: '/login' },
  { name: 'notes', path: '/notes', role: 'admin' },
  { name: 'note reader', path: '/notes?note=6', role: 'admin' },
  { name: 'new note panel', path: '/notes', role: 'admin', act: page => page.getByRole('button', { name: 'New note' }).click(), dialog: 'New note' },
  { name: 'people in administration', path: '/admin', role: 'admin' },
  { name: 'add person panel', path: '/admin', role: 'admin', act: page => page.getByRole('button', { name: 'Add person' }).click(), dialog: 'Add person' },
  { name: 'edit person panel', path: '/admin', role: 'admin', act: page => page.getByRole('button', { name: 'Edit Alex Rivera' }).click(), dialog: 'Edit person' },
  { name: 'projects in administration', path: '/admin?tab=projects', role: 'admin' },
  {
    name: 'project panel with a warning', path: '/admin?tab=projects', role: 'admin', dialog: 'Edit project',
    act: async (page) => {
      await page.getByRole('button', { name: 'Edit Client portal' }).click();
      await page.getByRole('dialog', { name: 'Edit project' }).getByText('Cobalt', { exact: true }).click();
    },
  },
  { name: 'viewer access', path: '/admin?tab=access', role: 'admin' },
  { name: 'viewer access panel', path: '/admin?tab=access', role: 'admin', act: page => page.getByRole('button', { name: 'Change access for Sam Chen' }).click(), dialog: 'Viewer access' },
  { name: 'time off in administration', path: '/admin?tab=time-off', role: 'admin' },
  { name: 'time off details panel', path: '/admin?tab=time-off', role: 'admin', act: page => page.getByRole('button', { name: 'Edit details for Marta Okafor' }).click(), dialog: 'Edit time off details' },
  { name: 'adjust vacation panel', path: '/admin?tab=time-off', role: 'admin', act: page => page.getByRole('button', { name: 'Adjust vacation days or banked time for Alex Rivera' }).click(), dialog: 'Adjust time off' },
  {
    name: 'adjust banked time panel', path: '/admin?tab=time-off', role: 'admin', dialog: 'Adjust time off',
    act: async (page) => {
      await page.getByRole('button', { name: 'Adjust vacation days or banked time for Marta Okafor' }).click();
      await page.getByRole('dialog', { name: 'Adjust time off' }).getByText('Banked time', { exact: true }).click();
    },
  },
  { name: 'vacation premium panel', path: '/admin?tab=time-off', role: 'admin', act: page => page.getByRole('button', { name: 'Change when the vacation premium is paid' }).click(), dialog: 'Vacation premium' },
  { name: 'employer panel', path: '/admin?tab=time-off', role: 'admin', act: page => page.getByRole('button', { name: 'Change the employer’s name on the yearly statements' }).click(), dialog: 'Employer’s name' },
  {
    name: 'payroll items', path: '/admin?tab=time-off', role: 'admin',
    act: async (page) => {
      const payroll = page.getByRole('region', { name: 'Payroll' });
      await payroll.getByRole('button', { name: 'Previous fortnight' }).click();
      await payroll.getByText('Each item (6)').click();
    },
  },
  { name: 'vacation rule panel', path: '/admin?tab=time-off', role: 'admin', act: page => page.getByRole('button', { name: 'Change when vacation days start' }).click(), dialog: 'When vacation days start' },
  { name: 'time off', path: '/time-off', role: 'admin' },
  { name: 'employee time off', path: '/time-off', role: 'employee' },
  {
    name: 'time off year', path: '/time-off', role: 'employee',
    act: async (page) => {
      await page.getByText('Year', { exact: true }).click();
      await expect(page.getByRole('heading', { name: '2026', exact: true, level: 2 })).toBeVisible();
    },
  },
  { name: 'yearly statement', path: '/time-off/statement', role: 'employee' },
  {
    name: 'request time off panel', path: '/time-off', role: 'employee', dialog: 'Request time off',
    act: async (page) => {
      await page.getByRole('button', { name: 'Request time off' }).click();
      const panel = page.getByRole('dialog', { name: 'Request time off' });
      await panel.getByLabel('First day').fill('2026-12-28');
      await panel.getByLabel('Last day').fill('2027-01-01');
      await expect(panel.getByRole('status')).toContainText('3 working days');
    },
  },
  {
    name: 'team time off', path: '/time-off', role: 'employee',
    act: async (page) => {
      await page.getByText('Team', { exact: true }).click();
      await expect(page.getByText('Alex Rivera').first()).toBeVisible();
    },
  },
  {
    name: 'log overtime panel', path: '/time-off', role: 'admin', dialog: 'Log overtime',
    act: async (page) => {
      await page.getByRole('button', { name: 'Log overtime' }).click();
      const panel = page.getByRole('dialog', { name: 'Log overtime' });
      await panel.getByRole('button', { name: 'Use 17:35–20:05, 2h 30m' }).click();
      await expect(panel.getByRole('status')).toContainText('This week');
    },
  },
  {
    name: 'request banked time panel', path: '/time-off', role: 'employee', dialog: 'Request time off',
    act: async (page) => {
      await page.getByRole('button', { name: 'Request time off' }).click();
      const panel = page.getByRole('dialog', { name: 'Request time off' });
      await panel.getByText('Banked time', { exact: true }).click();
      await panel.getByLabel('First day').fill('2026-12-11');
      await expect(panel.getByRole('status')).toContainText('banked time left');
    },
  },
  { name: 'overtime limits panel', path: '/admin?tab=time-off', role: 'admin', act: page => page.getByRole('button', { name: 'Edit the limits from May 1, 2026' }).click(), dialog: 'Edit overtime limits' },
  { name: 'overtime saving panel', path: '/admin?tab=time-off', role: 'admin', act: page => page.getByRole('button', { name: 'Change how overtime is saved as time off' }).click(), dialog: 'Overtime saved as time off' },
  { name: 'day off panel', path: '/admin?tab=time-off', role: 'admin', act: page => page.getByRole('button', { name: 'Add day off' }).click(), dialog: 'Add a day off' },
  { name: 'kind of permission panel', path: '/admin?tab=time-off', role: 'admin', act: page => page.getByRole('button', { name: 'Edit Paternity' }).click(), dialog: 'Edit kind of permission' },
  { name: 'profile settings', path: '/account', role: 'admin' },
  { name: 'appearance settings', path: '/account?tab=appearance', role: 'admin' },
  { name: 'integration tokens', path: '/account?tab=integrations', role: 'admin' },
  { name: 'new token panel', path: '/account?tab=integrations', role: 'admin', act: page => page.getByRole('button', { name: 'New token' }).click(), dialog: 'New token' },
  { name: 'viewer people', path: '/viewer', role: 'viewer' },
];

for (const { name, path, role, act, dialog } of CHECKS) {
  test(`${name} meets WCAG 2.1 AA`, async ({ page, baseURL }) => {
    const problems = await open(page, baseURL, path, { role });
    if (act) await act(page);
    if (dialog) await expect(page.getByRole('dialog', { name: dialog })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    const found = violations.map(({ id, help, nodes }) => `${id} (${help}): ${nodes.map(node => node.target.join(' ')).join(', ')}`);
    expect(found).toEqual([]);
    expect(problems).toEqual([]);
  });
}

// Text contrast in the rendered app with each palette, in day and night through the night projects:
// all 16 combinations. Each page shows a different set of roles: the rail, the timetable and charts,
// statuses and chips, the source pills, and the time off calendar's labels.
const SWEEP = ['/', '/admin', '/account?tab=integrations', '/notes', '/time-off', '/time-off/statement'];

test.describe('palette contrast', { tag: '@desktop-only' }, () => {
  for (const theme of THEMES) {
    test(`${theme.name} palette has readable text`, async ({ page, baseURL }) => {
      const found = [];
      for (const path of SWEEP) {
        const problems = await open(page, baseURL, path, { role: 'admin', theme: theme.id });
        const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
        found.push(...violations.flatMap(({ nodes }) => nodes.map(node => `${path}: ${node.target.join(' ')} ${node.any[0]?.message ?? ''}`)));
        found.push(...problems);
      }
      expect(found).toEqual([]);
    });
  }
});
