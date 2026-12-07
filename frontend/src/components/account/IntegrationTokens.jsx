import { useCallback, useEffect, useRef, useState } from 'react';
import { createIntegrationToken, listIntegrationTokens, revokeIntegrationToken } from '../../api/integrations.js';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import { useConfirm } from '../ui/ConfirmDialog.jsx';
import Dialog, { DialogBody, DialogFooter } from '../ui/Dialog.jsx';
import Status from '../ui/Status.jsx';
import { useToast } from '../ui/Toast.jsx';

// Tokens act for their owner, so only roles that own work can make them (the API checks too).
export const TOKEN_ROLES = ['admin', 'employee'];

const PERMISSIONS = {
  'notes:create': 'Save notes',
  'notes:read': 'Read notes',
  'tasks:create': 'Log tasks',
  'tasks:read': 'Read tasks',
  'tasks:update': 'Edit tasks',
  'projects:read': 'List projects',
  'time-off:read': 'Read time off',
  'overtime:create': 'Log overtime',
};
const STATUSES = {
  active: { tone: 'ok', icon: 'checkCircle', label: 'Active' },
  expired: { tone: 'warn', icon: 'clock', label: 'Expired' },
  revoked: { tone: 'off', icon: 'minusCircle', label: 'Revoked' },
};
const ANY_PROJECT = 'Any of my projects or unassigned work';
const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const toggle = (values, value) => (values.includes(value) ? values.filter(item => item !== value) : [...values, value]);

// What the client may do, the projects it may touch and how long it lasts. Once made, the panel
// shows the secret, which is never shown again.
function NewTokenForm({ projects, onCreated, onClose, onBusy }) {
  const [label, setLabel] = useState('');
  const [scopes, setScopes] = useState(['notes:create']);
  const [days, setDays] = useState(30);
  const [restricted, setRestricted] = useState(false);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = label.trim() && scopes.length && (!restricted || selected.length);

  async function submit(event) {
    event.preventDefault();
    if (busy || !ready) return;
    setBusy(true); onBusy(true);
    setError('');
    try {
      const result = await createIntegrationToken({
        label: label.trim(), scopes, expires_in_days: days, project_ids: restricted ? selected : null,
      });
      onCreated(label.trim(), result.secret);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); onBusy(false); }
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <DialogBody className="space-y-5">
        <fieldset disabled={busy} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_9.5rem]">
            <div>
              <label><span className="field-label">Name</span>
                <input required maxLength={80} value={label} onChange={event => setLabel(event.target.value)} placeholder="Claude Work" className="input-field" aria-describedby="token-name-hint" />
              </label>
              <p id="token-name-hint" className="mt-1 text-xs text-ink-3">So you know which client uses it.</p>
            </div>
            <label><span className="field-label">Expires in</span>
              <select value={days} onChange={event => setDays(Number(event.target.value))} className="input-field">
                <option value={7}>7 days</option>
                <option value={30}>30 days</option>
                <option value={90}>90 days</option>
                <option value={365}>365 days</option>
              </select>
            </label>
          </div>
          <fieldset>
            <legend className="field-label">Permissions</legend>
            <div className="grid gap-x-4 sm:grid-cols-2">
              {Object.entries(PERMISSIONS).map(([scope, name]) => (
                <label key={scope} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink">
                  <input type="checkbox" className="h-4 w-4 accent-signal" checked={scopes.includes(scope)} onChange={() => setScopes(values => toggle(values, scope))} />
                  {name}
                </label>
              ))}
            </div>
            {!scopes.length && <p className="mt-1 text-xs text-ink-3">Choose at least one.</p>}
          </fieldset>
          <fieldset>
            <legend className="field-label">Projects</legend>
            <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink">
              <input name="token-projects" type="radio" className="h-4 w-4 accent-signal" checked={!restricted} onChange={() => setRestricted(false)} />
              {ANY_PROJECT}
            </label>
            <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink">
              <input name="token-projects" type="radio" className="h-4 w-4 accent-signal" checked={restricted} onChange={() => setRestricted(true)} />
              Only the projects I choose
            </label>
            {restricted && (
              <div role="group" aria-label="Projects this token can use" className="ml-[26px] mt-1 border-l-2 border-rule pl-3">
                {!projects && <p className="py-2 text-sm text-ink-3">Loading projects…</p>}
                {projects?.length === 0 && <p className="py-2 text-sm text-ink-3">There are no active projects to choose.</p>}
                {projects?.map(({ id, name }) => (
                  <label key={id} className="flex min-h-10 min-w-0 cursor-pointer items-center gap-2.5 text-sm text-ink">
                    <input type="checkbox" className="h-4 w-4 shrink-0 accent-signal" checked={selected.includes(id)} onChange={() => setSelected(values => toggle(values, id))} />
                    <span className="break-words [overflow-wrap:anywhere]">{name}</span>
                  </label>
                ))}
                {!!projects?.length && !selected.length && <p className="pb-1 text-xs text-ink-3">Choose at least one.</p>}
              </div>
            )}
          </fieldset>
        </fieldset>
        {error && <Alert>{error}</Alert>}
      </DialogBody>
      <DialogFooter>
        <button type="button" className="btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={busy || !ready}>{busy ? 'Creating…' : 'Create token'}</button>
      </DialogFooter>
    </form>
  );
}

// The new token's secret, to copy into the client before the panel closes.
function TokenSecret({ secret, onDone }) {
  const input = useRef(null);
  const [copied, setCopied] = useState('');
  // The panel took focus when it opened on the form, so the secret takes it now.
  useEffect(() => { input.current?.focus(); }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied('Copied. Paste it into your client’s settings.');
    } catch {
      input.current?.focus();
      input.current?.select();
      setCopied('Selected. Copy it with your keyboard.');
    }
  }

  return (
    <>
      <DialogBody className="space-y-4">
        <p className="flex items-start gap-2 text-sm text-ink-2"><Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
          <span id="token-secret-help">Copy this secret now and save it in your AI client’s credential settings. It isn’t shown again.</span>
        </p>
        <label className="block"><span className="field-label">Secret</span>
          <input ref={input} readOnly spellCheck={false} autoComplete="off" value={secret} onFocus={event => event.target.select()}
            aria-describedby="token-secret-help" className="input-field font-mono text-[13px]" />
        </label>
        <button type="button" className="btn-outline" onClick={copy}><Icon name="copy" className="h-4 w-4" />Copy secret</button>
        <p role="status" className="min-h-5 text-sm font-medium text-ink-2">{copied}</p>
      </DialogBody>
      <DialogFooter>
        <button type="button" className="btn-primary" onClick={onDone}>Done</button>
      </DialogFooter>
    </>
  );
}

// The side panel: the form, then the secret.
function NewTokenPanel({ projects, onCreated, onClose }) {
  const [made, setMade] = useState(null);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog size="panel" busy={busy} onClose={onClose}
      title={made ? 'Token created' : 'New token'}
      description={made ? made.label : 'An AI client uses it to act for you. You can revoke it at any time.'}>
      {made
        ? <TokenSecret key="secret" secret={made.secret} onDone={onClose} />
        : <NewTokenForm projects={projects} onBusy={setBusy} onClose={onClose} onCreated={(label, secret) => { setMade({ label, secret }); onCreated(); }} />}
    </Dialog>
  );
}

function TokenItem({ token, revoking, onRevoke }) {
  const status = STATUSES[token.status] ?? STATUSES.revoked;
  const projects = token.projects_restricted
    ? token.projects.map(project => (project.is_archived ? `${project.name} (archived)` : project.name)).join(', ') || 'No projects left'
    : ANY_PROJECT;
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-rule py-4 pl-1">
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="font-text text-[15.5px] font-semibold text-ink [overflow-wrap:anywhere]">{token.label}</h3>
          <Status tone={status.tone} icon={status.icon}>{status.label}</Status>
        </div>
        <ul aria-label="Permissions" className="flex flex-wrap gap-1.5">
          {token.scopes.map(scope => (
            <li key={scope} className="inline-flex h-6 items-center rounded-chip px-2 text-[12.5px] font-medium text-ink-2 ring-1 ring-inset ring-rule-2">{PERMISSIONS[scope] ?? scope}</li>
          ))}
        </ul>
        <p className="text-[13px] text-ink-2 [overflow-wrap:anywhere]"><span className="text-ink-3">Projects: </span>{projects}</p>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-3">
          {token.status === 'revoked' && token.revoked_at
            ? <span>Revoked <time dateTime={token.revoked_at}>{timestamp.format(new Date(token.revoked_at))}</time></span>
            : <span>{token.status === 'expired' ? 'Expired' : 'Expires'} <time dateTime={token.expires_at}>{timestamp.format(new Date(token.expires_at))}</time></span>}
          <span>{token.last_used_at
            ? <>Last used <time dateTime={token.last_used_at}>{timestamp.format(new Date(token.last_used_at))}</time></>
            : 'Never used'}</span>
        </p>
      </div>
      {token.status === 'active' && (
        <button type="button" disabled={revoking !== null} onClick={() => onRevoke(token)} aria-label={`Revoke ${token.label}`}
          className="btn-danger-ghost min-h-10 shrink-0 px-3.5 text-sm">
          {revoking === token.id ? 'Revoking…' : 'Revoke'}
        </button>
      )}
    </li>
  );
}

// The tokens that let AI clients read and write your work, and where those clients connect. The
// page header's New token button opens the side panel through `creating`.
export default function IntegrationTokens({ creating, onCreatingChange }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revoking, setRevoking] = useState(null);
  const confirm = useConfirm();
  const { show } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setData(await listIntegrationTokens()); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function revoke(token) {
    if (!(await confirm({
      title: `Revoke “${token.label}”?`,
      message: 'The client loses access at once. This can’t be undone.',
      confirmLabel: 'Revoke token',
    }))) return;
    setRevoking(token.id);
    try {
      await revokeIntegrationToken(token.id);
      setData(current => ({ ...current, tokens: current.tokens.map(item => (item.id === token.id ? { ...item, status: 'revoked', revoked_at: new Date().toISOString() } : item)) }));
      show(`Revoked “${token.label}”.`);
    } catch (err) { show(err.message, { tone: 'error' }); }
    finally { setRevoking(null); }
  }

  const endpoint = new URL('/api/mcp', window.location.origin).href;
  const active = data?.tokens.filter(token => token.status === 'active').length ?? 0;
  return (
    <div className="space-y-6">
      <p className="max-w-2xl text-sm text-ink-2">A token lets an AI client read your notes and tasks, save notes, log and edit tasks, or list projects, as you. Each one has only the permissions you give it.</p>
      {error && <Alert action={<button type="button" className="btn-outline min-h-9 px-3 py-1.5 text-xs" onClick={load}>Try again</button>}>{error}</Alert>}
      <section aria-labelledby="tokens-heading">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 id="tokens-heading" className="font-heading text-[21px] font-semibold leading-tight text-ink">Your tokens</h2>
          {!!active && <p className="text-[13px] text-ink-3">{active} active</p>}
        </div>
        {loading && !data && <p role="status" className="border-t-2 border-ink py-3 text-sm text-ink-3">Loading tokens…</p>}
        {!!data?.tokens.length && (
          <ul className="border-t-2 border-ink">
            {data.tokens.map(token => <TokenItem key={token.id} token={token} revoking={revoking} onRevoke={revoke} />)}
          </ul>
        )}
        {data && !data.tokens.length && (
          <div className="border-y border-rule py-8 text-center">
            <p className="font-medium text-ink-2">No tokens yet</p>
            <p className="mt-1 text-sm text-ink-3">Make one for each AI client you connect.</p>
          </div>
        )}
      </section>
      <section aria-labelledby="connect-heading" className="space-y-2">
        <h2 id="connect-heading" className="font-heading text-[21px] font-semibold leading-tight text-ink">Connecting a client</h2>
        <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
          <dt className="text-ink-3">MCP endpoint</dt>
          <dd><code className="break-all font-mono text-[13px] text-ink">{endpoint}</code></dd>
          <dt className="text-ink-3">REST API</dt>
          <dd><a className="font-semibold text-signal-ink hover:underline" href="/api/v1/openapi.json" target="_blank" rel="noreferrer">OpenAPI schema<span className="sr-only"> (opens in a new tab)</span></a></dd>
        </dl>
      </section>
      {creating && (
        <NewTokenPanel projects={data?.projects ?? null} onCreated={load} onClose={() => onCreatingChange(false)} />
      )}
    </div>
  );
}
