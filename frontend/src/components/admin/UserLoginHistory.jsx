import { useEffect, useState } from 'react';
import { getUserLogins } from '../../api/users.js';
import { formatLoginTime, loginTimestamp } from '../../utils/userSettings.js';
import Alert from '../ui/Alert.jsx';
import Dialog from '../ui/Dialog.jsx';

export default function UserLoginHistory({ account, onClose }) {
  const [entries, setEntries] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setBusy(true); setError('');
    getUserLogins(account.id).then(data => {
      if (active) { setEntries(data.logins); setCursor(data.next_cursor); }
    }).catch(err => { if (active) setError(err.message); }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [account.id, retry]);
  const more = async () => {
    setBusy(true); setError('');
    try {
      const data = await getUserLogins(account.id, cursor);
      setEntries(previous => [...previous, ...data.logins]); setCursor(data.next_cursor);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  return <Dialog size="lg" title="Login history" description={`${account.name} · ${account.email}`} onClose={onClose} closeLabel="Close user dialog" footer={<button type="button" className="btn-outline" onClick={onClose}>Close</button>}>
    <p className="mb-4 text-xs leading-relaxed text-ink-3">Successful sign-ins only, starting from the login-history update. Earlier logins were not recorded. Times are shown in your device’s local time zone ({Intl.DateTimeFormat().resolvedOptions().timeZone}). Refreshing a page is not a new sign-in.</p>
    {error && <Alert className="mb-3" action={<button type="button" disabled={busy} onClick={() => entries.length ? more() : setRetry(value => value + 1)} className="btn-outline min-h-9 px-3 py-1.5 text-xs">Retry</button>}>{error}</Alert>}
    <ol aria-label="Successful sign-ins" className="divide-y divide-rule">
      {entries.map(entry => <li key={entry.id} className="flex items-center gap-3 py-3 text-sm"><span className="h-2 w-2 shrink-0 rounded-full bg-signal" /><time dateTime={loginTimestamp(entry.logged_in_at)?.toISOString()} className="text-ink-2">{formatLoginTime(entry.logged_in_at)}</time><span className="ml-auto text-xs text-ink-3">Signed in</span></li>)}
    </ol>
    {busy && <p role="status" className="py-4 text-sm text-ink-3">Loading sign-ins…</p>}
    {!busy && !error && !entries.length && <p className="rounded-control bg-surface p-5 text-center text-sm text-ink-3">No sign-ins recorded yet.</p>}
    {cursor && !busy && <button type="button" onClick={more} className="btn-outline mt-4 w-full">Load older sign-ins</button>}
  </Dialog>;
}
