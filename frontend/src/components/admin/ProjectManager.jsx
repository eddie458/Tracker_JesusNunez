import { useEffect, useState } from 'react';
import { listProjects, createProject, updateProject, deleteProject } from '../../api/users.js';

export default function ProjectManager() {
  const [projects, setProjects] = useState([]);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#8b5cf6');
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
    <div className="glass-card p-4 sm:p-6">
      <div className="mb-1 flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-sm text-white shadow-md">🏷</span>
        <h3 className="text-sm font-bold text-slate-700">Projects / categories</h3>
      </div>
      {error && (
        <div className="mb-3 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      <form onSubmit={add} className="mb-4 mt-4 flex flex-wrap items-center gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="New project name" className="input-field min-w-0 flex-1" />
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-12 cursor-pointer rounded-lg border border-slate-200" />
        <button className="btn-gradient">Add</button>
      </form>

      <ul className="space-y-1.5">
        {projects.map((p) => (
          <li key={p.id} className="flex items-start justify-between gap-3 rounded-xl bg-white/60 px-3 py-2.5">
            <span className="min-w-0 break-words flex items-center gap-2.5 text-sm font-medium text-slate-700">
              <input type="color" value={p.color || '#8b5cf6'} onChange={(e) => changeColor(p, e.target.value)}
                className="h-6 w-6 cursor-pointer rounded-full border border-slate-200" title="Change color" />
              {p.name}
              {p.owner_name && <span className="text-xs font-normal text-slate-400">· {p.owner_name}</span>}
            </span>
            <button onClick={() => remove(p)} className="btn-danger-ghost shrink-0">Delete</button>
          </li>
        ))}
        {!projects.length && <li className="py-3 text-sm font-medium text-slate-400">No projects yet.</li>}
      </ul>
    </div>
  );
}
