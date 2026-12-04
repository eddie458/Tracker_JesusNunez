import { useEffect, useId, useState } from 'react';
import { getViewerTargets, updateUser } from '../../api/users.js';
import Alert from '../ui/Alert.jsx';
import Dialog, { DialogBody, DialogFooter } from '../ui/Dialog.jsx';
import { PersonName } from '../ui/Person.jsx';
import { ActiveStatus } from '../ui/Status.jsx';
import { isActive } from './PeopleTab.jsx';

// Each viewer and whose work they can read. Change access opens the side panel.
export default function AccessTab({ users, revision, onChange }) {
  const viewers = users.filter(person => person.role === 'viewer');
  const [targets, setTargets] = useState({});
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const ids = viewers.map(viewer => viewer.id).join(',');

  useEffect(() => {
    let live = true;
    setError('');
    Promise.all(ids.split(',').filter(Boolean).map(id => getViewerTargets(id).then(rows => [id, rows])))
      .then(entries => { if (live) setTargets(Object.fromEntries(entries)); })
      .catch(err => { if (live) setError(err.message); });
    return () => { live = false; };
  }, [ids, revision, attempt]);

  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-sm text-ink-3">Viewers sign in to read the dashboards and entries of the people chosen for them. They can’t change anything.</p>
      {error && <Alert action={<button type="button" className="btn-outline min-h-9 px-3 py-1.5 text-xs" onClick={() => setAttempt(value => value + 1)}>Try again</button>}>{error}</Alert>}
      {viewers.length ? (
        <table className="data-table">
          <caption className="sr-only">Viewer access</caption>
          <thead>
            <tr>
              <th scope="col">Viewer</th>
              <th scope="col">Can view</th>
              <th scope="col" className="max-sm:hidden">Status</th>
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {viewers.map(viewer => {
              const rows = targets[viewer.id];
              return (
                <tr key={viewer.id}>
                  <td><PersonName name={viewer.name} email={viewer.email} /></td>
                  <td className="text-ink">
                    {rows ? (rows.map(row => row.target_name).join(', ') || <span className="text-ink-3">No one yet</span>) : <span className="text-ink-3">Loading…</span>}
                  </td>
                  <td className="max-sm:hidden"><ActiveStatus active={isActive(viewer)} /></td>
                  <td className="w-px whitespace-nowrap text-right">
                    <button type="button" className="btn-text" disabled={!rows} aria-label={`Change access for ${viewer.name}`} onClick={() => onChange(viewer, rows.map(row => Number(row.target_user_id)))}>Change access</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="border-t-2 border-ink py-8 text-center text-sm font-medium text-ink-2">No viewers yet. Add a person with the Viewer role to share read-only dashboards.</p>
      )}
    </div>
  );
}

// Whose work a viewer can read, as checkboxes. Saving replaces the viewer's list in one go.
export function AccessPanel({ viewer, users, current, onSaved, onClose }) {
  const id = useId();
  const [chosen, setChosen] = useState(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const people = users.filter(person => person.role !== 'viewer' && (isActive(person) || current.includes(Number(person.id))));
  const toggle = (personId) => setChosen(list => list.includes(personId) ? list.filter(value => value !== personId) : [...list, personId]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await updateUser(viewer.id, { viewer_target_ids: chosen });
      await onSaved(viewer);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog size="panel" title="Viewer access" description={`What ${viewer.name} can view`} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="space-y-4">
          <fieldset disabled={busy} className="min-w-0">
            <legend id={`${id}-legend`} className="field-label">People</legend>
            <p className="mb-2 text-xs leading-relaxed text-ink-3">Read-only access to their tasks, dashboards, reports and attachments. Choose no one to remove all access.</p>
            <div className="border-t border-rule">
              {people.map(person => {
                const personId = Number(person.id);
                return (
                  <label key={person.id} className="flex min-h-[52px] cursor-pointer items-center gap-3 border-b border-rule px-1 py-2">
                    <input type="checkbox" className="h-4 w-4 shrink-0 accent-signal" checked={chosen.includes(personId)} onChange={() => toggle(personId)} />
                    <PersonName name={person.name} email={isActive(person) ? person.email : `${person.email} · inactive`} />
                  </label>
                );
              })}
              {!people.length && <p className="py-4 text-sm text-ink-3">No one else has an account yet.</p>}
            </div>
          </fieldset>
          {error && <Alert>{error}</Alert>}
        </DialogBody>
        <DialogFooter>
          <button type="button" className="btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save access'}</button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
