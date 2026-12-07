import { useId } from 'react';
import SectionHead from '../dashboard/SectionHead.jsx';
import { dateText, restDayText } from '../../utils/timeOff.js';

// A year's official rest days, the next one marked and those gone by quieter.
export default function RestDaysList({ year, restDays, today, className = '' }) {
  const id = useId();
  const days = restDays.filter(day => day.date.startsWith(`${year}-`));
  const next = days.find(day => day.date >= today);
  return (
    <section aria-labelledby={`${id}-title`} className={className}>
      <SectionHead id={`${id}-title`} title={`Official rest days in ${year}`} />
      <ul>
        {days.map(day => {
          const past = day.date < today;
          return (
            <li key={day.date} className="flex items-baseline gap-3 border-b border-rule py-2 text-sm last:border-b-0">
              <time dateTime={day.date} className={`w-[92px] shrink-0 font-medium ${past ? 'text-ink-3' : 'text-ink'}`}>
                {dateText(day.date, { month: 'short', year: false, weekday: 'short' })}
              </time>
              <span className={`min-w-0 flex-1 break-words ${past ? 'text-ink-3' : 'text-ink-2'}`}>
                {restDayText(day)}
                {past && <span className="sr-only"> (past)</span>}
              </span>
              {day === next && <span className="shrink-0 rounded-chip bg-signal-soft px-1.5 py-0.5 text-xs font-semibold text-signal-ink">Next</span>}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[12.5px] leading-relaxed text-ink-3">
        As article 74 of the Ley Federal del Trabajo sets them. Election days, which electoral law sets each time, and the company’s own days off show on the calendar once an administrator adds them.
      </p>
    </section>
  );
}
