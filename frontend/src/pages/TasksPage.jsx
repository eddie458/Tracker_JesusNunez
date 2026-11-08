import { useEffect, useState } from 'react';
import { listTasks, createTask, updateTask, deleteTask } from '../api/tasks.js';
import { listProjects, createProject } from '../api/users.js';
import GroupedTaskList from '../components/tasks/GroupedTaskList.jsx';
import TaskForm from '../components/tasks/TaskForm.jsx';
import TaskImportDialog from '../components/tasks/TaskImportDialog.jsx';
import { downloadTasks, portableTasks } from '../utils/taskTransfer.js';
import Icon from '../components/Icon.jsx';
import { isoDate, addDays } from '../utils/format.js';

export default function TasksPage() {
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [exportFormat, setExportFormat] = useState('json');

  const [from, setFrom] = useState(addDays(isoDate(), -29));
  const [to, setTo] = useState(isoDate());
  const [projectId, setProjectId] = useState('');

  async function load({ background = false } = {}) {
    if (!background) setLoading(true);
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
      if (!background) setLoading(false);
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [from, to, projectId]);

  const handleCreate = async (body) => { const saved = await createTask(body); await load(); return saved; };
  // Background reloads keep the list mounted, so edits stay on the current page.
  const handleUpdate = async (body) => { const saved = await updateTask(editing.id, body); await load({ background: true }); return saved; };
  const handleDelete = async (task) => {
    if (!confirm(`Delete "${task.name}" and all its evidence attachments? This cannot be undone.`)) return;
    await deleteTask(task.id);
    await load({ background: true });
  };
  const handleCreateProject = async (name) => {
    const project = await createProject({ name });
    setProjects((prev) => [...prev, project]);
    return project;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-heading">Tasks</h1>
          <p className="page-description">Your work, one day at a time. Log and review your time entries.</p>
        </div>
        <button onClick={() => { setEditing(null); setShowForm(true); }} className="btn-primary self-start sm:self-auto">
          <Icon name="plus" className="h-4 w-4" />New task
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}
      {notice && <p role="status" className="rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-sm text-teal-800">{notice}</p>}

      <div className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div><h2 className="text-sm font-semibold text-slate-800">Take your tasks with you</h2><p className="mt-1 text-xs text-slate-500">Export the current filtered list, or import a JSON / CSV file.</p></div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
          <button className="btn-outline col-span-2 sm:col-span-1" onClick={() => setShowImport(true)}><Icon name="upload" className="h-4 w-4" />Import</button>
          <label className="min-w-0"><span className="sr-only">Export format</span><select className="input-field !py-2 sm:!w-auto" value={exportFormat} onChange={e => setExportFormat(e.target.value)}><option value="json">JSON</option><option value="csv">CSV</option></select></label>
          <button disabled={loading || !!error || !tasks.length} className="btn-outline" onClick={() => {
            downloadTasks(portableTasks(tasks), exportFormat, `tasks-${from || 'all'}-to-${to || 'all'}.${exportFormat}`);
            setNotice(`Exported ${tasks.length} task(s) as ${exportFormat.toUpperCase()} using the current filters.`);
          }}><Icon name="download" className="h-4 w-4" />Export</button>
        </div>
      </div>

      <div className="surface-card flex flex-col items-stretch gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-end">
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
        <div className="surface-card py-16 text-center text-sm font-medium text-slate-500">Loading…</div>
      ) : (
        <GroupedTaskList
          tasks={tasks}
          onEdit={t => { setEditing(t); setShowForm(true); }}
          onDelete={handleDelete}
          onAttachmentsChanged={() => load({ background: true })}
        />
      )}

      {showForm && (
        <TaskForm
          task={editing}
          projects={projects}
          onSubmit={editing ? handleUpdate : handleCreate}
          onClose={() => { setShowForm(false); setEditing(null); }}
          onCreateProject={handleCreateProject}
          onAttachmentsChanged={() => load({ background: true })}
        />
      )}
      {showImport && <TaskImportDialog onClose={() => setShowImport(false)} onImported={async result => {
        await load();
        setNotice(`Imported ${result.imported} task(s), skipped ${result.skipped} duplicate(s), and created ${result.projects_created} project(s). Tasks outside the current filters will appear when you adjust the filters.`);
      }} />}
    </div>
  );
}
