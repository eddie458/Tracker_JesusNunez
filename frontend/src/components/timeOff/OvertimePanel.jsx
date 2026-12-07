import { useEffect, useId, useState } from 'react';
import { logOvertime, previewOvertime } from '../../api/timeOff.js';
import { addDays, fmtDuration } from '../../utils/format.js';
import { SAVING, dateText, rateText } from '../../utils/timeOff.js';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import Choice, { TILE } from '../ui/Choice.jsx';
import Dialog, { DialogBody, DialogFooter } from '../ui/Dialog.jsx';

// How many of Tracker's suggestions the panel offers at once, newest first.
const SHOWN = 3;

// A day Tracker spotted in the logged tasks, in words.
function suggestionText(suggestion) {
  const day = dateText(suggestion.date, { weekday: 'long', year: false });
  const logged = fmtDuration(suggestion.logged);
  const over = suggestion.logged - suggestion.working_day;
  const already = suggestion.overtime ? ` You’ve logged ${fmtDuration(suggestion.overtime)} of it as overtime.` : '';
  if (!suggestion.working_day) return `On ${day} you logged ${logged}, on a day off from your working days.${already}`;
  return `On ${day} you logged ${logged}, ${fmtDuration(over)} more than your working day.${already}`;
}

// What the overtime comes to, from the API: its rates this week, what saving it would add, where
// it goes past the law's limits, and why it can't be logged, if it can't.
function Summary({ ready, preview, date }) {
  let body;
  if (!ready) body = <p className="text-ink-3">Choose the date and times to see how it’s paid.</p>;
  else if (!preview) body = <p className="text-ink-3">Working it out…</p>;
  else if (preview.error || preview.data.problem) {
    body = <p className="flex items-start gap-2 font-medium text-danger"><Icon name="alert" className="mt-px h-[18px] w-[18px] shrink-0" /><span>{preview.error || preview.data.problem}</span></p>;
  } else {
    const { minutes, week, warnings } = preview.data;
    body = (
      <>
        <p className="text-ink">
          <strong className="font-semibold">{fmtDuration(minutes)}</strong> of overtime on {dateText(date, { weekday: 'long', year: false })}.
          {' '}This week: {fmtDuration(week.double)} of {fmtDuration(week.double_limit)} at double pay{week.triple ? `, ${fmtDuration(week.triple)} at triple` : ''}.
        </p>
        {warnings.map(warning => (
          <p key={warning} className="mt-1.5 flex items-start gap-1.5 font-medium text-warn"><Icon name="alert" className="mt-px h-4 w-4 shrink-0" />{warning}</p>
        ))}
      </>
    );
  }
  return <div role="status" className="rounded-control bg-surface px-3.5 py-3 text-sm leading-relaxed">{body}</div>;
}

// Overtime of your own: Tracker suggests the days your logged tasks went past your working day,
// and you choose the times and whether it's paid or saved as time off. As the fields change, the
// API splits the week into double and triple pay and works out what saving it would add. The
// overtime then waits for an administrator.
export default function OvertimePanel({ today, saving, suggestions = [], onLogged, onClose }) {
  const id = useId();
  const [date, setDate] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [task, setTask] = useState(null);
  const [compensation, setCompensation] = useState('paid');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState({ key: '', data: null, error: '' });

  const ready = !!date && !!start && !!end && end > start;
  const fields = ready ? { date, start_time: start, end_time: end, compensation, ...(task ? { task_id: String(task.id) } : {}) } : null;
  const key = fields ? new URLSearchParams(fields).toString() : '';

  // Works it out again a moment after the fields stop changing; an answer for older fields is ignored.
  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    const timer = setTimeout(() => {
      previewOvertime(Object.fromEntries(new URLSearchParams(key)))
        .then(data => { if (live) setPreview({ key, data, error: '' }); })
        .catch(err => { if (live) setPreview({ key, data: null, error: err.message }); });
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [key]);
  const current = key && preview.key === key ? preview : null;
  const shown = current?.data && !current.data.problem ? current.data : null;
  const sendable = !!shown;

  const use = (suggestion) => {
    setDate(suggestion.date);
    setStart(suggestion.start_time);
    setEnd(suggestion.end_time);
    setTask(suggestion.task);
  };
  const changeDate = (value) => {
    setDate(value);
    // A task belongs to the day it was suggested for.
    if (task) setTask(null);
  };

  async function submit(event) {
    event.preventDefault();
    if (busy || !sendable) return;
    setBusy(true);
    setError('');
    try {
      const { overtime } = await logOvertime({ ...fields, ...(task ? { task_id: task.id } : {}) });
      await onLogged(overtime);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const paidNote = shown ? `${rateText(shown)}.` : 'At double pay, or triple once the week’s double-rate hours are used.';
  const savedNote = shown?.banked != null
    ? `Adds ${fmtDuration(shown.banked)} to your banked time, ${saving === 'hour_for_hour' ? 'hour for hour' : 'at the pay rate'}.`
    : SAVING[saving].note;

  return (
    <Dialog size="panel" title="Log overtime" description="An administrator approves it, and you can cancel it while it waits." onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody>
          <fieldset disabled={busy} className="space-y-5">
            {suggestions.length > 0 && (
              <section aria-labelledby={`${id}-spotted`}>
                <h3 id={`${id}-spotted`} className="field-label">From your logged tasks</h3>
                <ul className="space-y-2">
                  {suggestions.slice(0, SHOWN).map(suggestion => {
                    const chosen = date === suggestion.date && start === suggestion.start_time && end === suggestion.end_time;
                    return (
                      <li key={suggestion.date} className="flex items-start gap-2.5 rounded-control bg-signal-soft px-3.5 py-3 text-sm text-ink">
                        <Icon name="clock" className="mt-px h-[18px] w-[18px] shrink-0 text-signal-ink" />
                        <span className="min-w-0 flex-1">
                          {suggestionText(suggestion)}
                          <button type="button" className="mt-1 block font-semibold text-signal-ink underline underline-offset-2 disabled:no-underline disabled:opacity-70"
                            disabled={chosen} onClick={() => use(suggestion)}>
                            {chosen ? `Using ${suggestion.start_time}–${suggestion.end_time}` : `Use ${suggestion.start_time}–${suggestion.end_time}, ${fmtDuration(suggestion.minutes)}`}
                          </button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            <div>
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <label className="col-span-2 min-w-0">
                  <span className="field-label">Date</span>
                  <input type="date" required min={addDays(today, -30)} max={addDays(today, 30)} className="input-field px-2.5" value={date} onChange={event => changeDate(event.target.value)} />
                </label>
                <label className="min-w-0">
                  <span className="field-label">From</span>
                  <input type="time" required className="input-field px-2.5" value={start} onChange={event => setStart(event.target.value)} />
                </label>
                <label className="min-w-0">
                  <span className="field-label">To</span>
                  <input type="time" required className="input-field px-2.5" value={end} onChange={event => setEnd(event.target.value)} />
                </label>
              </div>
              {task && (
                <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 text-[12.5px] leading-snug text-ink-3">
                  <span className="min-w-0 break-words">For your task {task.name}</span>
                  <button type="button" className="font-medium text-ink-2 underline underline-offset-2" onClick={() => setTask(null)}>Remove</button>
                </p>
              )}
            </div>

            <fieldset>
              <legend className="field-label">How is it compensated?</legend>
              <div className="grid gap-2">
                <Choice name={`${id}-compensation`} checked={compensation === 'paid'} onSelect={() => setCompensation('paid')} className={TILE}>
                  <span className="text-sm font-semibold text-ink">Paid</span>
                  <span className="text-[12.5px] leading-snug text-ink-3">{paidNote}</span>
                </Choice>
                {saving !== 'off' && (
                  <Choice name={`${id}-compensation`} checked={compensation === 'saved'} onSelect={() => setCompensation('saved')} className={TILE}>
                    <span className="text-sm font-semibold text-ink">Save as time off</span>
                    <span className="text-[12.5px] leading-snug text-ink-3">{savedNote}</span>
                  </Choice>
                )}
              </div>
              {saving === 'off' && <p className="mt-1.5 text-[12.5px] leading-snug text-ink-3">The company pays all overtime, so it isn’t saved as time off.</p>}
            </fieldset>

            <Summary ready={ready} preview={current} date={date} />
          </fieldset>
          {error && <Alert className="mt-5">{error}</Alert>}
        </DialogBody>
        <DialogFooter>
          <button type="button" className="btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy || !sendable}>{busy ? 'Logging…' : 'Log overtime'}</button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
