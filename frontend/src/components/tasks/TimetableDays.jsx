import { useId, useMemo, useRef, useState } from 'react';
import { groupTasksByDay, paginateTaskDays } from '../../utils/taskGroups.js';
import { dayLabel, routeEntries } from '../../utils/timetable.js';
import Duration from '../ui/Duration.jsx';
import RouteLine from '../ui/RouteLine.jsx';
import TimetableRow from '../ui/TimetableRow.jsx';
import TaskPagination from './TaskPagination.jsx';

// Entries as a timetable: newest day first, each day with its total, its route line and its
// entries in the order they happened. Today's line marks the current time. Long ranges are paged
// without splitting a day. Used by the Tasks page and every dashboard.
export default function TimetableDays({ tasks, today, now, headingLevel = 2, onOpen, empty }) {
  const id = useId();
  const listRef = useRef(null);
  const [requestedPage, setRequestedPage] = useState(1);
  const pages = useMemo(() => paginateTaskDays(groupTasksByDay(tasks)), [tasks]);
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  if (!pages.length) return empty;

  // Deleting the only entries on the last page falls back to the page before it.
  const page = Math.min(requestedPage, pages.length);
  const { groups, first, last } = pages[page - 1];
  const changePage = (next) => {
    if (next === page) return;
    setRequestedPage(next);
    // The new page starts at the top of the list, not where the pager was.
    listRef.current?.focus({ preventScroll: true });
    listRef.current?.scrollIntoView({ block: 'start' });
  };

  return (
    <div ref={listRef} tabIndex={-1} className="scroll-mt-6 space-y-9 outline-none">
      {groups.map(({ day, tasks: entries, totalMinutes }) => (
        <section key={day} aria-labelledby={`${id}-${day}`}>
          <header className="flex items-baseline justify-between gap-3 border-b-2 border-ink pb-1.5 pt-1">
            <Heading id={`${id}-${day}`} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-heading text-[21px] font-semibold leading-tight text-ink sm:text-[22px]">
              {dayLabel(day, { today })}
              {day === today && <span className="rounded-chip bg-signal-soft px-[7px] py-1 font-text text-[11.5px] font-semibold leading-none text-signal-ink">Today</span>}
            </Heading>
            <Duration minutes={totalMinutes} className="shrink-0 font-figures text-[21px] font-semibold leading-none tabular-nums text-ink sm:text-[22px]" />
          </header>
          <div className="border-b border-rule px-0.5 pb-0.5 pt-3">
            <RouteLine entries={routeEntries(entries)} ticks now={day === today ? now : null} />
          </div>
          <ul>
            {entries.map(task => <TimetableRow key={task.id} task={task} onOpen={onOpen} />)}
          </ul>
        </section>
      ))}
      {pages.length > 1 && (
        <TaskPagination page={page} pageCount={pages.length} first={first} last={last} total={tasks.length} onChange={changePage} />
      )}
    </div>
  );
}
