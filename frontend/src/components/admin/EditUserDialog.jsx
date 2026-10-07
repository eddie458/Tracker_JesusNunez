import { useEffect, useState } from 'react';
import { getViewerTargets, updateUser } from '../../api/users.js';
import { userSettingsPayload } from '../../utils/userSettings.js';
import { useAuth } from '../../context/AuthContext.jsx';
import AdminDialog from './AdminDialog.jsx';

export default function EditUserDialog({ account, users, onClose, onSaved }) {
  const { user, setUser } = useAuth();
  const self = Number(user.id) === Number(account.id);
  const [form, setForm] = useState({ name: account.name, email: account.email, role: account.role, is_active: !!Number(account.is_active), password: '' });
  const [confirmPassword, setConfirmPassword] = useState('');
  const [targets, setTargets] = useState([]);
  const [accessReady, setAccessReady] = useState(account.role !== 'viewer');
  const [accessError, setAccessError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (account.role !== 'viewer') return;
    let active = true;
    setAccessReady(false); setAccessError('');
    getViewerTargets(account.id).then(rows => {
      if (active) { setTargets(rows.map(row => Number(row.target_user_id))); setAccessReady(true); }
    }).catch(err => { if (active) setAccessError(err.message); });
    return () => { active = false; };
  }, [account.id, account.role, attempt]);
  const set = key => event => setForm(previous => ({ ...previous, [key]: event.target.value }));
  const candidates = users.filter(candidate => Number(candidate.id) !== Number(account.id) && (candidate.role !== 'viewer' || targets.includes(Number(candidate.id))));
  const toggle = id => setTargets(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id]);
  const submit = async event => {
    event.preventDefault();
    if (!accessReady || busy) return;
    setError('');
    if (form.password && form.password !== confirmPassword) { setError('New passwords do not match.'); return; }
    setBusy(true);
    try {
      const saved = await updateUser(account.id, userSettingsPayload(form, targets));
      if (self) setUser(saved);
      await onSaved(saved);
      onClose();
    } catch (err) { setError(err.message || 'Could not save user settings.'); }
    finally { setBusy(false); }
  };

  return <AdminDialog title="Edit user" description={`${account.name} · ${account.email}`} onClose={onClose} busy={busy} footer={<>
    <button type="button" onClick={onClose} disabled={busy} className="btn-outline">Cancel</button>
    <button type="submit" form="edit-user-form" disabled={busy || !accessReady} className="btn-primary">{busy ? 'Saving…' : 'Save changes'}</button>
  </>}>
    <form id="edit-user-form" onSubmit={submit} className="space-y-5">
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      <fieldset disabled={busy} className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
        <label><span className="field-label">Full name</span><input required maxLength={120} autoComplete="off" value={form.name} onChange={set('name')} className="input-field" /></label>
        <label><span className="field-label">Email address</span><input required type="email" maxLength={190} autoComplete="off" value={form.email} onChange={set('email')} className="input-field" /><span className="mt-1 block text-xs text-slate-500">Used to sign in, not the display name.</span></label>
        <label><span className="field-label">Role</span><select disabled={self} value={form.role} onChange={set('role')} className="input-field disabled:opacity-60"><option value="employee">Employee</option><option value="viewer">Viewer</option><option value="admin">Admin</option></select></label>
        <label><span className="field-label">Account status</span><select disabled={self} value={form.is_active ? 'active' : 'inactive'} onChange={event => setForm(previous => ({ ...previous, is_active: event.target.value === 'active' }))} className="input-field disabled:opacity-60"><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
      </fieldset>
      {self && <p className="text-xs text-slate-500">Your own administrator role and active status are protected to prevent lockout.</p>}
      {form.role !== account.role && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Changing roles removes any incompatible viewer assignments. Review access before saving.</p>}
      <fieldset disabled={busy} className="space-y-3 border-t border-slate-200 pt-4">
        <legend className="text-sm font-semibold text-slate-800">Reset password (optional)</legend>
        <p className="text-xs text-slate-500">Leave blank to keep the current password. A reset signs out other sessions; existing passwords are never displayed.</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label><span className="field-label">New password</span><input type="password" minLength={8} autoComplete="new-password" value={form.password} onChange={set('password')} placeholder="At least 8 characters" className="input-field" /></label>
          <label><span className="field-label">Confirm new password</span><input type="password" required={!!form.password} autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} className="input-field" /></label>
        </div>
      </fieldset>
      {form.role === 'viewer' && <fieldset disabled={busy || !accessReady} className="min-w-0 space-y-3 border-t border-slate-200 pt-4">
        <legend className="text-sm font-semibold text-slate-800">Accounts this viewer can access</legend>
        <p className="text-xs leading-relaxed text-slate-500">Read-only access to the selected users’ tasks, dashboards, reports, and evidence. No selections means no access to other users’ data.</p>
        {accessError ? <div role="alert" className="text-sm text-rose-700">{accessError}</div> : !accessReady ? <p role="status" className="text-sm text-slate-500">Loading current access…</p> : <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-2">
          {candidates.map(candidate => {
            const id = Number(candidate.id), selected = targets.includes(id);
            const unavailable = !Number(candidate.is_active) || candidate.role === 'viewer';
            return <label key={id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg bg-slate-50 p-3"><input type="checkbox" checked={selected} disabled={unavailable && !selected} onChange={() => toggle(id)} className="mt-0.5 h-4 w-4 shrink-0 accent-teal-700" /><span className="min-w-0 text-sm text-slate-700"><span className="font-medium">{candidate.name}</span><span className="block break-all text-xs text-slate-500">{candidate.email} · {candidate.role}{unavailable ? ' · Unavailable (remove access)' : ''}</span></span></label>;
          })}
          {!candidates.length && <p className="p-2 text-sm text-slate-500">No other accounts are available.</p>}
        </div>}
      </fieldset>}
      {accessError && <button type="button" onClick={() => setAttempt(value => value + 1)} className="btn-outline">Retry loading access</button>}
    </form>
  </AdminDialog>;
}
