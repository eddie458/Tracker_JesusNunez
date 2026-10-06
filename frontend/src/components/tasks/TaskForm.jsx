import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { dateOnly, timeOnly } from '../../utils/format.js';
import Icon from '../Icon.jsx';
import EvidencePicker from './EvidencePicker.jsx';
import TaskEvidence from './TaskEvidence.jsx';
import { uploadAttachment } from '../../api/attachments.js';
import { uploadEvidenceQueue } from '../../utils/evidence.js';

// Modal form to create or edit a task. `projects` is the caller's project list.
// onSubmit receives the API body; onCreateProject(name) may create one inline.
export default function TaskForm({ task, projects, onSubmit, onClose, onCreateProject, onAttachmentsChanged }) {
  const editing = !!task;
  const [name, setName] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [projectId, setProjectId] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [newProject, setNewProject] = useState('');
  const [files, setFiles] = useState([]);
  const [savedTask, setSavedTask] = useState(null);
  const [progress, setProgress] = useState('');
  const dialogRef = useRef(null);
  const busyRef = useRef(false);
  busyRef.current = busy;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector('input')?.focus();
    const handleKey = (event) => {
      if (event.key === 'Escape' && !busyRef.current) closeRef.current();
      if (event.key !== 'Tab') return;
      const controls = [...dialogRef.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]')];
      if (!controls.length) { event.preventDefault(); dialogRef.current.focus(); return; }
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!dialogRef.current.contains(document.activeElement)) { event.preventDefault(); first?.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKey);
      previousFocus?.focus();
    };
  }, []);

  useEffect(() => {
    if (task) {
      setName(task.name);
      setDate(dateOnly(task.start_datetime));
      setStartTime(timeOnly(task.start_datetime));
      setEndTime(timeOnly(task.end_datetime));
      setProjectId(task.project_id ? String(task.project_id) : '');
      setNotes(task.notes || '');
    }
  }, [task]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    let saved = savedTask;
    try {
      if (!saved) {
        let pid = projectId;
        if (projectId === '__new__' && newProject.trim() && onCreateProject) {
          const created = await onCreateProject(newProject.trim());
          pid = String(created.id);
          setProjectId(pid); // If saving fails, retry with this project instead of creating it twice.
        }
        saved = await onSubmit({
          name, date, start_time: startTime, end_time: endTime,
          project_id: pid && pid !== '__new__' ? Number(pid) : null,
          notes: notes || null,
        });
        setSavedTask(saved);
      }
      await uploadEvidenceQueue(files, file => uploadAttachment(saved.id, file),
        file => setFiles(previous => previous.filter(queued => queued !== file)),
        (index, total) => setProgress(`Uploading evidence ${index} of ${total}…`));
      await onAttachmentsChanged?.();
      onClose();
    } catch (err) {
      setError(saved ? `The task is saved, but some evidence could not be uploaded: ${err.message}. Retry the remaining files, or close and add them later. Your task will not be created twice.` : err.message || 'Could not save the task');
      if (saved) await onAttachmentsChanged?.();
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  const crossesMidnight = endTime <= startTime;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="task-dialog-title" className="flex max-h-[95dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-4 py-5 sm:px-6">
          <div><h2 id="task-dialog-title" className="text-lg font-semibold text-slate-900">{editing ? 'Edit task' : 'New task'}</h2><p className="mt-1 text-xs text-slate-500">{editing ? 'Update the details of your time entry.' : 'Capture what you worked on and when.'}</p></div>
          <button type="button" disabled={busy} onClick={onClose} aria-label="Close task form" className="rounded-md p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-40"><Icon name="close" /></button>
        </div>

        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 space-y-3.5 overflow-y-auto p-4 sm:p-6">
          {error && (
            <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}
            <fieldset disabled={busy || !!savedTask} className="space-y-3.5">
            <Field label="Task name">
              <input required value={name} onChange={(e) => setName(e.target.value)}
                className="input-field" placeholder="e.g. Design review" />
            </Field>
            <Field label="Date">
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="input-field" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start time">
                <input type="time" required value={startTime} onChange={(e) => setStartTime(e.target.value)} className="input-field" />
              </Field>
              <Field label="End time">
                <input type="time" required value={endTime} onChange={(e) => setEndTime(e.target.value)} className="input-field" />
              </Field>
            </div>
            {crossesMidnight && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
                End is on or before start — treated as ending the next day.
              </p>
            )}
            <Field label="Project / category">
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="input-field">
                <option value="">— None —</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
                {onCreateProject && <option value="__new__">+ Create new…</option>}
              </select>
            </Field>
            {projectId === '__new__' && (
              <Field label="New project name">
                <input value={newProject} onChange={(e) => setNewProject(e.target.value)}
                  className="input-field" placeholder="Project name" />
              </Field>
            )}
            <Field label="Notes">
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)}
                rows={2} className="input-field" placeholder="Optional" />
            </Field>

            </fieldset>
            <div className="space-y-3 border-t border-slate-200 pt-4">
              {task && <TaskEvidence taskId={task.id} canManage allowUpload={false} disabled={busy} onChanged={onAttachmentsChanged} />}
              <EvidencePicker files={files} onChange={setFiles} disabled={busy} />
              <p className="text-xs text-slate-500">New files upload when you save.{task ? ' Existing file removals take effect immediately.' : ''}</p>
              {progress && <p role="status" aria-live="polite" className="text-xs text-teal-700">{progress}</p>}
            </div>

        </div>
            <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6">
              <button type="button" disabled={busy} onClick={onClose} className="btn-outline">
                {savedTask ? 'Close' : 'Cancel'}
              </button>
              <button type="submit" disabled={busy} className="btn-primary">
                {busy ? 'Saving…' : savedTask ? files.length ? 'Retry attachments' : 'Done' : editing ? 'Save changes' : 'Create task'}
              </button>
            </div>
          </form>
      </div>
    </div>,
    document.body
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}
