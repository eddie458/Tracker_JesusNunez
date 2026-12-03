import { useEffect, useState } from 'react';
import { listProjects, createProject, updateProject, deleteProject } from '../../api/users.js';
import Icon from '../Icon.jsx';
import ProjectColorPicker from './ProjectColorPicker.jsx';
import { useConfirm } from '../ui/ConfirmDialog.jsx';
import Alert from '../ui/Alert.jsx';

export default function ProjectManager() {
  const [projects, setProjects] = useState([]);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#0f766e');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [draftColor, setDraftColor] = useState('#0f766e');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const confirm = useConfirm();

  const load = () => listProjects().then(setProjects);
  useEffect(() => { load().catch(e => setError(e.message)); }, []);

  const add = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await createProject({ name, color });
      setName('');
      await load();
      setNotice('Project added.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const changeColor = async (e, p) => {
    e.preventDefault();
    setError(''); setNotice(''); setBusy(true);
    try {
      const updated = await updateProject(p.id, { color: draftColor });
      setProjects(current => current.map(project => project.id === p.id ? { ...project, ...updated } : project));
      setEditing(null);
      setNotice(`Color saved for ${p.name}.`);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const remove = async (p) => {
    if (!(await confirm({
      title: `Delete project “${p.name}”?`,
      message: 'Tasks keep their history but lose this label. This can’t be undone.',
      confirmLabel: 'Delete project',
    }))) return;
    setError(''); setNotice(''); setBusy(true);
    try {
      await deleteProject(p.id);
      setProjects(current => current.filter(project => project.id !== p.id));
      if (editing === p.id) setEditing(null);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="surface-card p-4 sm:p-6">
      <div className="mb-1 flex items-center gap-3">
        <span className="icon-tile"><Icon name="folder" className="h-[18px] w-[18px]" /></span>
        <div><h3 className="text-sm font-semibold text-ink">Projects / categories</h3><p className="mt-1 text-xs text-ink-3">Organize time entries by the work you do.</p></div>
      </div>
      {error && <Alert className="mb-3 mt-3">{error}</Alert>}

      {notice && <Alert tone="ok" className="mt-3">{notice}</Alert>}
      <form onSubmit={add} className="mb-5 mt-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="New project name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} disabled={busy} placeholder="New project name" className="input-field min-w-0 basis-full sm:basis-0 sm:flex-1" />
          <button disabled={busy} className="btn-primary">Add project</button>
        </div>
        <ProjectColorPicker label="New project color" value={color} onChange={setColor} disabled={busy} />
      </form>

      <ul className="space-y-1.5">
        {projects.map((p) => (
          <li key={p.id} className="rounded-control border border-rule bg-canvas p-3">
            <span className="flex min-w-0 items-center gap-2.5 text-sm font-medium text-ink-2">
              <span aria-hidden="true" className="h-6 w-6 shrink-0 rounded-chip border border-ink/10" style={{ backgroundColor: p.color || '#0f766e' }} />
              <span className="min-w-0 break-words">{p.name}{p.owner_name && <span className="mt-0.5 block text-xs font-normal text-ink-3">{p.owner_name}</span>}</span>
            </span>
            <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
              <span className="mr-auto font-mono text-xs text-ink-3">{p.color || '#0f766e'}</span>
              <button type="button" disabled={busy} aria-label={`Change color for ${p.name}`} aria-expanded={editing === p.id}
                onClick={() => { setEditing(editing === p.id ? null : p.id); setDraftColor(p.color || '#0f766e'); setError(''); setNotice(''); }} className="btn-text disabled:opacity-50">Change color</button>
              <button disabled={busy} onClick={() => remove(p)} className="btn-danger-ghost">Delete</button>
            </div>
            {editing === p.id && (
              <form onSubmit={e => changeColor(e, p)} className="mt-3 space-y-3">
                <ProjectColorPicker label={`Color for ${p.name}`} value={draftColor} onChange={setDraftColor} disabled={busy} />
                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" disabled={busy} onClick={() => setEditing(null)} className="btn-outline">Cancel</button>
                  <button disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Save color'}</button>
                </div>
              </form>
            )}
          </li>
        ))}
        {!projects.length && <li className="py-3 text-sm font-medium text-ink-3">No projects yet.</li>}
      </ul>
    </div>
  );
}
