import { useState } from 'react';
import { createUser } from '../../api/users.js';
import Alert from '../ui/Alert.jsx';
import Dialog, { DialogBody, DialogFooter } from '../ui/Dialog.jsx';

// A new account, in the side panel. A viewer's access is chosen after, in Viewer access.
export default function AddPersonPanel({ role = 'employee', onCreated, onClose }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', role });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (event) => setForm(current => ({ ...current, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const person = await createUser(form);
      await onCreated(person ?? form);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog size="panel" title="Add person" description="They sign in with this email and password." onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="space-y-4">
          <fieldset disabled={busy} className="grid gap-4">
            <label><span className="field-label">Full name</span><input required maxLength={120} autoComplete="off" value={form.name} onChange={set('name')} className="input-field" /></label>
            <label><span className="field-label">Email address</span><input required type="email" maxLength={190} autoComplete="off" value={form.email} onChange={set('email')} className="input-field" /></label>
            <label><span className="field-label">Password</span><input required type="password" minLength={8} autoComplete="new-password" placeholder="At least 8 characters" value={form.password} onChange={set('password')} className="input-field" /></label>
            <label><span className="field-label">Role</span>
              <select value={form.role} onChange={set('role')} className="input-field">
                <option value="employee">Employee: logs their own time</option>
                <option value="viewer">Viewer: reads the people chosen for them</option>
                <option value="admin">Admin: manages people and projects</option>
              </select>
            </label>
          </fieldset>
          {form.role === 'viewer' && <Alert tone="info">After adding them, choose whose work they can read in Viewer access.</Alert>}
          {error && <Alert>{error}</Alert>}
        </DialogBody>
        <DialogFooter>
          <button type="button" className="btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Adding…' : 'Add person'}</button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
