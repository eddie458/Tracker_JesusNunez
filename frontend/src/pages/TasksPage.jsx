import { useEffect, useState } from 'react';
import { listTasks, createTask, updateTask, deleteTask } from '../api/tasks.js';
import { listProjects, createProject } from '../api/users.js';
import TaskTable from '../components/tasks/TaskTable.jsx';
import TaskForm from '../components/tasks/TaskForm.jsx';
import { isoDate, addDays, dateOnly, fmtHours } from '../utils/format.js';

function groupTasksByDay(tasks) {
  const groups = tasks.reduce((byDay, task) => {
    const day = dateOnly(task.start_datetime);
    (byDay[day] ||= []).push(task);
    return byDay;
  }, {});

  return Object.entries(groups).sort(([a], [b]) => b.localeCompare(a));
}

function dayLabel(day) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  }).format(new Date(`${day}T00:00:00`));
}

export default function TasksPage() {
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [from, setFrom] = useState(addDays(isoDate(), -29));
  const [to, setTo] = useState(isoDate());
  const [projectId, setProjectId] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [t, p] = await Promise.all([
        listTasks({ from, to, project_id: projectId || undefined }),
        listProjects(),
      ]);
      setTasks(t);
      setProjects(p);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [from, to, projectId]);

  const handleCreate = async (body) => { await createTask(body); await load(); };
  const handleUpdate = async (body) => { await updateTask(editing.id, body); await load(); };
  const handleDelete = async (task) => {
    if (!confirm(`Delete "${task.name}"?`)) return;
    await deleteTask(task.id);
    await load();
  };
  const handleCreateProject = async (name) => {
    const project = await createProject({ name });
    setProjects((prev) => [...prev, project]);
    return project;
  };
  const taskGroups = groupTasksByDay(tasks);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-800 sm:text-2xl">Tasks</h1>
          <p className="text-sm text-slate-400">Log, edit, and review your time entries.</p>
        </div>
        <button onClick={() => { setEditing(null); setShowForm(true); }} className="btn-gradient self-start sm:self-auto">
          + New task
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      <div className="glass-card flex flex-col items-stretch gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-end">
        <label className="flex w-full flex-col gap-1 sm:w-auto">
          <span className="field-label mb-0.5">From</span>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="input-field" />
        </label>
        <label className="flex w-full flex-col gap-1 sm:w-auto">
          <span className="field-label mb-0.5">To</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="input-field" />
        </label>
        <label className="flex w-full flex-col gap-1 sm:w-auto">
          <span className="field-label mb-0.5">Project</span>
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="input-field">
            <option value="">All</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      </div>

      {loading ? (
        <div className="glass-card py-16 text-center text-sm font-medium text-slate-400">Loading…</div>
      ) : taskGroups.length ? (
        <div className="space-y-7">
          {taskGroups.map(([day, dayTasks]) => {
            const totalMinutes = dayTasks.reduce((total, task) => total + Number(task.duration_minutes || 0), 0);
            return (
              <section key={day} aria-labelledby={`task-day-${day}`}>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <h2 id={`task-day-${day}`} className="font-display text-base font-bold text-slate-700">
                    {dayLabel(day)}
                  </h2>
                  <span className="badge bg-violet-100 text-violet-700">
                    {dayTasks.length} {dayTasks.length === 1 ? 'task' : 'tasks'} · {fmtHours(totalMinutes)}
                  </span>
                </div>
                <TaskTable
                  tasks={dayTasks}
                  hideDate
                  onEdit={(t) => { setEditing(t); setShowForm(true); }}
                  onDelete={handleDelete}
                />
              </section>
            );
          })}
        </div>
      ) : (
        <TaskTable tasks={[]} />
      )}

      {showForm && (
        <TaskForm
          task={editing}
          projects={projects}
          onSubmit={editing ? handleUpdate : handleCreate}
          onClose={() => { setShowForm(false); setEditing(null); }}
          onCreateProject={handleCreateProject}
        />
      )}
    </div>
  );
}
