import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { dateOnly, timeOnly } from '../../utils/format.js';

// Modal form to create or edit a task. `projects` is the caller's project list.
// onSubmit receives the API body; onCreateProject(name) may create one inline.
export default function TaskForm({ task, projects, onSubmit, onClose, onCreateProject }) {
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
    try {
      let pid = projectId;
      if (projectId === '__new__' && newProject.trim() && onCreateProject) {
        const created = await onCreateProject(newProject.trim());
        pid = String(created.id);
      }
      await onSubmit({
        name,
        date,
        start_time: startTime,
        end_time: endTime,
        project_id: pid && pid !== '__new__' ? Number(pid) : null,
        notes: notes || null,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save the task');
    } finally {
      setBusy(false);
    }
  };

  const crossesMidnight = endTime <= startTime;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="w-full max-w-md overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="bg-gradient-to-r from-violet-600 via-fuchsia-500 to-orange-400 px-4 py-4 sm:px-6">
          <h2 className="font-display text-lg font-bold text-white">
            {editing ? '✎ Edit task' : '✦ New task'}
          </h2>
        </div>

        <div className="max-h-[78dvh] overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-h-[75vh] sm:p-6">
          {error && (
            <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}
          <form onSubmit={submit} className="space-y-3.5">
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
                ⏳ End is on or before start — treated as ending the next day.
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

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={onClose} className="btn-outline">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="btn-gradient">
                {busy ? 'Saving…' : editing ? 'Save changes' : 'Create task'}
              </button>
            </div>
          </form>
        </div>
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
