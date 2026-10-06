import { useState } from 'react';
import { createUser } from '../../api/users.js';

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
    <form onSubmit={submit} className="glass-card p-4 sm:p-6">
      <div className="mb-4 flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-sm text-white shadow-md">＋</span>
        <h3 className="text-sm font-bold text-slate-700">Create user</h3>
      </div>
      {error && (
        <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <input required placeholder="Full name" value={form.name} onChange={set('name')} className="input-field" />
        <input required type="email" placeholder="Email" value={form.email} onChange={set('email')} className="input-field" />
        <input required type="password" placeholder="Password (min 8 chars)" value={form.password} onChange={set('password')} className="input-field" />
        <select value={form.role} onChange={set('role')} className="input-field">
          <option value="employee">Employee</option>
          <option value="viewer">Viewer</option>
          <option value="admin">Admin</option>
        </select>
      </div>
      <div className="mt-4">
        <button type="submit" disabled={busy} className="btn-gradient">
          {busy ? 'Creating…' : 'Create user'}
        </button>
      </div>
    </form>
  );
}
