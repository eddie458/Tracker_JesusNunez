import { useEffect, useState } from 'react';
import { listProjects, createProject, updateProject, deleteProject } from '../../api/users.js';
import Icon from '../Icon.jsx';

export default function ProjectManager() {
  const [projects, setProjects] = useState([]);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#0f766e');
  const [error, setError] = useState('');

  const load = () => listProjects().then(setProjects).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const add = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await createProject({ name, color });
      setName('');
      await load();
    } catch (err) { setError(err.message); }
  };

  const changeColor = async (p, c) => {
    await updateProject(p.id, { color: c });
    await load();
  };

  const remove = async (p) => {
    if (!confirm(`Delete project "${p.name}"? Tasks keep their history but lose the label.`)) return;
    await deleteProject(p.id);
    await load();
  };

  return (
    <div className="surface-card p-4 sm:p-6">
      <div className="mb-1 flex items-center gap-3">
        <span className="icon-tile"><Icon name="folder" className="h-[18px] w-[18px]" /></span>
        <div><h3 className="text-sm font-semibold text-slate-800">Projects / categories</h3><p className="mt-1 text-xs text-slate-500">Organize time entries by the work you do.</p></div>
      </div>
      {error && (
        <div className="mb-3 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      <form onSubmit={add} className="mb-4 mt-4 flex flex-wrap items-center gap-2">
        <input aria-label="New project name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="New project name" className="input-field min-w-0 basis-full sm:basis-0 sm:flex-1" />
        <input aria-label="New project color" type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-12 cursor-pointer rounded-lg border border-slate-200" />
        <button className="btn-primary">Add</button>
      </form>

      <ul className="space-y-1.5">
        {projects.map((p) => (
          <li key={p.id} className="flex items-start justify-between gap-3 rounded-xl bg-white/60 px-3 py-2.5">
            <span className="flex min-w-0 items-center gap-2.5 text-sm font-medium text-slate-700">
              <input type="color" value={p.color || '#0f766e'} onChange={(e) => changeColor(p, e.target.value)}
                className="h-6 w-6 shrink-0 cursor-pointer rounded-md border border-slate-200" title={`Change color for ${p.name}`} />
              <span className="min-w-0 break-words">{p.name}{p.owner_name && <span className="mt-0.5 block text-xs font-normal text-slate-500">{p.owner_name}</span>}</span>
            </span>
            <button onClick={() => remove(p)} className="btn-danger-ghost shrink-0">Delete</button>
          </li>
        ))}
        {!projects.length && <li className="py-3 text-sm font-medium text-slate-500">No projects yet.</li>}
      </ul>
    </div>
  );
}
