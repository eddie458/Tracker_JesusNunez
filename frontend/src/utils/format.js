// Date / week / duration helpers.

// Durations in the app read as hours and minutes, like the clock times beside them: 1h 45m, 2h,
// 45m. Minutes are padded (1h 05m) so a column of durations lines up. Exports keep decimal hours.
export function fmtDuration(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest}m`;
  return rest ? `${hours}h ${String(rest).padStart(2, '0')}m` : `${hours}h`;
}

// The same duration in words, for screen readers: "1 hour 45 minutes".
export function fmtDurationLong(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  const unit = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (!hours) return unit(rest, 'minute');
  return rest ? `${unit(hours, 'hour')} ${unit(rest, 'minute')}` : unit(hours, 'hour');
}

// The API reports some totals as hours rounded to 2 decimals; that is always within a third of a
// minute, so rounding gives the minutes back exactly.
export function minutesFromHours(hours) {
  return Math.round((Number(hours) || 0) * 60);
}

// Minutes since midnight for "HH:MM" or "HH:MM:SS", and back.
export function clockMinutes(time) {
  const [hours, minutes] = String(time).split(':').map(Number);
  return hours * 60 + minutes;
}

export function clockTime(minutes) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
}

// yyyy-mm-dd on the user's own calendar, so late in the evening it is still today.
export function isoDate(d = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(iso, days) {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

// Monday of the week containing the given date.
export function mondayOf(iso) {
  const d = new Date(iso + 'T00:00:00');
  const day = (d.getDay() + 6) % 7; // 0 = Monday
  d.setDate(d.getDate() - day);
  return isoDate(d);
}

export function timeOnly(dt) {
  if (!dt) return '';
  return dt.split(' ')[1].slice(0, 5);
}

export function dateOnly(dt) {
  if (!dt) return '';
  return dt.split(' ')[0];
}

const calendarDay = (day) => new Date(`${day}T00:00:00Z`);

// A date near today as Today or Yesterday, and otherwise as a short date such as "Tue, Dec 1",
// with the year when it isn't this year's. `long` spells the date out: "Tuesday, December 1".
export function relativeDay(day, today, { long = false, locale } = {}) {
  const difference = Math.round((calendarDay(today) - calendarDay(day)) / 86400000);
  if (difference === 0) return 'Today';
  if (difference === 1) return 'Yesterday';
  const year = day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' };
  const style = long ? { weekday: 'long', month: 'long' } : { weekday: 'short', month: 'short' };
  return new Intl.DateTimeFormat(locale, { ...style, day: 'numeric', timeZone: 'UTC', ...year }).format(calendarDay(day));
}
