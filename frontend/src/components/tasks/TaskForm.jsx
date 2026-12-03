import { useState, useEffect } from 'react';
import { dateOnly, timeOnly } from '../../utils/format.js';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import Dialog, { DialogBody, DialogFooter } from '../ui/Dialog.jsx';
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

  return (
    <Dialog title={editing ? 'Edit task' : 'New task'} description={editing ? 'Update the details of your time entry.' : 'Capture what you worked on and when.'}
      onClose={onClose} busy={busy} closeLabel="Close task form">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="space-y-3.5">
          {error && <Alert className="mb-3">{error}</Alert>}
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
              <p className="flex items-start gap-1.5 text-xs font-medium text-warn">
                <Icon name="alert" className="mt-px h-4 w-4 shrink-0" />End is on or before start — treated as ending the next day.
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
            <div className="space-y-3 border-t border-rule pt-4">
              {task && <TaskEvidence taskId={task.id} canManage allowUpload={false} disabled={busy} onChanged={onAttachmentsChanged} />}
              <EvidencePicker files={files} onChange={setFiles} disabled={busy} />
              <p className="text-xs text-ink-3">New files upload when you save.{task ? ' Existing file removals take effect immediately.' : ''}</p>
              {progress && <p role="status" aria-live="polite" className="text-xs text-signal-ink">{progress}</p>}
            </div>

        </DialogBody>
            <DialogFooter>
              <button type="button" disabled={busy} onClick={onClose} className="btn-outline">
                {savedTask ? 'Close' : 'Cancel'}
              </button>
              <button type="submit" disabled={busy} className="btn-primary">
                {busy ? 'Saving…' : savedTask ? files.length ? 'Retry attachments' : 'Done' : editing ? 'Save changes' : 'Create task'}
              </button>
            </DialogFooter>
          </form>
    </Dialog>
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
