import test from 'node:test';
import assert from 'node:assert/strict';
import { clockMinutes, clockTime, fmtDuration, fmtDurationLong, minutesFromHours, relativeDay } from './format.js';

test('durations read as hours and minutes, with minutes padded to line up', () => {
  assert.equal(fmtDuration(105), '1h 45m');
  assert.equal(fmtDuration(120), '2h');
  assert.equal(fmtDuration(45), '45m');
  assert.equal(fmtDuration(65), '1h 05m');
  assert.equal(fmtDuration(0), '0m');
  assert.equal(fmtDuration(7335), '122h 15m');
  assert.equal(fmtDuration('90'), '1h 30m');
  assert.equal(fmtDuration(-5), '0m');
  assert.equal(fmtDuration(null), '0m');
});

test('durations in words, for screen readers', () => {
  assert.equal(fmtDurationLong(105), '1 hour 45 minutes');
  assert.equal(fmtDurationLong(120), '2 hours');
  assert.equal(fmtDurationLong(1), '1 minute');
  assert.equal(fmtDurationLong(61), '1 hour 1 minute');
  assert.equal(fmtDurationLong(0), '0 minutes');
});

test('hours rounded to 2 decimals give their minutes back exactly', () => {
  for (let minutes = 0; minutes <= 600; minutes++) {
    assert.equal(minutesFromHours(Math.round((minutes / 60) * 100) / 100), minutes);
  }
  assert.equal(minutesFromHours(null), 0);
});

test('clock times convert to minutes and back', () => {
  assert.equal(clockMinutes('13:45'), 825);
  assert.equal(clockMinutes('08:30:00'), 510);
  assert.equal(clockTime(825), '13:45');
  assert.equal(clockTime(1440), '00:00');
  assert.equal(clockTime(5), '00:05');
});

test('dates near today read Today or Yesterday, others a short date with the year only when needed', () => {
  assert.equal(relativeDay('2026-12-03', '2026-12-03'), 'Today');
  assert.equal(relativeDay('2026-12-02', '2026-12-03'), 'Yesterday');
  assert.equal(relativeDay('2026-12-01', '2026-12-03', { locale: 'en-US' }), 'Tue, Dec 1');
  assert.equal(relativeDay('2026-12-01', '2026-12-03', { long: true, locale: 'en-US' }), 'Tuesday, December 1');
  assert.equal(relativeDay('2025-12-31', '2026-01-02', { locale: 'en-US' }), 'Wed, Dec 31, 2025');
});
