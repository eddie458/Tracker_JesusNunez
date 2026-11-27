import { useCallback, useEffect, useRef, useState } from 'react';
import { createNote, listNotes } from '../api/notes.js';
import Icon from '../components/Icon.jsx';

const workDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

function localDate() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function NoteForm({ projects, onSave, onCancel }) {
  const [draft, setDraft] = useState(() => ({ title: '', date: localDate(), body: '', project_id: '' }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function change(event) {
    const { name, value } = event.target;
    setDraft(current => ({ ...current, [name]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await createNote({ ...draft, project_id: draft.project_id ? Number(draft.project_id) : null });
      onSave();
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  }

  return (
    <form className="surface-card space-y-4 p-4 sm:p-5" aria-labelledby="note-form-title" onSubmit={submit}>
      <h2 id="note-form-title" className="text-base font-semibold text-slate-900">New note</h2>
      <fieldset className="space-y-4" disabled={saving}>
        <label className="block">
          <span className="field-label">Title</span>
          <input name="title" autoFocus required maxLength={200} className="input-field" value={draft.title} onChange={change} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="field-label">Work date</span>
            <input name="date" type="date" required className="input-field" value={draft.date} onChange={change} />
          </label>
          <label>
            <span className="field-label">Project</span>
            <select name="project_id" className="input-field" value={draft.project_id} onChange={change}>
              <option value="">No project</option>
              {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
          </label>
        </div>
        <label className="block">
          <span className="field-label">Note</span>
          <textarea name="body" required maxLength={10000} rows={5} className="input-field resize-y" value={draft.body} onChange={change} />
        </label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-outline" disabled={saving} onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={saving || !draft.title.trim() || !draft.body.trim() || !draft.date}>
          {saving ? 'Saving…' : 'Save note'}
        </button>
      </div>
    </form>
  );
}

function NoteCard({ note }) {
  return (
    <article className="surface-card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="icon-tile"><Icon name="document" className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-base font-semibold text-slate-900">{note.title}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <time dateTime={note.date}>{workDate.format(new Date(`${note.date}T00:00:00Z`))}</time>
            {note.project_name && <span className="badge bg-teal-50 text-teal-800">{note.project_name}</span>}
            <span className="break-words [overflow-wrap:anywhere]">{note.source ? `Via ${note.source}` : 'Manual entry'}</span>
          </div>
        </div>
      </div>
      <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 [overflow-wrap:anywhere]">{note.body}</p>
    </article>
  );
}

export default function NotesPage() {
  const [notes, setNotes] = useState([]);
  const [projects, setProjects] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [creating, setCreating] = useState(false);
  const latestRequest = useRef(0);

  const load = useCallback(async (before = null) => {
    const request = ++latestRequest.current;
    setLoading(true);
    setError('');
    try {
      const page = await listNotes(before);
      if (request !== latestRequest.current) return;
      setNotes(current => before === null ? page.notes : [...current, ...page.notes]);
      setNextCursor(page.next_cursor);
      if (before === null) setProjects(page.projects ?? []);
    } catch (e) {
      if (request === latestRequest.current) setError(e.message);
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function onSave() {
    setCreating(false);
    setNotice('Note saved.');
    load();
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="page-heading">Notes</h1>
          <p className="page-description">Your work notes and summaries from connected AI tools.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-outline" disabled={loading} onClick={() => load()}>Refresh</button>
          {!creating && (
            <button type="button" className="btn-primary" onClick={() => { setNotice(''); setCreating(true); }}>
              <Icon name="plus" className="h-4 w-4" />New note
            </button>
          )}
        </div>
      </header>

      {creating && <NoteForm projects={projects} onSave={onSave} onCancel={() => setCreating(false)} />}
      {notice && <p role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</p>}
      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {!creating && loading && !notes.length && <p role="status" className="surface-card py-12 text-center text-sm text-slate-500">Loading notes…</p>}
      {!creating && !loading && !error && !notes.length && (
        <div className="surface-card px-5 py-12 text-center">
          <span className="empty-icon"><Icon name="document" /></span>
          <h2 className="text-base font-semibold text-slate-900">No notes yet</h2>
          <p className="mt-2 text-sm text-slate-500">Use New note to add your first work note.</p>
        </div>
      )}
      <div className="grid gap-3">
        {notes.map(note => <NoteCard key={note.id} note={note} />)}
      </div>
      {nextCursor !== null && (
        <button type="button" className="btn-outline" disabled={loading} onClick={() => load(nextCursor)}>
          {loading ? 'Loading…' : 'Load older notes'}
        </button>
      )}
    </div>
  );
}
