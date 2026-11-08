import test from 'node:test';
import assert from 'node:assert/strict';
import { groupTasksByDay, paginateTaskDays, pagerItems, taskDayLabel } from './taskGroups.js';

const days = (...sizes) => sizes.map((size, index) => ({
  day: `2026-10-${String(30 - index).padStart(2, '0')}`,
  tasks: Array.from({ length: size }, (_, position) => ({ id: `${index}-${position}` })),
  totalMinutes: 0,
}));

test('task groups use newest-day-first ordering, correct counts and hour totals', () => {
  const tasks = [
    { id: 1, start_datetime: '2026-10-05 09:00:00', duration_minutes: '30' },
    { id: 2, start_datetime: '2026-10-07 14:00:00', duration_minutes: 90 },
    { id: 3, start_datetime: '2026-10-05 08:00:00', duration_minutes: 60 },
    { id: 4, start_datetime: '2026-10-07 08:00:00', duration_minutes: 15 },
  ];
  const snapshot = structuredClone(tasks);
  const groups = groupTasksByDay(tasks);
  assert.deepEqual(groups.map(group => group.day), ['2026-10-07', '2026-10-05']);
  assert.deepEqual(groups.map(group => group.totalMinutes), [105, 90]);
  assert.deepEqual(groups.map(group => group.tasks.map(task => task.id)), [[2, 4], [1, 3]]);
  assert.deepEqual(tasks, snapshot);
});

test('overnight entries are grouped once by start date, including across years', () => {
  const task = { id: 1, start_datetime: '2026-12-31 23:00:00', end_datetime: '2027-01-01 01:00:00', duration_minutes: 120 };
  assert.deepEqual(groupTasksByDay([task]), [{ day: '2026-12-31', tasks: [task], totalMinutes: 120 }]);
});

test('empty filtered ranges are supported and dates have readable day headings', () => {
  assert.deepEqual(groupTasksByDay([]), []);
  assert.equal(taskDayLabel('2026-10-07', 'en-US'), 'Wednesday, October 7, 2026');
});

test('pages fill up to the limit without splitting a day', () => {
  const pages = paginateTaskDays(days(12, 8, 1, 19, 2), 20);
  assert.deepEqual(pages.map(page => page.groups.length), [2, 2, 1]);
  assert.deepEqual(pages.map(page => [page.first, page.last]), [[1, 20], [21, 40], [41, 42]]);
});

test('a day larger than the limit gets its own page and later days continue after it', () => {
  const pages = paginateTaskDays(days(3, 25, 4), 20);
  assert.deepEqual(pages.map(page => page.groups.map(group => group.tasks.length)), [[3], [25], [4]]);
  assert.deepEqual(pages.map(page => [page.first, page.last]), [[1, 3], [4, 28], [29, 32]]);
});

test('pagination keeps every task once and in order, and an empty list has no pages', () => {
  const groups = days(7, 7, 7, 7, 7, 7);
  const paged = paginateTaskDays(groups).flatMap(page => page.groups).flatMap(group => group.tasks);
  assert.deepEqual(paged, groups.flatMap(group => group.tasks));
  assert.deepEqual(paginateTaskDays([]), []);
});

test('page buttons show the ends and neighbors, and only real gaps are collapsed', () => {
  assert.deepEqual(pagerItems(1, 1), [1]);
  assert.deepEqual(pagerItems(1, 5), [1, 2, null, 5]);
  assert.deepEqual(pagerItems(3, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(pagerItems(4, 12), [1, 2, 3, 4, 5, null, 12]);
  assert.deepEqual(pagerItems(6, 12), [1, null, 5, 6, 7, null, 12]);
  assert.deepEqual(pagerItems(12, 12), [1, null, 11, 12]);
});
