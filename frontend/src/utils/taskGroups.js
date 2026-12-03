import { dateOnly } from './format.js';

export const TASKS_PER_PAGE = 20;

// Days newest first, and each day's entries in the order they happened, like a timetable.
// Overnight entries appear once, on the day they start.
export function groupTasksByDay(tasks) {
  const groups = new Map();
  for (const task of tasks) {
    const day = dateOnly(task.start_datetime);
    if (!groups.has(day)) groups.set(day, { day, tasks: [], totalMinutes: 0 });
    const group = groups.get(day);
    group.tasks.push(task);
    group.totalMinutes += Number(task.duration_minutes || 0);
  }
  for (const group of groups.values()) group.tasks.sort((a, b) => a.start_datetime.localeCompare(b.start_datetime));
  return [...groups.values()].sort((a, b) => b.day.localeCompare(a.day));
}

// Days stay whole so each heading's totals remain accurate. Days fill a page up
// to the limit; a single day larger than the limit gets a page to itself.
export function paginateTaskDays(groups, pageSize = TASKS_PER_PAGE) {
  const pages = [];
  let count = 0;
  for (const group of groups) {
    const page = pages.at(-1);
    if (page && page.last - page.first + 1 + group.tasks.length <= pageSize) {
      page.groups.push(group);
      page.last += group.tasks.length;
    } else {
      pages.push({ groups: [group], first: count + 1, last: count + group.tasks.length });
    }
    count += group.tasks.length;
  }
  return pages;
}

// Page buttons for the ends and the current page's neighbors; null marks a gap.
// A gap always hides at least two pages, since one number fits in its place.
export function pagerItems(current, total) {
  const shown = [...new Set([1, current - 1, current, current + 1, total])]
    .filter(page => page >= 1 && page <= total)
    .sort((a, b) => a - b);
  const items = [];
  for (const page of shown) {
    const previous = items.at(-1) ?? 0;
    if (page - previous === 2) items.push(page - 1);
    else if (page - previous > 2) items.push(null);
    items.push(page);
  }
  return items;
}

