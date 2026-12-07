// The time-off part of the mock API. It answers as api/models/TimeOff.php and
// api/models/TimeOffRequests.php do, using the rules of api/models/TimeOffRules.php worked out
// again here, for screenshot tests and front-end work without PHP. The people, their dates and
// their requests are fictional, and dated from the mock's today.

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

// Alex, the administrator, has days due in two weeks and a week of vacation approved before then.
// Marta, the employee, has three years of service, vacation approved over Christmas Eve, which the
// company gives off, and a medical appointment and two more days waiting for approval. Sam is a
// viewer and Priya is deactivated, so neither has time off.
export function timeOffFixtures(today) {
  const adjustment = (id, days, effective_date, reason) => ({ id, days, effective_date, reason, created_at: `${effective_date} 16:20:00`, created_by: 'Alex Rivera' });
  const year = Number(today.slice(0, 4));
  // Dates are days from today; a decided request was decided `decided` days from today.
  const request = (id, user_id, type, kind_id, from, to, times, status, note, decided = null) => ({
    id, user_id, type, kind_id, start_date: addDays(today, from), end_date: addDays(today, to), start_time: times?.[0] ?? null, end_time: times?.[1] ?? null,
    note, status, decided_by: decided === null ? null : 'Alex Rivera', decided_at: decided === null ? null : `${addDays(today, decided)} 15:05:00`,
    cancelled_at: null, created_at: `${addDays(today, Math.min(from, decided ?? -1) - 2)} 17:30:00`,
  });
  return {
    companyRule: 'after_year',
    employment: {
      1: { start_date: addMonths(addDays(today, 14), -90), work_days: [1, 2, 3, 4, 5], vacation_rule: null },
      2: { start_date: addDays(addMonths(today, -36), -50), work_days: [1, 2, 3, 4, 5], vacation_rule: null },
    },
    // Newest first, as the API lists them.
    adjustments: {
      1: [adjustment(1, -110, addDays(today, -31), 'Days taken before Tracker')],
      2: [adjustment(3, -2, addDays(today, -20), 'Two days of vacation'), adjustment(2, -30, addDays(today, -31), 'Days taken before Tracker')],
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
  return { ...request, ...used };
}

const described = (data, filter) => data.timeOff.requests.filter(filter).map((row) => describe(data, row));
const byStart = (a, b) => a.start_date.localeCompare(b.start_date) || a.id - b.id;

// Someone's requests from `since`, and earlier ones that still hold vacation days, newest first.
const forPerson = (data, userId, since) => described(data, (row) => row.user_id === userId)
  .filter((request) => request.end_date >= since || (holdsTime(request) && usesVacation(request)))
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
  if (!['vacation', 'permission'].includes(type)) return json(422, { error: 'type must be vacation or permission' });
  const start = field('start_date');
  const input = { type, start_date: start, end_date: field('end_date') ?? start, start_time: field('start_time'), end_time: field('end_time') };
  if (!isDate(input.start_date) || !isDate(input.end_date) || input.end_date < input.start_date) return json(422, { error: 'start_date and end_date must be dates, in order' });
  if (type === 'vacation' && input.start_date < data.today) return json(422, { error: 'Vacation can’t start before today' });
  const kind = type === 'permission' ? kindOf(data, Number(field('kind_id'))) : null;
  if (type === 'permission' && !kind?.active) return json(422, { error: 'Choose one of the kinds of permission on offer' });
  if (kind?.uses === 'vacation' && input.start_time !== null) return json(422, { error: `${kind.name} uses vacation days, so it’s taken in whole days` });
  const employment = data.timeOff.employment[userId] ?? null;
  const used = count(data, input, workDaysOf(data, userId));
  const uses = usesVacation({ ...input, kind });
  const before = uses && employment ? vacationFor(data, userId) : null;
  const after = before && used.days ? vacationFor(data, userId, used.days) : before;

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
  }
  return json(200, {
    ...used, uses_vacation: uses, left: before?.left ?? null, left_after: after?.left ?? null, due_after: after?.due[0] ?? null,
    warning: warning(kind, input, used), problem,
  });
}

const details = (employment, companyRule, today) => ({
  ...employment, rule: employment.vacation_rule ?? companyRule, service: service(employment.start_date, today),
});

function summary(data, person, withReasons) {
  const { timeOff, today } = data;
  const employment = timeOff.employment[person.id] ?? null;
  const adjustments = timeOff.adjustments[person.id] ?? [];
  const requests = forPerson(data, person.id, addMonths(today, -12));
  return {
    today,
    person: { id: person.id, name: person.name, role: person.role },
    company_rule: timeOff.companyRule,
    employment: employment && details(employment, timeOff.companyRule, today),
    vacation: employment && vacation(employment, timeOff.companyRule, adjustments, today, vacationUsed(data, person.id)),
    adjustments: withReasons ? adjustments : adjustments.map((row) => ({ ...row, reason: null })),
    requests: withReasons ? requests : requests.map((row) => ({ ...row, kind: null, note: null })),
    next_rest_day: restDaysBetween(today, addMonths(today, 13))[0] ?? null,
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
    return json(200, summary(data, target, signedIn.role === 'admin' || signedIn.id === id));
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
  // What waits for an administrator, earliest first, with what each person has left.
  if (path === '/api/time-off/requests') {
    if (signedIn.role !== 'admin') return json(403, { error: 'Forbidden' });
    const requests = described(data, (row) => row.status === 'pending' && person(row.user_id)).sort(byStart)
      .map((request) => ({
        ...request,
        left: usesVacation(request) ? vacationFor(data, request.user_id)?.left ?? null : null,
        warning: warning(request.kind, request, request),
      }));
    return json(200, { requests });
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
  if (path === '/api/time-off/people') {
    if (signedIn.role !== 'admin') return json(403, { error: 'Forbidden' });
    const { timeOff, today } = data;
    const people = data.users.filter((user) => user.is_active && ['admin', 'employee'].includes(user.role))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((user) => {
        const employment = timeOff.employment[user.id];
        const row = { id: user.id, name: user.name, role: user.role, employment: null, vacation: null };
        if (!employment) return row;
        const { grants: _, ...figures } = vacationFor(data, user.id);
        return { ...row, employment: details(employment, timeOff.companyRule, today), vacation: figures };
      });
    return json(200, { today, company_rule: timeOff.companyRule, people });
  }
  return json(404, { error: `Not in the mock API: GET ${path}` });
}
