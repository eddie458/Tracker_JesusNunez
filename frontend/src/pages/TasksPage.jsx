import { useEffect, useState } from 'react';
import { listTasks, updateTask } from '../api/tasks.js';
import { listProjects, createProject } from '../api/users.js';
import FilterBar, { useFilters } from '../components/FilterBar.jsx';
import GroupedTaskList from '../components/tasks/GroupedTaskList.jsx';
import TaskForm from '../components/tasks/TaskForm.jsx';
import TaskImportDialog from '../components/tasks/TaskImportDialog.jsx';
import { useTaskChanges, useTaskLog } from '../components/tasks/TaskLog.jsx';
import { useTaskDelete } from '../components/tasks/useTaskDelete.js';
import Alert from '../components/ui/Alert.jsx';
import { downloadTasks, portableTasks } from '../utils/taskTransfer.js';
import Icon from '../components/Icon.jsx';

export default function TasksPage() {
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [exportFormat, setExportFormat] = useState('json');

  const filters = useFilters();
  const { from, to, projectId } = filters;
  const taskLog = useTaskLog();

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
  // New tasks come from the shared form, also opened by Log in the phone bar.
  useTaskChanges(() => load({ background: true }));

  // Background reloads keep the list mounted, so edits stay on the current page.
  const handleUpdate = async (body) => { const saved = await updateTask(editing.id, body); await load({ background: true }); return saved; };
  const { remove: handleDelete, withoutPending } = useTaskDelete(() => load({ background: true }));
  const visibleTasks = withoutPending(tasks);
  const totalMinutes = visibleTasks.reduce((sum, task) => sum + Number(task.duration_minutes || 0), 0);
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
        {/* On phones and tablets, Log in the bottom bar does the same. */}
        <button type="button" onClick={taskLog.openLog} className="btn-primary hidden lg:inline-flex">
          <Icon name="plus" className="h-4 w-4" />New task
        </button>
      </div>

      {error && <Alert>{error}</Alert>}
      {notice && <Alert tone="ok">{notice}</Alert>}

      <div className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div><h2 className="text-sm font-semibold text-ink">Take your tasks with you</h2><p className="mt-1 text-xs text-ink-3">Export the current filtered list, or import a JSON / CSV file.</p></div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
          <button className="btn-outline col-span-2 sm:col-span-1" onClick={() => setShowImport(true)}><Icon name="upload" className="h-4 w-4" />Import</button>
          <label className="min-w-0"><span className="sr-only">Export format</span><select className="input-field !py-2 sm:!w-auto" value={exportFormat} onChange={e => setExportFormat(e.target.value)}><option value="json">JSON</option><option value="csv">CSV</option></select></label>
          <button disabled={loading || !!error || !visibleTasks.length} className="btn-outline" onClick={() => {
            downloadTasks(portableTasks(visibleTasks), exportFormat, `tasks-${from || 'all'}-to-${to || 'all'}.${exportFormat}`);
            setNotice(`Exported ${visibleTasks.length} task(s) as ${exportFormat.toUpperCase()} using the current filters.`);
          }}><Icon name="download" className="h-4 w-4" />Export</button>
        </div>
      </div>

      <FilterBar filters={filters} projects={projects} totalMinutes={loading || error ? null : totalMinutes} />

      {loading ? (
        <div className="surface-card py-16 text-center text-sm font-medium text-ink-3">Loading…</div>
      ) : (
        <GroupedTaskList
          tasks={visibleTasks}
          onEdit={setEditing}
          onDelete={handleDelete}
          onAttachmentsChanged={() => load({ background: true })}
        />
      )}

      {editing && (
        <TaskForm
          task={editing}
          projects={projects}
          onSubmit={handleUpdate}
          onClose={() => setEditing(null)}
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
