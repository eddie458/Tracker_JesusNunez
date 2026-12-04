// The arithmetic behind the timetable: where an entry sits on its day's route line, how a busy
// day's entries join into blocks, which hours a line spans, which entries overlap, and the code on
// a project's line badge.
import { projectColor } from './chartData.js';
import { addDays, clockMinutes, clockTime, dateOnly, fmtDurationLong, mondayOf, timeOnly } from './format.js';
import { badgeInks } from './projectColours.js';

const DAY = 24 * 60;

// An entry's place on the day it starts, in minutes since midnight. One that runs past midnight
// ends at 24:00 on that day's line; the next morning belongs to the same entry, listed once.
export function taskSpan(task) {
  const start = clockMinutes(timeOnly(task.start_datetime));
  const sameDay = dateOnly(task.start_datetime) === dateOnly(task.end_datetime);
  const end = sameDay ? clockMinutes(timeOnly(task.end_datetime)) : DAY;
  return { start, end: Math.max(start, end), overnight: !sameDay };
}

// Entries for a RouteLine: each one's place on the line, its project with the project's colour and
// line badge code, and what it was.
export function routeEntries(tasks) {
  return tasks.map((task) => {
    const { start, end } = taskSpan(task);
    const hex = task.project_name ? task.project_color : null;
    return {
      key: task.id, start, end, until: timeOnly(task.end_datetime),
      minutes: Number(task.duration_minutes || 0), name: task.name,
      project: task.project_name || null, code: task.project_name ? projectCode(task.project_name) : null,
      color: projectColor(hex), inks: badgeInks(hex),
    };
  });
}

// A route line's blocks: its entries in time order, with back-to-back entries of one project (at
// most `join` minutes apart) joined into one block, so a busy day reads as stretches of work rather
// than a row of slivers. Each block is rounded at an end that a break of `gap` minutes or more
// separates from the next block. `keep` names an entry that stays a block of its own, such as the
// one being edited.
export function routeBlocks(entries, { join = 5, gap = 15, keep = null } = {}) {
  const blocks = [];
  for (const entry of [...entries].sort((a, b) => a.start - b.start || a.end - b.end)) {
    const last = blocks.at(-1);
    const joins = last && last.project === entry.project && entry.start - last.end <= join
      && entry.key !== keep && last.entries[0].key !== keep;
    if (joins) {
      last.end = Math.max(last.end, entry.end);
      last.entries.push(entry);
    } else {
      blocks.push({ ...entry, entries: [entry] });
    }
  }
  return blocks.map((block, index) => ({
    ...block,
    roundStart: index === 0 || block.start - blocks[index - 1].end >= gap,
    roundEnd: index === blocks.length - 1 || blocks[index + 1].start - block.end >= gap,
  }));
}

// The day's two stops: where its first entry starts and where its last one ends.
export function routeStops(entries) {
  if (!entries.length) return [];
  const start = Math.min(...entries.map(entry => entry.start));
  const end = Math.max(...entries.map(entry => entry.end));
  return start === end ? [start] : [start, end];
}

// What a block's card and its label say: the project, from when to when and for how long, and the
// entries in it.
export function blockSummary(block) {
  const last = block.entries.reduce((latest, entry) => (entry.end >= latest.end ? entry : latest));
  const minutes = block.entries.reduce((sum, entry) => sum + (entry.minutes ?? entry.end - entry.start), 0);
  const names = block.entries.map(entry => entry.name).filter(Boolean);
  return {
    project: block.project ?? 'No project',
    from: clockTime(block.start), until: last.until ?? clockTime(last.end), minutes,
    what: block.entries.length > 1 ? `${block.entries.length} entries: ${names.join(', ')}` : (names[0] ?? ''),
  };
}

// A block's name for screen readers: "08:30 to 10:30, Client portal, 2 hours: Sprint planning".
export function blockLabel(block) {
  const { project, from, until, minutes, what } = blockSummary(block);
  return `${from} to ${until}, ${project}, ${fmtDurationLong(minutes)}${what ? `: ${what}` : ''}`;
}

// A route line's name: how many entries, and from when to when. Its blocks name each stretch.
export function routeDescription(tasks) {
  if (!tasks.length) return 'Nothing logged';
  const spans = routeEntries(tasks);
  const first = Math.min(...spans.map(span => span.start));
  const last = spans.reduce((latest, span) => (span.end >= latest.end ? span : latest));
  return `${tasks.length} ${tasks.length === 1 ? 'entry' : 'entries'}, ${clockTime(first)} to ${last.until}`;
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
