// Pay periods and the payroll export. The API works out every figure (api/models/Payroll.php);
// these choose the period's dates and write the two CSV files payroll imports: a summary with a
// row per person, and every item, for checking. Hours are decimal, as spreadsheets add them up.
import { shiftDays, weekStart } from './dateRange.js';

export const PERIODS = [
  { id: 'fortnight', label: 'Fortnight' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'custom', label: 'Custom' },
];

// The last date of a month (yyyy-mm).
function monthEnd(month) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
}

// The pay period of a kind that holds `date`: Monday to Sunday, the 1st to the 15th or the 16th to
// the month's end, or the whole month.
export function periodOf(kind, date) {
  if (kind === 'week') {
    const from = weekStart(date);
    return { from, to: shiftDays(from, 6) };
  }
  const month = date.slice(0, 7);
  if (kind === 'month') return { from: `${month}-01`, to: monthEnd(month) };
  return Number(date.slice(8)) <= 15 ? { from: `${month}-01`, to: `${month}-15` } : { from: `${month}-16`, to: monthEnd(month) };
}

// The period of the same kind just before (-1) or after (1) one.
export const shiftPeriod = (kind, { from, to }, step) => periodOf(kind, step < 0 ? shiftDays(from, -1) : shiftDays(to, 1));

// Whether a custom period can be asked for: dates in order, and at most a year, as the API allows.
export function periodProblem({ from, to }) {
  if (!from || !to) return 'Choose both dates.';
  if (to < from) return 'The period ends before it starts.';
  const [year, month, day] = from.split('-').map(Number);
  const last = new Date(Date.UTC(year + 1, month - 1, 1));
  last.setUTCDate(Math.min(day, new Date(Date.UTC(year + 1, month, 0)).getUTCDate()));
  if (to > last.toISOString().slice(0, 10)) return 'Choose a year at most.';
  return null;
}

// Minutes as decimal hours with two places, or nothing.
export const hours = (minutes) => (minutes === null || minutes === undefined ? '' : (minutes / 60).toFixed(2));

const dangerous = (value) => /^[\s]*[=+\-@]/u.test(value) || /^[\t\r\n]/u.test(value);

// A cell of text, in quotes, with formula-like text escaped so a spreadsheet shows it as written.
export function text(value) {
  let cell = String(value ?? '');
  if (cell.startsWith("'") || dangerous(cell)) cell = `'${cell}`;
  return `"${cell.replaceAll('"', '""')}"`;
}

// A cell of a number, which spreadsheets read as one. Zero is written; nothing is left empty.
const number = (value) => (value === null || value === undefined ? '' : String(value));

// Rows as a CSV file: UTF-8 with a byte order mark, so spreadsheets read accents, and Windows
// line ends.
const csv = (header, rows) => `﻿${[header.map(text).join(','), ...rows.map(row => row.join(','))].join('\r\n')}\r\n`;

export const SUMMARY_COLUMNS = [
  'Person', 'Active', 'Start date',
  'Overtime at double (hours)', 'Days with overtime at double', 'Overtime at triple (hours)', 'Days with overtime at triple',
  'Overtime saved as time off (hours)', 'Banked time it adds (hours)',
  'Work on official rest days (days)', 'Work on official rest days (hours)',
  'Vacation days', 'Vacation premium days',
  'Paid permission (whole days)', 'Paid permission (hours on part days)', 'Unpaid permission (whole days)', 'Unpaid permission (hours on part days)',
  'Banked time taken (hours)', 'Banked time taken (whole days)',
];

// A row per person with their totals for the period.
export function summaryCsv(payroll) {
  return csv(SUMMARY_COLUMNS, payroll.people.map(person => [
    text(person.name), text(person.active ? 'Yes' : 'No'), number(person.start_date),
    hours(person.overtime.double), number(person.overtime.double_days), hours(person.overtime.triple), number(person.overtime.triple_days),
    hours(person.overtime.saved), hours(person.overtime.banked),
    number(person.rest_day_work.days), hours(person.rest_day_work.minutes),
    number(person.vacation.days), number(person.vacation.premium_days),
    number(person.permissions.paid_days), hours(person.permissions.paid_minutes),
    number(person.permissions.unpaid_days), hours(person.permissions.unpaid_minutes),
    hours(person.banked.minutes), number(person.banked.days),
  ]));
}

export const ITEMS = {
  overtime: 'Overtime',
  rest_day_work: 'Work on an official rest day',
  vacation: 'Vacation',
  premium: 'Vacation premium',
  permission: 'Permission',
  banked: 'Banked time',
};

export const DETAIL_COLUMNS = [
  'Person', 'Item', 'From', 'To', 'Name', 'Start time', 'End time', 'Days', 'Hours',
  'Hours at double', 'Hours at triple', 'Compensation', 'Banked time it adds (hours)', 'Paid', 'Vacation premium days',
];

const compensation = { paid: 'Paid', saved: 'Saved as time off' };

// Every item, in the API's order: by person, then date.
export function detailsCsv(payroll) {
  return csv(DETAIL_COLUMNS, payroll.lines.map(line => [
    text(line.person), text(ITEMS[line.kind]), number(line.from), number(line.to), line.name === null ? '' : text(line.name),
    number(line.start_time), number(line.end_time), number(line.days), hours(line.minutes),
    hours(line.double), hours(line.triple), line.compensation ? text(compensation[line.compensation]) : '', hours(line.banked),
    line.paid === null ? '' : text(line.paid ? 'Yes' : 'No'), number(line.premium_days),
  ]));
}

// The files' names: payroll-summary-2026-12-01-to-2026-12-15.csv.
export const fileName = (part, { from, to }) => `payroll-${part}-${from}-to-${to}.csv`;
