import { useId } from 'react';
import SectionHead from '../dashboard/SectionHead.jsx';
import Icon from '../Icon.jsx';
import Status from '../ui/Status.jsx';
import { fmtDuration } from '../../utils/format.js';
import {
  REQUEST_STATES, canCancelOvertime, compensationText, dateText, overtimeWeeks, rangeText, rateText,
} from '../../utils/timeOff.js';

// One entry: its date and times, how it's compensated and at what rate, its task, where it goes
// past the law's limits, and where it stands.
function Entry({ entry, onCancel, cancellable }) {
  const state = REQUEST_STATES[entry.status];
  const when = `${dateText(entry.date, { month: 'short', year: false, weekday: 'short' })}, ${entry.start_time}–${entry.end_time}`;
  const rate = rateText(entry);
  return (
    <li className="border-b border-rule py-2.5 last:border-b-0">
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 text-sm font-semibold text-ink">{when} · {fmtDuration(entry.minutes)}</p>
        <Status tone={state.tone} icon={state.icon} className="shrink-0 text-[13px]">{state.label}</Status>
      </div>
      <div className="mt-0.5 flex items-baseline justify-between gap-3">
        <p className="min-w-0 text-[13px] text-ink-2">
          {compensationText(entry)}{rate && ` · ${rate}`}
          {entry.task && <span className="block break-words text-ink-3">For {entry.task.name}</span>}
          {entry.warnings.map(warning => (
            <span key={warning} className="mt-0.5 flex items-start gap-1.5 font-medium text-warn"><Icon name="alert" className="mt-px h-4 w-4 shrink-0" />{warning}</span>
          ))}
        </p>
        {onCancel && cancellable(entry) && (
          <button type="button" className="btn-text -my-1.5 -mr-2.5 shrink-0" aria-label={`Cancel overtime, ${when}`} onClick={() => onCancel(entry)}>
            <Icon name="close" className="h-4 w-4" />Cancel
          </button>
        )}
      </div>
    </li>
  );
}

// Work logged on official rest days, which article 75 pays at double on top of the day's pay.
function RestDayWork({ days, id, own }) {
  return (
    <section aria-labelledby={id} className="mt-5">
      <h3 id={id} className="border-b-2 border-ink pb-1.5 text-sm font-semibold text-ink">Work on official rest days</h3>
      <p className="mt-2 text-[13px] leading-snug text-ink-2">
        Article 75 pays it at double, on top of the day’s pay. Tracker finds it in {own ? 'your' : 'their'} logged tasks, so payroll can include it.
      </p>
      <ul className="mt-1">
        {days.map(day => (
          <li key={day.date} className="flex items-baseline justify-between gap-3 border-b border-rule py-2 text-sm last:border-b-0">
            <span className="min-w-0">
              <span className="font-semibold text-ink">{dateText(day.date, { month: 'short', weekday: 'short' })}</span>
              <span className="text-ink-2"> · {day.name}</span>
            </span>
            <span className="shrink-0 font-figures font-semibold tabular-nums text-ink">{fmtDuration(day.minutes)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Your overtime by week, Monday to Sunday and newest first, with each week's hours at double and
// triple pay, and the days your logged tasks went past your working day. Overtime that waits for
// approval can be cancelled; approved overtime only by an administrator, who passes `cancellable`
// from someone's page. `own` false words it about the person.
export default function OvertimeList({
  overtime, suggestions = [], restDayWork = [], onCancel, onLog, cancellable = canCancelOvertime, own = true, className = '',
}) {
  const id = useId();
  const weeks = overtimeWeeks(overtime);
  return (
    <section aria-labelledby={`${id}-title`} className={className}>
      <SectionHead id={`${id}-title`} title="Overtime" note={weeks.length ? 'Weeks run Monday to Sunday' : undefined} />
      {suggestions.length > 0 && (
        <div className="mb-4 flex items-start gap-2.5 rounded-control bg-signal-soft px-3.5 py-3 text-sm text-ink">
          <Icon name="clock" className="mt-px h-[18px] w-[18px] shrink-0 text-signal-ink" />
          <p className="min-w-0">
            Your logged tasks went past your working day on {suggestions.length === 1 ? 'one day' : `${suggestions.length} days`} in the last two weeks.{' '}
            {onLog && <button type="button" className="font-semibold text-signal-ink underline underline-offset-2" onClick={onLog}>Review {suggestions.length === 1 ? 'it' : 'them'}</button>}
          </p>
        </div>
      )}
      {!weeks.length ? (
        <p className="text-sm text-ink-3">No overtime in the last year.{own && ' Log it with Log overtime, and an administrator approves it.'}</p>
      ) : (
        <div className="space-y-5">
          {weeks.map(week => {
            const range = rangeText(week.monday, week.sunday, { year: false });
            return (
              <section key={week.monday} aria-label={`Week of ${range}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b-2 border-ink pb-1.5">
                  <h3 className="text-sm font-semibold text-ink">{range}</h3>
                  <p className="text-[13px] text-ink-2">
                    <span className="font-figures font-semibold tabular-nums text-ink">{fmtDuration(week.double)}</span> double
                    {week.triple > 0 && <>{' · '}<span className="font-figures font-semibold tabular-nums text-ink">{fmtDuration(week.triple)}</span> triple</>}
                  </p>
                </div>
                <ul>{week.entries.map(entry => <Entry key={entry.id} entry={entry} onCancel={onCancel} cancellable={cancellable} />)}</ul>
              </section>
            );
          })}
        </div>
      )}
      {restDayWork.length > 0 && <RestDayWork days={restDayWork} id={`${id}-rest`} own={own} />}
    </section>
  );
}
