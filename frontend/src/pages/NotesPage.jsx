import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { createNote, listNotes } from '../api/notes.js';
import Icon from '../components/Icon.jsx';
import { PageBand, PageBody } from '../components/layout/Page.jsx';
import Alert from '../components/ui/Alert.jsx';
import Choice, { PILL } from '../components/ui/Choice.jsx';
import { SearchBox } from '../components/ui/Controls.jsx';
import Dialog, { DialogBody, DialogFooter } from '../components/ui/Dialog.jsx';
import LineBadge from '../components/ui/LineBadge.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import useMediaQuery, { WIDE } from '../components/ui/useMediaQuery.js';
import useNow from '../components/ui/useNow.js';
import { relativeDay } from '../utils/format.js';
import { matchesNote, noteSource, notesSummary, sourceCounts } from '../utils/notes.js';

// A new note, written in the side panel.
function NoteForm({ projects, today, onSaved, onClose }) {
  const [draft, setDraft] = useState(() => ({ title: '', date: today, body: '', project_id: '' }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const change = (event) => { const { name, value } = event.target; setDraft(current => ({ ...current, [name]: value })); };

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const saved = await createNote({ ...draft, project_id: draft.project_id ? Number(draft.project_id) : null });
      onSaved(saved?.id ?? null);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  }

  return (
    <Dialog size="panel" title="New note" onClose={onClose} busy={saving}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody>
          <fieldset className="space-y-4" disabled={saving}>
            <label className="block">
              <span className="field-label">Title</span>
              <input name="title" required maxLength={200} className="input-field" value={draft.title} onChange={change} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="min-w-0">
                <span className="field-label">Work date</span>
                <input name="date" type="date" required className="input-field" value={draft.date} onChange={change} />
              </label>
              <label className="min-w-0">
                <span className="field-label">Project</span>
                <select name="project_id" className="input-field" value={draft.project_id} onChange={change}>
                  <option value="">No project</option>
                  {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="field-label">Note</span>
              <textarea name="body" required maxLength={10000} rows={12} className="input-field resize-y leading-relaxed" value={draft.body} onChange={change} />
            </label>
          </fieldset>
          {error && <Alert className="mt-4">{error}</Alert>}
        </DialogBody>
        <DialogFooter>
          <button type="button" className="btn-outline" disabled={saving} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving || !draft.title.trim() || !draft.body.trim() || !draft.date}>
            {saving ? 'Saving…' : 'Save note'}
          </button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

// A note in the list: its title, where it came from and when, and its opening lines. The title is
// the link, named by what it shows and described by the rest; it stretches over the whole item, so
// a click or tap anywhere on it opens the note.
function NoteItem({ note, today, current }) {
  const id = useId();
  return (
    <li className={`relative border-b border-rule py-3.5 pl-1 pr-4 transition-colors hover:bg-surface ${current ? 'bg-surface' : ''}`}>
      <Link to={`?note=${note.id}`} aria-current={current ? 'true' : undefined} aria-describedby={`${id}-meta ${id}-text`}
        className="block break-words text-[15.5px] font-semibold leading-snug text-ink after:absolute after:inset-0 after:rounded-chip focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-signal">
        {note.title}
      </Link>
      <p id={`${id}-meta`} className="mt-0.5 flex flex-wrap gap-x-2.5 text-[12.5px] text-ink-3">
        <span className="font-semibold text-ink-2">{noteSource(note)}</span>
        <time dateTime={note.date}>{relativeDay(note.date, today)}</time>
      </p>
      <p id={`${id}-text`} className="mt-1 line-clamp-2 break-words text-[13.5px] leading-snug text-ink-2">{note.body}</p>
    </li>
  );
}

// The whole note. On phones it replaces the list, so it takes focus when it opens and offers a way
// back.
function NoteReader({ note, project, today, wide }) {
  const heading = useRef(null);
  const { show } = useToast();
  useEffect(() => { if (!wide) heading.current?.focus(); }, [note.id, wide]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${note.title}\n\n${note.body}`);
      show(`Copied “${note.title}”.`);
    } catch {
      show('This browser didn’t allow copying. Select the text and copy it instead.', { tone: 'error' });
    }
  }

  return (
    <article aria-labelledby={`note-${note.id}-title`} className="min-w-0 pb-2 lg:pl-8 lg:pt-1">
      {!wide && <Link to="/notes" className="btn-quiet -ml-3 mb-2"><Icon name="chevronLeft" className="h-4 w-4" />All notes</Link>}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[13.5px] text-ink-3">
          <span className="inline-flex h-6 items-center rounded-chip px-2 text-[12.5px] font-semibold text-ink ring-1 ring-inset ring-rule-2">{noteSource(note)}</span>
          <time dateTime={note.date}>{relativeDay(note.date, today, { long: true })}</time>
          {note.project_name && <span className="inline-flex min-w-0 items-center gap-1.5 text-ink-2"><LineBadge name={note.project_name} color={project?.color} />{note.project_name}</span>}
        </p>
        <button type="button" className="btn-quiet -mr-3" onClick={copy}><Icon name="copy" className="h-[18px] w-[18px]" />Copy</button>
      </div>
      <h2 ref={heading} id={`note-${note.id}-title`} tabIndex={-1} className="mt-3 break-words font-heading text-[28px] font-semibold leading-tight text-ink focus:outline-none sm:text-[34px]">{note.title}</h2>
      <div className="mt-3 max-w-[70ch] whitespace-pre-wrap break-words text-[15px] leading-relaxed text-ink [overflow-wrap:anywhere]">{note.body}</div>
    </article>
  );
}

// Notes open in a reader: the list on the left, filtered by where the notes came from and by a
// search, and the whole note on the right. On phones the list and the note take turns. The note
// being read is in the address, as ?note=.
export default function NotesPage() {
  const now = useNow();
  const wide = useMediaQuery(WIDE);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [notes, setNotes] = useState([]);
  const [projects, setProjects] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [source, setSource] = useState('');
  const [search, setSearch] = useState('');
  const { show } = useToast();
  const latestRequest = useRef(0);
  const filterId = useId();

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

  async function saved(id) {
    setCreating(false);
    show('Note saved.');
    await load();
    if (id) navigate(`/notes?note=${id}`);
  }

  const sources = sourceCounts(notes);
  const shown = notes.filter(note => (!source || noteSource(note) === source) && matchesNote(note, search));
  const requested = notes.find(note => String(note.id) === params.get('note'));
  // Side by side, the note asked for if it is in the list, else the first; on phones, only a note
  // that was chosen, in place of the list.
  const reading = wide ? (shown.includes(requested) ? requested : shown[0]) : requested;
  const projectNamed = (name) => projects.find(project => project.name === name);
  const clearFilters = () => { setSource(''); setSearch(''); };

  const list = (
    <section aria-label="Notes" className="min-w-0 lg:border-r lg:border-rule">
      <div className="space-y-3 border-b border-rule pb-3 lg:pr-5">
        <SearchBox label="Search notes" value={search} onChange={setSearch} />
        {sources.length > 1 && (
          <div role="radiogroup" aria-labelledby={`${filterId}-label`} className="flex flex-wrap gap-1.5">
            <span id={`${filterId}-label`} className="sr-only">Show notes from</span>
            {[{ source: '', count: notes.length }, ...sources].map(option => (
              <Choice key={option.source || 'all'} name={`${filterId}-source`} checked={source === option.source} onSelect={() => setSource(option.source)} className={PILL}>
                {option.source || 'All'}<span className="tabular-nums">{option.count}</span>
              </Choice>
            ))}
          </div>
        )}
      </div>
      {shown.length ? (
        <ul>{shown.map(note => <NoteItem key={note.id} note={note} today={now.today} current={note === reading} />)}</ul>
      ) : (
        <div className="py-10 pr-4 text-center">
          <p className="text-sm font-medium text-ink-2">No notes match.</p>
          <button type="button" className="btn-outline mt-3" onClick={clearFilters}>Show all notes</button>
        </div>
      )}
      {nextCursor !== null && (
        <div className="py-3 lg:pr-3">
          <button type="button" className="btn-outline w-full" disabled={loading} onClick={() => load(nextCursor)}>
            {loading ? 'Loading…' : 'Load older notes'}
          </button>
        </div>
      )}
    </section>
  );

  let content;
  if (loading && !notes.length) {
    content = <p role="status" className="panel py-16 text-center text-sm text-ink-3">Loading notes…</p>;
  } else if (!notes.length) {
    content = !error && (
      <div className="panel px-4 py-14 text-center">
        <h2 className="text-base font-semibold text-ink">No notes yet</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-ink-3">Write one with New note. AI tools you connect with an integration token, in Account, can save notes here too.</p>
      </div>
    );
  } else if (!wide && reading) {
    content = <div className="panel"><NoteReader note={reading} project={projectNamed(reading.project_name)} today={now.today} wide={false} /></div>;
  } else {
    content = (
      <div className="panel grid lg:grid-cols-[344px_minmax(0,1fr)]">
        {list}
        {wide && (reading
          ? <NoteReader note={reading} project={projectNamed(reading.project_name)} today={now.today} wide />
          : <p className="pl-8 pt-2 text-sm text-ink-3">Choose a note to read it here.</p>)}
      </div>
    );
  }

  return (
    <>
      <PageBand>
        <PageHeader title="Notes" meta={notes.length ? notesSummary(notes, nextCursor !== null) : 'Your work notes, and summaries from AI tools'}
          actions={<button type="button" className="btn-band-primary" onClick={() => setCreating(true)}><Icon name="plus" className="h-4 w-4" />New note</button>} />
      </PageBand>
      <PageBody>
        {error && <Alert action={<button type="button" className="btn-outline min-h-9 px-3 py-1.5 text-xs" onClick={() => load()}>Try again</button>}>{error}</Alert>}
        {content}
      </PageBody>
      {creating && <NoteForm projects={projects} today={now.today} onSaved={saved} onClose={() => setCreating(false)} />}
    </>
  );
}
