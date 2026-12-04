import { useId } from 'react';
import { dayProjects } from '../../utils/dashboard.js';
import { routeDescription, routeEntries } from '../../utils/timetable.js';
import Duration from '../ui/Duration.jsx';
import LineBadge from '../ui/LineBadge.jsx';
import RouteLine from '../ui/RouteLine.jsx';
import TimetableRow from '../ui/TimetableRow.jsx';

// Today as a large route line with a Now marker and project codes in its blocks, and a legend of
// its projects. On phones the legend gives way to the day's entries, as rows that open them.
export default function TodayRoute({ tasks, now, onOpen, className = '' }) {
  const id = useId();
  const projects = dayProjects(tasks);
  return (
    <section aria-labelledby={id} className={className}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 max-sm:mb-0">
        <h2 id={id} className="font-heading text-[21px] font-semibold leading-tight text-ink max-sm:sr-only">Today</h2>
        {projects.length > 0 && (
          <ul aria-label="Time by project today" className="flex flex-wrap items-center gap-x-[18px] gap-y-1.5 text-[13.5px] text-ink-2 max-sm:hidden">
            {projects.map(project => (
              <li key={project.name ?? ''} className="inline-flex items-center gap-[7px]">
                <LineBadge name={project.name} color={project.color} />
                {project.name ?? 'No project'}
                <Duration minutes={project.minutes} className="font-figures text-[15px] font-semibold tabular-nums text-ink" />
              </li>
            ))}
          </ul>
        )}
      </div>
      <RouteLine entries={routeEntries(tasks)} size="l" ticks codes now={now} label={`Today: ${routeDescription(tasks)}`} className="max-sm:mx-1" />
      {tasks.length > 0 && (
        // The figures below draw their own rule, so the last row leaves its own off.
        <ul aria-label="Entries today" className="sm:hidden [&>li:last-child>button]:border-b-0">
          {tasks.map(task => <TimetableRow key={task.id} task={task} onOpen={onOpen} />)}
        </ul>
      )}
    </section>
  );
}
