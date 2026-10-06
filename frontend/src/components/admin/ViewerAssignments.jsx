import { useEffect, useState } from 'react';
import { getUserViewers, assignViewer, revokeViewer } from '../../api/users.js';

// Manage which viewers can see a given target user's data.
export default function ViewerAssignments({ users }) {
  const [targetId, setTargetId] = useState('');
  const [viewerId, setViewerId] = useState('');
  const [assignments, setAssignments] = useState([]);
  const [error, setError] = useState('');

  const viewers = users.filter((u) => u.role === 'viewer' && Number(u.is_active));
  const targets = users.filter((u) => u.role !== 'viewer' && Number(u.is_active));

  const load = (id) => {
    if (!id) { setAssignments([]); return; }
    getUserViewers(id).then(setAssignments).catch((e) => setError(e.message));
  };
  useEffect(() => { load(targetId); }, [targetId]);

  const add = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await assignViewer({ viewer_id: Number(viewerId), target_user_id: Number(targetId) });
      setViewerId('');
      load(targetId);
    } catch (err) { setError(err.message); }
  };

  const remove = async (a) => {
    await revokeViewer(a.id);
    load(targetId);
  };

  return (
    <div className="glass-card self-start p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-sm text-white shadow-md">☺</span>
        <div>
          <h3 className="text-sm font-bold text-slate-700">Viewer access</h3>
          <p className="mt-0.5 text-xs text-slate-400">Give viewers read-only access to a user's data.</p>
        </div>
      </div>
      {error && (
        <div className="mb-4 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      <div className="mt-5 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5">
        <label className="block">
          <span className="field-label">Choose the person to share</span>
          <select value={targetId} onChange={(e) => setTargetId(e.target.value)} className="input-field bg-white">
            <option value="">Select a user…</option>
            {targets.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
          </select>
        </label>
      </div>

      {targetId && (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <form onSubmit={add} className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end">
            <label className="w-full flex-1">
              <span className="field-label">Grant to viewer</span>
              <select required value={viewerId} onChange={(e) => setViewerId(e.target.value)} className="input-field">
                <option value="">Select a viewer…</option>
                {viewers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </label>
            <button className="btn-gradient self-start sm:self-auto">Grant</button>
          </form>

          <ul className="space-y-1.5">
            {assignments.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 rounded-xl bg-white/60 px-3 py-2.5 text-sm">
                <span className="min-w-0 break-words font-medium text-slate-700">
                  {a.viewer_name} <span className="break-all font-normal text-slate-400">· {a.viewer_email}</span>
                </span>
                <button onClick={() => remove(a)} className="btn-danger-ghost shrink-0">Revoke</button>
              </li>
            ))}
            {!assignments.length && <li className="py-3 text-sm font-medium text-slate-400">No viewers assigned.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
