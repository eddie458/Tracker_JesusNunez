import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calendarIndex, canCancel, dateText, dueState, eventText, holdsTime, isoWeekday, kindLength, kindTerms, listText, monthText,
  monthWeeks, ordinal, rangeText, requestAmount, requestKindText, requestLabel, requestState, requestWhen, restDayText,
  serviceText, shiftMonth, signedDays, skippedText, usesVacation, vacationStatement, workDaysText,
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
  assert.deepEqual(index.get('2026-12-14'), { rest: null, dayOff: null, events: [{ date: '2026-12-14', kind: 'anniversary', years: 3, days: 16 }], requests: [] });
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
  assert.equal(eventText({ kind: 'due', year: 3, days: 1 }, { long: true }), 'Last day to use the 1 day left from your 3rd year');
  assert.equal(restDayText({ name: 'Constitution Day', for: '2027-02-05' }, { locale: 'en-US' }), 'Constitution Day, for February 5');
  assert.equal(restDayText({ name: 'Christmas Day', for: null }), 'Christmas Day');
});
