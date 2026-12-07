// Time off in words and in the month grid. The API works out every balance and date (see
// api/models/TimeOffRules.php); these only describe them. Dates are yyyy-mm-dd strings, read in
// UTC so a time zone can never move one by a day.
import { shiftDays, weekStart } from './dateRange.js';
import { fmtDuration } from './format.js';

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const utc = (iso) => new Date(`${iso}T00:00:00Z`);
const plural = (n, one, many = `${one}s`) => `${n} ${Math.abs(n) === 1 ? one : many}`;

export const dayCount = (n) => plural(n, 'day');
export const workingDayCount = (n) => plural(n, 'working day');

// A change in days with its sign, for a statement: +16, −36 (with a true minus sign).
export const signedDays = (n) => (n < 0 ? `−${-n}` : `+${n}`);

// A date in the reader's language: "October 14, 2026" in American English. `month: 'short'` gives
// "Oct 14, 2026", `year: false` leaves the year out and `weekday` adds the day's name.
export function dateText(iso, { month = 'long', year = true, weekday, locale } = {}) {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric', month, ...(year ? { year: 'numeric' } : {}), ...(weekday ? { weekday } : {}), timeZone: 'UTC',
  }).format(utc(iso));
}

// "December 2026".
export function monthText(month, locale) {
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(utc(`${month}-01`));
}

// The month (yyyy-mm) a number of months away.
export function shiftMonth(month, months) {
  const [year, number] = month.split('-').map(Number);
  const index = year * 12 + number - 1 + months;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

// Every date of a month, in order.
export function monthDays(month) {
  const days = [];
  for (let date = `${month}-01`; date.slice(0, 7) === month; date = shiftDays(date, 1)) days.push(date);
  return days;
}

// The weeks that hold a month, Monday first, as rows of seven dates.
export function monthWeeks(month) {
  const weeks = [];
  for (let monday = weekStart(`${month}-01`); monday.slice(0, 7) <= month; monday = shiftDays(monday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => shiftDays(monday, index)));
  }
  return weeks;
}

// Monday is 1 and Sunday 7, as the API counts working days.
export const isoWeekday = (iso) => ((utc(iso).getUTCDay() + 6) % 7) + 1;

// Working days in words: "Monday to Friday", "Every day", or a list such as "Monday, Wednesday and
// Friday". `short` gives "Mon–Fri" and "Mon, Wed, Fri".
export function workDaysText(workDays, { short = false } = {}) {
  const names = short ? WEEKDAYS.map((name) => name.slice(0, 3)) : WEEKDAYS;
  const sorted = [...workDays].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Every day';
  const run = sorted.length > 2 && sorted.every((day, index) => index === 0 || day === sorted[index - 1] + 1);
  if (run) return `${names[sorted[0] - 1]}${short ? '–' : ' to '}${names[sorted.at(-1) - 1]}`;
  const list = sorted.map((day) => names[day - 1]);
  if (short || list.length === 1) return list.join(', ');
  return `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
}

// Completed service: "3 years", "10 months", or "Less than a month".
export function serviceText({ years, months }) {
  if (years) return plural(years, 'year');
  if (months) return plural(months, 'month');
  return 'Less than a month';
}

// 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st.
export function ordinal(n) {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th')}`;
}

// The two rules for when vacation days start: the law, and the exception that puts each year's
// days at its start.
export const RULES = {
  after_year: { name: 'After one year', note: 'as the law says' },
  from_start: { name: 'From the first day', note: 'a year ahead' },
};

// Each year's days, each adjustment and each request that holds vacation days, in date order, with
// the running total, which ends at the balance. On the same date a year's days come first, then
// adjustments, then requests.
export function vacationStatement(vacation, adjustments, requests = []) {
  const rows = [
    ...vacation.grants.map((grant) => ({ key: `year-${grant.year}`, date: grant.date, days: grant.days, year: grant.year, order: 0, id: 0 })),
    ...adjustments.map((adjustment) => ({
      key: `adjustment-${adjustment.id}`, date: adjustment.effective_date, days: adjustment.days,
      reason: adjustment.reason, by: adjustment.created_by, order: 1, id: adjustment.id,
    })),
    ...requests.filter((request) => holdsTime(request) && usesVacation(request)).map((request) => ({
      key: `request-${request.id}`, date: request.start_date, days: -request.days, request, order: 2, id: request.id,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order || a.id - b.id);
  let total = 0;
  return rows.map(({ order, id, ...row }) => ({ ...row, total: (total += row.days) }));
}

// Days until a date, and whether it has passed or is within two months, when days due by it
// deserve a warning.
export function dueState(useBy, today) {
  const days = Math.round((utc(useBy) - utc(today)) / 86400000);
  return { days, state: days < 0 ? 'past' : days <= 60 ? 'soon' : 'later' };
}

// What each date holds: an official rest day, a day off the company added, the person's own
// dates, and their time off on each working day it covers. `start` marks where a run of time off
// begins in a week's row, where its label goes.
export function calendarIndex(restDays, events, daysOff = [], requests = []) {
  const index = new Map();
  const at = (date) => {
    if (!index.has(date)) index.set(date, { rest: null, dayOff: null, events: [], requests: [] });
    return index.get(date);
  };
  for (const day of restDays) at(day.date).rest = day;
  for (const day of daysOff) at(day.date).dayOff = day;
  for (const event of events) at(event.date).events.push(event);
  for (const request of requests) {
    request.dates.forEach((date, position) => {
      const previous = request.dates[position - 1];
      at(date).requests.push({ request, first: position === 0, start: !previous || weekStart(previous) !== weekStart(date) });
    });
  }
  return index;
}

// A person's date in words: short for a day of the month grid, long for the list on phones.
export function eventText(event, { long = false } = {}) {
  if (event.kind === 'start') {
    if (!long) return event.days ? `Started · +${event.days}` : 'Started';
    return event.days ? `First day, with ${dayCount(event.days)} of vacation` : 'First day';
  }
  if (event.kind === 'anniversary') {
    return long ? `${plural(event.years, 'year')} of service: ${dayCount(event.days)} of vacation arrive`
      : `${plural(event.years, 'year')} · +${event.days}`;
  }
  return long ? `Last day to use the ${dayCount(event.days)} left from your ${ordinal(event.year)} year` : `Use by: ${dayCount(event.days)}`;
}

// An official rest day moved to a Monday also names the date it stands for.
export function restDayText(day, { locale } = {}) {
  return day.for ? `${day.name}, for ${dateText(day.for, { year: false, locale })}` : day.name;
}

// The days off the company adds, besides the law's.
export const DAY_OFF_KINDS = {
  company: { name: 'Company day off', short: 'Day off' },
  election: { name: 'Election day', short: 'Election day' },
};

// A request's state. Approved time off that has ended has been taken.
export const REQUEST_STATES = {
  pending: { label: 'Waiting for approval', short: 'Pending', tone: 'warn', icon: 'clock' },
  approved: { label: 'Approved', short: 'Approved', tone: 'ok', icon: 'checkCircle' },
  taken: { label: 'Taken', short: 'Taken', tone: 'off', icon: 'checkCircle' },
  declined: { label: 'Declined', short: 'Declined', tone: 'danger', icon: 'minusCircle' },
  cancelled: { label: 'Cancelled', short: 'Cancelled', tone: 'off', icon: 'minusCircle' },
};

export function requestState(request, today) {
  return request.status === 'approved' && request.end_date < today ? 'taken' : request.status;
}

// Waiting for approval or approved: the request holds its days.
export const holdsTime = (request) => request.status === 'pending' || request.status === 'approved';

export const usesVacation = (request) => request.type === 'vacation' || request.kind?.uses === 'vacation';

// "a", "a and b", "a, b and c".
export function listText(items) {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

// Two dates as a range, sharing what they share: "Dec 21 – 31, 2026", "Dec 28, 2026 – Jan 4, 2027",
// or one date when they're the same.
export function rangeText(from, to, { month = 'short', year = true, locale } = {}) {
  const format = new Intl.DateTimeFormat(locale, { day: 'numeric', month, ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });
  return from === to ? format.format(utc(from)) : format.formatRange(utc(from), utc(to));
}

// When a request is: its dates, and the times for part of a day.
export function requestWhen(request, options) {
  const dates = rangeText(request.start_date, request.end_date, options);
  return request.start_time ? `${dates}, ${request.start_time}–${request.end_time}` : dates;
}

// What a request is: vacation, the kind of permission when it's known, or just a permission.
export function requestKindText(request) {
  if (request.type === 'vacation') return 'Vacation';
  return request.kind?.name ?? 'Permission';
}

// How much it uses: "8 days", or "2h" for part of a day.
export const requestAmount = (request) => (request.minutes !== null ? fmtDuration(request.minutes) : dayCount(request.days));

// What a kind of permission means for pay and balances: "Paid. Uses no vacation days."
export function kindTerms(kind) {
  return `${kind.paid ? 'Paid' : 'Unpaid'}. ${kind.uses === 'vacation' ? 'Uses vacation days' : 'Uses no vacation days'}.`;
}

// How long a kind usually lasts: "5 working days", "84 days", or null.
export function kindLength(kind) {
  if (kind.days === null) return null;
  return kind.day_unit === 'working' ? workingDayCount(kind.days) : dayCount(kind.days);
}

// The dates a request leaves out, from its preview: "Christmas Day (Dec 25) and 2 days you don’t work".
export function skippedText(skipped, { locale } = {}) {
  const named = skipped.filter((day) => day.why !== 'rest').map((day) => `${day.name} (${dateText(day.date, { month: 'short', year: false, locale })})`);
  const rest = skipped.filter((day) => day.why === 'rest').length;
  return listText([...named, ...(rest ? [`${plural(rest, 'day')} you don’t work`] : [])]);
}

// Whether the person can still cancel a request themselves: it holds time and hasn't started. Part
// of today is left to the API, which knows the time in Mexico City.
export function canCancel(request, today) {
  return holdsTime(request) && (request.start_date > today || (request.start_date === today && request.start_time !== null));
}

// A request on a day of the calendar: short for the grid, long for screen readers and the list on
// phones. The first day says how much it uses.
export function requestLabel(request, { first = false, long = false } = {}) {
  const what = requestKindText(request);
  const pending = request.status === 'pending';
  if (long) {
    const time = request.start_time ? `, ${request.start_time}–${request.end_time}` : '';
    return `${what}${time}, ${pending ? 'waiting for approval' : 'approved'}`;
  }
  const amount = request.start_time ? `${request.start_time}–${request.end_time}` : first ? requestAmount(request) : null;
  return [what, amount, pending ? 'pending' : null].filter(Boolean).join(' · ');
}

// The classes that draw time off, in a label or a bar: solid for vacation, outlined for a
// permission, dashed while it waits for approval.
export const requestClass = (request) => `month-label-${request.type}${request.status === 'pending' ? ' month-label-pending' : ''}`;
