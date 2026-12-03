// Chart figures from the API's rows: exact hours from minutes, short and long dates, the Monday
// of a week, and project colours that follow day and night.
import { shiftDays } from './dateRange.js';

export const chartHours = row => Number.isFinite(Number(row.minutes)) && row.minutes != null
  ? Number(row.minutes) / 60 : Number(row.hours) || 0;

export function formatChartDate(value, full = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return String(value ?? '');
  return new Intl.DateTimeFormat(undefined, {
    month: full ? 'long' : 'short', day: 'numeric', ...(full ? { year: 'numeric' } : {}), timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}

// Hour marks for a chart's axis: zero, then at most four steps of a round size that cover the peak.
const HOUR_STEPS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 250, 300, 400, 500];
export function hourTicks(peak) {
  const top = Math.max(0, Number(peak) || 0);
  const step = HOUR_STEPS.find(size => Math.ceil(top / size) <= 4) ?? Math.ceil(top / 400) * 100;
  return Array.from({ length: Math.max(1, Math.ceil(top / step)) + 1 }, (_, index) => index * step);
}

export function weekLabel(value) {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.toISOString().slice(0, 10);
}

// Every day, or every week by its Monday, from `from` to `to`, with the rows' hours and zero for
// the rest, so a time axis never skips the days nothing was logged.
export function fillPeriods(rows, from, to, period = 'day') {
  const week = period === 'week';
  const hours = new Map();
  for (const row of rows) {
    const key = week ? weekLabel(row.label) : row.label;
    hours.set(key, (hours.get(key) ?? 0) + chartHours(row));
  }
  const filled = [];
  for (let day = week ? weekLabel(from) : from; day <= to; day = shiftDays(day, week ? 7 : 1)) {
    filled.push({ label: day, hours: hours.get(day) ?? 0 });
  }
  return filled;
}

const HEX = /^#[\da-f]{6}$/i;

// A project's own colour, lightened at night (tokens.css --project-lift) so dark colours still
// show on the night canvas. Projects without one use the no-project grey.
export const projectColor = (hex) => HEX.test(hex ?? '') ? `color-mix(in oklab, ${hex}, #fff var(--project-lift))` : 'var(--no-project)';
