import { useEffect, useRef, useState } from 'react';
import { getUserViewers, assignViewer, revokeViewer } from '../../api/users.js';
import Icon from '../Icon.jsx';

// Manage which viewers can see a given target user's data.
export default function ViewerAssignments({ users }) {
  const [targetId, setTargetId] = useState('');
  const [viewerId, setViewerId] = useState('');
  const [assignments, setAssignments] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const requestId = useRef(0);

  const viewers = users.filter((u) => u.role === 'viewer' && Number(u.is_active));
  const targets = users.filter((u) => u.role !== 'viewer' && Number(u.is_active));

  const load = async (id) => {
    const currentRequest = ++requestId.current;
    setAssignments([]); setError('');
    if (!id) { setLoading(false); return; }
    setLoading(true);
    try {
      const rows = await getUserViewers(id);
      if (requestId.current === currentRequest) setAssignments(rows);
    } catch (err) { if (requestId.current === currentRequest) setError(err.message); }
    finally { if (requestId.current === currentRequest) setLoading(false); }
  };
  useEffect(() => { load(targetId); return () => { requestId.current++; }; }, [targetId]);

  const add = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await assignViewer({ viewer_id: Number(viewerId), target_user_id: Number(targetId) });
      setViewerId('');
      await load(targetId);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const remove = async (a) => {
    setBusy(true); setError('');
    try { await revokeViewer(a.id); await load(targetId); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="surface-card self-start p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="icon-tile"><Icon name="shield" className="h-[18px] w-[18px]" /></span>
        <div>
          <h3 className="text-sm font-semibold text-slate-800">Viewer access</h3>
          <p className="mt-0.5 text-xs text-slate-500">Choose whose data an existing viewer may read.</p>
        </div>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-slate-500">The Viewer role creates a read-only account; assignments grant access to specific users. You can grant access to one or several accounts, not just your own. Alternatively, edit the viewer directly in the Users list.</p>
      {error && (
        <div className="mb-4 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      <div className="mt-5 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5">
        <label className="block">
          <span className="field-label">Choose the person to share</span>
          <select disabled={busy} value={targetId} onChange={(e) => { requestId.current++; setAssignments([]); setViewerId(''); setTargetId(e.target.value); }} className="input-field bg-white">
            <option value="">Select a user…</option>
            {targets.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.email} ({u.role})</option>)}
          </select>
        </label>
      </div>

      {targetId && (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <form onSubmit={add} className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end">
            <label className="w-full flex-1">
              <span className="field-label">Grant to viewer</span>
              <select required disabled={busy || loading} value={viewerId} onChange={(e) => setViewerId(e.target.value)} className="input-field">
                <option value="">Select a viewer…</option>
                {viewers.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.email}</option>)}
              </select>
            </label>
            <button disabled={busy || loading || !viewerId || !!error} className="btn-primary self-start sm:self-auto">{busy ? 'Saving…' : 'Grant'}</button>
          </form>

          <ul className="space-y-1.5">
            {assignments.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 rounded-xl bg-white/60 px-3 py-2.5 text-sm">
                <span className="min-w-0 break-words font-medium text-slate-700">
                  {a.viewer_name} <span className="break-all font-normal text-slate-500">· {a.viewer_email}</span>
                </span>
                <button disabled={busy || loading} onClick={() => remove(a)} className="btn-danger-ghost shrink-0">Revoke</button>
              </li>
            ))}
            {!assignments.length && <li role={loading ? 'status' : undefined} className="py-3 text-sm font-medium text-slate-500">{loading ? 'Loading viewer access…' : error ? 'Could not load viewer access.' : 'No viewers assigned.'}</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
