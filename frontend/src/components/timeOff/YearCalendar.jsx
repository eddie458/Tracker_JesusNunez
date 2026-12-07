import { useId } from 'react';
import { dateText, isoWeekday, monthDays, monthMarks, yearDay } from '../../utils/timeOff.js';

const INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

// One month of the year: its name, which opens the month, and its days from Monday. Screen readers
// skip the grid of days for a list of the days with something on them.
function SmallMonth({ month, today, workDays, index, onOpen }) {
  const id = useId();
  const days = monthDays(month);
  const marks = monthMarks(month, index);
  const name = new Intl.DateTimeFormat(undefined, { month: 'long', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
  const current = today.slice(0, 7) === month;
  return (
    <section aria-labelledby={`${id}-name`} className="min-w-0">
      <h3 className="mb-1.5">
        <button type="button" id={`${id}-name`} onClick={() => onOpen(month)}
          className={`-mx-1.5 rounded-control px-1.5 py-0.5 text-left text-sm font-semibold hover:underline ${current ? 'text-signal-ink' : 'text-ink'}`}>
          {name}<span className="sr-only"> {month.slice(0, 4)}</span>
        </button>
      </h3>
      <div aria-hidden="true" className="year-grid">
        {INITIALS.map((initial, position) => <span key={position} className="year-weekday">{initial}</span>)}
        {Array.from({ length: isoWeekday(days[0]) - 1 }, (_, position) => <span key={`blank-${position}`} />)}
        {days.map(date => {
          const { background, dot } = yearDay(date, index.get(date), workDays);
          return (
            <span key={date} className={`year-day ${background} ${date === today ? 'year-today' : ''}`}>
              {Number(date.slice(8))}
              {dot && <span className={`year-dot ${dot}`} />}
            </span>
          );
        })}
      </div>
      {marks.length ? (
        <ul className="sr-only">
          {marks.map(({ date, texts }) => (
            <li key={date}>{dateText(date, { weekday: 'long', year: false })}{date === today ? ', today' : ''}: {texts.join('; ')}</li>
          ))}
        </ul>
      ) : <p className="sr-only">Nothing this month.</p>}
    </section>
  );
}

// The key for the year: the backgrounds the days can have, and the dots, once there's something
// to show.
function YearLegend({ hasWorkDays, hasDaysOff, requests, work }) {
  const types = new Set(requests.map(request => request.type));
  const items = [
    ['month-swatch month-rest', 'Official rest day'],
    ...(hasDaysOff ? [['month-swatch month-dayoff', 'Company day off']] : []),
    ...(hasWorkDays ? [['month-swatch month-off', 'Not a working day']] : []),
    ...(requests.length ? [
      ['month-swatch month-label-vacation', 'Vacation'],
      ...(types.has('banked') ? [['month-swatch month-label-banked', 'Banked time']] : []),
      ['month-swatch month-label-permission', 'Permission'],
      ['month-swatch month-label-pending', 'Waiting for approval'],
    ] : []),
    ...(work ? [['year-dot year-dot-work h-2 w-2', 'Overtime or work on an official rest day']] : []),
    ['year-dot year-dot-days h-2 w-2', 'Vacation days arrive'],
    ['year-dot year-dot-due h-2 w-2', 'Use-by date'],
  ];
  return (
    <ul aria-label="Key" className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[12.5px] text-ink-2">
      {items.map(([style, label]) => (
        <li key={label} className="flex items-center gap-2"><span aria-hidden="true" className={style} />{label}</li>
      ))}
    </ul>
  );
}

// The year at a glance: twelve small months of the person's time off, official rest days, the
// company's days off, their dates and overtime. A month's name opens it.
export default function YearCalendar({ year, today, workDays, index, requests, overtime, worked, daysOff, onOpen }) {
  const months = Array.from({ length: 12 }, (_, position) => `${year}-${String(position + 1).padStart(2, '0')}`);
  const inYear = (date) => date.slice(0, 4) === year;
  return (
    <>
      <div className="year-months">
        {months.map(month => <SmallMonth key={month} month={month} today={today} workDays={workDays} index={index} onOpen={onOpen} />)}
      </div>
      <YearLegend hasWorkDays={!!workDays} hasDaysOff={daysOff.some(day => inYear(day.date))} requests={requests.filter(request => request.dates.some(inYear))}
        work={overtime.some(item => inYear(item.date)) || worked.some(day => inYear(day.date))} />
    </>
  );
}
