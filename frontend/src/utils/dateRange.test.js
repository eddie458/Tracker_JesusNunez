import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOM_RANGE, DEFAULT_RANGE, isIsoDate, moveRangeEnd, presetDates, rangeParams, rangePhrase, readRange, shiftDays,
  weekStart,
} from './dateRange.js';
import { isoDate } from './format.js';

const params = query => new URLSearchParams(query);
const TODAY = '2026-12-03'; // A Thursday.

test('presets cover the days up to and including today', () => {
  assert.deepEqual(presetDates('today', TODAY), { from: TODAY, to: TODAY });
  assert.deepEqual(presetDates('week', TODAY), { from: '2026-11-30', to: TODAY });
  assert.deepEqual(presetDates('month', TODAY), { from: '2026-12-01', to: TODAY });
  assert.deepEqual(presetDates('30d', TODAY), { from: '2026-11-04', to: TODAY });
});

test('weeks start on Monday, and sums cross months, years and leap days', () => {
  assert.equal(weekStart('2026-11-30'), '2026-11-30');
  assert.equal(weekStart('2026-12-06'), '2026-11-30');
  assert.equal(weekStart('2027-01-01'), '2026-12-28');
  assert.equal(shiftDays('2028-03-01', -1), '2028-02-29');
  assert.equal(shiftDays('2026-12-31', 1), '2027-01-01');
  // The day the clocks change in much of Europe and North America makes no difference.
  assert.equal(shiftDays('2026-03-29', 1), '2026-03-30');
  assert.equal(shiftDays('2026-11-01', -1), '2026-10-31');
});

test('the address holds a preset, chosen dates, or nothing for the last 30 days', () => {
  assert.deepEqual(readRange(params(''), TODAY), { preset: DEFAULT_RANGE, from: '2026-11-04', to: TODAY });
  assert.deepEqual(readRange(params('range=week'), TODAY), { preset: 'week', from: '2026-11-30', to: TODAY });
  assert.deepEqual(readRange(params('from=2026-11-01&to=2026-11-15'), TODAY), { preset: CUSTOM_RANGE, from: '2026-11-01', to: '2026-11-15' });
  // Links from before presets were saved by name still open on the same dates.
  assert.deepEqual(readRange(params('from=2026-12-03&to=2026-12-03'), TODAY), { preset: CUSTOM_RANGE, from: TODAY, to: TODAY });
});

test('a broken address falls back to the default, and reversed dates are swapped', () => {
  assert.equal(readRange(params('range=fortnight'), TODAY).preset, DEFAULT_RANGE);
  assert.equal(readRange(params('from=2026-02-30&to=2026-03-02'), TODAY).preset, DEFAULT_RANGE);
  assert.equal(readRange(params('from=2026-11-01'), TODAY).preset, DEFAULT_RANGE);
  assert.deepEqual(readRange(params('from=2026-11-15&to=2026-11-01'), TODAY), { preset: CUSTOM_RANGE, from: '2026-11-01', to: '2026-11-15' });
});

test('a range writes back to the address it was read from', () => {
  for (const query of ['', 'range=today', 'range=week', 'range=month', 'from=2026-11-01&to=2026-11-15']) {
    const range = readRange(params(query), TODAY);
    const written = new URLSearchParams(Object.entries(rangeParams(range)).filter(([, value]) => value));
    assert.equal(written.toString(), query);
  }
});

test('moving one end of chosen dates past the other moves both', () => {
  const range = { from: '2026-11-01', to: '2026-11-15' };
  assert.deepEqual(moveRangeEnd(range, 'from', '2026-11-10'), { from: '2026-11-10', to: '2026-11-15' });
  assert.deepEqual(moveRangeEnd(range, 'from', '2026-11-20'), { from: '2026-11-20', to: '2026-11-20' });
  assert.deepEqual(moveRangeEnd(range, 'to', '2026-10-20'), { from: '2026-10-20', to: '2026-10-20' });
  // A cleared or half-typed date leaves the range as it was.
  assert.deepEqual(moveRangeEnd(range, 'to', ''), range);
});

test('totals read naturally for each range', () => {
  assert.equal(rangePhrase('week'), 'this week');
  assert.equal(rangePhrase(DEFAULT_RANGE), 'in the last 30 days');
  assert.equal(rangePhrase(CUSTOM_RANGE), 'in these dates');
});

test('dates are checked for real days', () => {
  assert.equal(isIsoDate('2026-12-03'), true);
  assert.equal(isIsoDate('2026-02-29'), false);
  assert.equal(isIsoDate('2026-12-3'), false);
  assert.equal(isIsoDate(null), false);
});

test('today is the date on the user’s own calendar, not in UTC', () => {
  // Late in the evening, local time, whatever the time zone the tests run in.
  assert.equal(isoDate(new Date(2026, 11, 3, 23, 30)), '2026-12-03');
  assert.equal(isoDate(new Date(2026, 11, 3, 0, 15)), '2026-12-03');
});
