// Shared by the screenshot and accessibility tests: the fixed clock and a way to open a page as a
// role, with saved appearance choices.
import { LAST_DENSITY_KEY, LAST_PAIRING_KEY, LAST_THEME_KEY } from '../src/utils/themes.js';
import { ROLE_COOKIE } from '../mock/api.js';

// 14:10 on the last day of the mock API's entries (MOCK_TODAY in playwright.config.js).
export const NOW = new Date('2026-12-03T14:10:00Z');

// Opens a page signed in as `role` (signed out without one) with an optional saved palette, font
// pairing and density, and returns the API and script errors seen along the way.
export async function open(page, baseURL, path, { role, theme, pairing, density } = {}) {
  const problems = [];
  page.on('pageerror', (error) => problems.push(`Script error: ${error.message}`));
  page.on('response', (response) => {
    const { pathname } = new URL(response.url());
    if (!pathname.startsWith('/api/') || response.status() < 400) return;
    if (!role && pathname === '/api/auth/me') return; // Signed out on purpose.
    problems.push(`${response.status()} ${response.request().method()} ${pathname}`);
  });
  if (role) await page.context().addCookies([{ name: ROLE_COOKIE, value: role, url: baseURL }]);
  if (theme || pairing || density) {
    await page.addInitScript((saved) => {
      for (const [key, value] of saved) if (value) localStorage.setItem(key, value);
    }, [[LAST_THEME_KEY, theme], [LAST_PAIRING_KEY, pairing], [LAST_DENSITY_KEY, density]]);
  }
  // The clock starts at NOW and keeps running: a frozen clock would stall the charts' throttled
  // resize handling and leave them at whatever width they had when they first rendered.
  await page.clock.install({ time: NOW });
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await page.evaluate(async () => { await document.fonts.ready; });
  return problems;
}
