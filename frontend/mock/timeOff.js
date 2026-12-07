// The time-off part of the mock API. It answers as api/models/TimeOff.php,
// api/models/TimeOffRequests.php and api/models/Overtime.php do, using the rules of
// api/models/TimeOffRules.php worked out again here, for screenshot tests and front-end work
// without PHP. The people, their dates, requests and overtime are fictional, and dated from the
// mock's today.

const pad = (n) => String(n).padStart(2, '0');
const parts = (iso) => iso.split('-').map(Number);
const isLeap = (year) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
const daysInMonth = (year, month) => (month === 2 ? (isLeap(year) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31);
const addDays = (iso, n) => { const date = new Date(`${iso}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + n); return date.toISOString().slice(0, 10); };
const weekday = (iso) => ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// "Tuesday 8 December 2026", as TimeOffRules::longDate writes it.
const longDate = (iso) => { const [year, month, day] = parts(iso); return `${WEEKDAY_NAMES[weekday(iso) - 1]} ${day} ${MONTH_NAMES[month - 1]} ${year}`; };
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
const minutesOf = (time) => { const [hours, minutes] = time.split(':').map(Number); return hours * 60 + minutes; };
const weekStart = (iso) => addDays(iso, 1 - weekday(iso));
// Minutes since midnight as HH:MM.
const clock = (minutes) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
// "1h 05m", as TimeOffRules::duration writes it.
const duration = (minutes) => {
  const sign = minutes < 0 ? '−' : '';
  const hours = Math.floor(Math.abs(minutes) / 60);
  const rest = Math.abs(minutes) % 60;
  if (!hours) return `${sign}${rest}m`;
  return sign + (rest ? `${hours}h ${pad(rest)}m` : `${hours}h`);
};

export const vacationDays = (years) => (years < 1 ? 0 : years <= 5 ? 10 + 2 * years : 22 + 2 * Math.floor((years - 6) / 5));

export function addMonths(iso, months) {
  const [year, month, day] = parts(iso);
  const index = year * 12 + month - 1 + months;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return `${y}-${pad(m)}-${pad(Math.min(day, daysInMonth(y, m)))}`;
}

const anniversary = (start, years) => addMonths(start, 12 * years);

export function service(start, date) {
  if (date < start) return { years: 0, months: 0 };
  const [startYear, startMonth] = parts(start);
  const [year, month] = parts(date);
  let months = (year - startYear) * 12 + month - startMonth;
  if (addMonths(start, months) > date) months -= 1;
  return { years: Math.floor(months / 12), months: months % 12 };
}

function grant(start, rule, year) {
  const complete = anniversary(start, year);
  return { year, date: rule === 'from_start' ? anniversary(start, year - 1) : complete, days: vacationDays(year), use_by: addMonths(complete, 6) };
}

function grants(start, rule, date) {
  const list = [];
  for (let year = 1; grant(start, rule, year).date <= date; year += 1) list.push(grant(start, rule, year));
  return list;
}

// `used` is the days held by requests waiting for approval or approved. Days come out of the
// oldest year first.
function balance(list, adjustments, used = 0) {
  const granted = list.reduce((sum, item) => sum + item.days, 0);
  const adjusted = adjustments.reduce((sum, item) => sum + item.days, 0);
  let toUse = Math.max(0, -adjusted) + used;
  const due = [];
  for (const item of list) {
    const spent = Math.min(item.days, toUse);
    toUse -= spent;
    if (item.days > spent) due.push({ year: item.year, days: item.days - spent, use_by: item.use_by });
  }
  return { granted, adjusted, used, left: granted + adjusted - used, due };
}

const nthMonday = (year, month, n) => `${year}-${pad(month)}-${pad(1 + ((8 - weekday(`${year}-${pad(month)}-01`)) % 7) + 7 * (n - 1))}`;
const restDay = (date, name, stands) => ({ date, name, for: stands && stands !== date ? stands : null });

export function restDays(year) {
  const monday = year >= 2006;
  const days = [
    restDay(`${year}-01-01`, "New Year's Day"),
    restDay(monday ? nthMonday(year, 2, 1) : `${year}-02-05`, 'Constitution Day', `${year}-02-05`),
    restDay(monday ? nthMonday(year, 3, 3) : `${year}-03-21`, "Benito Juárez's birthday", `${year}-03-21`),
    restDay(`${year}-05-01`, 'Labour Day'),
    restDay(`${year}-09-16`, 'Independence Day'),
  ];
  if (year >= 2024 && (year - 2024) % 6 === 0) days.push(restDay(`${year}-10-01`, 'Presidential inauguration'));
  days.push(restDay(monday ? nthMonday(year, 11, 3) : `${year}-11-20`, 'Revolution Day', `${year}-11-20`));
  if (year < 2024 && (2018 - year) % 6 === 0) days.push(restDay(`${year}-12-01`, 'Presidential inauguration'));
  days.push(restDay(`${year}-12-25`, 'Christmas Day'));
  return days;
}

const restDaysBetween = (from, to) => {
  const days = [];
  for (let year = parts(from)[0]; year <= parts(to)[0]; year += 1) days.push(...restDays(year).filter((day) => day.date >= from && day.date <= to));
  return days;
};

const firstSunday = (year, month) => { const first = `${year}-${pad(month)}-01`; return addDays(first, (7 - weekday(first)) % 7); };

// The kinds of permission the migration starts with, and one an administrator has retired.
const KINDS = [
  { id: 1, name: 'Personal', paid: false, uses: 'none', days: null, day_unit: null, note: null, active: true },
  { id: 2, name: 'Medical appointment', paid: true, uses: 'none', days: null, day_unit: null, note: null, active: true },
  { id: 3, name: 'Bereavement', paid: true, uses: 'none', days: null, day_unit: null, note: 'A company benefit', active: true },
  { id: 4, name: 'Paternity', paid: true, uses: 'none', days: 5, day_unit: 'working', note: 'Article 132 of the Ley Federal del Trabajo', active: true },
  { id: 5, name: 'Maternity', paid: true, uses: 'none', days: 84, day_unit: 'calendar', note: 'Six weeks before the birth and six after, article 170', active: true },
  { id: 6, name: 'Sick leave', paid: false, uses: 'none', days: null, day_unit: null, note: 'With an IMSS certificate (incapacidad)', active: true },
  { id: 7, name: 'Moving day', paid: true, uses: 'vacation', days: 1, day_unit: 'working', note: null, active: false },
];

// The law's overtime limits, as migration 007 starts them: the ordinary week shrinks to 40 hours by
// 2030 while the overtime hours paid double grow, and up to 4 more a week are paid triple.
const limits = (id, starts_on, week_hours, double_hours) => ({ id, starts_on, week_hours, double_hours, triple_hours: 4, day_hours: 4, week_days: 4 });
const LIMITS = [
  limits(1, '2026-05-01', 48, 9), limits(2, '2027-01-01', 46, 9), limits(3, '2028-01-01', 44, 10),
  limits(4, '2029-01-01', 42, 11), limits(5, '2030-01-01', 40, 12),
];

// Alex, the administrator, has days due in two weeks and a week of vacation approved before then.
// Marta, the employee, has three years of service, vacation approved over Christmas Eve, which the
// company gives off, and a medical appointment and two more days waiting for approval. Sam is a
// viewer and Priya is deactivated, so neither has time off.
//
// Overtime: Marta worked late four evenings last week, 11 hours that split into 9 at double pay
// and 2 at triple, and saved two evenings as banked time, 12 hours of it, a day of which she's
// taking soon. An administrator added an hour and a half she'd banked before Tracker. Two days ago she logged an evening longer than the law allows, which waits for
// approval. Alex logged the end of this Tuesday's late finish, from the task it ended with; his
// other long days are left for Tracker to suggest. `tasks` are the mock's logged tasks.
export function timeOffFixtures(today, tasks = []) {
  const adjustment = (id, days, effective_date, reason) => ({ id, days, effective_date, reason, created_at: `${effective_date} 16:20:00`, created_by: 'Alex Rivera' });
  const bankAdjustment = (id, minutes, effective_date, reason) => ({ id, minutes, effective_date, reason, created_at: `${effective_date} 16:25:00`, created_by: 'Alex Rivera' });
  const year = Number(today.slice(0, 4));
  // Dates are days from today; a decided request was decided `decided` days from today.
  const request = (id, user_id, type, kind_id, from, to, times, status, note, decided = null) => ({
    id, user_id, type, kind_id, start_date: addDays(today, from), end_date: addDays(today, to), start_time: times?.[0] ?? null, end_time: times?.[1] ?? null,
    note, status, decided_by: decided === null ? null : 'Alex Rivera', decided_at: decided === null ? null : `${addDays(today, decided)} 15:05:00`,
    cancelled_at: null, created_at: `${addDays(today, Math.min(from, decided ?? -1) - 2)} 17:30:00`,
  });
  // Overtime is logged the morning after, and a decided entry was decided that afternoon.
  const overtime = (id, user_id, date, times, compensation, status, task_id = null) => ({
    id, user_id, date, start_time: times[0], end_time: times[1], task_id, compensation, bank_rate: compensation === 'saved' ? 'pay_rate' : null,
    status, decided_by: status === 'pending' ? null : 'Alex Rivera', decided_at: status === 'pending' ? null : `${addDays(date, 1)} 15:05:00`,
    cancelled_at: null, created_at: `${addDays(date, 1)} 09:10:00`,
  });
  const lastWeek = addDays(weekStart(today), -7);
  const tuesday = addDays(weekStart(today), 1);
  const lateTask = tasks.find((task) => task.user_id === 1 && task.start_datetime === `${tuesday} 22:20:00`);
  return {
    companyRule: 'after_year',
    employment: {
      1: { start_date: addMonths(addDays(today, 14), -90), work_days: [1, 2, 3, 4, 5], day_minutes: 480, vacation_rule: null },
      2: { start_date: addDays(addMonths(today, -36), -50), work_days: [1, 2, 3, 4, 5], day_minutes: 480, vacation_rule: null },
    },
    saving: 'pay_rate',
    // The vacation premium is paid as days are taken, and the statements carry the company's name.
    premium: 'when_taken',
    employer: 'Ejemplo Consultores S.C.',
    limits: LIMITS,
    overtime: [
      overtime(1, 2, lastWeek, ['18:00', '21:00'], 'paid', 'approved'),
      overtime(2, 2, addDays(lastWeek, 1), ['18:00', '21:00'], 'saved', 'approved'),
      overtime(3, 2, addDays(lastWeek, 2), ['18:00', '21:00'], 'paid', 'approved'),
      overtime(4, 2, addDays(lastWeek, 3), ['18:00', '20:00'], 'saved', 'approved'),
      overtime(5, 2, addDays(today, -2), ['18:00', '22:30'], 'saved', 'pending'),
      ...(lateTask && tuesday < today ? [overtime(6, 1, tuesday, ['21:40', '23:10'], 'paid', 'approved', lateTask.id)] : []),
    ],
    // Newest first, as the API lists them.
    adjustments: {
      1: [adjustment(1, -110, addDays(today, -31), 'Days taken before Tracker')],
      2: [adjustment(3, -2, addDays(today, -20), 'Two days of vacation'), adjustment(2, -30, addDays(today, -31), 'Days taken before Tracker')],
    },
    bankAdjustments: {
      2: [bankAdjustment(1, 90, addDays(today, -31), 'Overtime banked before Tracker')],
    },
    kinds: KINDS,
    daysOff: [
      { id: 1, date: `${year}-12-24`, name: 'Christmas Eve', kind: 'company' },
      { id: 2, date: `${year}-12-31`, name: "New Year's Eve", kind: 'company' },
      { id: 3, date: firstSunday(year + 1, 6), name: 'Federal election', kind: 'election' },
      { id: 4, date: `${year + 1}-12-24`, name: 'Christmas Eve', kind: 'company' },
    ],
    requests: [
      request(1, 2, 'permission', 2, -13, -13, ['09:00', '11:00'], 'approved', 'Check-up', -15),
      request(2, 2, 'vacation', null, -7, -6, null, 'declined', 'Long weekend', -10),
      request(3, 1, 'vacation', null, 11, 15, null, 'approved', null, -2),
      request(4, 2, 'vacation', null, 18, 21, null, 'approved', 'Family visit', -1),
      request(5, 2, 'permission', 2, 5, 5, ['10:00', '12:00'], 'pending', 'Dentist'),
      request(6, 2, 'vacation', null, 32, 33, null, 'pending', null),
      request(7, 2, 'banked', null, 11, 11, null, 'approved', 'School play', -1),
    ],
  };
}

function vacation(employment, companyRule, adjustments, today, used = 0) {
  const rule = employment.vacation_rule ?? companyRule;
  const list = grants(employment.start_date, rule, today);
  return { current: list.at(-1) ?? null, next: grant(employment.start_date, rule, list.length + 1), ...balance(list, adjustments, used), grants: list };
}

// --- Requests, as api/models/TimeOffRequests.php works them out ---

const holdsTime = (request) => request.status === 'pending' || request.status === 'approved';
const daysOffBetween = (data, from, to) => data.timeOff.daysOff.filter((day) => day.date >= from && day.date <= to).sort((a, b) => a.date.localeCompare(b.date));
const workDaysOf = (data, userId) => data.timeOff.employment[userId]?.work_days ?? [1, 2, 3, 4, 5];
const dayMinutesOf = (data, userId) => data.timeOff.employment[userId]?.day_minutes ?? 480;
const kindOf = (data, id) => data.timeOff.kinds.find((kind) => kind.id === id) ?? null;

// The dates a request uses: the person's working days that aren't official rest days or days
// off, and the others with why they're left out.
function requestDays(data, from, to, workDays) {
  const official = new Map(restDaysBetween(from, to).map((day) => [day.date, day.name]));
  const off = new Map(daysOffBetween(data, from, to).map((day) => [day.date, day]));
  const dates = [];
  const skipped = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    if (!workDays.includes(weekday(date))) skipped.push({ date, why: 'rest', name: null });
    else if (official.has(date)) skipped.push({ date, why: 'official', name: official.get(date) });
    else if (off.has(date)) skipped.push({ date, why: off.get(date).kind, name: off.get(date).name });
    else dates.push(date);
  }
  return { dates, skipped };
}

function count(data, request, workDays) {
  const use = requestDays(data, request.start_date, request.end_date, workDays);
  if (request.start_time !== null) return { days: null, minutes: minutesOf(request.end_time) - minutesOf(request.start_time), ...use };
  return { days: use.dates.length, minutes: null, ...use };
}

const usesVacation = (request) => request.type === 'vacation' || request.kind?.uses === 'vacation';

// A stored request as the API describes it: the person, the kind, and what it uses.
function describe(data, row) {
  const kind = row.kind_id === null ? null : kindOf(data, row.kind_id);
  const { kind_id: _, ...fields } = row;
  const request = {
    ...fields,
    person: data.users.find((user) => user.id === row.user_id).name,
    kind: kind && { id: kind.id, name: kind.name, paid: kind.paid, uses: kind.uses, days: kind.days, day_unit: kind.day_unit },
  };
  const { skipped: __, ...used } = count(data, request, workDaysOf(data, row.user_id));
  // Banked time is spent in hours: a whole day is the length of the person's working day.
  return { ...request, ...used, bank_minutes: row.type === 'banked' ? used.minutes ?? used.days * dayMinutesOf(data, row.user_id) : null };
}

const described = (data, filter) => data.timeOff.requests.filter(filter).map((row) => describe(data, row));
const byStart = (a, b) => a.start_date.localeCompare(b.start_date) || a.id - b.id;

// Someone's requests from `since`, and earlier ones that still hold vacation days or banked time,
// newest first.
const forPerson = (data, userId, since) => described(data, (row) => row.user_id === userId)
  .filter((request) => request.end_date >= since || (holdsTime(request) && (usesVacation(request) || request.type === 'banked')))
  .sort((a, b) => b.start_date.localeCompare(a.start_date) || b.id - a.id);

const holding = (data, userIds, from, to) => described(data, (row) => userIds.includes(row.user_id) && holdsTime(row) && row.start_date <= to && row.end_date >= from)
  .sort(byStart);

const vacationUsed = (data, userId) => described(data, (row) => row.user_id === userId && holdsTime(row))
  .filter(usesVacation).reduce((sum, request) => sum + request.days, 0);

// What the calendar and the team view show of a request: never the reason, and the kind of
// permission only when `withKind`.
const SHOWN = ['id', 'user_id', 'type', 'kind', 'start_date', 'end_date', 'start_time', 'end_time', 'status', 'days', 'minutes', 'dates'];
function shown(request, withKind) {
  const result = Object.fromEntries(SHOWN.map((key) => [key, request[key]]));
  return withKind ? result : { ...result, kind: null };
}

function warning(kind, request, used) {
  if (!kind || kind.days === null || request.start_time !== null) return null;
  const calendar = kind.day_unit === 'calendar';
  const length = calendar ? daysBetween(request.start_date, request.end_date) : used.days;
  if (length <= kind.days) return null;
  return `${kind.name} is usually ${kind.days} ${calendar ? 'day' : 'working day'}${kind.days === 1 ? '' : 's'}, and this is ${length}.`;
}

const dayText = (n) => (n === 1 ? '1 day' : `${n} days`);
const overlaps = (a, b) => !(a.start_date > b.end_date || b.start_date > a.end_date)
  && (a.start_time === null || b.start_time === null || (a.start_time < b.end_time && b.start_time < a.end_time));

function vacationFor(data, userId, extra = 0) {
  const employment = data.timeOff.employment[userId];
  return employment && vacation(employment, data.timeOff.companyRule, data.timeOff.adjustments[userId] ?? [], data.today, vacationUsed(data, userId) + extra);
}

// The request panel's count: what a request would use, what it leaves, and why it can't be sent.
function preview(data, userId, query) {
  const field = (name) => (query.get(name) === '' ? null : query.get(name));
  const type = field('type');
  if (!['vacation', 'permission', 'banked'].includes(type)) return json(422, { error: 'type must be vacation, permission or banked' });
  const start = field('start_date');
  const input = { type, start_date: start, end_date: field('end_date') ?? start, start_time: field('start_time'), end_time: field('end_time') };
  if (!isDate(input.start_date) || !isDate(input.end_date) || input.end_date < input.start_date) return json(422, { error: 'start_date and end_date must be dates, in order' });
  if (type === 'vacation' && input.start_date < data.today) return json(422, { error: 'Vacation can’t start before today' });
  if (input.start_date < addDays(data.today, -30)) {
    return json(422, { error: type === 'banked' ? 'Banked time can start at most 30 days ago' : 'A permission can start at most 30 days ago' });
  }
  const kind = type === 'permission' ? kindOf(data, Number(field('kind_id'))) : null;
  if (type === 'permission' && !kind?.active) return json(422, { error: 'Choose one of the kinds of permission on offer' });
  if (kind?.uses === 'vacation' && input.start_time !== null) return json(422, { error: `${kind.name} uses vacation days, so it’s taken in whole days` });
  const employment = data.timeOff.employment[userId] ?? null;
  const used = count(data, input, workDaysOf(data, userId));
  const uses = usesVacation({ ...input, kind });
  const before = uses && employment ? vacationFor(data, userId) : null;
  const after = before && used.days ? vacationFor(data, userId, used.days) : before;
  const bank = type === 'banked' ? bankFor(data, userId) : null;
  const bankMinutes = bank === null ? null : used.minutes ?? used.days * dayMinutesOf(data, userId);

  let problem = null;
  if (uses && !employment) problem = 'Your start date isn’t in Tracker yet, so there are no vacation days to use.';
  else if (!used.dates.length) {
    const skipped = used.skipped[0];
    if (input.start_date !== input.end_date) problem = 'Those dates are all rest days or days off, so there’s nothing to ask for.';
    else if (skipped.why === 'rest') problem = `${longDate(skipped.date)} isn’t one of your working days.`;
    else problem = `${longDate(skipped.date)} is ${skipped.why === 'official' ? 'an official rest day' : 'a day off'}: ${skipped.name}.`;
  } else {
    const other = holding(data, [userId], input.start_date, input.end_date).find((request) => overlaps(input, request));
    if (other) problem = `You’ve already asked for time off on ${longDate(input.start_date > other.start_date ? input.start_date : other.start_date)}.`;
    else if (uses && used.days > before.left) problem = `That’s ${dayText(used.days)}, and you have ${dayText(Math.max(0, before.left))} left.`;
    else if (bank && bankMinutes > bank.left) problem = `That’s ${duration(bankMinutes)}, and you have ${bank.left > 0 ? `${duration(bank.left)} of` : 'no'} banked time left.`;
  }
  return json(200, {
    ...used, uses_vacation: uses, left: before?.left ?? null, left_after: after?.left ?? null, due_after: after?.due[0] ?? null,
    bank_minutes: bankMinutes, bank_left: bank?.left ?? null, bank_left_after: bank === null ? null : bank.left - bankMinutes,
    warning: warning(kind, input, used), problem,
  });
}

// --- Overtime and banked time, as api/models/Overtime.php works them out ---

const MAX_DAY_MINUTES = 720;
const SUGGESTION_DAYS = 14;
const SMALLEST_SUGGESTION = 15;
const EMPTY_BANK = { saved: 0, adjusted: 0, waiting: 0, used: 0, requested: 0, left: 0 };
const holdsOvertime = (entry) => entry.status === 'pending' || entry.status === 'approved';
const byTime = (a, b) => a.date.localeCompare(b.date) || a.start_time.localeCompare(b.start_time) || a.id - b.id;
const isTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value ?? '');

// The limits in force on a date: the latest set that has started, or the first.
function limitsOn(sets, date) {
  let found = sets[0];
  for (const set of sets) if (set.starts_on <= date) found = set;
  return found;
}

// Someone's entries that wait or are approved in the week from `monday`, in order.
const weekEntries = (data, userId, monday) => data.timeOff.overtime
  .filter((entry) => entry.user_id === userId && holdsOvertime(entry) && entry.date >= monday && entry.date <= addDays(monday, 6))
  .sort(byTime);

// A week's overtime in order: the first double_hours are paid double, the rest triple.
function splitWeek(entries, sets) {
  const split = new Map();
  if (!entries.length) return split;
  let left = limitsOn(sets, weekStart(entries[0].date)).double_hours * 60;
  for (const entry of entries) {
    const minutes = minutesOf(entry.end_time) - minutesOf(entry.start_time);
    const double = Math.min(minutes, left);
    left -= double;
    split.set(entry.id, { double, triple: minutes - double });
  }
  return split;
}

const banked = (part, saving) => (saving === 'hour_for_hour' ? part.double + part.triple : part.double * 2 + part.triple * 3);

// Where an entry's week goes past the law's limits. `ordinary` is the working day's minutes on its date.
function overtimeWarnings(entry, week, sets, ordinary) {
  const set = limitsOn(sets, weekStart(entry.date));
  let day = 0;
  let total = 0;
  let through = 0;
  const dates = new Set();
  for (const other of week) {
    const minutes = minutesOf(other.end_time) - minutesOf(other.start_time);
    total += minutes;
    if (other.id === entry.id) through = total;
    if (other.date === entry.date) day += minutes;
    dates.add(other.date);
  }
  const most = set.double_hours + set.triple_hours;
  const warnings = [];
  if (day > set.day_hours * 60) warnings.push(`More than the ${set.day_hours} hours of overtime a day the law allows`);
  if ([...dates].sort().indexOf(entry.date) >= set.week_days) warnings.push(`Overtime on more than the ${set.week_days} days a week the law allows`);
  if (through > most * 60) warnings.push(`More than the ${most} hours of overtime a week the law allows`);
  if (ordinary + day > MAX_DAY_MINUTES) warnings.push('More than the 12 hours of work a day the law allows, counting the working day');
  return warnings;
}

// The dates nobody works between two dates: official rest days and the company's days off.
const offDates = (data, from, to) => new Set([...restDaysBetween(from, to), ...daysOffBetween(data, from, to)].map((day) => day.date));

// The minutes of someone's working day on `date`: none on the days they don't work or in `off`.
const ordinary = (data, userId, date, off) => (off.has(date) || !workDaysOf(data, userId).includes(weekday(date)) ? 0 : dayMinutesOf(data, userId));

// Entries as the API returns them: their minutes and, for those that wait or are approved, their
// week's split into double and triple minutes, what saved ones add to banked time and where their
// week goes past the law's limits.
function describeOvertime(data, rows) {
  const sets = data.timeOff.limits;
  const split = new Map();
  const warnings = new Map();
  for (const key of new Set(rows.map((row) => `${row.user_id} ${weekStart(row.date)}`))) {
    const [userId, monday] = [Number(key.split(' ')[0]), key.split(' ')[1]];
    const week = weekEntries(data, userId, monday);
    const off = offDates(data, monday, addDays(monday, 6));
    for (const [id, part] of splitWeek(week, sets)) split.set(id, part);
    for (const entry of week) warnings.set(entry.id, overtimeWarnings(entry, week, sets, ordinary(data, userId, entry.date, off)));
  }
  return rows.map((row) => {
    const part = split.get(row.id) ?? null;
    const task = row.task_id === null ? null : data.tasks.find((item) => item.id === row.task_id);
    return {
      id: row.id, user_id: row.user_id, person: data.users.find((user) => user.id === row.user_id).name,
      date: row.date, start_time: row.start_time, end_time: row.end_time, minutes: minutesOf(row.end_time) - minutesOf(row.start_time),
      task: task ? { id: task.id, name: task.name } : null, compensation: row.compensation, status: row.status,
      double: part?.double ?? null, triple: part?.triple ?? null,
      banked: part && row.compensation === 'saved' ? banked(part, row.bank_rate ?? 'pay_rate') : null,
      warnings: warnings.get(row.id) ?? [],
      decided_by: row.decided_by, decided_at: row.decided_at, cancelled_at: row.cancelled_at, created_at: row.created_at,
    };
  });
}

const overtimeWhere = (data, filter) => describeOvertime(data, data.timeOff.overtime.filter(filter));

// Someone's overtime on or after `since`, and every earlier entry saved and approved, newest first.
const overtimeOf = (data, userId, since) => overtimeWhere(data, (row) => row.user_id === userId
  && (row.date >= since || (row.compensation === 'saved' && row.status === 'approved'))).sort((a, b) => byTime(b, a));

const overtimeHolding = (data, userIds, from, to) => overtimeWhere(data, (row) => userIds.includes(row.user_id) && holdsOvertime(row)
  && row.date >= from && row.date <= to).sort(byTime);

// Banked time by person, in minutes: what approved saved overtime added, what administrators added
// or took away by hand, what saved overtime waiting for approval would add, and what approved and
// waiting requests for banked time spend.
function banks(data) {
  const result = {};
  const bankOf = (id) => (result[id] ??= { ...EMPTY_BANK });
  for (const entry of overtimeWhere(data, (row) => row.compensation === 'saved' && holdsOvertime(row))) {
    bankOf(entry.user_id)[entry.status === 'approved' ? 'saved' : 'waiting'] += entry.banked;
  }
  for (const request of described(data, (row) => row.type === 'banked' && holdsTime(row))) {
    bankOf(request.user_id)[request.status === 'approved' ? 'used' : 'requested'] += request.bank_minutes;
  }
  for (const [id, list] of Object.entries(data.timeOff.bankAdjustments)) {
    for (const adjustment of list) bankOf(Number(id)).adjusted += adjustment.minutes;
  }
  for (const bank of Object.values(result)) bank.left = bank.saved + bank.adjusted - bank.used - bank.requested;
  return result;
}

const bankFor = (data, userId) => banks(data)[userId] ?? { ...EMPTY_BANK };

// Official rest days and election days between two dates, by date, with their names.
function restDayNames(data, from, to) {
  const days = new Map(restDaysBetween(from, to).map((day) => [day.date, day.name]));
  for (const day of daysOffBetween(data, from, to)) if (day.kind === 'election') days.set(day.date, day.name);
  return days;
}

// Days in the last two weeks when someone logged more than their working day and hasn't yet logged
// the difference as overtime, newest first. The latest free stretch up to the end of the day's last
// task is suggested. The mock's tasks all end on the day they start.
function suggestions(data, userId) {
  const { today } = data;
  const from = addDays(today, 1 - SUGGESTION_DAYS);
  const logged = new Map();
  const last = new Map();
  for (const task of data.tasks) {
    const date = task.start_datetime.slice(0, 10);
    if (task.user_id !== userId || date < from || date > today) continue;
    const end = task.end_datetime.slice(11, 16);
    logged.set(date, (logged.get(date) ?? 0) + task.duration_minutes);
    if (!last.has(date) || last.get(date).end < end) last.set(date, { end, id: task.id, name: task.name });
  }
  const off = offDates(data, from, today);
  const rest = restDayNames(data, from, today);
  // Time off taken from each date's working day: all of it for whole days.
  const away = new Map();
  for (const request of holding(data, [userId], from, today)) {
    for (const date of request.dates) away.set(date, (away.get(date) ?? 0) + (request.minutes ?? MAX_DAY_MINUTES));
  }
  const done = new Map();
  for (const entry of overtimeHolding(data, [userId], from, today)) {
    done.set(entry.date, [...(done.get(entry.date) ?? []), [minutesOf(entry.start_time), minutesOf(entry.end_time)]]);
  }
  const list = [];
  for (const [date, minutes] of logged) {
    if (rest.has(date)) continue;
    const working = Math.max(0, ordinary(data, userId, date, off) - (away.get(date) ?? 0));
    const over = minutes - working;
    const spans = done.get(date) ?? [];
    const already = spans.reduce((sum, [start, end]) => sum + end - start, 0);
    if (over - already < SMALLEST_SUGGESTION) continue;
    const end = Math.min(minutesOf(last.get(date).end), 23 * 60 + 59);
    let free = [[Math.max(0, end - over), end]];
    for (const [spanStart, spanEnd] of spans) {
      free = free.flatMap(([freeStart, freeEnd]) => (spanEnd <= freeStart || spanStart >= freeEnd ? [[freeStart, freeEnd]]
        : [...(freeStart < spanStart ? [[freeStart, spanStart]] : []), ...(spanEnd < freeEnd ? [[spanEnd, freeEnd]] : [])]));
    }
    const stretch = free.filter(([start, finish]) => finish - start >= SMALLEST_SUGGESTION)
      .reduce((latest, span) => (latest === null || span[1] > latest[1] ? span : latest), null);
    if (stretch === null) continue;
    const length = Math.min(over - already, stretch[1] - stretch[0]);
    list.push({
      date, logged: minutes, working_day: working, overtime: already, minutes: length,
      start_time: clock(stretch[1] - length), end_time: clock(stretch[1]), task: { id: last.get(date).id, name: last.get(date).name },
    });
  }
  return list.sort((a, b) => b.date.localeCompare(a.date));
}

// Work logged on official rest days between two dates, which article 75 pays double on top of the
// day's pay, by person and date, newest first. `userIds` null means every active administrator and
// employee.
function restDayWork(data, userIds, from, to) {
  const days = restDayNames(data, from, to);
  const rows = new Map();
  for (const task of data.tasks) {
    const date = task.start_datetime.slice(0, 10);
    const user = data.users.find((item) => item.id === task.user_id);
    if (!days.has(date) || !user.is_active || !['admin', 'employee'].includes(user.role) || (userIds !== null && !userIds.includes(user.id))) continue;
    const key = `${user.id} ${date}`;
    if (!rows.has(key)) rows.set(key, { user_id: user.id, person: user.name, date, name: days.get(date), minutes: 0 });
    rows.get(key).minutes += task.duration_minutes;
  }
  return [...rows.values()].sort((a, b) => b.date.localeCompare(a.date) || a.person.localeCompare(b.person));
}

// What overtime of your own would come to, as the panel's fields change.
function previewOvertime(data, userId, query) {
  const field = (name) => (query.get(name) === '' ? null : query.get(name));
  const { today, timeOff } = data;
  const date = field('date');
  if (!isDate(date)) return json(422, { error: 'date must be a YYYY-MM-DD date' });
  if (date < addDays(today, -30) || date > addDays(today, 30)) return json(422, { error: 'Overtime can be logged from 30 days ago to 30 days ahead' });
  const [start, end] = [field('start_time'), field('end_time')];
  if (!isTime(start)) return json(422, { error: 'start_time must be a HH:MM time' });
  if (!isTime(end)) return json(422, { error: 'end_time must be a HH:MM time' });
  if (end <= start) return json(422, { error: 'end_time must be after start_time' });
  const compensation = field('compensation');
  if (!['paid', 'saved'].includes(compensation)) return json(422, { error: 'compensation must be paid or saved' });
  const taskId = field('task_id') === null ? null : Number(field('task_id'));
  if (taskId !== null && !data.tasks.some((task) => task.id === taskId && task.user_id === userId)) return json(422, { error: 'task_id must be one of your own tasks' });
  const monday = weekStart(date);
  const entry = { id: 0, date, start_time: start, end_time: end };
  // The new entry takes its place by date and time, after any that start at the same moment.
  const others = weekEntries(data, userId, monday);
  const week = [...others, entry].sort((a, b) => a.date.localeCompare(b.date) || a.start_time.localeCompare(b.start_time));
  const split = splitWeek(week, timeOff.limits);
  const parts = [...split.values()];
  const employment = timeOff.employment[userId] ?? null;
  const overlapping = others.find((other) => other.date === date && start < other.end_time && other.start_time < end);
  let problem = null;
  if (compensation === 'saved' && timeOff.saving === 'off') problem = 'The company pays all overtime, so it can’t be saved as time off.';
  else if (employment && date < employment.start_date) problem = `That’s before your start date, ${longDate(employment.start_date)}.`;
  else if (overlapping) problem = `You’ve already logged overtime from ${overlapping.start_time} to ${overlapping.end_time} that day.`;
  return json(200, {
    minutes: minutesOf(end) - minutesOf(start),
    double: split.get(0).double,
    triple: split.get(0).triple,
    banked: timeOff.saving === 'off' ? null : banked(split.get(0), timeOff.saving),
    saving: timeOff.saving,
    week: {
      from: monday, to: addDays(monday, 6),
      double: parts.reduce((sum, part) => sum + part.double, 0), triple: parts.reduce((sum, part) => sum + part.triple, 0),
      double_limit: limitsOn(timeOff.limits, monday).double_hours * 60,
    },
    warnings: overtimeWarnings(entry, week, timeOff.limits, ordinary(data, userId, date, offDates(data, date, date))),
    problem,
  });
}

const details = (employment, companyRule, today) => ({
  ...employment, rule: employment.vacation_rule ?? companyRule, service: service(employment.start_date, today),
});

// Only the person themselves (`own`) get the overtime Tracker spots in their logged tasks.
function summary(data, person, withReasons, own) {
  const { timeOff, today } = data;
  const employment = timeOff.employment[person.id] ?? null;
  const adjustments = timeOff.adjustments[person.id] ?? [];
  const since = addMonths(today, -12);
  const requests = forPerson(data, person.id, since);
  return {
    today,
    person: { id: person.id, name: person.name, role: person.role },
    company_rule: timeOff.companyRule,
    employment: employment && details(employment, timeOff.companyRule, today),
    vacation: employment && vacation(employment, timeOff.companyRule, adjustments, today, vacationUsed(data, person.id)),
    adjustments: withReasons ? adjustments : adjustments.map((row) => ({ ...row, reason: null })),
    requests: withReasons ? requests : requests.map((row) => ({ ...row, kind: null, note: null })),
    next_rest_day: restDaysBetween(today, addMonths(today, 13))[0] ?? null,
    overtime_saving: timeOff.saving,
    overtime: overtimeOf(data, person.id, since),
    bank: bankFor(data, person.id),
    bank_adjustments: (timeOff.bankAdjustments[person.id] ?? []).map((row) => (withReasons ? row : { ...row, reason: null })),
    suggestions: own ? suggestions(data, person.id) : [],
    rest_day_work: restDayWork(data, [person.id], since, today),
  };
}

function events(data, person, from, to) {
  const { timeOff, today } = data;
  const employment = timeOff.employment[person.id];
  if (!employment) return [];
  const start = employment.start_date;
  const ahead = (employment.vacation_rule ?? timeOff.companyRule) === 'from_start';
  const list = [];
  if (start >= from && start <= to) list.push({ date: start, kind: 'start', days: ahead ? vacationDays(1) : 0 });
  for (let years = Math.max(1, service(start, from).years); anniversary(start, years) <= to; years += 1) {
    const date = anniversary(start, years);
    if (date >= from) list.push({ date, kind: 'anniversary', years, days: vacationDays(ahead ? years + 1 : years) });
  }
  for (const due of vacationFor(data, person.id).due) {
    if (due.use_by >= from && due.use_by <= to) list.push({ date: due.use_by, kind: 'due', year: due.year, days: due.days });
  }
  return list.sort((a, b) => a.date.localeCompare(b.date));
}

// --- The yearly statement and the payroll export, as api/models/TimeOff.php and Payroll.php ---

// The article 81 statement for year `year` of someone's service, the latest whose days have
// arrived by default. Statements go up to the year after the latest.
function statement(data, person, year) {
  const { timeOff, today } = data;
  const employment = timeOff.employment[person.id];
  if (!employment) return json(422, { error: 'Add a start date before printing a statement' });
  const start = employment.start_date;
  const rule = employment.vacation_rule ?? timeOff.companyRule;
  const arrived = grants(start, rule, today).length;
  const chosen = year ?? Math.max(1, arrived);
  if (chosen > arrived + 1) return json(422, { error: `There are statements for years 1 to ${arrived + 1}` });
  const item = grant(start, rule, chosen);
  const { due } = vacationFor(data, person.id);
  return json(200, {
    employer: timeOff.employer || null, person: { id: person.id, name: person.name, role: person.role }, start_date: start, rule,
    service: service(start, today), year: chosen, years: arrived + 1, anniversary: anniversary(start, chosen), days: item.days, arrives: item.date, use_by: item.use_by,
    left: item.date > today ? null : due.find((row) => row.year === chosen)?.days ?? 0,
    earlier: due.filter((row) => row.year < chosen), vacation_premium: timeOff.premium, issued: today,
  });
}

// Everyone's approved overtime between two dates, each week split among its approved entries alone.
function approvedOvertime(data, from, to) {
  const rows = data.timeOff.overtime.filter((row) => row.status === 'approved' && row.date >= weekStart(from) && row.date <= addDays(weekStart(to), 6))
    .sort(byTime);
  const weeks = new Map();
  for (const row of rows) {
    const key = `${row.user_id} ${weekStart(row.date)}`;
    weeks.set(key, [...(weeks.get(key) ?? []), row]);
  }
  const split = new Map();
  for (const week of weeks.values()) for (const [id, part] of splitWeek(week, data.timeOff.limits)) split.set(id, part);
  return rows.filter((row) => row.date >= from && row.date <= to).map((row) => {
    const part = split.get(row.id);
    const task = row.task_id === null ? null : data.tasks.find((item) => item.id === row.task_id);
    return {
      user_id: row.user_id, person: data.users.find((user) => user.id === row.user_id).name, date: row.date, start_time: row.start_time,
      end_time: row.end_time, minutes: minutesOf(row.end_time) - minutesOf(row.start_time), task: task ? { id: task.id, name: task.name } : null,
      compensation: row.compensation, double: part.double, triple: part.triple,
      banked: row.compensation === 'saved' ? banked(part, row.bank_rate ?? 'pay_rate') : null,
    };
  });
}

const PAYROLL_KINDS = ['overtime', 'rest_day_work', 'vacation', 'premium', 'permission', 'banked'];
const payrollLine = (user_id, person, kind, from, to, fields) => ({
  user_id, person, kind, from, to, name: null, start_time: null, end_time: null, days: null, minutes: null, double: null, triple: null,
  compensation: null, banked: null, paid: null, premium_days: null, ...fields,
});

// What payroll needs for a pay period: everyone active and anyone else with something approved in
// it, with their totals, each item, and what still waits for approval.
function payroll(data, from, to) {
  const { timeOff } = data;
  const premium = timeOff.premium;
  const staff = data.users.filter((user) => ['admin', 'employee'].includes(user.role));
  const lines = [];
  for (const entry of approvedOvertime(data, from, to)) {
    lines.push(payrollLine(entry.user_id, entry.person, 'overtime', entry.date, entry.date, {
      name: entry.task?.name ?? null, start_time: entry.start_time, end_time: entry.end_time, minutes: entry.minutes, double: entry.double,
      triple: entry.triple, compensation: entry.compensation, banked: entry.banked,
    }));
  }
  for (const day of restDayWork(data, null, from, to)) {
    lines.push(payrollLine(day.user_id, day.person, 'rest_day_work', day.date, day.date, { name: day.name, minutes: day.minutes }));
  }
  for (const request of described(data, (row) => row.status === 'approved' && row.start_date <= to && row.end_date >= from)) {
    const dates = request.dates.filter((date) => date >= from && date <= to);
    if (!dates.length) continue;
    const kind = request.type === 'banked' ? 'banked' : usesVacation(request) ? 'vacation' : 'permission';
    const whole = request.start_time === null;
    const fields = { name: request.kind?.name ?? null, start_time: request.start_time, end_time: request.end_time };
    if (kind === 'vacation') Object.assign(fields, { days: dates.length, premium_days: premium === 'when_taken' ? dates.length : null });
    else if (kind === 'banked') Object.assign(fields, { days: whole ? dates.length : null, minutes: whole ? dates.length * dayMinutesOf(data, request.user_id) : request.minutes });
    else Object.assign(fields, { paid: request.kind.paid, days: whole ? dates.length : null, minutes: whole ? null : request.minutes });
    lines.push(payrollLine(request.user_id, request.person, kind, dates[0], dates.at(-1), fields));
  }
  if (premium === 'on_anniversary') {
    for (const user of staff.filter((item) => item.is_active && timeOff.employment[item.id])) {
      const employment = timeOff.employment[user.id];
      for (const item of grants(employment.start_date, employment.vacation_rule ?? timeOff.companyRule, to)) {
        if (item.date >= from) lines.push(payrollLine(user.id, user.name, 'premium', item.date, item.date, { name: `Year ${item.year}`, days: item.days, premium_days: item.days }));
      }
    }
  }
  const order = (line) => [line.person, line.user_id, line.from, PAYROLL_KINDS.indexOf(line.kind), line.start_time ?? ''];
  lines.sort((a, b) => {
    const [x, y] = [order(a), order(b)];
    for (let i = 0; i < x.length; i += 1) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
    return 0;
  });

  const totals = (user) => ({
    id: user.id, name: user.name, active: !!user.is_active, start_date: timeOff.employment[user.id]?.start_date ?? null,
    overtime: { double: 0, double_days: new Set(), triple: 0, triple_days: new Set(), saved: 0, banked: 0 },
    rest_day_work: { days: 0, minutes: 0 }, vacation: { days: 0, premium_days: 0 },
    permissions: { paid_days: 0, paid_minutes: 0, unpaid_days: 0, unpaid_minutes: 0 }, banked: { days: 0, minutes: 0 },
  });
  const people = new Map(staff.filter((user) => user.is_active).map((user) => [user.id, totals(user)]));
  for (const line of lines) {
    if (!people.has(line.user_id)) people.set(line.user_id, totals(data.users.find((user) => user.id === line.user_id)));
    const person = people.get(line.user_id);
    if (line.kind === 'overtime' && line.compensation === 'saved') {
      person.overtime.saved += line.minutes;
      person.overtime.banked += line.banked;
    } else if (line.kind === 'overtime') {
      person.overtime.double += line.double;
      person.overtime.triple += line.triple;
      if (line.double > 0) person.overtime.double_days.add(line.from);
      if (line.triple > 0) person.overtime.triple_days.add(line.from);
    } else if (line.kind === 'rest_day_work') {
      person.rest_day_work.days += 1;
      person.rest_day_work.minutes += line.minutes;
    } else if (line.kind === 'vacation' || line.kind === 'premium') {
      if (line.kind === 'vacation') person.vacation.days += line.days;
      person.vacation.premium_days += line.premium_days ?? 0;
    } else if (line.kind === 'permission') {
      const paid = line.paid ? 'paid' : 'unpaid';
      person.permissions[`${paid}_days`] += line.days ?? 0;
      person.permissions[`${paid}_minutes`] += line.minutes ?? 0;
    } else {
      person.banked.days += line.days ?? 0;
      person.banked.minutes += line.minutes;
    }
  }
  const active = (id) => data.users.find((user) => user.id === id)?.is_active;
  return {
    from, to, vacation_premium: premium,
    people: [...people.values()].sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id).map((person) => ({
      ...person, overtime: { ...person.overtime, double_days: person.overtime.double_days.size, triple_days: person.overtime.triple_days.size },
    })),
    lines,
    waiting: {
      requests: data.timeOff.requests.filter((row) => row.status === 'pending' && active(row.user_id) && row.start_date <= to && row.end_date >= from).length,
      overtime: data.timeOff.overtime.filter((row) => row.status === 'pending' && active(row.user_id) && row.date >= from && row.date <= to).length,
    },
  };
}

const json = (status, body) => ({ status, body });
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '');

// The GET routes under /api/time-off, or null for any other path.
export function respondTimeOff(data, path, query, signedIn) {
  if (!path.startsWith('/api/time-off/')) return null;
  const person = (id) => data.users.find((user) => user.id === id && user.is_active && ['admin', 'employee'].includes(user.role));
  const canRead = (id) => signedIn.role === 'admin' || (signedIn.role === 'employee' && signedIn.id === id)
    || (signedIn.role === 'viewer' && data.assignments.some((a) => a.viewer_id === signedIn.id && a.target_user_id === id));
  const requested = query.get('user_id') === null ? null : Number(query.get('user_id'));

  if (path === '/api/time-off/summary') {
    const id = requested ?? signedIn.id;
    if (!canRead(id)) return json(403, { error: 'Forbidden' });
    const target = person(id);
    if (!target) return json(404, { error: 'Time off is kept for active administrators and employees' });
    return json(200, summary(data, target, signedIn.role === 'admin' || signedIn.id === id, signedIn.id === id));
  }
  if (path === '/api/time-off/calendar') {
    const from = query.get('from');
    const to = query.get('to');
    if (!isDate(from) || !isDate(to) || to < from) return json(422, { error: 'from and to must be dates, in order' });
    const id = requested ?? (signedIn.role === 'viewer' ? null : signedIn.id);
    if (id !== null && !canRead(id)) return json(403, { error: 'Forbidden' });
    const target = id === null ? null : person(id);
    if (id !== null && !target) return json(404, { error: 'Time off is kept for active administrators and employees' });
    const full = signedIn.role === 'admin' || signedIn.id === id;
    return json(200, {
      from, to, rest_days: restDaysBetween(from, to), days_off: daysOffBetween(data, from, to),
      events: target ? events(data, target, from, to) : [],
      requests: target ? holding(data, [id], from, to).map((request) => shown(request, full)) : [],
      overtime: target ? overtimeHolding(data, [id], from, to) : [],
      rest_day_work: target ? restDayWork(data, [id], from, to) : [],
    });
  }
  // Who's away: every active administrator and employee, or the people assigned to a viewer.
  if (path === '/api/time-off/team') {
    const from = query.get('from');
    const to = query.get('to');
    if (!isDate(from) || !isDate(to) || to < from) return json(422, { error: 'from and to must be dates, in order' });
    const people = data.users.filter((user) => person(user.id) && (signedIn.role !== 'viewer' || canRead(user.id)))
      .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id)
      .map((user) => ({ id: user.id, name: user.name, work_days: workDaysOf(data, user.id), requests: [] }));
    for (const request of holding(data, people.map((row) => row.id), from, to)) {
      people.find((row) => row.id === request.user_id).requests.push(shown(request, signedIn.role === 'admin' || request.user_id === signedIn.id));
    }
    return json(200, { from, to, rest_days: restDaysBetween(from, to), days_off: daysOffBetween(data, from, to), people });
  }
  if (path === '/api/time-off/requests/preview') {
    if (!['admin', 'employee'].includes(signedIn.role)) return json(403, { error: 'Forbidden' });
    return preview(data, signedIn.id, query);
  }
  if (path === '/api/time-off/overtime/preview') {
    if (!['admin', 'employee'].includes(signedIn.role)) return json(403, { error: 'Forbidden' });
    return previewOvertime(data, signedIn.id, query);
  }
  // What waits for an administrator, earliest first, with what each person has left: requests,
  // and overtime.
  if (path === '/api/time-off/requests') {
    if (signedIn.role !== 'admin') return json(403, { error: 'Forbidden' });
    const requests = described(data, (row) => row.status === 'pending' && person(row.user_id)).sort(byStart)
      .map((request) => ({
        ...request,
        left: usesVacation(request) ? vacationFor(data, request.user_id)?.left ?? null : null,
        bank_left: request.type === 'banked' ? bankFor(data, request.user_id).left : null,
        warning: warning(request.kind, request, request),
      }));
    const overtime = overtimeWhere(data, (row) => row.status === 'pending' && data.users.find((user) => user.id === row.user_id).is_active).sort(byTime);
    return json(200, { requests, overtime });
  }
  if (path === '/api/time-off/kinds') {
    const all = query.get('all') === '1';
    if (all && signedIn.role !== 'admin') return json(403, { error: 'Forbidden' });
    const kinds = data.timeOff.kinds.filter((kind) => all || kind.active).sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
    return json(200, { kinds });
  }
  if (path === '/api/time-off/days-off') {
    const year = Number(query.get('year'));
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return json(422, { error: 'year must be from 2000 to 2100' });
    return json(200, { year, days_off: daysOffBetween(data, `${year}-01-01`, `${year}-12-31`) });
  }
  if (path === '/api/time-off/statement') {
    if (!['admin', 'employee'].includes(signedIn.role)) return json(403, { error: 'Forbidden' });
    const id = requested ?? signedIn.id;
    if (id !== signedIn.id && signedIn.role !== 'admin') return json(403, { error: 'Forbidden' });
    const target = person(id);
    if (!target) return json(404, { error: 'Time off is kept for active administrators and employees' });
    const year = query.get('year') ? Number(query.get('year')) : null;
    if (year !== null && (!Number.isInteger(year) || year < 1)) return json(422, { error: 'year must be a positive whole number' });
    return statement(data, target, year);
  }
  if (path === '/api/time-off/payroll') {
    if (signedIn.role !== 'admin') return json(403, { error: 'Forbidden' });
    const from = query.get('from');
    const to = query.get('to');
    if (!isDate(from) || !isDate(to)) return json(422, { error: 'from and to must be dates' });
    if (to < from) return json(422, { error: 'to must be on or after from' });
    if (to > addMonths(from, 12)) return json(422, { error: 'Ask for at most a year at a time' });
    return json(200, payroll(data, from, to));
  }
  if (path === '/api/time-off/people') {
    if (signedIn.role !== 'admin') return json(403, { error: 'Forbidden' });
    const { timeOff, today } = data;
    const everyone = banks(data);
    const people = data.users.filter((user) => user.is_active && ['admin', 'employee'].includes(user.role))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((user) => {
        const employment = timeOff.employment[user.id];
        const row = { id: user.id, name: user.name, role: user.role, employment: null, vacation: null, bank: everyone[user.id] ?? { ...EMPTY_BANK } };
        if (!employment) return row;
        const { grants: _, ...figures } = vacationFor(data, user.id);
        return { ...row, employment: details(employment, timeOff.companyRule, today), vacation: figures };
      });
    return json(200, {
      today, company_rule: timeOff.companyRule, overtime_saving: timeOff.saving, vacation_premium: timeOff.premium,
      employer: timeOff.employer || null, overtime_limits: timeOff.limits, people,
      rest_day_work: restDayWork(data, null, addMonths(today, -12), today),
    });
  }
  return json(404, { error: `Not in the mock API: GET ${path}` });
}
