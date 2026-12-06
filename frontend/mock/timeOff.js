// The time-off part of the mock API. It answers as api/models/TimeOff.php does, using the rules of
// api/models/TimeOffRules.php worked out again here, for screenshot tests and front-end work
// without PHP. The people and their dates are fictional, and dated from the mock's today.

const pad = (n) => String(n).padStart(2, '0');
const parts = (iso) => iso.split('-').map(Number);
const isLeap = (year) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
const daysInMonth = (year, month) => (month === 2 ? (isLeap(year) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31);
const addDays = (iso, n) => { const date = new Date(`${iso}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + n); return date.toISOString().slice(0, 10); };
const weekday = (iso) => ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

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

function balance(list, adjustments) {
  const granted = list.reduce((sum, item) => sum + item.days, 0);
  const adjusted = adjustments.reduce((sum, item) => sum + item.days, 0);
  let toUse = Math.max(0, -adjusted);
  const due = [];
  for (const item of list) {
    const used = Math.min(item.days, toUse);
    toUse -= used;
    if (item.days > used) due.push({ year: item.year, days: item.days - used, use_by: item.use_by });
  }
  return { granted, adjusted, left: granted + adjusted, due };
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

// Alex, the administrator, has days due in two weeks; Marta, the employee, the case in the
// proposal: three years of service and 6 days left. Sam is a viewer and Priya is deactivated, so
// neither has time off.
export function timeOffFixtures(today) {
  const adjustment = (id, days, effective_date, reason) => ({ id, days, effective_date, reason, created_at: `${effective_date} 16:20:00`, created_by: 'Alex Rivera' });
  return {
    companyRule: 'after_year',
    employment: {
      1: { start_date: addMonths(addDays(today, 14), -90), work_days: [1, 2, 3, 4, 5], vacation_rule: null },
      2: { start_date: addDays(addMonths(today, -36), -50), work_days: [1, 2, 3, 4, 5], vacation_rule: null },
    },
    // Newest first, as the API lists them.
    adjustments: {
      1: [adjustment(1, -110, addDays(today, -31), 'Days taken before Tracker')],
      2: [adjustment(3, -2, addDays(today, -20), 'Two days of vacation'), adjustment(2, -34, addDays(today, -31), 'Days taken before Tracker')],
    },
  };
}

function vacation(employment, companyRule, adjustments, today) {
  const rule = employment.vacation_rule ?? companyRule;
  const list = grants(employment.start_date, rule, today);
  return { current: list.at(-1) ?? null, next: grant(employment.start_date, rule, list.length + 1), ...balance(list, adjustments), grants: list };
}

const describe = (employment, companyRule, today) => ({
  ...employment, rule: employment.vacation_rule ?? companyRule, service: service(employment.start_date, today),
});

function summary(data, person, withReasons) {
  const { timeOff, today } = data;
  const employment = timeOff.employment[person.id] ?? null;
  const adjustments = timeOff.adjustments[person.id] ?? [];
  return {
    today,
    person: { id: person.id, name: person.name, role: person.role },
    company_rule: timeOff.companyRule,
    employment: employment && describe(employment, timeOff.companyRule, today),
    vacation: employment && vacation(employment, timeOff.companyRule, adjustments, today),
    adjustments: withReasons ? adjustments : adjustments.map((row) => ({ ...row, reason: null })),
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
  for (const due of vacation(employment, timeOff.companyRule, timeOff.adjustments[person.id] ?? [], today).due) {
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
    return json(200, { from, to, rest_days: restDaysBetween(from, to), events: target ? events(data, target, from, to) : [] });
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
        const { grants: _, ...figures } = vacation(employment, timeOff.companyRule, timeOff.adjustments[user.id] ?? [], today);
        return { ...row, employment: describe(employment, timeOff.companyRule, today), vacation: figures };
      });
    return json(200, { today, company_rule: timeOff.companyRule, people });
  }
  return json(404, { error: `Not in the mock API: GET ${path}` });
}
