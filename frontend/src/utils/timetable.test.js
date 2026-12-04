import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blockLabel, blockSummary, dayLabel, isoWeek, overlapping, projectCode, rangeLabel, routeBlocks, routeEntries, routeStops,
  routeTicks, routeWindow, shortDayLabel, spansAround, suggestTimes, taskSpan, weekSoFar,
} from './timetable.js';

const task = (start, end, extra = {}) => ({ start_datetime: start, end_datetime: end, ...extra });

test('an entry sits on its start day, and one past midnight ends that day at 24:00', () => {
  assert.deepEqual(taskSpan(task('2026-12-03 12:00:00', '2026-12-03 13:45:00')), { start: 720, end: 825, overnight: false });
  assert.deepEqual(taskSpan(task('2026-12-03 23:00:00', '2026-12-04 01:00:00')), { start: 1380, end: 1440, overnight: true });
});

test('a route line spans 08:00 to 18:00, widened to whole hours around the entries and now', () => {
  assert.deepEqual(routeWindow([]), { from: 8, to: 18 });
  assert.deepEqual(routeWindow([{ start: 7 * 60 + 30, end: 19 * 60 + 10 }]), { from: 7, to: 20 });
  assert.deepEqual(routeWindow([{ start: 600, end: 660 }], { now: 22 * 60 + 5 }), { from: 8, to: 23 });
  assert.deepEqual(routeWindow([{ start: 1380, end: 1440 }]), { from: 8, to: 24 });
});

test('hour labels thin out on narrow lines and stay on whole steps', () => {
  assert.deepEqual(routeTicks({ from: 8, to: 18 }, 1000), [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
  assert.deepEqual(routeTicks({ from: 8, to: 18 }, 400), [8, 10, 12, 14, 16, 18]);
  assert.deepEqual(routeTicks({ from: 7, to: 20 }, 300), [9, 12, 15, 18]);
  assert.deepEqual(routeTicks({ from: 0, to: 24 }, 150), [0, 6, 12, 18, 24]);
});

// A fictional busy morning: [start, end, project, title].
const entry = ([start, end, project, name], key) => ({ key, start, end, project, name, minutes: end - start });
const MORNING = [
  [480, 525, 'Client portal', 'Checkout flow QA'],
  [525, 540, 'Research', 'Survey replies'],
  [540, 580, 'Client portal', 'Checkout flow QA'],
  [580, 625, 'Client portal', 'Sprint planning'],
  [628, 650, 'Client portal', 'Code review'],
  [650, 660, null, 'Email triage'],
  [720, 765, 'Data pipeline', 'Query tuning'],
].map(entry);

test('route entries carry their project, code, colour, inks and what they were', () => {
  const [line] = routeEntries([{
    id: 7, name: 'Sprint planning', start_datetime: '2026-12-03 09:40:00', end_datetime: '2026-12-03 10:25:00',
    duration_minutes: 45, project_name: 'Client portal', project_color: '#0f766e',
  }]);
  assert.deepEqual(
    { ...line, color: undefined },
    { key: 7, start: 580, end: 625, until: '10:25', minutes: 45, name: 'Sprint planning', project: 'Client portal', code: 'CP', color: undefined, inks: { day: '#ffffff', night: '#000000' } },
  );
  assert.match(line.color, /color-mix\(in oklab, #0f766e/);
  const [none] = routeEntries([{ id: 8, name: 'Email triage', start_datetime: '2026-12-03 23:30:00', end_datetime: '2026-12-04 00:15:00', duration_minutes: 45 }]);
  assert.deepEqual([none.project, none.code, none.inks, none.end, none.until], [null, null, null, 1440, '00:15']);
});

test('back-to-back entries of one project join into a block; other projects and breaks cut it', () => {
  const blocks = routeBlocks(MORNING);
  assert.deepEqual(blocks.map(block => [block.start, block.end, block.project, block.entries.length]), [
    [480, 525, 'Client portal', 1], [525, 540, 'Research', 1], [540, 650, 'Client portal', 3], [650, 660, null, 1], [720, 765, 'Data pipeline', 1],
  ]);
  // A gap over 5 minutes keeps entries of one project apart.
  assert.equal(routeBlocks(MORNING, { join: 2 }).length, 6);
  // The entry being edited stays a block of its own.
  assert.deepEqual(routeBlocks(MORNING, { keep: 3 }).map(block => block.entries.map(item => item.key)), [[0], [1], [2], [3], [4], [5], [6]]);
  assert.deepEqual(routeBlocks(MORNING, { keep: 2 }).map(block => block.entries.map(item => item.key)), [[0], [1], [2], [3, 4], [5], [6]]);
  assert.deepEqual(routeBlocks([]), []);
});

test('block ends round where a break of 15 minutes or more begins, and the day\'s first and last', () => {
  const ends = routeBlocks(MORNING).map(block => [block.roundStart, block.roundEnd]);
  assert.deepEqual(ends, [[true, false], [false, false], [false, false], [false, true], [true, true]]);
  const [first, second] = routeBlocks([entry([540, 600, 'A', 'x'], 1), entry([614, 660, 'B', 'y'], 2)]);
  assert.deepEqual([first.roundEnd, second.roundStart], [false, false]);
});

test('a day has two stops: where it starts and where it ends', () => {
  assert.deepEqual(routeStops(MORNING), [480, 765]);
  assert.deepEqual(routeStops([entry([600, 600, 'A', 'x'], 1)]), [600]);
  assert.deepEqual(routeStops([]), []);
});

test('a block says its project, times, length and entries', () => {
  const blocks = routeBlocks(MORNING);
  assert.deepEqual(blockSummary(blocks[2]), {
    project: 'Client portal', from: '09:00', until: '10:50', minutes: 107,
    what: '3 entries: Checkout flow QA, Sprint planning, Code review',
  });
  assert.equal(blockLabel(blocks[3]), '10:50 to 11:00, No project, 10 minutes: Email triage');
  // An entry drawn from a form has no title of its own yet.
  assert.equal(blockLabel({ start: 600, end: 690, project: 'Research', entries: [{ start: 600, end: 690 }] }), '10:00 to 11:30, Research, 1 hour 30 minutes');
});

test('overlaps count shared minutes only, and an end before the start runs into the next day', () => {
  const others = [{ start: 600, end: 660 }, { start: 720, end: 825 }, { start: 1410, end: 1470 }];
  assert.deepEqual(overlapping({ start: 660, end: 720 }, others), []);
  assert.deepEqual(overlapping({ start: 650, end: 730 }, others), [others[0], others[1]]);
  assert.deepEqual(overlapping({ start: 1400, end: 30 }, others), [others[2]]);
});

test('entries around a day are placed on its clock, including one from the night before', () => {
  const tasks = [
    task('2026-12-02 23:00:00', '2026-12-03 00:30:00', { id: 1 }),
    task('2026-12-03 09:00:00', '2026-12-03 10:00:00', { id: 2 }),
    task('2026-12-01 09:00:00', '2026-12-01 10:00:00', { id: 3 }),
  ];
  assert.deepEqual(spansAround(tasks, '2026-12-03').map(({ task: t, start, end }) => [t.id, start, end]), [[1, -60, 30], [2, 540, 600]]);
});

test('a new entry runs from where the day left off to now, or the hour before now', () => {
  assert.deepEqual(suggestTimes([{ start: 510, end: 630 }, { start: 720, end: 825 }], 852), { start: 825, end: 850 });
  assert.deepEqual(suggestTimes([], 852), { start: 790, end: 850 });
  assert.deepEqual(suggestTimes([{ start: 900, end: 960 }], 852), { start: 790, end: 850 });
  assert.deepEqual(suggestTimes([{ start: -60, end: 30 }], 20), { start: 0, end: 20 });
});

test('the week so far runs from Monday, with the weekend only once it has entries', () => {
  assert.deepEqual(weekSoFar('2026-12-03'), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03']);
  assert.deepEqual(weekSoFar('2026-12-06'), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
  assert.deepEqual(weekSoFar('2026-12-06', new Set(['2026-12-05'])).at(-1), '2026-12-05');
  assert.deepEqual(weekSoFar('2026-11-30'), ['2026-11-30']);
});

test('days, short days and ranges read naturally, with years only when needed', () => {
  const options = { today: '2026-12-03', locale: 'en-US' };
  assert.equal(dayLabel('2026-12-03', options), 'Thursday, December 3');
  assert.equal(dayLabel('2025-12-31', options), 'Wednesday, December 31, 2025');
  assert.equal(dayLabel('2026-12-03', { ...options, locale: 'en-GB' }), 'Thursday 3 December');
  assert.equal(shortDayLabel('2026-12-03', 'en-US'), 'Thu 3');
  assert.equal(rangeLabel('2026-11-04', '2026-12-03', options), 'November 4 to December 3');
  assert.equal(rangeLabel('2026-12-03', '2026-12-03', options), 'December 3');
  assert.equal(rangeLabel('2025-12-29', '2026-01-04', options), 'December 29, 2025 to January 4, 2026');
});

test('ISO weeks follow the Thursday rule across years', () => {
  assert.deepEqual(isoWeek('2026-12-03'), { year: 2026, week: 49 });
  assert.deepEqual(isoWeek('2027-01-01'), { year: 2026, week: 53 });
  assert.deepEqual(isoWeek('2024-12-30'), { year: 2025, week: 1 });
});

test('project codes take the first letters of two words, or two letters of one', () => {
  assert.equal(projectCode('Client portal'), 'CP');
  assert.equal(projectCode('Ops & admin'), 'OA');
  assert.equal(projectCode('Research'), 'RE');
  assert.equal(projectCode('  data   pipeline v2 '), 'DP');
  assert.equal(projectCode('Équipe nord'), 'ÉN');
  assert.equal(projectCode(''), '?');
});

