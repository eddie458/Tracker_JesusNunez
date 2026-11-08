import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getSummary } from '../api/stats.js';
import { listTasks, updateTask, deleteTask } from '../api/tasks.js';
import { listProjects } from '../api/users.js';
import { downloadWeeklyReport } from '../api/reports.js';
import StatCard from './charts/StatCard.jsx';
import { HoursBarChart, StackedByProject, ProjectDonut, WeeklyTrend } from './charts/Charts.jsx';
import GroupedTaskList from './tasks/GroupedTaskList.jsx';
import TaskForm from './tasks/TaskForm.jsx';
import Icon from './Icon.jsx';
import { fmtHours, mondayOf, startOfMonth, isoDate, addDays } from '../utils/format.js';
import { useTheme } from '../context/ThemeContext.jsx';
import { buildProjectColors } from '../utils/chartData.js';

function weekInputForDate(iso) {
  const date = new Date(`${iso}T00:00:00Z`);
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const year = date.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil((((date - yearStart) / 86400000) + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

function weekStartFromInput(weekInput) {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekInput);
  if (!match) return mondayOf(isoDate());

  const [, year, week] = match;
  const januaryFourth = new Date(Date.UTC(Number(year), 0, 4));
  const monday = new Date(januaryFourth);
  monday.setUTCDate(januaryFourth.getUTCDate() - ((januaryFourth.getUTCDay() + 6) % 7) + (Number(week) - 1) * 7);
  return monday.toISOString().slice(0, 10);
}

// Shared dashboard. `userId` = whose data to show (null = own). `canEdit` toggles
// inline task edit/delete (false for viewers).
export default function DashboardView({ userId = null, canEdit = false, title, subtitle }) {
  const { theme } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();

  const from = searchParams.get('from') || addDays(isoDate(), -29);
  const to = searchParams.get('to') || isoDate();
  const projectFilter = searchParams.get('project_id') || '';
  const groupBy = searchParams.get('group_by') || 'day';

  const setFilter = (patch) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([k, v]) => {
      if (v === '' || v == null) next.delete(k);
      else next.set(k, v);
    });
    setSearchParams(next);
  };

  const [cards, setCards] = useState(null);
  const [mainRows, setMainRows] = useState([]);
  const [stacked, setStacked] = useState([]);
  const [projectDist, setProjectDist] = useState([]);
  const [weekTrend, setWeekTrend] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reportWeek, setReportWeek] = useState(() => weekInputForDate(isoDate()));

  const baseParams = useMemo(
    () => ({ user_id: userId || undefined, from, to, project_id: projectFilter || undefined }),
    [userId, from, to, projectFilter]
  );

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [main, dist, trend, taskList, daily] = await Promise.all([
        getSummary({ ...baseParams, group_by: groupBy }),
        getSummary({ ...baseParams, group_by: 'project' }),
        getSummary({ ...baseParams, from: addDays(from, -7 * 7), group_by: 'week' }),
        listTasks(baseParams),
        groupBy === 'week' ? getSummary({ ...baseParams, group_by: 'day' }) : Promise.resolve(null),
      ]);
      setCards(main.cards);
      setMainRows(main.rows);
      setStacked(daily?.stacked || main.stacked || []);
      setProjectDist(dist.rows);
      setWeekTrend(trend.rows);
      setTasks(taskList);
    } catch (err) {
      setError(err.message || 'Could not load dashboard');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [baseParams, groupBy]);
  useEffect(() => { listProjects().then(setProjects).catch(() => {}); }, []);
  const projectColors = useMemo(() => buildProjectColors([
    ...projects.map(project => ({ label: project.name, color: project.color })),
    ...projectDist,
    ...stacked.map(row => ({ label: row.project, color: row.color })),
  ], theme), [projects, projectDist, stacked, theme]);

  const handleUpdate = async (body) => {
    await updateTask(editing.id, body);
    await load();
  };
  const handleDelete = async (task) => {
    if (!confirm(`Delete "${task.name}"?`)) return;
    await deleteTask(task.id);
    await load();
  };

  const report = () =>
    downloadWeeklyReport({ user_id: userId || undefined, week_start: weekStartFromInput(reportWeek) })
      .catch((e) => setError(e.message));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-teal-700">Time overview</p>
          <h1 className="page-heading break-words">{title || 'Dashboard'}</h1>
          <p className="page-description break-words">{subtitle || 'A clear view of your time, projects, and progress.'}</p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-end">
          <label className="flex flex-col gap-1">
            <span className="field-label mb-0">Week for report</span>
            <input
              type="week"
              value={reportWeek}
              onChange={(e) => setReportWeek(e.target.value)}
              className="input-field py-2"
            />
          </label>
          <button onClick={report} className="btn-outline">
            <Icon name="download" className="h-4 w-4" />Weekly report
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="surface-card flex flex-col items-stretch gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-end">
        <Filter label="From">
          <input type="date" value={from} onChange={(e) => setFilter({ from: e.target.value })} className="input-field" />
        </Filter>
        <Filter label="To">
          <input type="date" value={to} onChange={(e) => setFilter({ to: e.target.value })} className="input-field" />
        </Filter>
        <Filter label="Project">
          <select value={projectFilter} onChange={(e) => setFilter({ project_id: e.target.value })} className="input-field">
            <option value="">All</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Filter>
        <Filter label="Group by">
          <select value={groupBy} onChange={(e) => setFilter({ group_by: e.target.value })} className="input-field">
            <option value="day">Day</option>
            <option value="week">Week</option>
          </select>
        </Filter>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <Preset onClick={() => setFilter({ from: isoDate(), to: isoDate(), group_by: 'day' })}>Today</Preset>
          <Preset onClick={() => setFilter({ from: mondayOf(isoDate()), to: isoDate(), group_by: 'day' })}>This week</Preset>
          <Preset onClick={() => setFilter({ from: startOfMonth(), to: isoDate(), group_by: 'day' })}>This month</Preset>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Today" icon="clock" value={cards ? fmtHours(cards.today * 60) : '—'} />
        <StatCard label="This week" icon="calendar" tone="blue" value={cards ? fmtHours(cards.week * 60) : '—'} />
        <StatCard label="This month" icon="calendar" tone="violet" value={cards ? fmtHours(cards.month * 60) : '—'} />
        <StatCard
          label="Top project"
          tone="amber"
          compact
          icon="folder"
          value={cards?.top_project ? cards.top_project.name : '—'}
          sub={cards?.top_project ? fmtHours(cards.top_project.hours * 60) : null}
        />
      </div>

      {/* Charts */}
      {loading ? (
        <div className="surface-card py-16 text-center text-sm font-medium text-slate-500">Loading charts…</div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <HoursBarChart data={mainRows} period={groupBy} />
            <StackedByProject stacked={stacked} projectColors={projectColors} />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ProjectDonut data={projectDist} projectColors={projectColors} />
            <WeeklyTrend data={weekTrend} />
          </div>
        </>
      )}

      {/* Task table */}
      <div>
        <h2 className="mb-3 text-base font-semibold text-slate-800">Tasks in range</h2>
        <GroupedTaskList
          key={[userId, from, to, projectFilter].join('|')}
          tasks={tasks}
          headingLevel={3}
          onEdit={canEdit ? setEditing : undefined}
          onDelete={canEdit ? handleDelete : undefined}
        />
      </div>

      {editing && (
        <TaskForm
          task={editing}
          projects={projects}
          onSubmit={handleUpdate}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function Filter({ label, children }) {
  return (
    <label className="flex w-full flex-col gap-1 sm:w-auto sm:min-w-32">
      <span className="field-label mb-0.5">{label}</span>
      {children}
    </label>
  );
}

function Preset({ children, onClick }) {
  return <button onClick={onClick} className="pill-tab">{children}</button>;
}
