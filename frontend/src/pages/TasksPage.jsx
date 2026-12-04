import { useEffect, useState } from 'react';
import { listTasks, updateTask } from '../api/tasks.js';
import { listProjects, createProject } from '../api/users.js';
import { suggestColour } from '../utils/projectColours.js';
import FilterBar, { useFilters } from '../components/FilterBar.jsx';
import Icon from '../components/Icon.jsx';
import { PageBand, PageBody } from '../components/layout/Page.jsx';
import ExportDialog from '../components/tasks/ExportDialog.jsx';
import QuickAdd from '../components/tasks/QuickAdd.jsx';
import TaskForm from '../components/tasks/TaskForm.jsx';
import TaskImportDialog from '../components/tasks/TaskImportDialog.jsx';
import TimetableDays from '../components/tasks/TimetableDays.jsx';
import { useTaskChanges, useTaskLog } from '../components/tasks/TaskLog.jsx';
import { useTaskDelete } from '../components/tasks/useTaskDelete.js';
import Alert from '../components/ui/Alert.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import useNow from '../components/ui/useNow.js';
import { rangePhrase } from '../utils/dateRange.js';
import { rangeLabel } from '../utils/timetable.js';

// Does an entry match the search? Every word of it has to appear in the title, the notes or the
// project, in any order.
function matches(task, search) {
  const text = [task.name, task.notes, task.project_name || 'No project'].join(' ').toLocaleLowerCase();
  return search.toLocaleLowerCase().split(/\s+/).filter(Boolean).every(word => text.includes(word));
}

export default function TasksPage() {
  const now = useNow();
  const { show } = useToast();
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [opened, setOpened] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [showExport, setShowExport] = useState(false);

  const filters = useFilters();
  const { from, to, projectId, search } = filters;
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
  // New entries come from the shared panel and quick add.
  useTaskChanges(() => load({ background: true }));

  // The panel reloads through onAttachmentsChanged once it is done, after any uploads.
  const handleUpdate = (body) => updateTask(opened.id, body);
  const { remove: handleDelete, withoutPending } = useTaskDelete(() => load({ background: true }));
  const visibleTasks = withoutPending(tasks);
  const shown = search ? visibleTasks.filter(task => matches(task, search)) : visibleTasks;
  const totalMinutes = shown.reduce((sum, task) => sum + Number(task.duration_minutes || 0), 0);
  const handleCreateProject = async (name) => {
    const project = await createProject({ name, color: suggestColour(projects) });
    setProjects((prev) => [...prev, project]);
    return project;
  };

  const empty = search ? (
    <div className="border-y border-rule py-10 text-center">
      <p className="font-heading text-[21px] font-semibold text-ink">No entries match “{search}”</p>
      <p className="mt-1 text-sm text-ink-3">Search looks at titles, notes and projects {rangePhrase(filters.preset)}.</p>
      <button type="button" onClick={() => filters.setSearch('')} className="btn-outline mt-4">Clear search</button>
    </div>
  ) : (
    <div className="border-y border-rule py-10 text-center">
      <p className="font-heading text-[21px] font-semibold text-ink">Nothing logged {rangePhrase(filters.preset)}</p>
      <p className="mt-1 text-sm text-ink-3">Entries you log appear here, in time order.</p>
      <button type="button" onClick={taskLog.openLog} className="btn-primary mt-4"><Icon name="plus" className="h-4 w-4" />Log time</button>
    </div>
  );

  return (
    <>
      <PageBand className="space-y-5 sm:space-y-6">
        <PageHeader title="Tasks" meta={rangeLabel(from, to, { today: now.today })} actions={<>
          <button type="button" className="btn-band" onClick={() => setShowImport(true)}>
            <Icon name="upload" className="h-[18px] w-[18px]" /><span className="max-sm:sr-only">Import</span>
          </button>
          <button type="button" className="btn-band" disabled={loading || !!error || !shown.length} onClick={() => setShowExport(true)}>
            <Icon name="download" className="h-[18px] w-[18px]" /><span className="max-sm:sr-only">Export</span>
          </button>
          {/* On phones and tablets, Log in the bottom bar does the same. */}
          <button type="button" onClick={taskLog.openLog} className="btn-band-primary hidden lg:inline-flex">
            <Icon name="plus" className="h-4 w-4" />Log time
          </button>
        </>} />
        <FilterBar filters={filters} projects={projects} search totalMinutes={loading || error ? null : totalMinutes} />
      </PageBand>

      <PageBody>
        {error && <Alert>{error}</Alert>}
        {notice && <Alert tone="ok">{notice}</Alert>}
        <div className="panel flex flex-col gap-6">
          <QuickAdd projects={projects} />
          {loading ? (
            <p className="py-16 text-center text-sm font-medium text-ink-3">Loading entries…</p>
          ) : (
            <TimetableDays tasks={shown} today={now.today} now={now.minutes} onOpen={setOpened} empty={empty} />
          )}
        </div>
      </PageBody>

      {opened && (
        <TaskForm
          task={opened}
          projects={projects}
          onSubmit={handleUpdate}
          onClose={() => setOpened(null)}
          onCreateProject={handleCreateProject}
          onAttachmentsChanged={() => load({ background: true })}
          onDelete={(task) => { setOpened(null); handleDelete(task); }}
        />
      )}
      {showExport && (
        <ExportDialog tasks={shown} from={from} to={to} rangeText={rangeLabel(from, to, { today: now.today })} onClose={() => setShowExport(false)}
          onExported={(format) => { setShowExport(false); show(`Exported ${shown.length} ${shown.length === 1 ? 'entry' : 'entries'} as ${format.toUpperCase()}.`); }} />
      )}
      {showImport && <TaskImportDialog onClose={() => setShowImport(false)} onImported={async result => {
        await load();
        setNotice(`Imported ${result.imported} task(s), skipped ${result.skipped} duplicate(s), and created ${result.projects_created} project(s). Tasks outside the current filters will appear when you adjust the filters.`);
      }} />}
    </>
  );
}
