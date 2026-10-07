import { dateOnly } from './format.js';

// Match the Tasks page: group by start date, newest day first, retaining the
// API's ordering within each day. Overnight tasks appear only once.
export function groupTasksByDay(tasks) {
  const groups = new Map();
  for (const task of tasks) {
    const day = dateOnly(task.start_datetime);
    if (!groups.has(day)) groups.set(day, { day, tasks: [], totalMinutes: 0 });
    const group = groups.get(day);
    group.tasks.push(task);
    group.totalMinutes += Number(task.duration_minutes || 0);
  }
  return [...groups.values()].sort((a, b) => b.day.localeCompare(a.day));
}

export function taskDayLabel(day, locale) {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  }).format(new Date(`${day}T00:00:00`));
}
