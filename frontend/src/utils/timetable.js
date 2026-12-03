// The arithmetic behind the timetable: where an entry sits on its day's route line, which hours a
// line spans, which entries overlap, and the code and text colour of a project's line badge.
import { projectColor } from './chartData.js';
import { addDays, clockMinutes, clockTime, dateOnly, fmtDuration, mondayOf, timeOnly } from './format.js';

const DAY = 24 * 60;

// An entry's place on the day it starts, in minutes since midnight. One that runs past midnight
// ends at 24:00 on that day's line; the next morning belongs to the same entry, listed once.
export function taskSpan(task) {
  const start = clockMinutes(timeOnly(task.start_datetime));
  const sameDay = dateOnly(task.start_datetime) === dateOnly(task.end_datetime);
  const end = sameDay ? clockMinutes(timeOnly(task.end_datetime)) : DAY;
  return { start, end: Math.max(start, end), overnight: !sameDay };
}

// Entries for a RouteLine, each in its project's colour, with a hover title.
export function routeEntries(tasks) {
  return tasks.map((task) => {
    const { start, end } = taskSpan(task);
    const project = task.project_name || 'No project';
    return {
      key: task.id, start, end,
      color: projectColor(task.project_name ? task.project_color : null),
      title: `${clockTime(start)}–${timeOnly(task.end_datetime)} · ${project} · ${fmtDuration(task.duration_minutes)}\n${task.name}`,
    };
  });
}

// A route line's text alternative: each entry's times and project, in order.
export function routeDescription(tasks) {
  if (!tasks.length) return 'Nothing logged';
  const parts = [...tasks]
    .sort((a, b) => a.start_datetime.localeCompare(b.start_datetime))
    .map(task => `${timeOnly(task.start_datetime)} to ${timeOnly(task.end_datetime)}, ${task.project_name || 'no project'}`);
  return `${tasks.length} ${tasks.length === 1 ? 'entry' : 'entries'}: ${parts.join('; ')}`;
}

// The whole hours a route line spans: 08:00 to 18:00, widened to take in every entry and the
// current time.
export function routeWindow(spans, { now = null, from = 8, to = 18 } = {}) {
  let start = from * 60;
  let end = to * 60;
  for (const span of spans) {
    start = Math.min(start, span.start);
    end = Math.max(end, span.end);
  }
  if (now != null) {
    start = Math.min(start, now);
    end = Math.max(end, now);
  }
  return { from: Math.floor(start / 60), to: Math.min(24, Math.ceil(end / 60)) };
}

// Hour labels for a line `width` pixels wide: every hour when there is room, else every 2, 3, 4
// or 6 hours, keeping labels at least `spacing` pixels apart.
export function routeTicks({ from, to }, width, spacing = 52) {
  const hours = Math.max(1, to - from);
  const step = [1, 2, 3, 4, 6].find(candidate => width / (hours / candidate) >= spacing) ?? 6;
  const ticks = [];
  for (let hour = Math.ceil(from / step) * step; hour <= to; hour += step) ticks.push(hour);
  return ticks;
}

// The stops a route line draws, in minutes, so they never pile up where entries sit close
// together: the first, then each at least `gap` minutes past the last one drawn. The day's last
// stop is always drawn, in place of the one before it when the two are too close.
export function thinStops(stops, gap) {
  const sorted = [...new Set(stops)].sort((a, b) => a - b);
  const kept = [];
  for (const stop of sorted) {
    if (!kept.length || stop - kept.at(-1) >= gap) kept.push(stop);
  }
  const last = sorted.at(-1);
  if (last != null && kept.at(-1) !== last) {
    if (kept.length > 1) kept[kept.length - 1] = last; else kept.push(last);
  }
  return kept;
}

// Entries in `others` whose time overlaps [start, end). An end at or before the start runs into
// the next day, as the API treats it.
export function overlapping({ start, end }, others) {
  const finish = end <= start ? end + DAY : end;
  return others.filter(other => other.start < finish && start < other.end);
}

// The entries of the days around `day` as spans on its own clock, for checking a new time
// against: the evening before runs into negative minutes, and an entry from the day before that
// ran past midnight reaches into this morning.
export function spansAround(tasks, day) {
  const before = addDays(day, -1);
  const after = addDays(day, 1);
  const spans = [];
  for (const task of tasks) {
    const startDay = dateOnly(task.start_datetime);
    const endDay = dateOnly(task.end_datetime);
    const shift = { [before]: -DAY, [day]: 0, [after]: DAY };
    if (!(startDay in shift) || !(endDay in shift)) continue;
    spans.push({
      task,
      start: shift[startDay] + clockMinutes(timeOnly(task.start_datetime)),
      end: shift[endDay] + clockMinutes(timeOnly(task.end_datetime)),
    });
  }
  return spans;
}

// Times for a new entry ending now (to the 5 minutes): from where the day's last entry ended, or
// else the hour before.
export function suggestTimes(spans, now) {
  const end = Math.floor(now / 5) * 5;
  const ends = spans.map(span => span.end).filter(minutes => minutes >= 0 && minutes < end);
  const start = ends.length ? Math.max(...ends) : Math.max(0, end - 60);
  return { start, end };
}

// The days of the week containing `today`, Monday to today. Saturday and Sunday appear only when
// they have entries, as most weeks leave them empty.
export function weekSoFar(today, daysWithEntries = new Set()) {
  const days = [];
  for (let day = mondayOf(today); day <= today; day = addDays(day, 1)) {
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    if ((weekday === 0 || weekday === 6) && !daysWithEntries.has(day)) continue;
    days.push(day);
  }
  return days;
}

const calendarDay = (day) => new Date(`${day}T00:00:00Z`);
const dayFormat = (locale, options) => new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });

// "Thursday, December 3" in the reader's own language, with the year when it isn't this year's.
export function dayLabel(day, { today, locale } = {}) {
  const year = today?.slice(0, 4) === day.slice(0, 4) ? {} : { year: 'numeric' };
  return dayFormat(locale, { weekday: 'long', month: 'long', day: 'numeric', ...year }).format(calendarDay(day));
}

// "Thu 3", for the rows of a week.
export function shortDayLabel(day, locale) {
  const parts = dayFormat(locale, { weekday: 'short', day: 'numeric' }).formatToParts(calendarDay(day));
  const part = (type) => parts.find(item => item.type === type)?.value ?? '';
  return `${part('weekday')} ${part('day')}`;
}

// "November 4 to December 3", with years when the range leaves this year; one date for one day.
export function rangeLabel(from, to, { today, locale } = {}) {
  const thisYear = today?.slice(0, 4);
  const year = from.slice(0, 4) === thisYear && to.slice(0, 4) === thisYear ? {} : { year: 'numeric' };
  const format = (day) => dayFormat(locale, { month: 'long', day: 'numeric', ...year }).format(calendarDay(day));
  return from === to ? format(from) : `${format(from)} to ${format(to)}`;
}

// ISO 8601 week number and its year, for "Week 49, 2026".
export function isoWeek(day) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7));
  const year = date.getUTCFullYear();
  const week = Math.ceil(((date - Date.UTC(year, 0, 1)) / 86400000 + 1) / 7);
  return { year, week };
}

// A project's two-letter code for its line badge: the first letters of its first two words, or
// the first two letters of a one-word name. "Client portal" is CP and "Research" is RE.
export function projectCode(name) {
  const words = String(name ?? '').split(/\s+/).map(word => word.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  if (!words.length) return '?';
  const code = words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0];
  return code.toLocaleUpperCase();
}

const HEX = /^#([\da-f]{6})$/i;
const channels = (hex) => [0, 2, 4].map(i => parseInt(HEX.exec(hex)[1].slice(i, i + 2), 16) / 255);
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function toOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

function fromOklab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}

const toHex = (linear) => '#' + linear
  .map(c => Math.round(Math.min(1, Math.max(0, fromLinear(c))) * 255).toString(16).padStart(2, '0'))
  .join('');

// The colour CSS draws for color-mix(in oklab, hex, #fff amount): how tokens.css lightens project
// colours at night.
export function liftColor(hex, amount) {
  const colour = toOklab(channels(hex).map(toLinear));
  const white = toOklab([1, 1, 1]);
  return toHex(fromOklab(colour.map((value, i) => value + (white[i] - value) * amount)));
}

const luminance = (hex) => channels(hex).map(toLinear).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);

export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// White or black, whichever reads better on the colour.
export function inkOn(hex) {
  return contrastRatio(hex, '#ffffff') >= contrastRatio(hex, '#000000') ? '#ffffff' : '#000000';
}

// How far tokens.css lightens project colours at night (--project-lift).
export const NIGHT_LIFT = 0.32;

// A line badge's text colour in day and night, or null for a project without a usable colour.
export function badgeInks(hex) {
  if (!HEX.test(hex ?? '')) return null;
  return { day: inkOn(hex), night: inkOn(liftColor(hex, NIGHT_LIFT)) };
}
