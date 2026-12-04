import { useEffect, useId, useRef, useState } from 'react';
import { getSummary } from '../api/stats.js';
import { listTasks, updateTask } from '../api/tasks.js';
import { createProject, listProjects } from '../api/users.js';
import { suggestColour } from '../utils/projectColours.js';
import { HoursChart, WeeklyTrend } from './charts/Charts.jsx';
import MetricsStrip from './dashboard/MetricsStrip.jsx';
import ProjectRanking from './dashboard/ProjectRanking.jsx';
import SectionHead from './dashboard/SectionHead.jsx';
import TodayRoute from './dashboard/TodayRoute.jsx';
import WeekRoutes from './dashboard/WeekRoutes.jsx';
import WeeklyReportDialog from './dashboard/WeeklyReportDialog.jsx';
import TaskForm from './tasks/TaskForm.jsx';
import TimetableDays from './tasks/TimetableDays.jsx';
import { useTaskChanges, useTaskLog } from './tasks/TaskLog.jsx';
import { useTaskDelete } from './tasks/useTaskDelete.js';
import Alert from './ui/Alert.jsx';
import Duration from './ui/Duration.jsx';
import useNow from './ui/useNow.js';
import FilterBar, { useFilters } from './FilterBar.jsx';
import Icon from './Icon.jsx';
import { chartHours } from '../utils/chartData.js';
import { daysLogged, projectShares, weeklyTotals } from '../utils/dashboard.js';
import { RANGE_PRESETS, rangePhrase } from '../utils/dateRange.js';
import { addDays, clockTime, dateOnly, mondayOf, timeOnly } from '../utils/format.js';
import { dayLabel, isoWeek, rangeLabel, taskSpan } from '../utils/timetable.js';

const sumMinutes = tasks => tasks.reduce((sum, task) => sum + Number(task.duration_minutes || 0), 0);
// The weekly trend starts seven whole weeks before the chosen dates, on a Monday.
const trendStart = from => mondayOf(addDays(from, -7 * 7));

// Everything the dashboard shows, in one round of requests. The chosen dates and project drive
// the charts, projects and entries; today, this week and this month are always the whole of them.
async function fetchDashboard({ userId, from, to, projectId, groupBy, today }) {
  const user_id = userId || undefined;
  const range = { user_id, from, to, project_id: projectId || undefined };
  const monday = mondayOf(today);
  const monthStart = `${today.slice(0, 8)}01`;
  // Daily totals back far enough for this month and the seven weeks of the sparkline.
  const recentFrom = [monthStart, addDays(monday, -42)].sort()[0];
  // The week's entries are usually among the chosen dates' already.
  const weekInRange = !projectId && from <= monday && to >= today;
  const [main, byProject, trend, recent, tasks, weekList] = await Promise.all([
    getSummary({ ...range, group_by: groupBy }),
    getSummary({ ...range, group_by: 'project' }),
    getSummary({ ...range, from: trendStart(from), group_by: 'week' }),
    getSummary({ user_id, from: recentFrom, to: today, group_by: 'day' }),
    listTasks(range),
    weekInRange ? null : listTasks({ user_id, from: monday, to: today }),
  ]);
  const inWeek = (task) => { const day = dateOnly(task.start_datetime); return day >= monday && day <= today; };
  return {
    rows: main.rows, projects: byProject.rows, trend: trend.rows, recent: recent.rows,
    tasks, weekTasks: (weekList ?? tasks).filter(inWeek),
  };
}

// "3 entries, last ended 13:45".
function todayNote(tasks, now) {
  if (!tasks.length) return 'Nothing logged yet';
  const count = `${tasks.length} ${tasks.length === 1 ? 'entry' : 'entries'}`;
  const last = tasks.reduce((latest, task) => (task.end_datetime > latest.end_datetime ? task : latest));
  const { end, overnight } = taskSpan(last);
  if (overnight) return `${count}, last ends ${timeOnly(last.end_datetime)} tomorrow`;
  return `${count}, last ${end > now ? 'ends' : 'ended'} ${clockTime(end)}`;
}

// "Client portal leads at 42%".
function leaderNote({ rows }) {
  const [top] = rows;
  if (!top) return 'Nothing logged';
  const name = top.label === '(none)' ? null : top.label;
  if (rows.length === 1) return name ? `All in ${name}` : 'All without a project';
  return `${name ?? 'Time without a project'} leads at ${top.share}%`;
}

// A dashboard: your own (no userId), or a person's, opened from Administration or People.
// canEdit lets the entry panel edit and delete; without it entries open read-only.
export default function DashboardView({ userId = null, canEdit = false, title, subtitle }) {
  const id = useId();
  const own = userId == null;
  const now = useNow();
  const { today } = now;
  const filters = useFilters();
  const { from, to, projectId, groupBy } = filters;
  const taskLog = useTaskLog();

  const [data, setData] = useState(null);
  const [projects, setProjects] = useState([]);
  const [opened, setOpened] = useState(null);
  const [showReport, setShowReport] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const request = useRef(0);

  // Only the latest request's answer is shown, so quick filter changes can't arrive out of order.
  // A background reload, after an edit or an entry logged elsewhere, keeps the page as it is.
  async function load({ background = false } = {}) {
    const current = ++request.current;
    if (!background) setLoading(true);
    setError('');
    try {
      const result = await fetchDashboard({ userId, from, to, projectId, groupBy, today });
      if (current === request.current) setData(result);
    } catch (err) {
      if (current === request.current) setError(err.message || 'Could not load the dashboard');
    } finally {
      if (current === request.current) setLoading(false);
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [userId, from, to, projectId, groupBy, today]);
  useTaskChanges(() => load({ background: true }));
  useEffect(() => { listProjects().then(setProjects).catch(() => {}); }, []);

  const { remove: handleDelete, withoutPending } = useTaskDelete(() => load({ background: true }));
  const handleCreateProject = async (name) => {
    const project = await createProject({ name, color: suggestColour(projects) });
    setProjects(list => [...list, project]);
    return project;
  };

  const preset = RANGE_PRESETS.find(item => item.id === filters.preset);
  const dates = rangeLabel(from, to, { today });
  const week = isoWeek(today);
  const filterBar = <FilterBar filters={filters} projects={projects} groupBy />;

  let content = null;
  if (data) {
    const tasks = withoutPending(data.tasks);
    const weekTasks = withoutPending(data.weekTasks);
    const todayTasks = weekTasks.filter(task => dateOnly(task.start_datetime) === today)
      .sort((a, b) => a.start_datetime.localeCompare(b.start_datetime));
    const monthStart = `${today.slice(0, 8)}01`;
    const monthMinutes = data.recent.filter(row => row.label >= monthStart && row.label <= today)
      .reduce((sum, row) => sum + Math.round(chartHours(row) * 60), 0);
    const shares = projectShares(data.projects);

    content = (
      <>
        {/* On phones the strip opens up around today's route: see MetricsStrip. */}
        <div className="flex flex-col gap-4 sm:gap-7">
          <MetricsStrip
            own={own}
            today={{ minutes: sumMinutes(todayTasks), note: todayNote(todayTasks, now.minutes) }}
            week={{ minutes: sumMinutes(weekTasks), weeks: weeklyTotals(data.recent, today) }}
            month={{ minutes: monthMinutes, days: daysLogged(data.recent, monthStart, today) }}
            range={{ label: preset?.name ?? dates, minutes: shares.total, note: leaderNote(shares) }}
          />
          <TodayRoute tasks={todayTasks} now={now.minutes} onOpen={setOpened} className="max-sm:order-2" />
        </div>

        <div className="grid gap-x-11 gap-y-10 lg:grid-cols-2">
          <WeekRoutes tasks={weekTasks} today={today} />
          {/* On phones the filters come here, above what they change. */}
          <div className="sm:hidden">{filterBar}</div>
          <ProjectRanking
            shares={shares}
            title={preset ? `${preset.name} by project` : 'By project'}
            note={<><Duration minutes={shares.total} /> in all{preset ? '' : `, ${dates}`}</>}
            empty={`Nothing logged ${rangePhrase(filters.preset)}`}
          />
        </div>

        <div className="grid gap-x-11 gap-y-10 lg:grid-cols-2">
          <HoursChart rows={data.rows} from={from} to={to} period={groupBy} />
          <WeeklyTrend rows={data.trend} from={trendStart(from)} to={to} today={today} />
        </div>

        <section aria-labelledby={`${id}-entries`}>
          <SectionHead id={`${id}-entries`} title="Entries" note={`${tasks.length} ${tasks.length === 1 ? 'entry' : 'entries'}, ${dates}`} />
          <TimetableDays
            key={[userId, from, to, projectId].join('|')}
            tasks={tasks}
            today={today}
            now={now.minutes}
            headingLevel={3}
            onOpen={setOpened}
            empty={<p className="border-y border-rule py-10 text-center text-sm text-ink-3">Nothing logged {rangePhrase(filters.preset)}</p>}
          />
        </section>
      </>
    );
  } else if (loading) {
    content = <p className="border-y border-rule py-16 text-center text-sm font-medium text-ink-3">Loading the dashboard…</p>;
  }

  return (
    <div className="space-y-8 sm:space-y-10" aria-busy={loading}>
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          {own ? (
            <>
              {/* The phone bar calls this page Today, so below lg the heading does too. */}
              <h1 className="page-heading"><span className="lg:hidden">Today</span><span className="hidden lg:inline">{dayLabel(today, { today })}</span></h1>
              <p className="mt-1 text-sm text-ink-3">
                <span className="lg:hidden">{dayLabel(today, { today })}</span>
                <span className="hidden lg:inline">Week {week.week}, {week.year}</span>
              </p>
            </>
          ) : (
            <>
              <h1 className="page-heading break-words">{title}</h1>
              {subtitle && <p className="mt-1 break-words text-sm text-ink-3">{subtitle}</p>}
            </>
          )}
        </div>
        <div className="flex items-center gap-1 lg:gap-2">
          <button type="button" className="btn-quiet" onClick={() => setShowReport(true)} aria-haspopup="dialog">
            <Icon name="download" className="h-[18px] w-[18px]" /><span className="max-sm:sr-only">Weekly report</span>
          </button>
          {/* On phones and tablets, Log in the bottom bar does the same. */}
          {own && canEdit && taskLog && (
            <button type="button" onClick={taskLog.openLog} className="btn-primary hidden lg:inline-flex">
              <Icon name="plus" className="h-4 w-4" />Log time
            </button>
          )}
        </div>
      </header>

      {error && <Alert>{error}</Alert>}
      <div className="max-sm:hidden">{filterBar}</div>
      {content}

      {opened && (
        <TaskForm
          task={opened}
          projects={projects}
          readOnly={!canEdit}
          onSubmit={(body) => updateTask(opened.id, body)}
          onClose={() => setOpened(null)}
          onCreateProject={own ? handleCreateProject : undefined}
          onAttachmentsChanged={() => load({ background: true })}
          onDelete={canEdit ? (task) => { setOpened(null); handleDelete(task); } : undefined}
        />
      )}
      {showReport && <WeeklyReportDialog userId={userId} today={today} onClose={() => setShowReport(false)} />}
    </div>
  );
}
