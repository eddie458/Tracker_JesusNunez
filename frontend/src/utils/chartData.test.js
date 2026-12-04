import test from 'node:test';
import assert from 'node:assert/strict';
import { chartHours, fillPeriods, formatChartDate, hourTicks, projectColor, weekLabel } from './chartData.js';

test('project colours follow the night lift, and missing colours use the no-project grey', () => {
  assert.equal(projectColor('#AB3456'), 'color-mix(in oklab, #AB3456, #fff var(--project-lift))');
  for (const value of [null, undefined, '', 'red', '#abc', 'url(#x)']) assert.equal(projectColor(value), 'var(--no-project)');
});

test('chart dates are compact, week labels start on Monday, and totals use exact minutes', () => {
  assert.equal(weekLabel('2026-10-07'), '2026-10-05');
  assert.equal(weekLabel('2026-01-01'), '2025-12-29');
  assert.equal(chartHours({ minutes: 20, hours: 0.33 }), 1 / 3);
  assert.ok(!formatChartDate('2026-10-05').includes('2026'));
  assert.ok(formatChartDate('2026-10-05', true).includes('2026'));
});

test('hour axes step in round sizes, at most four of them, up to the peak or just past it', () => {
  assert.deepEqual(hourTicks(9.5), [0, 3, 6, 9, 12]);
  assert.deepEqual(hourTicks(8), [0, 2, 4, 6, 8]);
  assert.deepEqual(hourTicks(33.25), [0, 10, 20, 30, 40]);
  assert.deepEqual(hourTicks(160), [0, 40, 80, 120, 160]);
  assert.deepEqual(hourTicks(0.5), [0, 1]);
  assert.deepEqual(hourTicks(0), [0, 1]);
  assert.deepEqual(hourTicks(3000), [0, 800, 1600, 2400, 3200]);
});

test('charts get every day or week in the dates, with zero where nothing was logged', () => {
  const days = [{ label: '2026-11-30', minutes: 90 }, { label: '2026-12-02', minutes: 30 }];
  assert.deepEqual(fillPeriods(days, '2026-11-30', '2026-12-03'), [
    { label: '2026-11-30', hours: 1.5 }, { label: '2026-12-01', hours: 0 },
    { label: '2026-12-02', hours: 0.5 }, { label: '2026-12-03', hours: 0 },
  ]);
  // Week rows are labelled by their first day in the dates; they line up on Mondays.
  const weeks = [{ label: '2026-11-18', minutes: 600 }, { label: '2026-11-30', minutes: 120 }];
  assert.deepEqual(fillPeriods(weeks, '2026-11-18', '2026-12-03', 'week'), [
    { label: '2026-11-16', hours: 10 }, { label: '2026-11-23', hours: 0 }, { label: '2026-11-30', hours: 2 },
  ]);
  assert.deepEqual(fillPeriods([], '2026-12-03', '2026-12-03'), [{ label: '2026-12-03', hours: 0 }]);
});
