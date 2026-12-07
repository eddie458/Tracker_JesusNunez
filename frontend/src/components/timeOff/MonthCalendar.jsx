import { useId, useRef } from 'react';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import Choice, { SEGMENT, Segments } from '../ui/Choice.jsx';
import useMediaQuery from '../ui/useMediaQuery.js';
import TeamMonth from './TeamMonth.jsx';
import YearCalendar from './YearCalendar.jsx';
import {
  DAY_OFF_KINDS, WEEKDAYS, calendarIndex, dateText, eventText, isoWeekday, monthText, monthWeeks, overtimeClass, overtimeLabel, requestClass,
  requestLabel, restDayText, shiftMonth, workedLabel,
} from '../../utils/timeOff.js';

const LABEL = { start: 'month-label-start', anniversary: 'month-label-days', due: 'month-label-due' };
const VIEWS = [{ id: 'me', label: 'Me' }, { id: 'team', label: 'Team' }];
const SPANS = [{ id: 'month', label: 'Month' }, { id: 'year', label: 'Year' }];

// A day's labels: the official rest day or the company's day off first, then the person's own
// dates, then their time off where each week's run of it starts, then their overtime and any work
// on an official rest day.
function DayLabels({ entry }) {
  if (!entry) return null;
  return (
    <>
      {entry.rest && <span className="month-label month-label-rest">{entry.rest.name}<span className="sr-only">, official rest day</span></span>}
      {entry.dayOff && (
        <span className="month-label month-label-rest">{entry.dayOff.name}<span className="sr-only">, {DAY_OFF_KINDS[entry.dayOff.kind].name.toLowerCase()}</span></span>
      )}
      {entry.events.map(event => (
        <span key={event.kind} className={`month-label ${LABEL[event.kind]}`}>
          <span aria-hidden="true">{eventText(event)}</span><span className="sr-only">{eventText(event, { long: true })}</span>
        </span>
      ))}
      {entry.requests.map(({ request, first, start }) => (start ? (
        <span key={request.id} className={`month-label ${requestClass(request)}`}>
          <span aria-hidden="true">{requestLabel(request, { first })}</span><span className="sr-only">{requestLabel(request, { long: true })}</span>
        </span>
      ) : <span key={request.id} className="sr-only">{requestLabel(request, { long: true })}</span>))}
      {entry.overtime.map(item => (
        <span key={`overtime-${item.id}`} className={`month-label ${overtimeClass(item)}`}>
          <span aria-hidden="true">{overtimeLabel(item)}</span><span className="sr-only">{overtimeLabel(item, { long: true })}</span>
        </span>
      ))}
      {entry.worked && (
        <span className="month-label month-label-worked">
          <span aria-hidden="true">{workedLabel(entry.worked)}</span><span className="sr-only">{workedLabel(entry.worked, { long: true })}</span>
        </span>
      )}
    </>
  );
}

// The month as a table of days from Monday. Days with time off are tinted.
function MonthTable({ month, today, workDays, index, labelledBy }) {
  return (
    <table className="month-table" aria-labelledby={labelledBy}>
      <thead>
        <tr>
          {WEEKDAYS.map(name => (
            <th key={name} scope="col"><span aria-hidden="true">{name.slice(0, 3)}</span><span className="sr-only">{name}</span></th>
          ))}
        </tr>
      </thead>
      <tbody>
        {monthWeeks(month).map(week => (
          <tr key={week[0]}>
            {week.map(date => {
              const entry = index.get(date);
              const off = workDays && !workDays.includes(isoWeekday(date));
              const away = entry?.requests[0]?.request;
              const classes = [
                entry?.rest ? 'month-rest' : entry?.dayOff ? 'month-dayoff' : off ? 'month-off' : '',
                away ? (away.status === 'pending' ? 'month-away-pending' : 'month-away') : '',
                date.slice(0, 7) === month ? '' : 'month-outside',
                date === today ? 'month-today' : '',
              ].join(' ');
              return (
                <td key={date} className={classes} aria-current={date === today ? 'date' : undefined}>
                  <time dateTime={date} className="month-number">
                    <span aria-hidden="true">{Number(date.slice(8))}</span>
                    <span className="sr-only">{dateText(date, { weekday: 'long' })}{off && !entry?.rest && !entry?.dayOff ? ', not a working day' : ''}</span>
                  </time>
                  <DayLabels entry={entry} />
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// On phones, the month is a list of the days with something on them.
function MonthList({ month, today, index }) {
  const days = [...index.keys()].filter(date => date.slice(0, 7) === month).sort();
  if (!days.length) return <p className="border-y border-rule py-6 text-center text-sm text-ink-3">Nothing this month.</p>;
  return (
    <ul className="border-t border-rule">
      {days.map(date => {
        const entry = index.get(date);
        const dayOff = entry.rest ? { text: restDayText(entry.rest), kind: 'Official rest day', swatch: 'month-rest' }
          : entry.dayOff ? { text: entry.dayOff.name, kind: DAY_OFF_KINDS[entry.dayOff.kind].name, swatch: 'month-dayoff' } : null;
        return (
          <li key={date} className="grid grid-cols-[88px_minmax(0,1fr)] gap-3 border-b border-rule py-3" aria-current={date === today ? 'date' : undefined}>
            <time dateTime={date} className="pt-px text-[13.5px] font-semibold text-ink">
              {dateText(date, { month: 'short', year: false, weekday: 'short' })}
              {date === today && <span className="block text-xs font-medium text-signal-ink">Today</span>}
            </time>
            <span className="min-w-0 space-y-1.5">
              {dayOff && (
                <span className="block">
                  <span className="block text-[14.5px] font-semibold leading-snug text-ink">{dayOff.text}</span>
                  <span className="mt-1 flex items-center gap-1.5 text-[12.5px] text-ink-2">
                    <span aria-hidden="true" className={`month-swatch ${dayOff.swatch} h-3.5 w-3.5`} />{dayOff.kind}
                  </span>
                </span>
              )}
              {entry.events.map(event => (
                <span key={event.kind} className={`month-label ${LABEL[event.kind]} mt-0 block w-fit`}>{eventText(event, { long: true })}</span>
              ))}
              {entry.requests.map(({ request }) => (
                <span key={request.id} className={`month-label ${requestClass(request)} mt-0 block w-fit`}>{requestLabel(request, { long: true })}</span>
              ))}
              {entry.overtime.map(item => (
                <span key={`overtime-${item.id}`} className={`month-label ${overtimeClass(item)} mt-0 block`}>{overtimeLabel(item, { long: true })}</span>
              ))}
              {entry.worked && <span className="month-label month-label-worked mt-0 block">{workedLabel(entry.worked, { long: true })}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

// The key names what the month can hold: time off and overtime only once there is some.
function Legend({ hasWorkDays, hasDaysOff, requests, overtime, worked }) {
  const types = new Set(requests.map(request => request.type));
  const items = [
    ['month-rest', 'Official rest day'],
    ...(hasDaysOff ? [['month-dayoff', 'Company day off']] : []),
    ...(hasWorkDays ? [['month-off', 'Not a working day']] : []),
    ...(requests.length ? [
      ['month-label-vacation', 'Vacation'],
      ...(types.has('banked') ? [['month-label-banked', 'Banked time']] : []),
      ['month-label-permission', 'Permission'],
      ['month-label-pending', 'Waiting for approval'],
    ] : []),
    ...(overtime ? [['month-label-overtime', 'Overtime, paid'], ['month-label-overtime month-label-overtime-saved', 'Overtime, saved as time off']] : []),
    ...(worked ? [['month-label-worked', 'Worked on an official rest day']] : []),
    ['month-label-days', 'Vacation days arrive'],
    ['month-label-due', 'Use-by date'],
  ];
  return (
    <ul aria-label="Key" className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[12.5px] text-ink-2">
      {items.map(([style, label]) => (
        <li key={label} className="flex items-center gap-2"><span aria-hidden="true" className={`month-swatch ${style}`} />{label}</li>
      ))}
    </ul>
  );
}

// A pair of segments: Me or Team, Month or Year.
function Switch({ name, legend, options, value, onChange }) {
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <Segments>
        {options.map(option => (
          <Choice key={option.id} name={name} checked={value === option.id} onSelect={() => onChange(option.id)} className={`${SEGMENT} h-8 px-3 max-sm:h-9`}>{option.label}</Choice>
        ))}
      </Segments>
    </fieldset>
  );
}

// The calendar: official rest days, the company's days off, and the person's own dates, time off,
// overtime and work on official rest days, with a way to move between months. From tablet widths
// the month is a grid of its days; on phones, a list of its days with something on them. With
// `onSpan` it can show the whole year instead, as twelve small months, each opening its month.
// The Team view shows who's away in the month instead.
export default function MonthCalendar({
  month, today, workDays, restDays, events, daysOff = [], requests = [], overtime = [], worked = [], error, onRetry, onMonth, view = 'me', onView, team,
  span = 'month', onSpan, className = '',
}) {
  const id = useId();
  const heading = useRef(null);
  const grid = useMediaQuery('(min-width: 640px)');
  const index = calendarIndex(restDays, events, daysOff, requests, overtime, worked);
  const inMonth = (date) => date.slice(0, 7) === month;
  const current = today.slice(0, 7);
  const yearly = span === 'year' && view !== 'team';
  const year = month.slice(0, 4);
  const unit = yearly ? 'year' : 'month';
  // A month's name in the year opens the month, and the heading, which now names it, takes focus.
  const open = (chosen) => {
    onMonth(chosen);
    onSpan('month');
    heading.current?.focus();
  };
  return (
    <section aria-labelledby={`${id}-month`} className={className}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 id={`${id}-month`} ref={heading} tabIndex={-1} aria-live="polite" className="font-heading text-[21px] font-semibold leading-tight text-ink focus:outline-none">
            {yearly ? year : monthText(month)}{view === 'team' && <span className="sr-only">, who’s away</span>}
          </h2>
          {(onView || onSpan) && (
            <div className="flex flex-wrap items-center gap-2">
              {onView && <Switch name={`${id}-view`} legend="Show" options={VIEWS} value={view} onChange={onView} />}
              {onSpan && view !== 'team' && <Switch name={`${id}-span`} legend="Period" options={SPANS} value={span} onChange={onSpan} />}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button type="button" className="btn-quiet px-2.5" aria-label={`Previous ${unit}`} onClick={() => onMonth(shiftMonth(month, yearly ? -12 : -1))}>
            <Icon name="chevronLeft" className="h-[18px] w-[18px]" />
          </button>
          <button type="button" className="btn-outline min-h-9 px-3 py-1.5" disabled={yearly ? year === current.slice(0, 4) : month === current} onClick={() => onMonth(current)}>
            This {unit}
          </button>
          <button type="button" className="btn-quiet px-2.5" aria-label={`Next ${unit}`} onClick={() => onMonth(shiftMonth(month, yearly ? 12 : 1))}>
            <Icon name="chevronRight" className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>
      {view === 'team' ? <TeamMonth month={month} today={today} team={team} onRetry={onRetry} grid={grid} /> : (
        <>
          {error && (
            <Alert className="mb-3" action={<button type="button" className="btn-outline min-h-9 px-3 py-1.5 text-xs" onClick={onRetry}>Try again</button>}>{error}</Alert>
          )}
          {yearly ? (
            <YearCalendar year={year} today={today} workDays={workDays} index={index} requests={requests} overtime={overtime} worked={worked}
              daysOff={daysOff} onOpen={open} />
          ) : grid
            ? <MonthTable month={month} today={today} workDays={workDays} index={index} labelledBy={`${id}-month`} />
            : <MonthList month={month} today={today} index={index} />}
          {!yearly && grid && (
            <Legend hasWorkDays={!!workDays} hasDaysOff={daysOff.length > 0} requests={requests}
              overtime={overtime.some(item => inMonth(item.date))} worked={worked.some(day => inMonth(day.date))} />
          )}
        </>
      )}
    </section>
  );
}
