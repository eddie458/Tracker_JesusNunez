import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getUserLogins, getUserViewers, getViewerTargets } from '../../api/users.js';
import { roleName } from '../../utils/people.js';
import { loginTimestamp, signInParts } from '../../utils/userSettings.js';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import { SearchBox, Select } from '../ui/Controls.jsx';
import { Avatar, PersonName, RoleChip } from '../ui/Person.jsx';
import { ActiveStatus } from '../ui/Status.jsx';
import useMediaQuery, { WIDE } from '../ui/useMediaQuery.js';
import useNow from '../ui/useNow.js';

export const isActive = (person) => !!Number(person.is_active);

// "Yesterday, 17:40", or a note that there are none.
function lastSignIn(person, today) {
  const parts = signInParts(person.last_login_at, today);
  return parts ? `${parts.day}, ${parts.time}` : 'No sign-ins yet';
}

// The people a viewer can read, or the viewers who can read someone's work.
function useAccessNames(person) {
  const [state, setState] = useState({ names: null, error: '' });
  useEffect(() => {
    let live = true;
    setState({ names: null, error: '' });
    const request = person.role === 'viewer'
      ? getViewerTargets(person.id).then(rows => rows.map(row => row.target_name))
      : getUserViewers(person.id).then(rows => rows.map(row => row.viewer_name));
    request.then(names => { if (live) setState({ names, error: '' }); })
      .catch(error => { if (live) setState({ names: null, error: error.message }); });
    return () => { live = false; };
  }, [person.id, person.role]);
  return state;
}

// A person's latest sign-ins, newest first, with older ones a page at a time.
function SignIns({ person, today }) {
  const id = useId();
  const [entries, setEntries] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setBusy(true); setError(''); setEntries([]); setCursor(null);
    getUserLogins(person.id)
      .then(data => { if (live) { setEntries(data.logins); setCursor(data.next_cursor); } })
      .catch(err => { if (live) setError(err.message); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [person.id, attempt]);
  const more = async () => {
    setBusy(true); setError('');
    try {
      const data = await getUserLogins(person.id, cursor);
      setEntries(previous => [...previous, ...data.logins]); setCursor(data.next_cursor);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  return (
    <section aria-labelledby={`${id}-heading`}>
      <h3 id={`${id}-heading`} className="font-heading text-lg font-semibold leading-tight text-ink">Recent sign-ins</h3>
      <p className="mt-0.5 text-xs text-ink-3">On this device’s clock. Refreshing a page doesn’t count.</p>
      {!!entries.length && (
        <ol className="mt-2">
          {entries.map(entry => {
            const parts = signInParts(entry.logged_in_at, today);
            return (
              <li key={entry.id} className="flex items-baseline justify-between gap-3 border-b border-rule py-2 text-sm text-ink">
                {parts?.day}
                <time dateTime={loginTimestamp(entry.logged_in_at)?.toISOString()} className="font-figures text-[15px] font-medium tabular-nums text-ink-3">{parts?.time}</time>
              </li>
            );
          })}
        </ol>
      )}
      {error && <Alert className="mt-2" action={<button type="button" disabled={busy} onClick={() => (entries.length ? more() : setAttempt(value => value + 1))} className="btn-outline min-h-9 px-3 py-1.5 text-xs">Try again</button>}>{error}</Alert>}
      {busy && <p role="status" className="py-2.5 text-sm text-ink-3">Loading sign-ins…</p>}
      {!busy && !error && !entries.length && <p className="py-2.5 text-sm text-ink-3">No sign-ins recorded yet.</p>}
      {cursor && !busy && <button type="button" onClick={more} className="btn-text -ml-2.5 mt-1.5">Load older sign-ins</button>}
    </section>
  );
}

function Detail({ term, wide = false, children }) {
  return (
    <div className={`min-w-0 ${wide ? 'col-span-2' : ''}`}>
      <dt className="text-[12.5px] font-medium text-ink-3">{term}</dt>
      <dd className="mt-0.5 break-words text-[15px] font-semibold text-ink">{children}</dd>
    </div>
  );
}

// The person chosen in the table: who they are, who they share with, and their sign-ins.
function PersonDetails({ person, id, headingRef, currentUserId, today, onEdit, onDeactivate }) {
  const access = useAccessNames(person);
  const viewer = person.role === 'viewer';
  const self = Number(person.id) === Number(currentUserId);
  let shared = 'Loading…';
  if (access.error) shared = <span className="font-medium text-danger">{access.error}</span>;
  else if (access.names) shared = access.names.join(', ') || <span className="font-medium text-ink-3">{viewer ? 'No one yet' : 'No viewers'}</span>;
  return (
    <aside id={id} aria-labelledby={`${id}-name`} className="min-w-0 space-y-5 border-t-2 border-ink pt-5 lg:border-l lg:border-t-0 lg:border-rule lg:pl-7 lg:pt-1">
      <div className="flex items-center gap-3.5">
        <Avatar name={person.name} large />
        <div className="min-w-0">
          <h2 ref={headingRef} tabIndex={-1} id={`${id}-name`} className="break-words font-heading text-[26px] font-semibold leading-tight text-ink focus:outline-none">{person.name}</h2>
          <p className="break-all text-[13px] text-ink-3">{person.email}</p>
          {!viewer && <Link to={`/users/${person.id}`} className="mt-1 inline-flex items-center gap-1 text-[13px] font-semibold text-signal-ink hover:underline">Open dashboard<Icon name="arrow" className="h-3.5 w-3.5" /></Link>}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5">
        <Detail term="Role">{roleName(person.role)}</Detail>
        <Detail term="Status"><ActiveStatus active={isActive(person)} /></Detail>
        <Detail term="Last sign-in">{lastSignIn(person, today)}</Detail>
        <Detail term="Sign-ins">{Number(person.login_count) || 0}</Detail>
        <Detail term={viewer ? 'Can view' : 'Viewers'} wide>{shared}</Detail>
      </dl>
      <SignIns person={person} today={today} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-outline" aria-label={`Edit ${person.name}`} onClick={() => onEdit(person)}><Icon name="edit" className="h-4 w-4" />Edit</button>
        {isActive(person) && !self && (
          <button type="button" className="btn-danger-ghost min-h-10 px-3.5 text-sm" aria-label={`Deactivate ${person.name}`} onClick={() => onDeactivate(person)}>Deactivate</button>
        )}
      </div>
    </aside>
  );
}

// Everyone with an account, in a table with search and filters, and the chosen person's details
// beside it. On phones the details follow the table and take focus when someone is chosen.
export default function PeopleTab({ users, currentUserId, onEdit, onDeactivate }) {
  const now = useNow();
  const wide = useMediaQuery(WIDE);
  const detailsId = useId();
  const heading = useRef(null);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [chosen, setChosen] = useState(null);

  const words = search.trim().toLocaleLowerCase();
  const shown = users.filter(person => (!role || person.role === role)
    && (!status || (status === 'active') === isActive(person))
    && (!words || `${person.name} ${person.email}`.toLocaleLowerCase().includes(words)));
  const selected = shown.find(person => person.id === chosen?.id) ?? shown[0] ?? null;

  // A choice on a phone moves to the details below the table. Each choice is a new object, so a
  // second tap on the same person moves there again.
  useEffect(() => { if (chosen && !wide) heading.current?.focus(); }, [chosen, wide]);
  const clear = () => { setSearch(''); setRole(''); setStatus(''); };

  return (
    <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_330px]">
      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap gap-2">
          <SearchBox label="Search people" value={search} onChange={setSearch} className="w-full sm:w-60" />
          <Select label="Role" value={role} onChange={setRole} className="flex-1 sm:w-40 sm:flex-none">
            <option value="">All roles</option>
            <option value="admin">Admins</option>
            <option value="employee">Employees</option>
            <option value="viewer">Viewers</option>
          </Select>
          <Select label="Status" value={status} onChange={setStatus} className="flex-1 sm:w-40 sm:flex-none">
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </div>
        <table className="data-table">
          <caption className="sr-only">People</caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col" className="max-sm:hidden">Role</th>
              <th scope="col" className="max-sm:hidden">Status</th>
              <th scope="col" className="max-md:hidden">Last sign-in</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(person => {
              const current = person === selected;
              return (
                <tr key={person.id} className={current ? 'is-selected' : undefined}>
                  <td>
                    <button type="button" onClick={() => setChosen({ id: person.id })} aria-current={current ? 'true' : undefined} aria-controls={detailsId}
                      className="block w-full rounded-chip text-left focus-visible:outline-offset-4">
                      <PersonName name={person.name} email={person.email} />
                    </button>
                    <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 pl-[42px] sm:hidden">
                      <RoleChip role={person.role} /><ActiveStatus active={isActive(person)} />
                    </span>
                  </td>
                  <td className="max-sm:hidden"><RoleChip role={person.role} /></td>
                  <td className="max-sm:hidden"><ActiveStatus active={isActive(person)} /></td>
                  <td className="whitespace-nowrap text-ink-2 max-md:hidden">{lastSignIn(person, now.today)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!shown.length && (
          <div className="py-8 text-center">
            <p className="text-sm font-medium text-ink-2">{users.length ? 'No one matches.' : 'No people yet.'}</p>
            {!!users.length && <button type="button" className="btn-outline mt-3" onClick={clear}>Show everyone</button>}
          </div>
        )}
      </div>
      {selected && (
        <PersonDetails person={selected} id={detailsId} headingRef={heading} currentUserId={currentUserId} today={now.today}
          onEdit={onEdit} onDeactivate={onDeactivate} />
      )}
    </div>
  );
}
