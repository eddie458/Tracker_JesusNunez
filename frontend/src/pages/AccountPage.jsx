import { useCallback, useEffect, useRef, useState } from 'react';
import { createIntegrationToken, listIntegrationTokens, revokeIntegrationToken } from '../api/integrations.js';
import Icon from '../components/Icon.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { initials } from '../utils/roleStyles.js';

const permissions = {
  'notes:create': 'Save notes',
  'notes:read': 'Read notes',
  'tasks:create': 'Log tasks',
  'tasks:read': 'Read tasks',
  'projects:read': 'List projects',
};
const statusColors = {
  active: 'bg-teal-50 text-teal-800',
  expired: 'bg-amber-50 text-amber-800',
  revoked: 'bg-slate-100 text-slate-600',
};
const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function toggle(values, value) {
  return values.includes(value) ? values.filter(item => item !== value) : [...values, value];
}

function CreateTokenForm({ projects, onCreated, onCancel }) {
  const [label, setLabel] = useState('');
  const [scopes, setScopes] = useState(['notes:create']);
  const [days, setDays] = useState(30);
  const [restricted, setRestricted] = useState(false);
  const [selected, setSelected] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const result = await createIntegrationToken({
        label: label.trim(), scopes, expires_in_days: days, project_ids: restricted ? selected : null,
      });
      onCreated(result.secret);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  }

  return (
    <form className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5" onSubmit={submit}>
      <h3 className="text-base font-semibold text-slate-900">New integration token</h3>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <label>
          <span className="field-label">Name</span>
          <input autoFocus required maxLength={80} className="input-field" value={label} onChange={e => setLabel(e.target.value)} placeholder="Claude Work" />
        </label>
        <label>
          <span className="field-label">Expires in</span>
          <select className="input-field" value={days} onChange={e => setDays(Number(e.target.value))}>
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
            <option value={365}>365 days</option>
          </select>
        </label>
      </div>
      <fieldset>
        <legend className="field-label">Permissions</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(permissions).map(([scope, name]) => (
            <label key={scope} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm">
              <input type="checkbox" className="accent-teal-700" checked={scopes.includes(scope)} onChange={() => setScopes(values => toggle(values, scope))} />
              {name}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="field-label">Project access</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <label className="flex items-center gap-2">
            <input name="project-access" type="radio" className="accent-teal-700" checked={!restricted} onChange={() => setRestricted(false)} />
            Any of my projects or unassigned work
          </label>
          <label className="flex items-center gap-2">
            <input name="project-access" type="radio" className="accent-teal-700" checked={restricted} onChange={() => setRestricted(true)} />
            Selected projects
          </label>
        </div>
        {restricted && (
          <div className="mt-3 grid max-h-44 gap-2 overflow-y-auto rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-2">
            {!projects.length && <p className="text-sm text-slate-500">Create an active project to restrict access to it.</p>}
            {projects.map(({ id, name }) => (
              <label key={id} className="flex min-w-0 items-center gap-2 text-sm">
                <input type="checkbox" className="accent-teal-700" checked={selected.includes(id)} onChange={() => setSelected(values => toggle(values, id))} />
                <span className="break-words [overflow-wrap:anywhere]">{name}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
        <button type="button" className="btn-outline" disabled={saving} onClick={onCancel}>Cancel</button>
        <button className="btn-primary" disabled={saving || !label.trim() || !scopes.length || (restricted && !selected.length)}>
          {saving ? 'Creating…' : 'Create token'}
        </button>
      </div>
    </form>
  );
}

function TokenSecret({ secret, onDone }) {
  const input = useRef(null);
  const [copyStatus, setCopyStatus] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(secret);
      setCopyStatus('Copied to clipboard.');
    } catch {
      input.current?.focus();
      input.current?.select();
      setCopyStatus('Token selected. Copy it to your clipboard.');
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50 p-4">
      <div>
        <h3 className="text-sm font-semibold text-teal-900">Token created</h3>
        <p id="token-copy-help" className="mt-1 text-sm text-teal-800">Copy this secret now and save it in your AI client’s credential settings. It’s shown once.</p>
      </div>
      <div className="flex flex-wrap gap-2 sm:flex-nowrap">
        <input ref={input} autoFocus readOnly spellCheck={false} autoComplete="off" className="input-field font-mono" aria-label="Token secret" aria-describedby="token-copy-help" value={secret} />
        <button type="button" className="btn-primary shrink-0" onClick={copy}>Copy token</button>
        <button type="button" className="btn-outline shrink-0" onClick={onDone}>Done</button>
      </div>
      {copyStatus && <p role="status" className="text-xs font-medium text-teal-900">{copyStatus}</p>}
    </div>
  );
}

function TokenListItem({ token, onRevoke, revoking }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-4">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">{token.label}</span>
          <span className={`badge capitalize ${statusColors[token.status]}`}>{token.status}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {token.scopes.map(scope => <span key={scope} className="badge bg-slate-100 text-slate-600">{permissions[scope]}</span>)}
        </div>
        <p className="text-xs text-slate-500 [overflow-wrap:anywhere]">
          {token.projects_restricted
            ? token.projects.map(project => project.is_archived ? `${project.name} (archived)` : project.name).join(', ') || 'No available projects'
            : 'Any of my projects or unassigned work'}
        </p>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          <span>Expires <time dateTime={token.expires_at}>{timestamp.format(new Date(token.expires_at))}</time></span>
          <span>{token.last_used_at
            ? <>Last used <time dateTime={token.last_used_at}>{timestamp.format(new Date(token.last_used_at))}</time></>
            : 'Never used'}</span>
        </p>
      </div>
      {token.status === 'active' && (
        <button type="button" disabled={revoking !== null} onClick={() => onRevoke(token)} className="btn-danger-ghost shrink-0 disabled:opacity-50" aria-label={`Revoke ${token.label}`}>
          {revoking === token.id ? 'Revoking…' : 'Revoke'}
        </button>
      )}
    </li>
  );
}

export default function AccountPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [secret, setSecret] = useState(null);
  const [revoking, setRevoking] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await listIntegrationTokens());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function onCreated(value) {
    setCreating(false);
    setSecret(value);
    load();
  }

  async function onRevoke(token) {
    if (!window.confirm(`Revoke “${token.label}”? The client will lose access immediately.`)) return;
    setRevoking(token.id);
    setError('');
    try {
      await revokeIntegrationToken(token.id);
      setData(current => ({ ...current, tokens: current.tokens.map(item => item.id === token.id ? { ...item, status: 'revoked' } : item) }));
    } catch (e) {
      setError(e.message);
    } finally {
      setRevoking(null);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="page-heading">Account</h1>
      <div className="surface-card flex items-center gap-3 p-4 sm:p-5">
        <span className="icon-tile h-11 w-11 text-sm font-semibold">{initials(user.name)}</span>
        <div className="min-w-0">
          <p className="break-words font-semibold text-slate-900">{user.name}</p>
          <p className="break-words text-sm text-slate-500">{user.email}</p>
        </div>
      </div>

      <section className="surface-card space-y-4 p-4 sm:p-5" aria-labelledby="integration-heading">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="integration-heading" className="text-lg font-semibold text-slate-900">Integration tokens</h2>
            <p className="mt-1 text-sm text-slate-500">Give an AI client permission to read notes and tasks, save notes, log time, or list projects under your account.</p>
          </div>
          {!creating && !secret && (
            <button type="button" className="btn-primary" disabled={!data} onClick={() => setCreating(true)}>
              <Icon name="plus" className="h-4 w-4" />New token
            </button>
          )}
        </header>

        {creating && <CreateTokenForm projects={data.projects} onCreated={onCreated} onCancel={() => setCreating(false)} />}
        {secret && <TokenSecret secret={secret} onDone={() => setSecret(null)} />}
        {error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {error}<button type="button" className="btn-outline" onClick={load}>Reload tokens</button>
          </div>
        )}
        {loading && !data && <p role="status" className="py-3 text-sm text-slate-500">Loading tokens…</p>}
        {!!data?.tokens.length && <ul className="divide-y divide-slate-200 border-y border-slate-200">
          {data.tokens.map(token => <TokenListItem key={token.id} token={token} onRevoke={onRevoke} revoking={revoking} />)}
        </ul>}
        {data && !data.tokens.length && !creating && !secret && <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">You haven’t created any integration tokens.</p>}

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
          <span className="[overflow-wrap:anywhere]">MCP endpoint <code className="ml-1 text-slate-700">{new URL('/api/mcp', window.location.origin).href}</code></span>
          <a className="font-semibold text-teal-700 hover:underline" href="/api/v1/openapi.json" target="_blank" rel="noreferrer">OpenAPI schema</a>
        </div>
      </section>
    </div>
  );
}
