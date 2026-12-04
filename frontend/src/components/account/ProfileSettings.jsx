import { useState } from 'react';
import { changePassword, updateUser } from '../../api/users.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { roleName } from '../../utils/people.js';
import Alert from '../ui/Alert.jsx';
import { useToast } from '../ui/Toast.jsx';
import SettingRow from './SettingRow.jsx';

const ROLE_NOTES = {
  admin: 'You log your own time and manage people and projects.',
  employee: 'You log your own time.',
  viewer: 'You read the work of the people chosen for you.',
};

// The name people see and the email used to sign in. Saving updates the rest of the app at once.
// The fields stay enabled while saving, so focus stays where it was.
function DetailsForm({ user, onSaved, onUnchanged }) {
  const [form, setForm] = useState({ name: user.name, email: user.email });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (event) => setForm(current => ({ ...current, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const details = { name: form.name.trim(), email: form.email.trim() };
    if (details.name === user.name && details.email === user.email) { onUnchanged(); return; }
    setBusy(true);
    setError('');
    try {
      const saved = (await updateUser(user.id, details)) ?? details;
      setForm({ name: saved.name, email: saved.email });
      onSaved(saved);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="max-w-xl space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label><span className="field-label">Full name</span>
          <input required maxLength={120} autoComplete="name" value={form.name} onChange={set('name')} className="input-field" />
        </label>
        <div>
          <label><span className="field-label">Email address</span>
            <input required type="email" maxLength={190} autoComplete="email" value={form.email} onChange={set('email')} className="input-field" aria-describedby="profile-email-hint" />
          </label>
          <p id="profile-email-hint" className="mt-1 text-xs text-ink-3">You sign in with this.</p>
        </div>
      </div>
      {error && <Alert>{error}</Alert>}
      <button type="submit" className="btn-primary" aria-disabled={busy || undefined}>{busy ? 'Saving…' : 'Save details'}</button>
    </form>
  );
}

// A new password, checked against the current one. Other sessions are signed out; this one stays.
// As above, nothing is disabled while it saves.
function PasswordForm({ user, onChanged }) {
  const empty = { current: '', next: '', again: '' };
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (event) => setForm(current => ({ ...current, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (form.next !== form.again) { setError('The new passwords don’t match.'); return; }
    setBusy(true);
    try {
      await changePassword(user.id, { current_password: form.current, password: form.next });
      setForm(empty);
      onChanged();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="max-w-xl space-y-4">
      {/* Lets password managers tie the new password to this account. */}
      <input type="text" name="username" autoComplete="username" value={user.email} readOnly hidden />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]"><span className="field-label">Current password</span>
          <input required type="password" autoComplete="current-password" value={form.current} onChange={set('current')} className="input-field" />
        </label>
        <label><span className="field-label">New password</span>
          <input required type="password" minLength={8} autoComplete="new-password" placeholder="At least 8 characters" value={form.next} onChange={set('next')} className="input-field" />
        </label>
        <label><span className="field-label">New password again</span>
          <input required type="password" minLength={8} autoComplete="new-password" value={form.again} onChange={set('again')} className="input-field" />
        </label>
      </div>
      {error && <Alert>{error}</Alert>}
      <button type="submit" className="btn-outline" aria-disabled={busy || undefined}>{busy ? 'Changing…' : 'Change password'}</button>
    </form>
  );
}

// Who you are here: your name and email, your password, and your role, which only an
// administrator can change.
export default function ProfileSettings() {
  const { user, setUser } = useAuth();
  const { show } = useToast();
  return (
    <div className="divide-y divide-rule border-b border-rule">
      <SettingRow title="Details" description="Your name as others see it, and the email you sign in with">
        <DetailsForm user={user} onUnchanged={() => show('Nothing to save: your details are unchanged.')} onSaved={saved => {
          setUser(current => ({ ...current, name: saved.name, email: saved.email }));
          show('Saved your details.');
        }} />
      </SettingRow>
      <SettingRow title="Password" description="Changing it signs you out everywhere else">
        <PasswordForm user={user} onChanged={() => show('Password changed.')} />
      </SettingRow>
      <SettingRow title="Role" description={`${user.role === 'admin' ? 'Another administrator' : 'An administrator'} can change it`}>
        <p className="text-[15px] font-semibold text-ink">{roleName(user.role)}</p>
        <p className="mt-0.5 text-sm text-ink-3">{ROLE_NOTES[user.role]}</p>
      </SettingRow>
    </div>
  );
}
