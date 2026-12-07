import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adminCanCancel, adminCanCancelOvertime, calendarIndex, canCancel, canCancelOvertime, compensationText, dateText, dueState, durationText, eventText, holdsTime, isoWeekday, kindLength,
  kindTerms, listText, monthText, monthWeeks, ordinal, overtimeClass, overtimeLabel, overtimeWeeks, rangeText, rateText, requestAmount, requestClass,
  requestKindText, requestLabel, requestState, requestWhen, restDayText, savingText, serviceText, shiftMonth, signedDays, signedDuration, skippedText,
  usesVacation, vacationStatement, workDaysText, workedLabel, employmentText, monthMarks, yearDay,
} from './timeOff.js';

// Requests as the API describes them.
const request = (fields) => ({
  id: 1, user_id: 2, type: 'vacation', kind: null, start_date: '2026-12-21', end_date: '2026-12-31', start_time: null, end_time: null,
  status: 'approved', days: 8, minutes: null, dates: [], ...fields,
});
const dentist = request({
  id: 2, type: 'permission', kind: { id: 2, name: 'Medical appointment', paid: true, uses: 'none', days: null, day_unit: null },
  start_date: '2026-12-09', end_date: '2026-12-09', start_time: '10:00', end_time: '12:00', status: 'pending', days: null, minutes: 120,
  dates: ['2026-12-09'],
});
const range = (text) => text.replaceAll(' – ', '\u2009–\u2009');

test('working days read as a run, every day, or a list', () => {
  assert.equal(workDaysText([1, 2, 3, 4, 5]), 'Monday to Friday');
  assert.equal(workDaysText([6, 1, 2, 3, 4, 5]), 'Monday to Saturday');
  assert.equal(workDaysText([1, 2, 3, 4, 5, 6, 7]), 'Every day');
  assert.equal(workDaysText([1, 3, 5]), 'Monday, Wednesday and Friday');
  assert.equal(workDaysText([6, 7]), 'Saturday and Sunday');
  assert.equal(workDaysText([2]), 'Tuesday');
  assert.equal(workDaysText([1, 2, 3, 4, 5], { short: true }), 'Mon–Fri');
  assert.equal(workDaysText([1, 3, 5], { short: true }), 'Mon, Wed, Fri');
});

test('service reads in years, then months', () => {
  assert.equal(serviceText({ years: 3, months: 1 }), '3 years');
  assert.equal(serviceText({ years: 1, months: 0 }), '1 year');
  assert.equal(serviceText({ years: 0, months: 10 }), '10 months');
  assert.equal(serviceText({ years: 0, months: 1 }), '1 month');
  assert.equal(serviceText({ years: 0, months: 0 }), 'Less than a month');
});

test('ordinals and signed days', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal),
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th']);
  assert.equal(signedDays(16), '+16');
  assert.equal(signedDays(-36), '−36');
});

test('dates and months read in the reader’s language, without shifting a day', () => {
  assert.equal(dateText('2026-10-14', { locale: 'en-US' }), 'October 14, 2026');
  assert.equal(dateText('2026-10-14', { locale: 'en-GB' }), '14 October 2026');
  assert.equal(dateText('2027-04-14', { month: 'short', locale: 'en-US' }), 'Apr 14, 2027');
  assert.equal(dateText('2026-12-25', { month: 'short', year: false, weekday: 'short', locale: 'en-US' }), 'Fri, Dec 25');
  assert.equal(monthText('2026-12', 'en-US'), 'December 2026');
});

test('months move across year ends', () => {
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2027-01', -1), '2026-12');
  assert.equal(shiftMonth('2026-03', -15), '2024-12');
});

test('a month is the whole weeks that hold it, from Monday', () => {
  const december = monthWeeks('2026-12');
  assert.equal(december.length, 5);
  assert.equal(december[0][0], '2026-11-30');
  assert.equal(december.at(-1)[6], '2027-01-03');
  // February 2027 starts on a Monday and fills exactly four weeks.
  const february = monthWeeks('2027-02');
  assert.deepEqual([february.length, february[0][0], february.at(-1)[6]], [4, '2027-02-01', '2027-02-28']);
  // August 2027 needs six rows.
  assert.equal(monthWeeks('2027-08').length, 6);
  assert.equal(isoWeekday('2026-12-03'), 4);
  assert.equal(isoWeekday('2026-12-06'), 7);
});

test('the statement adds up each year’s days and the adjustments, in date order, to the balance', () => {
  const vacation = {
    left: 10,
    grants: [
      { year: 1, date: '2024-10-14', days: 12, use_by: '2025-04-14' },
      { year: 2, date: '2025-10-14', days: 14, use_by: '2026-04-14' },
      { year: 3, date: '2026-10-14', days: 16, use_by: '2027-04-14' },
    ],
  };
  // As the API lists them: newest first.
  const adjustments = [
    { id: 7, days: 4, effective_date: '2026-12-03', reason: 'Balance agreed with payroll', created_by: 'Alex Rivera' },
    { id: 5, days: -36, effective_date: '2026-12-01', reason: 'Days taken before Tracker', created_by: 'Alex Rivera' },
    { id: 3, days: -1, effective_date: '2026-10-14', reason: 'Same day as a year’s days', created_by: null },
  ];
  const rows = vacationStatement(vacation, adjustments);
  assert.deepEqual(rows.map((row) => [row.key, row.days, row.total]), [
    ['year-1', 12, 12], ['year-2', 14, 26], ['year-3', 16, 42], ['adjustment-3', -1, 41], ['adjustment-5', -36, 5], ['adjustment-7', 4, 9],
  ]);
  assert.equal(rows[0].year, 1);
  assert.equal(rows.at(-1).reason, 'Balance agreed with payroll');
  assert.equal(vacationStatement({ grants: [] }, []).length, 0);
});

test('the statement takes off the days requests hold, but not cancelled ones or permissions that use none', () => {
  const vacation = { left: 1, grants: [{ year: 3, date: '2026-10-14', days: 16, use_by: '2027-04-14' }] };
  const moving = request({ id: 4, type: 'permission', kind: { id: 7, name: 'Moving house', uses: 'vacation' }, start_date: '2026-12-11', end_date: '2026-12-11', days: 1, status: 'pending' });
  const rows = vacationStatement(vacation, [{ id: 1, days: -6, effective_date: '2026-12-21', reason: 'Days taken before Tracker' }], [
    request({ id: 1 }), moving, dentist, request({ id: 3, start_date: '2026-12-14', end_date: '2026-12-15', days: 2, status: 'cancelled' }),
  ]);
  assert.deepEqual(rows.map((row) => [row.key, row.days, row.total]), [
    ['year-3', 16, 16], ['request-4', -1, 15], ['adjustment-1', -6, 9], ['request-1', -8, 1],
  ]);
  assert.equal(rows[1].request.kind.name, 'Moving house');
});

test('days due soon or already due deserve a warning', () => {
  assert.deepEqual(dueState('2027-04-14', '2026-12-03'), { days: 132, state: 'later' });
  assert.deepEqual(dueState('2027-01-31', '2026-12-03'), { days: 59, state: 'soon' });
  assert.deepEqual(dueState('2026-12-03', '2026-12-03'), { days: 0, state: 'soon' });
  assert.deepEqual(dueState('2026-04-14', '2026-12-03'), { days: -233, state: 'past' });
});

test('the calendar puts rest days and a person’s dates on their days', () => {
  const index = calendarIndex(
    [{ date: '2026-12-25', name: 'Christmas Day', for: null }],
    [{ date: '2026-12-25', kind: 'due', year: 2, days: 3 }, { date: '2026-12-14', kind: 'anniversary', years: 3, days: 16 }],
  );
  assert.equal(index.get('2026-12-25').rest.name, 'Christmas Day');
  assert.equal(index.get('2026-12-25').events.length, 1);
  assert.deepEqual(index.get('2026-12-14'), {
    rest: null, dayOff: null, events: [{ date: '2026-12-14', kind: 'anniversary', years: 3, days: 16 }], requests: [], overtime: [], worked: null,
  });
  assert.equal(index.has('2026-12-01'), false);
});

test('the calendar puts days off and time off on their days, labelled where each week’s run starts', () => {
  const december = request({ dates: ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-28', '2026-12-29'] });
  const index = calendarIndex([], [], [{ id: 1, date: '2026-12-24', name: 'Christmas Eve', kind: 'company' }], [december, dentist]);
  assert.equal(index.get('2026-12-24').dayOff.name, 'Christmas Eve');
  assert.deepEqual(['2026-12-21', '2026-12-22', '2026-12-28'].map((date) => [index.get(date).requests[0].first, index.get(date).requests[0].start]),
    [[true, true], [false, false], [false, true]]);
  assert.equal(index.get('2026-12-09').requests[0].request, dentist);
  assert.equal(index.has('2026-12-25'), false);
});

test('requests in words', () => {
  assert.equal(rangeText('2026-12-21', '2026-12-31', { locale: 'en-US' }), range('Dec 21 – 31, 2026'));
  assert.equal(rangeText('2026-12-28', '2027-01-04', { locale: 'en-US' }), range('Dec 28, 2026 – Jan 4, 2027'));
  assert.equal(rangeText('2026-12-09', '2026-12-09', { locale: 'en-US' }), 'Dec 9, 2026');
  assert.equal(requestWhen(dentist, { locale: 'en-US' }), 'Dec 9, 2026, 10:00–12:00');
  assert.equal(requestWhen(request({}), { locale: 'en-US', year: false }), range('Dec 21 – 31'));
  assert.deepEqual([requestKindText(request({})), requestKindText(dentist), requestKindText({ ...dentist, kind: null })], ['Vacation', 'Medical appointment', 'Permission']);
  assert.deepEqual([requestAmount(request({})), requestAmount(request({ days: 1 })), requestAmount(dentist), requestAmount({ ...dentist, minutes: 90 })],
    ['8 days', '1 day', '2h', '1h 30m']);
  assert.equal(requestLabel(request({}), { first: true }), 'Vacation · 8 days');
  assert.equal(requestLabel(request({})), 'Vacation');
  assert.equal(requestLabel(dentist), 'Medical appointment · 10:00–12:00 · pending');
  assert.equal(requestLabel(dentist, { long: true }), 'Medical appointment, 10:00–12:00, waiting for approval');
  assert.equal(requestLabel(request({}), { long: true }), 'Vacation, approved');
  assert.deepEqual([listText([]), listText(['a']), listText(['a', 'b']), listText(['a', 'b', 'c'])], ['', 'a', 'a and b', 'a, b and c']);
});

test('what a request is doing, and whether its person can still cancel it', () => {
  assert.deepEqual(['2026-12-03', '2027-01-01'].map((today) => requestState(request({}), today)), ['approved', 'taken']);
  assert.equal(requestState(dentist, '2027-01-01'), 'pending');
  assert.deepEqual(['pending', 'approved', 'declined', 'cancelled'].map((status) => holdsTime({ status })), [true, true, false, false]);
  assert.deepEqual([usesVacation(request({})), usesVacation(dentist), usesVacation({ type: 'permission', kind: { uses: 'vacation' } })], [true, false, true]);
  assert.equal(canCancel(request({}), '2026-12-03'), true);
  assert.equal(canCancel(request({}), '2026-12-21'), false);
  assert.equal(canCancel(dentist, '2026-12-09'), true);
  assert.equal(canCancel({ ...dentist, status: 'declined' }, '2026-12-03'), false);
});

test('kinds of permission and the dates a request leaves out', () => {
  assert.equal(kindTerms({ paid: true, uses: 'none' }), 'Paid. Uses no vacation days.');
  assert.equal(kindTerms({ paid: false, uses: 'vacation' }), 'Unpaid. Uses vacation days.');
  assert.deepEqual([kindLength({ days: 5, day_unit: 'working' }), kindLength({ days: 84, day_unit: 'calendar' }), kindLength({ days: 1, day_unit: 'working' }), kindLength({ days: null })],
    ['5 working days', '84 days', '1 working day', null]);
  assert.equal(skippedText([{ date: '2026-12-25', why: 'official', name: 'Christmas Day' }, { date: '2026-12-26', why: 'rest', name: null },
    { date: '2026-12-27', why: 'rest', name: null }, { date: '2026-12-24', why: 'company', name: 'Christmas Eve' }], { locale: 'en-US' }),
  'Christmas Day (Dec 25), Christmas Eve (Dec 24) and 2 days you don’t work');
  assert.equal(skippedText([]), '');
});

test('a person’s dates and rest days in words', () => {
  assert.equal(eventText({ kind: 'anniversary', years: 3, days: 16 }), '3 years · +16');
  assert.equal(eventText({ kind: 'anniversary', years: 1, days: 14 }, { long: true }), '1 year of service: 14 days of vacation arrive');
  assert.equal(eventText({ kind: 'start', days: 0 }), 'Started');
  assert.equal(eventText({ kind: 'start', days: 12 }, { long: true }), 'First day, with 12 days of vacation');
  assert.equal(eventText({ kind: 'due', year: 3, days: 6 }), 'Use by: 6 days');
  assert.equal(eventText({ kind: 'due', year: 3, days: 1 }, { long: true }), 'Last day to use the 1 day left from the 3rd year');
  assert.equal(restDayText({ name: 'Constitution Day', for: '2027-02-05' }, { locale: 'en-US' }), 'Constitution Day, for February 5');
  assert.equal(restDayText({ name: 'Christmas Day', for: null }), 'Christmas Day');
});

// Overtime as the API describes it: Ana's week of 30 November, 11 hours split into 9 at double pay
// and 2 at triple.
const entry = (fields) => ({
  id: 1, user_id: 2, person: 'Ana Torres', date: '2026-11-30', start_time: '18:00', end_time: '21:00', minutes: 180, task: null,
  compensation: 'paid', status: 'approved', double: 180, triple: 0, banked: null, warnings: [], ...fields,
});
const week = [
  entry({ id: 1 }),
  entry({ id: 2, date: '2026-12-01', compensation: 'saved', banked: 360 }),
  entry({ id: 3, date: '2026-12-02' }),
  entry({ id: 4, date: '2026-12-03', start_time: '17:00', end_time: '19:00', minutes: 120, compensation: 'saved', status: 'pending', double: 0, triple: 120, banked: 360 }),
  entry({ id: 5, date: '2026-12-04', start_time: '18:00', end_time: '19:00', minutes: 60, status: 'cancelled', double: null, triple: null }),
  entry({ id: 6, date: '2026-11-24', start_time: '18:00', end_time: '20:00', minutes: 120 }),
];

test('banked time reads in hours and minutes, with a true minus sign below zero', () => {
  assert.equal(durationText(480), '8h');
  assert.equal(durationText(-240), '−4h');
  assert.equal(durationText(0), '0h');
  assert.equal(signedDuration(360), '+6h');
  assert.equal(signedDuration(-90), '−1h 30m');
});

test('a request for banked time says so, and whole days say the hours they spend', () => {
  const banked = request({ type: 'banked', days: 1, bank_minutes: 480, start_date: '2026-12-08', end_date: '2026-12-08' });
  assert.equal(requestKindText(banked), 'Banked time');
  assert.equal(requestAmount(banked), '1 day, 8h');
  assert.equal(requestAmount({ ...banked, days: null, minutes: 240, bank_minutes: 240 }), '4h');
  assert.equal(requestAmount({ ...banked, bank_minutes: undefined }), '1 day');
  assert.equal(usesVacation(banked), false);
  assert.equal(requestClass({ ...banked, status: 'pending' }), 'month-label-banked month-label-pending');
});

test('the saving rule reads as the Policy says it', () => {
  assert.equal(savingText('pay_rate'), 'On · 2 hours off per double-rate hour, 3 per triple-rate hour');
  assert.equal(savingText('hour_for_hour'), 'On · 1 hour off per hour of overtime');
  assert.equal(savingText('off'), 'Off · all overtime is paid');
});

test('overtime says its rates and what saving it adds', () => {
  assert.equal(rateText(week[0]), '3h at double pay');
  assert.equal(rateText(week[3]), '2h at triple pay');
  assert.equal(rateText({ double: 60, triple: 120 }), '1h at double pay and 2h at triple');
  assert.equal(rateText(week[4]), null);
  assert.equal(compensationText(week[0]), 'Paid');
  assert.equal(compensationText(week[1]), 'Saved as time off, adds 6h');
  assert.equal(compensationText({ ...week[1], banked: null }), 'Saved as time off');
});

test('overtime on the calendar is a pill: short in the grid, whole for screen readers', () => {
  assert.equal(overtimeLabel(week[0]), '+3h · paid');
  assert.equal(overtimeLabel(week[3]), '+2h · saved · pending');
  assert.equal(overtimeLabel(week[0], { long: true }), 'Overtime, 18:00–21:00, 3h paid, 3h at double pay');
  assert.equal(overtimeLabel(week[3], { long: true }), 'Overtime, 17:00–19:00, 2h saved as time off, adds 6h, waiting for approval');
  assert.equal(overtimeClass(week[0]), 'month-label-overtime');
  assert.equal(overtimeClass(week[3]), 'month-label-overtime month-label-overtime-saved month-label-overtime-pending');
  assert.equal(workedLabel({ minutes: 240 }), 'Worked 4h');
  assert.equal(workedLabel({ minutes: 240 }, { long: true }), 'Worked 4h on an official rest day, paid double on top (article 75)');
});

test('a week with 11 overtime hours shows 9 double and 2 triple, newest week first', () => {
  const weeks = overtimeWeeks(week);
  assert.deepEqual(weeks.map(item => [item.monday, item.sunday, item.double, item.triple, item.entries.length]), [
    ['2026-11-30', '2026-12-06', 540, 120, 5],
    ['2026-11-23', '2026-11-29', 180, 0, 1],
  ]);
});

test('only overtime waiting for approval can be cancelled by its owner', () => {
  assert.equal(canCancelOvertime(week[3]), true);
  assert.equal(canCancelOvertime(week[0]), false);
  assert.equal(canCancelOvertime(week[4]), false);
});

test('the calendar holds overtime and work on official rest days by date', () => {
  const worked = { user_id: 2, person: 'Ana Torres', date: '2026-11-16', name: 'Revolution Day', minutes: 240 };
  const index = calendarIndex([{ date: '2026-11-16', name: 'Revolution Day', for: '2026-11-20' }], [], [], [], [week[0], entry({ id: 7, start_time: '21:00', end_time: '21:30', minutes: 30 })], [worked]);
  assert.deepEqual(index.get('2026-11-30').overtime.map(item => item.id), [1, 7]);
  assert.equal(index.get('2026-11-16').worked, worked);
  assert.equal(index.get('2026-11-16').rest.name, 'Revolution Day');
});

test('an administrator cancels time off until it ends, and overtime that waits or is approved', () => {
  const today = '2026-12-24';
  assert.equal(adminCanCancel(request({}), today), true);
  assert.equal(adminCanCancel(request({ end_date: '2026-12-23' }), today), false);
  assert.equal(adminCanCancel(request({ status: 'declined' }), today), false);
  assert.equal(canCancel(request({}), today), false);
  assert.deepEqual(week.map(adminCanCancelOvertime), [true, true, true, true, false, true]);
});

test('someone’s start, service and working days on one line', () => {
  const employment = { start_date: '2023-10-14', service: { years: 3, months: 1 }, work_days: [1, 2, 3, 4, 5] };
  assert.equal(employmentText({ employment, today: '2026-12-03' }), 'Started October 14, 2023 · 3 years of service · Monday to Friday');
  assert.equal(employmentText({ employment: { ...employment, start_date: '2027-01-04' }, today: '2026-12-03' }), 'Starts January 4, 2027 · Monday to Friday');
  assert.equal(employmentText({ employment: null, today: '2026-12-03' }), null);
});

test('a day of the year view is drawn from its time off, rest day or working days, with a dot for what else it holds', () => {
  const vacation = request({ dates: ['2026-12-21', '2026-12-22'] });
  const index = calendarIndex(
    [{ date: '2026-12-25', name: 'Christmas Day', for: null }],
    [{ date: '2026-10-14', kind: 'anniversary', years: 3, days: 16 }, { date: '2027-04-14', kind: 'due', year: 3, days: 5 }],
    [{ id: 1, date: '2026-12-24', name: 'Christmas Eve', kind: 'company' }],
    [vacation, dentist],
    [week[0], week[3]],
  );
  const workDays = [1, 2, 3, 4, 5];
  assert.deepEqual(yearDay('2026-12-21', index.get('2026-12-21'), workDays), { background: 'month-label-vacation', dot: null });
  assert.deepEqual(yearDay('2026-12-09', index.get('2026-12-09'), workDays), { background: 'month-label-permission month-label-pending', dot: null });
  assert.deepEqual(yearDay('2026-12-25', index.get('2026-12-25'), workDays), { background: 'month-rest', dot: null });
  assert.deepEqual(yearDay('2026-12-24', index.get('2026-12-24'), workDays), { background: 'month-dayoff', dot: null });
  assert.deepEqual(yearDay('2026-12-26', index.get('2026-12-26'), workDays), { background: 'month-off', dot: null });
  assert.deepEqual(yearDay('2026-12-28', undefined, workDays), { background: '', dot: null });
  assert.deepEqual(yearDay('2026-12-28', undefined, undefined), { background: '', dot: null });
  assert.deepEqual(yearDay('2026-10-14', index.get('2026-10-14'), workDays), { background: '', dot: 'year-dot-days' });
  assert.deepEqual(yearDay('2027-04-14', index.get('2027-04-14'), workDays), { background: '', dot: 'year-dot-due' });
  assert.deepEqual(yearDay('2026-11-30', index.get('2026-11-30'), workDays), { background: '', dot: 'year-dot-work' });
});

test('a month of the year view reads as a list of its days, time off once where it starts in the month', () => {
  const vacation = request({ start_date: '2026-11-30', end_date: '2026-12-02', days: 3, dates: ['2026-11-30', '2026-12-01', '2026-12-02'] });
  const index = calendarIndex([{ date: '2026-12-25', name: 'Christmas Day', for: null }], [], [], [vacation, dentist], [week[3]]);
  assert.deepEqual(monthMarks('2026-12', index), [
    { date: '2026-12-01', texts: [range('Vacation, Nov 30 – Dec 2, 3 days, approved')] },
    { date: '2026-12-03', texts: ['Overtime, 17:00–19:00, 2h saved as time off, adds 6h, waiting for approval'] },
    { date: '2026-12-09', texts: ['Medical appointment, Dec 9, 10:00–12:00, 2h, waiting for approval'] },
    { date: '2026-12-25', texts: ['Christmas Day, official rest day'] },
  ]);
  assert.deepEqual(monthMarks('2026-11', index), [{ date: '2026-11-30', texts: [range('Vacation, Nov 30 – Dec 2, 3 days, approved')] }]);
  assert.deepEqual(monthMarks('2026-10', index), []);
});
