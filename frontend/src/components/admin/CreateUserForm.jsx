import { useState } from 'react';
import { createUser } from '../../api/users.js';
import Icon from '../Icon.jsx';

export default function CreateUserForm({ onCreated }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'employee' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await createUser(form);
      setForm({ name: '', email: '', password: '', role: 'employee' });
      onCreated?.(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="surface-card p-4 sm:p-6">
      <div className="mb-5 flex items-center gap-3">
        <span className="icon-tile"><Icon name="users" className="h-[18px] w-[18px]" /></span>
        <div><h3 className="text-sm font-semibold text-slate-800">Create user</h3><p className="mt-1 text-xs text-slate-500">Accounts sign in with email and password.</p></div>
      </div>
      {form.role === 'viewer' && <p className="mb-4 rounded-lg bg-teal-50 p-3 text-xs leading-relaxed text-teal-800">Viewer is a read-only role. After creating this account, use Edit → Accounts this viewer can access, or Viewer access below, to select whose data they can see.</p>}
      {error && (
        <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label><span className="field-label">Full name</span><input required placeholder="e.g. Alex Morgan" value={form.name} onChange={set('name')} className="input-field" /></label>
        <label><span className="field-label">Email address</span><input required type="email" placeholder="name@company.com" value={form.email} onChange={set('email')} className="input-field" /></label>
        <label><span className="field-label">Password</span><input required type="password" placeholder="At least 8 characters" value={form.password} onChange={set('password')} className="input-field" /></label>
        <label><span className="field-label">Role</span><select value={form.role} onChange={set('role')} className="input-field">
          <option value="employee">Employee</option>
          <option value="viewer">Viewer</option>
          <option value="admin">Admin</option>
        </select></label>
      </div>
      <div className="mt-4">
        <button type="submit" disabled={busy} className="btn-primary">
          {busy ? 'Creating…' : 'Create user'}
        </button>
      </div>
    </form>
  );
}
