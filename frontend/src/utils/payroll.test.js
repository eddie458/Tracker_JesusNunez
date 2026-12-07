import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DETAIL_COLUMNS, SUMMARY_COLUMNS, detailsCsv, fileName, hours, periodOf, periodProblem, shiftPeriod, summaryCsv, text,
} from './payroll.js';

test('pay periods hold the date they are chosen from', () => {
  assert.deepEqual(periodOf('fortnight', '2026-12-03'), { from: '2026-12-01', to: '2026-12-15' });
  assert.deepEqual(periodOf('fortnight', '2026-12-15'), { from: '2026-12-01', to: '2026-12-15' });
  assert.deepEqual(periodOf('fortnight', '2026-12-16'), { from: '2026-12-16', to: '2026-12-31' });
  assert.deepEqual(periodOf('fortnight', '2027-02-20'), { from: '2027-02-16', to: '2027-02-28' });
  assert.deepEqual(periodOf('fortnight', '2028-02-29'), { from: '2028-02-16', to: '2028-02-29' });
  assert.deepEqual(periodOf('week', '2026-12-03'), { from: '2026-11-30', to: '2026-12-06' });
  assert.deepEqual(periodOf('week', '2026-11-30'), { from: '2026-11-30', to: '2026-12-06' });
  assert.deepEqual(periodOf('month', '2026-11-16'), { from: '2026-11-01', to: '2026-11-30' });
});

test('periods step back and forward by one of their kind', () => {
  const first = periodOf('fortnight', '2026-12-03');
  assert.deepEqual(shiftPeriod('fortnight', first, -1), { from: '2026-11-16', to: '2026-11-30' });
  assert.deepEqual(shiftPeriod('fortnight', first, 1), { from: '2026-12-16', to: '2026-12-31' });
  assert.deepEqual(shiftPeriod('fortnight', { from: '2026-12-16', to: '2026-12-31' }, 1), { from: '2027-01-01', to: '2027-01-15' });
  assert.deepEqual(shiftPeriod('week', periodOf('week', '2026-12-03'), -1), { from: '2026-11-23', to: '2026-11-29' });
  assert.deepEqual(shiftPeriod('month', periodOf('month', '2026-12-03'), 1), { from: '2027-01-01', to: '2027-01-31' });
  assert.deepEqual(shiftPeriod('month', periodOf('month', '2026-03-31'), -1), { from: '2026-02-01', to: '2026-02-28' });
});

test('a custom period has both dates, in order, a year at most', () => {
  assert.equal(periodProblem({ from: '2026-01-01', to: '2026-12-31' }), null);
  assert.equal(periodProblem({ from: '2026-01-01', to: '2027-01-01' }), null);
  assert.equal(periodProblem({ from: '2026-01-01', to: '2027-01-02' }), 'Choose a year at most.');
  assert.equal(periodProblem({ from: '2028-02-29', to: '2029-02-28' }), null);
  assert.equal(periodProblem({ from: '2028-02-29', to: '2029-03-01' }), 'Choose a year at most.');
  assert.equal(periodProblem({ from: '2026-12-02', to: '2026-12-01' }), 'The period ends before it starts.');
  assert.equal(periodProblem({ from: '', to: '2026-12-01' }), 'Choose both dates.');
});

test('hours are decimal with two places', () => {
  assert.equal(hours(90), '1.50');
  assert.equal(hours(20), '0.33');
  assert.equal(hours(0), '0.00');
  assert.equal(hours(null), '');
});

test('text cells are quoted and formulas are written as text', () => {
  assert.equal(text('Ana Torres'), '"Ana Torres"');
  assert.equal(text('Say "hello", then go'), '"Say ""hello"", then go"');
  assert.equal(text('=SUM(A1)'), `"'=SUM(A1)"`);
  assert.equal(text('-2'), `"'-2"`);
  assert.equal(text("'quoted"), `"''quoted"`);
});

const person = (fields) => ({
  id: 2, name: 'Ana Torres', active: true, start_date: '2023-10-14',
  overtime: { double: 540, double_days: 3, triple: 120, triple_days: 1, saved: 120, banked: 360 },
  rest_day_work: { days: 1, minutes: 180 },
  vacation: { days: 3, premium_days: 3 },
  permissions: { paid_days: 0, paid_minutes: 120, unpaid_days: 1, unpaid_minutes: 0 },
  banked: { days: 0, minutes: 240 },
  ...fields,
});
const line = (fields) => ({
  user_id: 2, person: 'Ana Torres', kind: 'overtime', from: '2026-11-17', to: '2026-11-17', name: null, start_time: null, end_time: null,
  days: null, minutes: null, double: null, triple: null, compensation: null, banked: null, paid: null, premium_days: null, ...fields,
});

test('the summary has a row per person, with byte order mark and Windows line ends', () => {
  const file = summaryCsv({ people: [person(), person({ id: 5, name: 'Diego Herrera', active: false, start_date: null })] });
  assert.ok(file.startsWith('﻿"Person","Active","Start date",'));
  const rows = file.slice(1).split('\r\n');
  assert.equal(rows.length, 4);
  assert.equal(rows[3], '');
  assert.equal(rows[0].split(',').length, SUMMARY_COLUMNS.length);
  assert.equal(rows[1], '"Ana Torres","Yes",2023-10-14,9.00,3,2.00,1,2.00,6.00,1,3.00,3,3,0,2.00,1,0.00,4.00,0');
  assert.ok(rows[2].startsWith('"Diego Herrera","No",,'));
});

test('the details list each item in words', () => {
  const file = detailsCsv({
    lines: [
      line({ name: 'Quarter-end close', start_time: '18:00', end_time: '21:00', minutes: 180, double: 120, triple: 60, compensation: 'paid' }),
      line({ kind: 'vacation', from: '2026-11-18', to: '2026-11-20', days: 3, premium_days: 3 }),
      line({ kind: 'permission', from: '2026-11-24', to: '2026-11-24', name: 'Medical appointment', start_time: '09:00', end_time: '11:00', minutes: 120, paid: true }),
    ],
  });
  const rows = file.slice(1).split('\r\n');
  assert.equal(rows[0].split(',').length, DETAIL_COLUMNS.length);
  assert.equal(rows[1], '"Ana Torres","Overtime",2026-11-17,2026-11-17,"Quarter-end close",18:00,21:00,,3.00,2.00,1.00,"Paid",,,');
  assert.equal(rows[2], '"Ana Torres","Vacation",2026-11-18,2026-11-20,,,,3,,,,,,,3');
  assert.equal(rows[3], '"Ana Torres","Permission",2026-11-24,2026-11-24,"Medical appointment",09:00,11:00,,2.00,,,,,"Yes",');
});

test('file names carry the period', () => {
  assert.equal(fileName('summary', { from: '2026-12-01', to: '2026-12-15' }), 'payroll-summary-2026-12-01-to-2026-12-15.csv');
});
