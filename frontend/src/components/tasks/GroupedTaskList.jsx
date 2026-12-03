import { useId, useMemo, useRef, useState } from 'react';
import TaskPagination from './TaskPagination.jsx';
import TaskTable from './TaskTable.jsx';
import { fmtHours } from '../../utils/format.js';
import { groupTasksByDay, paginateTaskDays, taskDayLabel } from '../../utils/taskGroups.js';

// One shared layout keeps dashboard and Tasks-page daily sections consistent.
export default function GroupedTaskList({ tasks, headingLevel = 2, ...tableProps }) {
  const id = useId();
  const listRef = useRef(null);
  const [requestedPage, setRequestedPage] = useState(1);
  const pages = useMemo(() => paginateTaskDays(groupTasksByDay(tasks)), [tasks]);
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  if (!pages.length) return <TaskTable tasks={[]} {...tableProps} />;

  // Deleting the only tasks on the last page falls back to the page before it.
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
    <div ref={listRef} tabIndex={-1} className="scroll-mt-20 space-y-7 outline-none lg:scroll-mt-6">
      {groups.map(({ day, tasks: dayTasks, totalMinutes }) => (
        <section key={day} aria-labelledby={`${id}-task-day-${day}`}>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2 border-b-2 border-ink pb-1.5">
            <Heading id={`${id}-task-day-${day}`} className="font-heading text-lg font-semibold leading-tight text-ink">
              {taskDayLabel(day)}
            </Heading>
            <span className="badge bg-signal-soft font-figures text-[13px] tabular-nums text-signal-ink">
              {dayTasks.length} {dayTasks.length === 1 ? 'task' : 'tasks'} · {fmtHours(totalMinutes)}
            </span>
          </div>
          <TaskTable tasks={dayTasks} {...tableProps} hideDate />
        </section>
      ))}
      {pages.length > 1 && (
        <TaskPagination page={page} pageCount={pages.length} first={first} last={last} total={tasks.length} onChange={changePage} />
      )}
    </div>
  );
}
