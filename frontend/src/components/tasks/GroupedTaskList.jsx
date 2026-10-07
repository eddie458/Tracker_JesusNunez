import { useId, useMemo } from 'react';
import TaskTable from './TaskTable.jsx';
import { fmtHours } from '../../utils/format.js';
import { groupTasksByDay, taskDayLabel } from '../../utils/taskGroups.js';

// One shared layout keeps dashboard and Tasks-page daily sections consistent.
export default function GroupedTaskList({ tasks, headingLevel = 2, ...tableProps }) {
  const id = useId();
  const groups = useMemo(() => groupTasksByDay(tasks), [tasks]);
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  if (!groups.length) return <TaskTable tasks={[]} {...tableProps} />;

  return (
    <div className="space-y-7">
      {groups.map(({ day, tasks: dayTasks, totalMinutes }) => (
        <section key={day} aria-labelledby={`${id}-task-day-${day}`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <Heading id={`${id}-task-day-${day}`} className="font-display text-base font-bold text-slate-700">
              {taskDayLabel(day)}
            </Heading>
            <span className="badge bg-teal-50 text-teal-700">
              {dayTasks.length} {dayTasks.length === 1 ? 'task' : 'tasks'} · {fmtHours(totalMinutes)}
            </span>
          </div>
          <TaskTable tasks={dayTasks} {...tableProps} hideDate />
        </section>
      ))}
    </div>
  );
}
