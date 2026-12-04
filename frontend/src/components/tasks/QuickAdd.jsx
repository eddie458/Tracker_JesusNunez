import { useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { clockMinutes, clockTime, dateOnly, fmtDuration } from '../../utils/format.js';
import { spansAround, suggestTimes } from '../../utils/timetable.js';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import LineBadge from '../ui/LineBadge.jsx';
import { useToast } from '../ui/Toast.jsx';
import useNow from '../ui/useNow.js';
import { useTaskLog } from './taskLogContext.js';
import useDayEntries from './useDayEntries.js';

const CONTROL = 'rounded-chip bg-transparent text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-signal disabled:opacity-50';
const TIME = `quick-time ${CONTROL} px-1 font-figures text-[19px] font-semibold tabular-nums`;

// Logs time today without opening the panel: a project, what you worked on, and when. Until they
// are changed, the times run from where today's last entry ended up to now, and the project is
// that entry's. From tablet width up; on phones, Log in the bottom bar opens the panel instead.
export default function QuickAdd({ projects }) {
  const { user } = useAuth();
  const now = useNow();
  const { logEntry } = useTaskLog();
  const { show } = useToast();
  const entries = useDayEntries(user.id, now.today);
  // Null until chosen, so the suggestions keep up with the clock and new entries.
  const [projectId, setProjectId] = useState(null);
  const [startTime, setStartTime] = useState(null);
  const [endTime, setEndTime] = useState(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const suggested = suggestTimes(spansAround(entries, now.today), now.minutes);
  const latest = entries.filter(entry => dateOnly(entry.start_datetime) === now.today)
    .sort((a, b) => a.start_datetime.localeCompare(b.start_datetime)).at(-1);
  const project = projectId ?? (latest?.project_id && projects.some(p => p.id === latest.project_id) ? String(latest.project_id) : '');
  const start = startTime ?? clockTime(suggested.start);
  const end = endTime ?? clockTime(suggested.end);
  const selected = projects.find(item => String(item.id) === project);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const title = name.trim();
      await logEntry({ name: title, date: now.today, start_time: start, end_time: end, project_id: project ? Number(project) : null, notes: null });
      const minutes = (clockMinutes(end) - clockMinutes(start) + 1440) % 1440 || 1440;
      show(`Logged “${title}”, ${fmtDuration(minutes)}.`);
      setName('');
      setStartTime(null);
      setEndTime(null);
    } catch (err) {
      setError(err.message || 'Could not log the entry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="hidden md:block">
      <form onSubmit={submit} aria-label="Quick add"
        className="flex min-h-[54px] items-center gap-3 rounded-control py-1.5 pl-3 pr-2 ring-[1.5px] ring-inset ring-ink transition-shadow focus-within:ring-2 focus-within:ring-signal">
        <label className="flex shrink-0 items-center gap-2 border-r border-rule pr-3">
          <span className="sr-only">Project</span>
          <LineBadge name={selected?.name} color={selected?.color} />
          <span className="relative flex items-center">
            <select value={project} disabled={busy} onChange={event => setProjectId(event.target.value)}
              className={`${CONTROL} max-w-[11rem] appearance-none truncate py-1 pl-1 pr-6 text-[15px] font-medium`}>
              <option value="">No project</option>
              {projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <Icon name="chevronDown" className="pointer-events-none absolute right-0.5 h-4 w-4 text-ink-3" />
          </span>
        </label>
        <label className="min-w-0 flex-1">
          <span className="sr-only">What are you working on?</span>
          <input required value={name} disabled={busy} onChange={event => setName(event.target.value)} placeholder="What are you working on?"
            className="w-full bg-transparent py-1.5 text-[15px] text-ink placeholder:text-ink-3 focus:outline-none" />
        </label>
        <label>
          <span className="sr-only">Start</span>
          <input type="time" required value={start} disabled={busy} onChange={event => setStartTime(event.target.value)} className={TIME} />
        </label>
        <span aria-hidden="true" className="text-sm text-ink-3">to</span>
        <label>
          <span className="sr-only">End</span>
          <input type="time" required value={end} disabled={busy} onChange={event => setEndTime(event.target.value)} className={TIME} />
        </label>
        <button type="submit" disabled={busy} className="btn-primary min-h-9 px-4">{busy ? 'Adding…' : 'Add'}</button>
      </form>
      {error && <Alert className="mt-2">{error}</Alert>}
    </div>
  );
}
