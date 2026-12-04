import { useState } from 'react';
import { importTasks, previewTaskImport } from '../../api/tasks.js';
import { downloadTasks, parseTaskFile, TEMPLATE_TASKS, validateTaskFileSize } from '../../utils/taskTransfer.js';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import Dialog from '../ui/Dialog.jsx';
import Status from '../ui/Status.jsx';

export default function TaskImportDialog({ onClose, onImported }) {
  const [rows, setRows] = useState(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const errorRows = preview?.rows.filter(row => row.status === 'error') || [];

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

  return (
    <Dialog size="lg" title="Import tasks" description="Preview your file before adding any time entries." onClose={onClose} busy={!!busy} closeLabel="Close import" footer={<>
      <button type="button" disabled={!!busy} onClick={onClose} className="btn-outline">Cancel</button>
      <button type="button" disabled={!!busy || !preview || preview.errors > 0 || preview.ready === 0} onClick={confirmImport} className="btn-primary"><Icon name="upload" className="h-4 w-4" />{busy === 'import' ? 'Importing…' : `Import${preview ? ` ${preview.ready}` : ''} ${preview?.ready === 1 ? 'task' : 'tasks'}`}</button>
    </>}>
        <div className="space-y-4">
          <div className="rounded-control border border-rule bg-surface p-4 text-sm text-ink-2">
            <p>Use <strong>JSON</strong> for portable backups or <strong>CSV</strong> for spreadsheets. No task-count limit; files must be 5 MB or smaller.</p>
            <p className="mt-2 text-xs">Required: name, date (YYYY-MM-DD), start_time and end_time (24-hour HH:MM). An end time on or before the start ends the next day.</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
              <button type="button" disabled={!!busy} className="btn-text min-h-10 !px-0 text-signal-ink" onClick={() => downloadTasks(TEMPLATE_TASKS, 'json', 'task-import-template.json')}><Icon name="download" className="h-4 w-4" />Download JSON template</button>
              <button type="button" disabled={!!busy} className="btn-text min-h-10 !px-0 text-signal-ink" onClick={() => downloadTasks(TEMPLATE_TASKS, 'csv', 'task-import-template.csv')}><Icon name="download" className="h-4 w-4" />Download CSV template</button>
            </div>
          </div>
          <label className="block"><span className="field-label">Choose your file</span><input type="file" accept=".json,.csv,application/json,text/csv" disabled={!!busy} onChange={selectFile} className="input-field min-w-0 text-sm file:mr-3 file:rounded-chip file:border-0 file:bg-signal-soft file:px-3 file:py-1 file:font-medium file:text-signal-ink" /></label>
          <p className="text-xs leading-relaxed text-ink-3">Imports add entries; existing tasks aren’t changed. Matching entries are skipped. Blank user_email uses your account; only administrators can import for other active users.</p>
          <div aria-live="polite" aria-busy={!!busy}>
            {busy === 'preview' && <p className="text-sm text-signal-ink">Checking your file…</p>}
            {error && <Alert>{error}</Alert>}
            {preview && <div className="space-y-3">
              <div className="flex flex-wrap gap-x-5 gap-y-1.5">
                <Status tone={preview.ready ? 'ok' : 'off'} icon="checkCircle">{preview.ready} ready</Status>
                <Status tone={preview.duplicates ? 'warn' : 'off'} icon="minusCircle">{preview.duplicates} {preview.duplicates === 1 ? 'duplicate' : 'duplicates'} skipped</Status>
                <Status tone={preview.errors ? 'danger' : 'off'} icon="alert">{preview.errors} {preview.errors === 1 ? 'error' : 'errors'}</Status>
              </div>
              {preview.errors > 0 && <p className="text-sm text-danger">Fix the errors in your file and select it again. Nothing will be saved until every row is valid.</p>}
              {errorRows.length > 0 && <section aria-labelledby="import-errors-title" className="rounded-control border border-danger p-3">
                <h3 id="import-errors-title" className="flex items-center gap-2 text-sm font-semibold text-danger"><Icon name="alert" className="h-4 w-4" />All import errors ({errorRows.length})</h3>
                <ul aria-label="Import errors" className="mt-3 space-y-3">
                  {errorRows.map(row => <li key={row.row} className="min-w-0 break-words text-sm text-ink">
                    <p className="font-medium">Row {row.row} · {row.name || 'Unnamed task'}</p>
                    <p className="mt-1 text-xs text-ink-2">{row.error}</p>
                  </li>)}
                </ul>
              </section>}
              {preview.new_projects.length > 0 && <Alert tone="info" title={`${preview.new_projects.length} new project(s) will be created when you confirm:`}><ul className="list-inside list-disc text-xs">{preview.new_projects.map((project, i) => <li key={i}>{project.name} · {project.owner}</li>)}</ul></Alert>}
              <ol aria-label="Import preview" className="max-h-64 divide-y divide-rule overflow-y-auto rounded-control border border-rule">
                {preview.rows.map(row => <li key={row.row} className="p-3">
                  <div className="flex items-start justify-between gap-3"><p className="min-w-0 break-words text-sm font-medium text-ink"><span className="mr-2 text-xs text-ink-3">{row.row}.</span>{row.name || 'Unnamed task'}</p><span className={`shrink-0 text-xs font-medium ${row.status === 'error' ? 'text-danger' : row.status === 'duplicate' ? 'text-warn' : 'text-signal-ink'}`}>{row.status === 'duplicate' ? 'Skip' : row.status === 'error' ? 'Error' : 'Ready'}</span></div>
                  {row.error ? <p className="mt-1 text-xs text-danger">{row.error}</p> : <p className="mt-1 break-words text-xs text-ink-3">{row.date} · {row.start_time}–{row.end_time} · {row.project || 'No project'} · {row.owner}</p>}
                </li>)}
              </ol>
            </div>}
          </div>
        </div>
    </Dialog>
  );
}
