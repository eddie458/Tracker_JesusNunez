import test from 'node:test';
import assert from 'node:assert/strict';
import { dayProjects, daysLogged, projectShares, weeklyTotals } from './dashboard.js';

const day = (label, minutes) => ({ label, minutes, hours: Math.round((minutes / 60) * 100) / 100 });

test('weekly totals cover the last weeks up to this one, oldest first, with empty weeks as zero', () => {
  const rows = [day('2026-11-30', 90), day('2026-12-03', 30), day('2026-11-24', 60), day('2026-10-01', 600)];
  assert.deepEqual(weeklyTotals(rows, '2026-12-03', 3), [
    { week: '2026-11-16', minutes: 0 },
    { week: '2026-11-23', minutes: 60 },
    { week: '2026-11-30', minutes: 120 },
  ]);
});

test('days logged count only days with time, from the start date to today', () => {
  const rows = [day('2026-11-30', 90), day('2026-12-01', 0), day('2026-12-02', 15), day('2026-12-03', 30)];
  assert.equal(daysLogged(rows, '2026-12-01', '2026-12-03'), 2);
  assert.equal(daysLogged([], '2026-12-01', '2026-12-03'), 0);
});

test('projects rank by time, with whole-percent shares and nothing for empty projects', () => {
  const { total, rows } = projectShares([
    { label: 'Research', minutes: 60 }, { label: 'Client portal', minutes: 180 }, { label: '(none)', minutes: 0 },
    { label: 'Brand refresh', hours: 1 },
  ]);
  assert.equal(total, 300);
  assert.deepEqual(rows.map(row => [row.label, row.minutes, row.share]), [['Client portal', 180, 60], ['Brand refresh', 60, 20], ['Research', 60, 20]]);
  assert.deepEqual(projectShares([]), { total: 0, rows: [] });
});

test("a day's projects appear in the order of their first entry, with their minutes", () => {
  const task = (start, project, minutes) => ({ start_datetime: `2026-12-03 ${start}:00`, project_name: project, project_color: '#000000', duration_minutes: minutes });
  assert.deepEqual(dayProjects([task('12:00', 'Client portal', 105), task('08:30', 'Data pipeline', 120), task('10:30', 'Client portal', 90), task('14:00', null, 30)]), [
    { name: 'Data pipeline', color: '#000000', minutes: 120 },
    { name: 'Client portal', color: '#000000', minutes: 195 },
    { name: null, color: '#000000', minutes: 30 },
  ]);
});
