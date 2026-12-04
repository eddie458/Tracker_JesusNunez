// The date range in the filter bar: a preset that moves with today, or dates someone chose.
// Dates are yyyy-mm-dd strings on the user's own calendar. The sums run in UTC, so a time zone or
// a daylight saving change can never move a date by a day.

export const RANGE_PRESETS = [
  { id: 'today', name: 'Today', phrase: 'today' },
  { id: 'week', name: 'This week', phrase: 'this week' },
  { id: 'month', name: 'This month', phrase: 'this month' },
  { id: '30d', name: 'Last 30 days', phrase: 'in the last 30 days' },
];
export const DEFAULT_RANGE = '30d';
export const CUSTOM_RANGE = 'custom';

const presetById = id => RANGE_PRESETS.find(preset => preset.id === id);
const utc = iso => new Date(`${iso}T00:00:00Z`);

export function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') && utc(value).toISOString().slice(0, 10) === value;
}

export function shiftDays(iso, days) {
  const date = utc(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// The Monday of the week holding the date.
export function weekStart(iso) {
  return shiftDays(iso, -((utc(iso).getUTCDay() + 6) % 7));
}

// The dates a preset covers on `today`, up to and including today.
export function presetDates(id, today) {
  switch (id) {
    case 'today': return { from: today, to: today };
    case 'week': return { from: weekStart(today), to: today };
    case 'month': return { from: `${today.slice(0, 8)}01`, to: today };
    default: return { from: shiftDays(today, -29), to: today };
  }
}

// The range a page's address asks for: ?range=week for a preset, ?from=…&to=… for chosen dates,
// and the last 30 days otherwise. Chosen dates the wrong way round are swapped.
export function readRange(params, today) {
  const from = params.get('from');
  const to = params.get('to');
  if (isIsoDate(from) && isIsoDate(to)) {
    return from <= to ? { preset: CUSTOM_RANGE, from, to } : { preset: CUSTOM_RANGE, from: to, to: from };
  }
  const preset = presetById(params.get('range')) ? params.get('range') : DEFAULT_RANGE;
  return { preset, ...presetDates(preset, today) };
}

// The address parameters for a range; the default needs none.
export function rangeParams({ preset, from, to }) {
  if (preset === CUSTOM_RANGE) return { range: null, from, to };
  return { range: preset === DEFAULT_RANGE ? null : preset, from: null, to: null };
}

// Moving one end of chosen dates past the other takes the other end with it.
export function moveRangeEnd({ from, to }, end, value) {
  if (!isIsoDate(value)) return { from, to };
  if (end === 'from') return { from: value, to: value > to ? value : to };
  return { from: value < from ? value : from, to: value };
}

// How a total over the range reads: "22h 15m this week", "3h in these dates".
export function rangePhrase(preset) {
  return presetById(preset)?.phrase ?? 'in these dates';
}
