import test from 'node:test';
import assert from 'node:assert/strict';
import { groupTasksByDay, taskDayLabel } from './taskGroups.js';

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
