import { useId } from 'react';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import useMediaQuery from '../ui/useMediaQuery.js';
import {
  WEEKDAYS, calendarIndex, dateText, eventText, isoWeekday, monthText, monthWeeks, restDayText, shiftMonth,
} from '../../utils/timeOff.js';

const LABEL = { start: 'month-label-start', anniversary: 'month-label-days', due: 'month-label-due' };

// A day's labels: the official rest day first, then the person's own dates.
function DayLabels({ entry }) {
  if (!entry) return null;
  return (
    <>
      {entry.rest && <span className="month-label month-label-rest">{entry.rest.name}<span className="sr-only">, official rest day</span></span>}
      {entry.events.map(event => (
        <span key={event.kind} className={`month-label ${LABEL[event.kind]}`}>
          <span aria-hidden="true">{eventText(event)}</span><span className="sr-only">{eventText(event, { long: true })}</span>
        </span>
      ))}
    </>
  );
}

// The month as a table of days from Monday.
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
              const classes = [
                entry?.rest ? 'month-rest' : off ? 'month-off' : '',
                date.slice(0, 7) === month ? '' : 'month-outside',
                date === today ? 'month-today' : '',
              ].join(' ');
              return (
                <td key={date} className={classes} aria-current={date === today ? 'date' : undefined}>
                  <time dateTime={date} className="month-number">
                    <span aria-hidden="true">{Number(date.slice(8))}</span>
                    <span className="sr-only">{dateText(date, { weekday: 'long' })}{off ? ', not a working day' : ''}</span>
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
        return (
          <li key={date} className="grid grid-cols-[88px_minmax(0,1fr)] gap-3 border-b border-rule py-3" aria-current={date === today ? 'date' : undefined}>
            <time dateTime={date} className="pt-px text-[13.5px] font-semibold text-ink">
              {dateText(date, { month: 'short', year: false, weekday: 'short' })}
              {date === today && <span className="block text-xs font-medium text-signal-ink">Today</span>}
            </time>
            <span className="min-w-0 space-y-1.5">
              {entry.rest && (
                <span className="block">
                  <span className="block text-[14.5px] font-semibold leading-snug text-ink">{restDayText(entry.rest)}</span>
                  <span className="mt-1 flex items-center gap-1.5 text-[12.5px] text-ink-2">
                    <span aria-hidden="true" className="month-swatch month-rest h-3.5 w-3.5" />Official rest day
                  </span>
                </span>
              )}
              {entry.events.map(event => (
                <span key={event.kind} className={`month-label ${LABEL[event.kind]} mt-0 block w-fit`}>{eventText(event, { long: true })}</span>
              ))}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Legend({ hasWorkDays }) {
  const items = [
    ['month-rest', 'Official rest day'],
    ...(hasWorkDays ? [['month-off', 'Not a working day']] : []),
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

// The month: official rest days and the person's own dates, with a way to move between months.
// From tablet widths it's a grid of the whole month; on phones, a list of its days with something
// on them.
export default function MonthCalendar({ month, today, workDays, restDays, events, error, onRetry, onMonth, className = '' }) {
  const id = useId();
  const grid = useMediaQuery('(min-width: 640px)');
  const index = calendarIndex(restDays, events);
  const current = today.slice(0, 7);
  return (
    <section aria-labelledby={`${id}-month`} className={className}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={`${id}-month`} aria-live="polite" className="font-heading text-[21px] font-semibold leading-tight text-ink">{monthText(month)}</h2>
        <div className="flex items-center gap-1">
          <button type="button" className="btn-quiet px-2.5" aria-label="Previous month" onClick={() => onMonth(shiftMonth(month, -1))}>
            <Icon name="chevronLeft" className="h-[18px] w-[18px]" />
          </button>
          <button type="button" className="btn-outline min-h-9 px-3 py-1.5" disabled={month === current} onClick={() => onMonth(current)}>This month</button>
          <button type="button" className="btn-quiet px-2.5" aria-label="Next month" onClick={() => onMonth(shiftMonth(month, 1))}>
            <Icon name="chevronRight" className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>
      {error && (
        <Alert className="mb-3" action={<button type="button" className="btn-outline min-h-9 px-3 py-1.5 text-xs" onClick={onRetry}>Try again</button>}>{error}</Alert>
      )}
      {grid
        ? <MonthTable month={month} today={today} workDays={workDays} index={index} labelledBy={`${id}-month`} />
        : <MonthList month={month} today={today} index={index} />}
      {grid && <Legend hasWorkDays={!!workDays} />}
    </section>
  );
}
