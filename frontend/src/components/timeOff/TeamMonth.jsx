import Alert from '../ui/Alert.jsx';
import { Avatar } from '../ui/Person.jsx';
import {
  DAY_OFF_KINDS, WEEKDAYS, dateText, dayCount, isoWeekday, monthDays, monthText, rangeText, requestClass, requestLabel, restDayText,
} from '../../utils/timeOff.js';

// What a day is for everyone: an official rest day or a day off the company added.
function companyDay(date, rest, daysOff) {
  if (rest.has(date)) return { text: restDayText(rest.get(date)), kind: 'Official rest day', swatch: 'month-rest' };
  if (daysOff.has(date)) {
    const day = daysOff.get(date);
    return { text: day.name, kind: DAY_OFF_KINDS[day.kind].name, swatch: 'month-dayoff' };
  }
  return null;
}

// Each person's time off by date.
function byDate(person) {
  const dates = new Map();
  for (const request of person.requests) {
    for (const date of request.dates) dates.set(date, [...(dates.get(date) ?? []), request]);
  }
  return dates;
}

function Legend() {
  const items = [
    ['month-label-vacation', 'Vacation'], ['month-label-banked', 'Banked time'], ['month-label-permission', 'Permission'], ['month-label-pending', 'Waiting for approval'],
    ['month-rest', 'Official rest day'], ['month-dayoff', 'Company day off'], ['month-off', 'Not a working day'],
  ];
  return (
    <ul aria-label="Key" className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[12.5px] text-ink-2">
      {items.map(([style, label]) => (
        <li key={label} className="flex items-center gap-2"><span aria-hidden="true" className={`month-swatch ${style}`} />{label}</li>
      ))}
      <li className="flex items-center gap-2"><span aria-hidden="true" className="team-swatch-part" />Part of a day</li>
    </ul>
  );
}

// A row for each person and a column for each day of the month.
function TeamTable({ month, today, people, rest, daysOff }) {
  const days = monthDays(month);
  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-1">
      <table className="team-table">
        <caption className="sr-only">Who’s away in {monthText(month)}</caption>
        <thead>
          <tr>
            <th scope="col" className="team-person"><span className="sr-only">Person</span></th>
            {days.map(date => (
              <th key={date} scope="col" className={date === today ? 'team-today' : ''}>
                <span aria-hidden="true" className="team-weekday">{WEEKDAYS[isoWeekday(date) - 1][0]}</span>
                <span aria-hidden="true" className="team-day">{Number(date.slice(8))}</span>
                <span className="sr-only">{dateText(date, { weekday: 'long', year: false })}{date === today ? ', today' : ''}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {people.map(person => {
            const away = byDate(person);
            return (
              <tr key={person.id}>
                <th scope="row" className="team-person">
                  <span className="flex min-w-0 items-center gap-2"><Avatar name={person.name} className="!h-7 !w-7 !text-[11px]" /><span className="truncate">{person.name}</span></span>
                </th>
                {days.map(date => {
                  const requests = away.get(date) ?? [];
                  const day = companyDay(date, rest, daysOff);
                  const notWorking = !person.work_days.includes(isoWeekday(date));
                  const words = [...requests.map(request => requestLabel(request, { long: true })), day ? day.text : notWorking ? 'Not a working day' : null].filter(Boolean);
                  return (
                    <td key={date} className={day?.swatch ?? (notWorking ? 'month-off' : '')} title={words.join('; ') || undefined}>
                      {requests.map(request => (
                        <span key={request.id} aria-hidden="true" className={`team-bar ${requestClass(request)} ${request.start_time ? 'team-bar-part' : ''}`} />
                      ))}
                      {words.length > 0 && <span className="sr-only">{words.join('; ')}</span>}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// On phones, each request and each day off for everyone, in date order: a week of vacation is one
// item, not five.
function TeamList({ month, people, rest, daysOff }) {
  const first = `${month}-01`;
  const items = [
    ...[...rest.keys(), ...daysOff.keys()].map(date => ({ key: `day-${date}`, date, day: companyDay(date, rest, daysOff) })),
    ...people.flatMap(person => person.requests.map(request => ({
      key: `request-${request.id}`, date: request.start_date < first ? first : request.start_date, person, request,
    }))),
  ].sort((a, b) => a.date.localeCompare(b.date) || Number(!a.day) - Number(!b.day));
  if (!items.length) return <p className="border-y border-rule py-6 text-center text-sm text-ink-3">Nobody is away this month.</p>;
  return (
    <ul className="border-t border-rule">
      {items.map(({ key, date, day, person, request }) => (
        <li key={key} className="grid grid-cols-[88px_minmax(0,1fr)] gap-3 border-b border-rule py-3">
          {day ? (
            <>
              <time dateTime={date} className="pt-px text-[13.5px] font-semibold text-ink">{dateText(date, { month: 'short', year: false, weekday: 'short' })}</time>
              <span className="min-w-0">
                <span className="block text-[14.5px] font-semibold leading-snug text-ink">{day.text}</span>
                <span className="mt-1 flex items-center gap-1.5 text-[12.5px] text-ink-2"><span aria-hidden="true" className={`month-swatch ${day.swatch} h-3.5 w-3.5`} />{day.kind}</span>
              </span>
            </>
          ) : (
            <>
              <span className="pt-px text-[13.5px] font-semibold text-ink">
                {request.start_date === request.end_date
                  ? dateText(request.start_date, { month: 'short', year: false, weekday: 'short' })
                  : rangeText(request.start_date, request.end_date, { year: false })}
              </span>
              <span className="flex min-w-0 items-start gap-2 text-sm">
                <span aria-hidden="true" className={`month-swatch ${requestClass(request)} mt-[3px] h-3.5 w-3.5`} />
                <span className="min-w-0"><span className="font-semibold text-ink">{person.name}</span> <span className="text-ink-2">{requestLabel(request, { long: true })}{request.days ? `, ${dayCount(request.days)}` : ''}</span></span>
              </span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

// Who's away in a month. Everyone sees the kind of time off, never the reason; only
// administrators, and each person for their own, see the kind of permission. From tablet widths
// it's a row for each person; on phones, a list of the time off and the days off.
export default function TeamMonth({ month, today, team, grid, onRetry }) {
  if (team?.error) {
    return <Alert action={<button type="button" className="btn-outline min-h-9 px-3 py-1.5 text-xs" onClick={onRetry}>Try again</button>}>{team.error}</Alert>;
  }
  if (!team?.data || team.data.from.slice(0, 7) !== month) return <p role="status" className="py-10 text-center text-sm text-ink-3">Loading who’s away…</p>;
  const { people } = team.data;
  if (!people.length) return <p className="border-y border-rule py-6 text-center text-sm text-ink-3">No one to show yet.</p>;
  const rest = new Map(team.data.rest_days.map(day => [day.date, day]));
  const daysOff = new Map(team.data.days_off.map(day => [day.date, day]));
  const props = { month, today, people, rest, daysOff };
  return grid ? <><TeamTable {...props} /><Legend /></> : <TeamList {...props} />;
}
