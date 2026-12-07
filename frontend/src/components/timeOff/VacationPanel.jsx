import { useId } from 'react';
import Icon from '../Icon.jsx';
import SectionHead from '../dashboard/SectionHead.jsx';
import {
  REQUEST_STATES, RULES, dateText, dayCount, dueState, ordinal, rangeText, requestKindText, requestState, signedDays, vacationStatement,
} from '../../utils/timeOff.js';

// When the days left from each year are due. Days past their date are kept, with a warning.
function DueDates({ due, today }) {
  if (!due.length) return null;
  return (
    <ul className="mt-4 space-y-1.5 text-sm">
      {due.map(item => {
        const { state, days } = dueState(item.use_by, today);
        const when = dateText(item.use_by);
        const what = `${dayCount(item.days)} from your ${ordinal(item.year)} year`;
        if (state === 'later') return <li key={item.year} className="text-ink-2">Use {what} by {when}</li>;
        return (
          <li key={item.year} className="flex items-start gap-1.5 font-medium text-warn">
            <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{state === 'past' ? `${what} were due by ${when}` : `Use ${what} by ${when}, ${days === 0 ? 'today' : `in ${dayCount(days)}`}`}</span>
          </li>
        );
      })}
    </ul>
  );
}

// What a row of the statement is: a year of service, an adjustment, or a request that holds days.
function RowText({ row, today }) {
  if (row.year) return `${ordinal(row.year)} year of service`;
  if (row.request) {
    const { request } = row;
    return (
      <>
        {requestKindText(request)}, {rangeText(request.start_date, request.end_date, { year: false })}
        <span className="block text-[12.5px] text-ink-3">{REQUEST_STATES[requestState(request, today)].label}</span>
      </>
    );
  }
  return (
    <>
      {row.reason ?? 'Adjustment'}
      {row.by && <span className="block text-[12.5px] text-ink-3">Added by {row.by}</span>}
    </>
  );
}

// Vacation days: what the latest year gave, a statement of each year's days, each adjustment and
// each request that adds up to the balance, and when the days left are due.
export default function VacationPanel({ summary, className = '' }) {
  const id = useId();
  const { employment, vacation, adjustments, requests = [], today } = summary;
  const rule = RULES[employment.rule];
  const rows = vacationStatement(vacation, adjustments, requests);
  const { current, next } = vacation;
  return (
    <section aria-labelledby={`${id}-title`} className={className}>
      <SectionHead id={`${id}-title`} title="Vacation days" note={`${rule.name}, ${rule.note}`} />
      <p className="text-sm text-ink-2">
        {current
          ? <><strong className="font-semibold text-ink">{dayCount(current.days)}</strong> for your {ordinal(current.year)} year of service, since {dateText(current.date)}.</>
          : <>Your first <strong className="font-semibold text-ink">{dayCount(next.days)}</strong> arrive on {dateText(next.date)}, after a year of service.</>}
        {' '}{employment.vacation_rule ? 'You have your own rule for when they start.' : 'The company’s rule sets when they start.'}
      </p>

      {rows.length > 0 && (
        <table className="data-table mt-4 [&_td]:h-auto [&_td]:py-2">
          <caption className="sr-only">How your vacation days add up</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">What</th>
              <th scope="col" className="num">Days</th>
              <th scope="col" className="num">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.key}>
                <td className="whitespace-nowrap text-ink-2">{dateText(row.date, { month: 'short' })}</td>
                <td className="break-words"><RowText row={row} today={today} /></td>
                <td className="num whitespace-nowrap">{signedDays(row.days)}</td>
                <td className="num">{row.total}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={3}>Left</th>
              <td className="num">{vacation.left}</td>
            </tr>
          </tfoot>
        </table>
      )}

      <DueDates due={vacation.due} today={today} />
      {current && (
        <p className="mt-2 text-sm text-ink-2">
          On {dateText(next.date)} you get {next.days} more, for your {ordinal(next.year)} year.
        </p>
      )}
    </section>
  );
}
