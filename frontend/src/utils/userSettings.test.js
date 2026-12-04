import test from 'node:test';
import assert from 'node:assert/strict';
import { isoDate } from './format.js';
import { formatLoginTime, loginTimestamp, signInParts, userSettingsPayload } from './userSettings.js';

test('login timestamps are interpreted as UTC and missing history is not called never logged in', () => {
  assert.equal(loginTimestamp('2026-10-07 03:04:05').toISOString(), '2026-10-07T03:04:05.000Z');
  assert.equal(loginTimestamp('2026-10-07T03:04:05Z').toISOString(), '2026-10-07T03:04:05.000Z');
  assert.equal(loginTimestamp(null), null);
  assert.equal(loginTimestamp('invalid'), null);
  assert.equal(formatLoginTime(null), 'No recorded sign-ins');
});

test('unchanged passwords are omitted and viewer targets are normalized without duplicates', () => {
  const form = { name: '  Test user ', email: ' test@example.com ', role: 'viewer', is_active: true, password: '' };
  assert.deepEqual(userSettingsPayload(form, ['2', 2, 3]), { name: 'Test user', email: 'test@example.com', role: 'viewer', is_active: true, viewer_target_ids: [2, 3] });
  const reset = userSettingsPayload({ ...form, password: '  keep spaces  ' }, []);
  assert.equal(reset.password, '  keep spaces  ');
  assert.deepEqual(reset.viewer_target_ids, []);
  const employee = userSettingsPayload({ ...form, role: 'employee' }, [2]);
  assert.ok(!('viewer_target_ids' in employee));
  assert.ok(!('password' in employee));
});

test('a sign-in reads as a day near today and a 24-hour time on this device', () => {
  const at = loginTimestamp('2026-12-02 17:40:05');
  const today = isoDate(new Date(at.getTime() + 86400000));
  const pad = (n) => String(n).padStart(2, '0');
  assert.deepEqual(signInParts('2026-12-02 17:40:05', today, 'en-US'), { day: 'Yesterday', time: `${pad(at.getHours())}:${pad(at.getMinutes())}` });
  assert.equal(signInParts(null, today), null);
});
