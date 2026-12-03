import { useEffect, useState } from 'react';
import { uploadAttachment } from '../../api/attachments.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { projectColor } from '../../utils/chartData.js';
import { isIsoDate } from '../../utils/dateRange.js';
import { uploadEvidenceQueue } from '../../utils/evidence.js';
import { clockMinutes, clockTime, dateOnly, timeOnly } from '../../utils/format.js';
import { dayLabel, overlapping, routeEntries, spansAround, suggestTimes, taskSpan } from '../../utils/timetable.js';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import Dialog, { DialogBody, DialogFooter } from '../ui/Dialog.jsx';
import Duration from '../ui/Duration.jsx';
import LineBadge from '../ui/LineBadge.jsx';
import RouteLine from '../ui/RouteLine.jsx';
import useNow from '../ui/useNow.js';
import EvidencePicker from './EvidencePicker.jsx';
import TaskEvidence from './TaskEvidence.jsx';
import useDayEntries from './useDayEntries.js';

const TIME = /^\d{2}:\d{2}$/;
const NEW_PROJECT = '__new__';

// The side panel for one entry: logging a new one, editing one, or, with readOnly, showing one in
// full. As the times change it shows the duration, checks them against the rest of the day and
// draws the day's route with this entry picked out. onDelete adds Delete to an existing entry.
// onSubmit receives the API body; onCreateProject(name) may create a project inline.
export default function TaskForm({ task, projects = [], onSubmit, onClose, onCreateProject, onAttachmentsChanged, onDelete, readOnly = false }) {
  const { user } = useAuth();
  const now = useNow();
  const editing = !!task;
  const [name, setName] = useState(task?.name ?? '');
  const [date, setDate] = useState(() => (task ? dateOnly(task.start_datetime) : now.today));
  const [startTime, setStartTime] = useState(() => (task ? timeOnly(task.start_datetime) : clockTime(suggestTimes([], now.minutes).start)));
  const [endTime, setEndTime] = useState(() => (task ? timeOnly(task.end_datetime) : clockTime(suggestTimes([], now.minutes).end)));
  const [timesTouched, setTimesTouched] = useState(editing);
  const [projectId, setProjectId] = useState(task?.project_id ? String(task.project_id) : '');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [newProject, setNewProject] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState([]);
  const [savedTask, setSavedTask] = useState(null);
  const [progress, setProgress] = useState('');

  const ownerId = task?.user_id ?? user?.id;
  const dayEntries = useDayEntries(ownerId, date);
  const others = spansAround(dayEntries, date).filter(span => span.task.id !== task?.id);

  // A new entry starts where today's last one ended, once the day's entries arrive, unless the
  // times have been changed by then.
  useEffect(() => {
    if (timesTouched || date !== now.today) return;
    const { start, end } = suggestTimes(others, now.minutes);
    setStartTime(clockTime(start));
    setEndTime(clockTime(end));
    // Only when the day's entries change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayEntries]);

  const valid = TIME.test(startTime) && TIME.test(endTime);
  const start = valid ? clockMinutes(startTime) : null;
  const end = valid ? clockMinutes(endTime) : null;
  const nextDay = valid && end <= start;
  const minutes = valid ? (nextDay ? end + 1440 : end) - start : null;
  const clashes = valid ? overlapping({ start, end }, others) : [];
  const selected = projects.find(project => String(project.id) === projectId);
  const projectName = projectId === NEW_PROJECT ? newProject.trim() || 'New project' : selected?.name ?? null;

  // The day's other entries, dimmed, with this one in its current project and times.
  const route = [
    ...routeEntries(dayEntries.filter(entry => dateOnly(entry.start_datetime) === date && entry.id !== task?.id)),
    ...(valid ? [{ key: 'this', start, end: nextDay ? 1440 : end, color: projectColor(selected?.color ?? null) }] : []),
  ];

  const changeTime = (setter) => (event) => { setTimesTouched(true); setter(event.target.value); };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    let saved = savedTask;
    try {
      if (!saved) {
        let pid = projectId;
        if (projectId === NEW_PROJECT && newProject.trim() && onCreateProject) {
          const created = await onCreateProject(newProject.trim());
          pid = String(created.id);
          setProjectId(pid); // If saving fails, retry with this project instead of creating it twice.
        }
        saved = await onSubmit({
          name, date, start_time: startTime, end_time: endTime,
          project_id: pid && pid !== NEW_PROJECT ? Number(pid) : null,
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
      setError(saved ? `The entry is saved, but some evidence could not be uploaded: ${err.message}. Retry the remaining files, or close and add them later. Your entry will not be created twice.` : err.message || 'Could not save the entry');
      if (saved) await onAttachmentsChanged?.();
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  const heading = readOnly ? 'Entry' : editing ? 'Edit entry' : 'Log time';
  const description = isIsoDate(date) ? dayLabel(date, { today: now.today }) : undefined;

  if (readOnly) {
    const span = taskSpan(task);
    return (
      <Dialog size="panel" title={heading} description={description} onClose={onClose} closeLabel="Close entry">
        <DialogBody className="space-y-5">
          <div className="flex items-start gap-3">
            <LineBadge name={task.project_name} color={task.project_color} className="mt-0.5" />
            <div className="min-w-0">
              <h3 className="break-words font-text text-lg font-semibold leading-snug text-ink">{task.name}</h3>
              <p className="mt-0.5 text-sm text-ink-2">{task.project_name || 'No project'}</p>
            </div>
          </div>
          <div className="flex items-end justify-between gap-4 border-y border-rule py-3">
            <p className="font-figures text-xl font-semibold tabular-nums text-ink">
              {timeOnly(task.start_datetime)} to {timeOnly(task.end_datetime)}{span.overnight && <span className="font-text text-sm font-medium text-ink-3"> the next day</span>}
            </p>
            <Duration minutes={task.duration_minutes} className="font-figures text-[32px] font-semibold leading-none tabular-nums text-ink" />
          </div>
          {/* Wrapped, so the spacing between sections leaves the line its own margin, here deep enough
              to keep its hour labels clear of the next heading. */}
          <div>
            <RouteLine entries={[...routeEntries(dayEntries.filter(entry => dateOnly(entry.start_datetime) === date && entry.id !== task.id)), { key: 'this', start: span.start, end: span.end, color: projectColor(task.project_name ? task.project_color : null) }]} focus="this" ticks className="mb-9" />
          </div>
          {task.notes && (
            <section>
              <h3 className="field-label">Notes</h3>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-2">{task.notes}</p>
            </section>
          )}
          <section>
            <h3 className="field-label">Attachments</h3>
            <TaskEvidence taskId={task.id} showLabel={false} />
          </section>
        </DialogBody>
        <DialogFooter>
          <button type="button" onClick={onClose} className="btn-outline">Close</button>
        </DialogFooter>
      </Dialog>
    );
  }

  return (
    <Dialog size="panel" title={heading} description={description} onClose={onClose} busy={busy} closeLabel="Close entry">
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <fieldset disabled={busy || !!savedTask} className="space-y-4">
            <Field label="Project">
              <span className="relative flex items-center">
                <LineBadge name={projectName} color={selected?.color} className="pointer-events-none absolute left-2.5" />
                <select value={projectId} onChange={event => setProjectId(event.target.value)} className="input-field appearance-none pl-12 pr-9">
                  <option value="">No project</option>
                  {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
                  {onCreateProject && <option value={NEW_PROJECT}>New project…</option>}
                </select>
                <Icon name="chevronDown" className="pointer-events-none absolute right-3 h-4 w-4 text-ink-3" />
              </span>
            </Field>
            {projectId === NEW_PROJECT && (
              <Field label="New project name">
                <input required value={newProject} onChange={event => setNewProject(event.target.value)} className="input-field" />
              </Field>
            )}
            <Field label="Description">
              <input required value={name} onChange={event => setName(event.target.value)} data-autofocus={editing ? undefined : true}
                className="input-field" placeholder="What did you work on?" />
            </Field>
            {/* On phones the date takes a row of its own, so times written with "a.m." still fit. */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_minmax(0,1fr)] sm:gap-3">
              <Field label="Date" className="col-span-2 sm:col-span-1">
                <input type="date" required value={date} onChange={event => setDate(event.target.value)} className="input-field px-2.5" />
              </Field>
              <Field label="Start">
                <input type="time" required value={startTime} onChange={changeTime(setStartTime)} className="input-field px-2.5 font-figures tabular-nums" />
              </Field>
              <Field label="End">
                <input type="time" required value={endTime} onChange={changeTime(setEndTime)} className="input-field px-2.5 font-figures tabular-nums" />
              </Field>
            </div>
          </fieldset>

          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 pt-1">
            <p className="font-figures text-[40px] font-semibold leading-[0.95] tabular-nums text-ink sm:text-[44px]">
              {valid ? <Duration minutes={minutes} /> : '–'}
            </p>
            <p role="status" className={`flex items-center gap-1.5 text-[13.5px] font-semibold ${clashes.length ? 'text-warn' : 'text-ok'}`}>
              {valid && (clashes.length ? (
                <><Icon name="alert" className="h-[17px] w-[17px] shrink-0" />Overlaps {clashes[0].task.project_name || 'an entry'}, {timeOnly(clashes[0].task.start_datetime)} to {timeOnly(clashes[0].task.end_datetime)}{clashes.length > 1 ? `, and ${clashes.length - 1} more` : ''}</>
              ) : (
                <><Icon name="checkCircle" className="h-[17px] w-[17px] shrink-0" />No overlap with other entries</>
              ))}
            </p>
          </div>
          {nextDay && (
            <p className="-mt-2 flex items-start gap-1.5 text-xs font-medium text-ink-2">
              <Icon name="info" className="mt-px h-4 w-4 shrink-0" />Ends the next day, at {endTime}.
            </p>
          )}
          {/* Wrapped, so the spacing between fields leaves the line its own margin, here deep enough to
              keep its hour labels clear of the next field's label. */}
          <div><RouteLine entries={route} focus="this" ticks className="mb-8" /></div>

          <fieldset disabled={busy || !!savedTask} className="space-y-4">
            <Field label="Notes">
              <textarea value={notes} onChange={event => setNotes(event.target.value)} rows={3} className="input-field" placeholder="Optional" />
            </Field>
          </fieldset>
          <section className="space-y-3">
            <h3 className="field-label mb-0">Attachments</h3>
            {task && <TaskEvidence taskId={task.id} canManage allowUpload={false} disabled={busy} showLabel={false} onChanged={onAttachmentsChanged} />}
            <EvidencePicker files={files} onChange={setFiles} disabled={busy} />
            <p className="text-xs text-ink-3">New files upload when you save.{task ? ' Removing a file takes effect at once.' : ''}</p>
            {progress && <p role="status" className="text-xs text-signal-ink">{progress}</p>}
          </section>
        </DialogBody>
        <DialogFooter>
          {editing && onDelete && !savedTask && (
            <button type="button" disabled={busy} onClick={() => onDelete(task)} className="btn-danger-ghost min-h-10 justify-center px-3 text-sm sm:mr-auto">
              <Icon name="trash" className="h-4 w-4" />Delete
            </button>
          )}
          <button type="button" disabled={busy} onClick={onClose} className="btn-outline">
            {savedTask ? 'Close' : 'Cancel'}
          </button>
          <button type="submit" disabled={busy} className="btn-primary">
            {busy ? 'Saving…' : savedTask ? (files.length ? 'Retry attachments' : 'Done') : editing ? 'Save changes' : 'Save entry'}
          </button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

function Field({ label, className = '', children }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}
