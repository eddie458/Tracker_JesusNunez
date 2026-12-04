import { useId } from 'react';
import { dateOnly } from '../../utils/format.js';
import { dayLabel, routeDescription, routeEntries, routeWindow, shortDayLabel, weekSoFar } from '../../utils/timetable.js';
import Duration from '../ui/Duration.jsx';
import RouteLine from '../ui/RouteLine.jsx';
import SectionHead from './SectionHead.jsx';

// The week so far, a route line per day on one shared clock and a faint hour grid, so the days line
// up and show when you started and stopped. Each day's total sits beside it with its number of
// entries, and one row of hour labels sits under the last day.
export default function WeekRoutes({ tasks, today, className = '' }) {
  const id = useId();
  const byDay = new Map();
  for (const task of [...tasks].sort((a, b) => a.start_datetime.localeCompare(b.start_datetime))) {
    const day = dateOnly(task.start_datetime);
    byDay.set(day, [...(byDay.get(day) ?? []), task]);
  }
  const days = weekSoFar(today, new Set(byDay.keys()));
  const hours = routeWindow(routeEntries(tasks));

  return (
    <section aria-labelledby={id} className={className}>
      <SectionHead id={id} title="This week" note="When you worked, day by day" />
      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">Time logged each day this week</caption>
        <colgroup><col className="w-[62px]" /><col /><col className="w-[84px]" /></colgroup>
        <tbody>
          {days.map(day => {
            const entries = byDay.get(day) ?? [];
            const minutes = entries.reduce((sum, task) => sum + Number(task.duration_minutes || 0), 0);
            return (
              <tr key={day} className="h-12 border-b border-rule">
                <th scope="row" className={`text-left font-figures text-base leading-none ${day === today ? 'font-semibold text-ink' : 'font-medium text-ink-2'}`}>
                  <span aria-hidden="true">{shortDayLabel(day)}</span>
                  <span className="sr-only">{dayLabel(day, { today })}{day === today ? ', today' : ''}</span>
                </th>
                <td className="px-3.5">
                  <RouteLine entries={routeEntries(entries)} size="s" hours={hours} grid spacing={56} label={routeDescription(entries)} className="mx-0" />
                </td>
                <td className="text-right">
                  <Duration minutes={minutes} className="block font-figures text-[17px] font-semibold leading-none tabular-nums text-ink" />
                  {entries.length > 0 && <span className="mt-1 block text-xs leading-none text-ink-3">{entries.length} {entries.length === 1 ? 'entry' : 'entries'}</span>}
                </td>
              </tr>
            );
          })}
          <tr aria-hidden="true">
            <td />
            <td className="px-3.5 pt-1.5"><RouteLine entries={[]} size="s" hours={hours} ticks spacing={56} className="route-axis mx-0" /></td>
            <td />
          </tr>
        </tbody>
      </table>
    </section>
  );
}
