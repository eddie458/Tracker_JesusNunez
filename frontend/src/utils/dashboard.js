// Figures for the dashboard, from the API's daily totals and entries.
import { chartHours } from './chartData.js';
import { addDays, mondayOf } from './format.js';

const minutesOf = (row) => Math.round(chartHours(row) * 60);

// The last `count` weeks up to the one containing `today`, oldest first, each Monday with its
// minutes, from daily totals ({ label: 'YYYY-MM-DD', minutes }).
export function weeklyTotals(dailyRows, today, count = 7) {
  const thisWeek = mondayOf(today);
  const weeks = Array.from({ length: count }, (_, i) => ({ week: addDays(thisWeek, (i - count + 1) * 7), minutes: 0 }));
  const byMonday = new Map(weeks.map(week => [week.week, week]));
  for (const row of dailyRows) {
    const week = byMonday.get(mondayOf(row.label));
    if (week && row.label <= today) week.minutes += minutesOf(row);
  }
  return weeks;
}

// How many days from `from` to `today` have time logged.
export function daysLogged(dailyRows, from, today) {
  return dailyRows.filter(row => row.label >= from && row.label <= today && minutesOf(row) > 0).length;
}

// Projects ranked by time, each with its share of the total as a whole percentage.
export function projectShares(rows) {
  const ranked = rows.map(row => ({ ...row, minutes: minutesOf(row) })).filter(row => row.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes || String(a.label).localeCompare(String(b.label)));
  const total = ranked.reduce((sum, row) => sum + row.minutes, 0);
  return { total, rows: ranked.map(row => ({ ...row, share: total ? Math.round((row.minutes / total) * 100) : 0 })) };
}

// The projects of a day's entries in the order they first appear, with each one's minutes.
export function dayProjects(tasks) {
  const projects = new Map();
  for (const task of [...tasks].sort((a, b) => a.start_datetime.localeCompare(b.start_datetime))) {
    const key = task.project_name ?? '';
    const project = projects.get(key) ?? { name: task.project_name, color: task.project_color, minutes: 0 };
    project.minutes += Number(task.duration_minutes) || 0;
    projects.set(key, project);
  }
  return [...projects.values()];
}
