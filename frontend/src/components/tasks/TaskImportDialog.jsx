import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { importTasks, previewTaskImport } from '../../api/tasks.js';
import { downloadTasks, parseTaskFile, TEMPLATE_TASKS, validateTaskFileSize } from '../../utils/taskTransfer.js';
import Icon from '../Icon.jsx';

export default function TaskImportDialog({ onClose, onImported }) {
  const [rows, setRows] = useState(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const errorRows = preview?.rows.filter(row => row.status === 'error') || [];
  const dialogRef = useRef(null);
  const busyRef = useRef('');
  busyRef.current = busy;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previousFocus = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector('input')?.focus();
    const keydown = event => {
      if (event.key === 'Escape' && !busyRef.current) closeRef.current();
      if (event.key !== 'Tab') return;
      const controls = [...dialogRef.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled)')];
      if (!controls.length) { event.preventDefault(); dialogRef.current.focus(); return; }
      const first = controls[0], last = controls.at(-1);
      if (!dialogRef.current.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', keydown);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', keydown);
      previousFocus?.focus();
    };
  }, []);

  async function selectFile(event) {
    const file = event.target.files?.[0];
    setRows(null); setPreview(null); setError('');
    if (!file) return;
    setBusy('preview');
    try {
      validateTaskFileSize(file.size);
      const tasks = parseTaskFile(await file.text(), file.name);
      const result = await previewTaskImport(tasks);
      setRows(tasks); setPreview(result);
    } catch (err) { setError(err.message || 'Could not read the file.'); }
    finally { setBusy(''); }
  }
  async function confirmImport() {
    setBusy('import'); setError('');
    try {
      const result = await importTasks(rows);
      await onImported(result);
      onClose();
    } catch (err) {
      setError(err.message || 'Could not import the tasks.');
      if (err.data?.preview) setPreview(err.data.preview);
    } finally { setBusy(''); }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/35 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="import-title" aria-describedby="import-description" className="flex max-h-[95dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-teal-50 to-white p-4 sm:px-6">
          <div><h2 id="import-title" className="text-lg font-semibold text-slate-900">Import tasks</h2><p id="import-description" className="mt-1 text-sm text-slate-500">Preview your file before adding any time entries.</p></div>
          <button disabled={!!busy} onClick={onClose} aria-label="Close import" className="rounded-md p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-40"><Icon name="close" /></button>
        </div>
        <div className="space-y-4 overflow-y-auto p-4 sm:p-6">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            <p>Use <strong>CSV</strong> for spreadsheets or <strong>JSON</strong> for portable backups. No task-count limit; files must be 5 MB or smaller.</p>
            <p className="mt-2 text-xs">Required: name, date (YYYY-MM-DD), start_time and end_time (24-hour HH:MM). An end time on or before the start ends the next day.</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
              <button disabled={!!busy} className="btn-text inline-flex min-h-10 items-center gap-2 !px-0 text-teal-700" onClick={() => downloadTasks(TEMPLATE_TASKS, 'csv', 'task-import-template.csv')}><Icon name="download" className="h-4 w-4" />Download CSV template</button>
              <button disabled={!!busy} className="btn-text inline-flex min-h-10 items-center gap-2 !px-0 text-teal-700" onClick={() => downloadTasks(TEMPLATE_TASKS, 'json', 'task-import-template.json')}><Icon name="download" className="h-4 w-4" />Download JSON template</button>
            </div>
          </div>
          <label className="block"><span className="field-label">Choose your file</span><input type="file" accept=".csv,.json,text/csv,application/json" disabled={!!busy} onChange={selectFile} className="input-field min-w-0 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-teal-50 file:px-3 file:py-1 file:font-medium file:text-teal-700" /></label>
          <p className="text-xs leading-relaxed text-slate-500">Imports add entries; existing tasks aren’t changed. Matching entries are skipped. Blank user_email uses your account; only administrators can import for other active users.</p>
          <div aria-live="polite" aria-busy={!!busy}>
            {busy === 'preview' && <p className="text-sm text-teal-700">Checking your file…</p>}
            {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
            {preview && <div className="space-y-3">
              <div className="flex flex-wrap gap-2"><span className="badge bg-teal-50 text-teal-700">{preview.ready} ready</span><span className="badge bg-amber-50 text-amber-700">{preview.duplicates} duplicates skipped</span><span className={`badge ${preview.errors ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-500'}`}>{preview.errors} errors</span></div>
              {preview.errors > 0 && <p className="text-sm text-rose-700">Fix the errors in your file and select it again. Nothing will be saved until every row is valid.</p>}
              {errorRows.length > 0 && <section aria-labelledby="import-errors-title" className="rounded-lg border border-rose-200 bg-rose-50 p-3">
                <h3 id="import-errors-title" className="text-sm font-semibold text-rose-800">All import errors ({errorRows.length})</h3>
                <ul aria-label="Import errors" className="mt-3 space-y-3">
                  {errorRows.map(row => <li key={row.row} className="min-w-0 break-words text-sm text-rose-800">
                    <p className="font-medium">Row {row.row} · {row.name || 'Unnamed task'}</p>
                    <p className="mt-1 text-xs text-rose-700">{row.error}</p>
                  </li>)}
                </ul>
              </section>}
              {preview.new_projects.length > 0 && <div className="rounded-lg bg-sky-50 p-3 text-xs text-sky-800"><p className="font-semibold">{preview.new_projects.length} new project(s) will be created when you confirm:</p><ul className="mt-1 list-inside list-disc">{preview.new_projects.map((project, i) => <li key={i}>{project.name} · {project.owner}</li>)}</ul></div>}
              <ol aria-label="Import preview" className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                {preview.rows.map(row => <li key={row.row} className="p-3">
                  <div className="flex items-start justify-between gap-3"><p className="min-w-0 break-words text-sm font-medium text-slate-800"><span className="mr-2 text-xs text-slate-400">{row.row}.</span>{row.name || 'Unnamed task'}</p><span className={`shrink-0 text-xs font-medium ${row.status === 'error' ? 'text-rose-600' : row.status === 'duplicate' ? 'text-amber-700' : 'text-teal-700'}`}>{row.status === 'duplicate' ? 'Skip' : row.status === 'error' ? 'Error' : 'Ready'}</span></div>
                  {row.error ? <p className="mt-1 text-xs text-rose-600">{row.error}</p> : <p className="mt-1 break-words text-xs text-slate-500">{row.date} · {row.start_time}–{row.end_time} · {row.project || 'No project'} · {row.owner}</p>}
                </li>)}
              </ol>
            </div>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6">
          <button disabled={!!busy} onClick={onClose} className="btn-outline">Cancel</button>
          <button disabled={!!busy || !preview || preview.errors > 0 || preview.ready === 0} onClick={confirmImport} className="btn-primary"><Icon name="upload" className="h-4 w-4" />{busy === 'import' ? 'Importing…' : `Import${preview ? ` ${preview.ready}` : ''} ${preview?.ready === 1 ? 'task' : 'tasks'}`}</button>
        </div>
      </div>
    </div>, document.body
  );
}
