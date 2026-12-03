// Date / week / duration helpers.

export function fmtHours(minutes) {
  return (Math.round((minutes / 60) * 100) / 100).toFixed(2) + 'h';
}

export function hoursFromMinutes(minutes) {
  return Math.round((minutes / 60) * 100) / 100;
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

export function startOfMonth() {
  const d = new Date();
  return isoDate(new Date(d.getFullYear(), d.getMonth(), 1));
}

// Format a DATETIME string 'YYYY-MM-DD HH:MM:SS' -> 'MM-DD HH:MM'.
export function fmtDateTime(dt) {
  if (!dt) return '';
  const [date, time] = dt.split(' ');
  return `${date.slice(5)} ${time.slice(0, 5)}`;
}

export function timeOnly(dt) {
  if (!dt) return '';
  return dt.split(' ')[1].slice(0, 5);
}

export function dateOnly(dt) {
  if (!dt) return '';
  return dt.split(' ')[0];
}
