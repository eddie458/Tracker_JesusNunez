import test from 'node:test';
import assert from 'node:assert/strict';
import {
  badgeInks, contrastRatio, dayLabel, inkOn, isoWeek, liftColor, overlapping, projectCode, rangeLabel, routeTicks,
  routeWindow, shortDayLabel, spansAround, suggestTimes, taskSpan, thinStops, weekSoFar,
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

test('stops too close to draw apart are thinned, keeping the first and the day\'s last', () => {
  assert.deepEqual(thinStops([510, 630, 630, 720, 825], 30), [510, 630, 720, 825]);
  assert.deepEqual(thinStops([675, 540, 600, 615, 660, 720], 30), [540, 600, 660, 720]);
  assert.deepEqual(thinStops([540, 600, 610], 30), [540, 610]);
  assert.deepEqual(thinStops([540, 550], 30), [540, 550]);
  assert.deepEqual(thinStops([540, 550], 0), [540, 550]);
  assert.deepEqual(thinStops([], 30), []);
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

test('the night lift matches CSS color-mix in OKLab', () => {
  // color-mix(in oklab, black, white 50%) is a mid grey of OKLab lightness 0.5.
  assert.equal(liftColor('#000000', 0.5), '#636363');
  assert.equal(liftColor('#ffffff', 0.32), '#ffffff');
  assert.equal(liftColor('#0f766e', 0), '#0f766e');
});

test('badge text is white or black, whichever has more contrast, in day and night', () => {
  for (const hex of ['#0f766e', '#c2410c', '#4338ca', '#a16207', '#be185d', '#f2a600', '#257de0', '#ffffff', '#000000']) {
    const inks = badgeInks(hex);
    const other = (ink) => (ink === '#ffffff' ? '#000000' : '#ffffff');
    assert.ok(contrastRatio(hex, inks.day) >= contrastRatio(hex, other(inks.day)), `${hex} by day`);
    const night = liftColor(hex, 0.32);
    assert.ok(contrastRatio(night, inks.night) >= contrastRatio(night, other(inks.night)), `${hex} at night`);
  }
  assert.equal(inkOn('#0f766e'), '#ffffff');
  assert.equal(inkOn('#f2a600'), '#000000');
  assert.equal(badgeInks(null), null);
  assert.equal(badgeInks('teal'), null);
});
