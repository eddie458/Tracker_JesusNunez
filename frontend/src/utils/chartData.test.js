import test from 'node:test';
import assert from 'node:assert/strict';
import { chartHours, fillPeriods, formatChartDate, hourTicks, projectColor, stackPeriods, weekLabel } from './chartData.js';

test('stacked charts give every day or week each project\'s part, the biggest project first', () => {
  const stacked = [
    { label: '2026-11-30', project: 'Research', color: '#bc596c', minutes: 30 },
    { label: '2026-11-30', project: 'Client portal', color: '#268494', minutes: 240 },
    { label: '2026-12-01', project: '(none)', color: '#94a3b8', minutes: 45 },
    { label: '2026-12-02', project: 'Research', color: '#bc596c', minutes: 90 },
    { label: '2026-12-02', project: 'Client portal', color: '#268494', minutes: 60 },
  ];
  const { series, data } = stackPeriods(stacked, '2026-11-29', '2026-12-02');
  assert.deepEqual(series.map(item => [item.key, item.name, item.hex, item.minutes]),
    [['p0', 'Client portal', '#268494', 300], ['p1', 'Research', '#bc596c', 120], ['p2', null, null, 45]]);
  assert.equal(series[0].fill, projectColor('#268494'));
  assert.equal(series[2].fill, 'var(--no-project)');
  assert.deepEqual(data.map(row => row.label), ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  assert.deepEqual(data.map(row => row.minutes), [0, 270, 45, 150]);
  assert.deepEqual(data.map(row => [row.p0, row.p1, row.p2]), [[0, 0, 0], [4, 0.5, 0], [0, 0, 0.75], [1, 1.5, 0]]);
  // The lowest and highest parts, for the gaps and the rounded top; none on an empty day.
  assert.deepEqual(data.map(row => [row.bottom, row.top]), [[null, null], ['p0', 'p1'], ['p2', 'p2'], ['p0', 'p1']]);
  assert.equal(data[3].hours, 2.5);

  const weeks = stackPeriods(stacked, '2026-11-29', '2026-12-02', 'week');
  assert.deepEqual(weeks.data.map(row => [row.label, row.minutes, row.p0, row.p1, row.p2]),
    [['2026-11-23', 0, 0, 0, 0], ['2026-11-30', 465, 5, 2, 0.75]]);
  assert.deepEqual(stackPeriods([], '2026-11-30', '2026-12-01'), {
    series: [], data: [{ label: '2026-11-30', minutes: 0, bottom: null, top: null, hours: 0 }, { label: '2026-12-01', minutes: 0, bottom: null, top: null, hours: 0 }],
  });
});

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
