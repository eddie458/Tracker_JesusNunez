// Accessibility checks with axe: the WCAG 2.1 A and AA rules on the dashboards, the Tasks page and
// the panels and dialogs they open, on desktop and phone, in day and night. A failure lists each
// rule broken and the elements that break it.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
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
  { name: 'appearance settings', path: '/account', role: 'admin' },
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
