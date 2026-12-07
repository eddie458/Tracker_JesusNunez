import { useId, useState } from 'react';
import { saveOvertimeLimits, saveTimeOffPolicy } from '../../api/timeOff.js';
import { fmtDuration } from '../../utils/format.js';
import { SAVING, dateText } from '../../utils/timeOff.js';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import Choice, { TILE } from '../ui/Choice.jsx';
import Dialog, { DialogBody, DialogFooter } from '../ui/Dialog.jsx';
import { PersonName } from '../ui/Person.jsx';

const HINT = 'mt-1.5 block text-[12.5px] leading-snug text-ink-3';
// On phones the row's actions show only their icons, as square touch targets.
const ROW_ACTION = 'max-sm:h-11 max-sm:w-11 max-sm:justify-center max-sm:px-0';

// The law's limits, field by field: what each means, and the range the API takes.
const FIELDS = [
  { name: 'week_hours', label: 'Ordinary week', note: 'Hours, before overtime (article 59)', min: 1, max: 72 },
  { name: 'double_hours', label: 'Double pay', note: 'Overtime hours a week at double pay (article 66)', min: 0, max: 40 },
  { name: 'triple_hours', label: 'Triple pay', note: 'Hours a week past those, at triple (article 68)', min: 0, max: 40 },
  { name: 'day_hours', label: 'A day', note: 'Overtime hours a day', min: 1, max: 12 },
  { name: 'week_days', label: 'Days a week', note: 'Days a week with overtime', min: 1, max: 7 },
];

// The set of limits in force on a date: the latest that has started, or the first.
export function limitsOn(limits, date) {
  return limits.filter(set => set.starts_on <= date).at(-1) ?? limits[0] ?? null;
}

// The weekly limit on one line: "48 hours a week now · 46 from January 1, 2027".
export function weekLimitText(limits, today) {
  const now = limitsOn(limits, today);
  if (!now) return 'No limits yet';
  const next = limits.find(set => set.starts_on > today);
  return `${now.week_hours} hours a week now${next ? ` · ${next.week_hours} from ${dateText(next.starts_on)}` : ''}`;
}

// The law's overtime limits from each date, as the 2026 reform cuts the working week to 40 hours
// by 2030. Each week's overtime is paid double up to its double-pay hours, then triple; Tracker
// warns past the hours a day, the days a week and the 12 hours of work a day.
export function LimitsSection({ limits, today, onAdd, onEdit }) {
  const id = useId();
  const now = limitsOn(limits, today);
  return (
    <section aria-labelledby={`${id}-title`} aria-describedby={`${id}-note`}>
      <div className="mb-2 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="font-heading text-[21px] font-semibold leading-tight text-ink">Overtime limits</h2>
          <p id={`${id}-note`} className="mt-0.5 text-[13px] text-ink-3">
            From the decree of May 1, 2026, which cuts the working week to 40 hours by 2030. Each week uses the limits in force on its Monday.
          </p>
        </div>
        <button type="button" className="btn-outline min-h-9 gap-1.5 px-3 py-1.5 text-xs font-semibold" onClick={onAdd}><Icon name="plus" className="h-4 w-4" />Add limits</button>
      </div>
      {!limits.length ? (
        <p className="border-t-2 border-ink py-6 text-center text-sm font-medium text-ink-2">No limits yet. Until some are added, overtime splits by the reform’s first ones: 9 hours a week at double pay, then 4 at triple.</p>
      ) : (
        <table className="data-table">
          <caption className="sr-only">Overtime limits by the date they start</caption>
          <thead>
            <tr>
              <th scope="col">From</th>
              <th scope="col" className="num max-sm:hidden">Ordinary week</th>
              <th scope="col" className="num">Double pay</th>
              <th scope="col" className="num">Triple pay</th>
              <th scope="col" className="num max-md:hidden">A day</th>
              <th scope="col" className="num max-md:hidden">Days a week</th>
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {limits.map(set => {
              const from = dateText(set.starts_on, { month: 'short' });
              return (
                <tr key={set.id}>
                  <td className="whitespace-nowrap">
                    <span className="text-ink">{from}</span>
                    {set === now && <span className="ml-2 inline-flex h-6 items-center rounded-chip px-2 text-[12px] font-semibold text-ink-2 ring-1 ring-inset ring-rule-2">In force</span>}
                    <span className="block text-[12.5px] text-ink-3 sm:hidden">{set.week_hours}h week</span>
                  </td>
                  <td className="num text-ink-2 max-sm:hidden">{set.week_hours}h</td>
                  <td className="num text-ink-2">{set.double_hours}h</td>
                  <td className="num text-ink-2">{set.triple_hours}h</td>
                  <td className="num text-ink-2 max-md:hidden">{set.day_hours}h</td>
                  <td className="num text-ink-2 max-md:hidden">{set.week_days}</td>
                  <td className="w-px whitespace-nowrap text-right">
                    <button type="button" className={`btn-text ${ROW_ACTION}`} aria-label={`Edit the limits from ${from}`} onClick={() => onEdit(set)}>
                      <Icon name="edit" className="h-4 w-4" /><span className="max-sm:sr-only">Edit</span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

// A set of limits from a date: a new one, or a correction. Two sets can't start on one date.
export function LimitsPanel({ set, onSaved, onClose }) {
  const id = useId();
  const [values, setValues] = useState(() => ({
    starts_on: set?.starts_on ?? '',
    ...Object.fromEntries(FIELDS.map(field => [field.name, set ? String(set[field.name]) : ''])),
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const numbers = Object.fromEntries(FIELDS.map(field => [field.name, Number(values[field.name])]));
  const valid = !!values.starts_on && FIELDS.every(field => values[field.name].trim() !== '' && Number.isInteger(numbers[field.name])
    && numbers[field.name] >= field.min && numbers[field.name] <= field.max);

  async function submit(event) {
    event.preventDefault();
    if (busy || !valid) return;
    setBusy(true);
    setError('');
    try {
      const { limits } = await saveOvertimeLimits(set?.id, { starts_on: values.starts_on, ...numbers });
      await onSaved(limits);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog size="panel" title={set ? 'Edit overtime limits' : 'Add overtime limits'} description="As the law sets them, from the date they start." onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody>
          <fieldset disabled={busy} className="space-y-5">
            <div>
              <label className="block">
                <span className="field-label">Starts on</span>
                <input type="date" required min="2000-01-01" max="2100-12-31" className="input-field" value={values.starts_on} aria-describedby={`${id}-start-hint`}
                  onChange={event => setValues(current => ({ ...current, starts_on: event.target.value }))} />
              </label>
              <p id={`${id}-start-hint`} className={HINT}>Each week uses the limits in force on its Monday.</p>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-4">
              {FIELDS.map(field => (
                <div key={field.name} className="min-w-0">
                  <label className="block">
                    <span className="field-label">{field.label}</span>
                    <input type="number" inputMode="numeric" required step={1} min={field.min} max={field.max} className="input-field" value={values[field.name]}
                      aria-describedby={`${id}-${field.name}-hint`} onChange={event => setValues(current => ({ ...current, [field.name]: event.target.value }))} />
                  </label>
                  <p id={`${id}-${field.name}-hint`} className={HINT}>{field.note}</p>
                </div>
              ))}
            </div>
            <Alert tone="info">Overtime already logged splits again at once, week by week.</Alert>
          </fieldset>
          {error && <Alert className="mt-5">{error}</Alert>}
        </DialogBody>
        <DialogFooter>
          <button type="button" className="btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy || !valid}>{busy ? 'Saving…' : 'Save limits'}</button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

// How the company saves overtime as time off: at the pay rate, hour for hour, or not at all.
export function SavingPanel({ saving, onSaved, onClose }) {
  const id = useId();
  const [choice, setChoice] = useState(saving);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await saveTimeOffPolicy({ overtime_saving: choice });
      await onSaved(choice);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog size="panel" title="Overtime saved as time off" description="Whether people can save overtime as banked time, and at what rate." onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="space-y-5">
          <fieldset disabled={busy}>
            <legend className="sr-only">Overtime saved as time off</legend>
            <div className="grid gap-2">
              {Object.entries(SAVING).map(([value, option]) => (
                <Choice key={value} name={`${id}-saving`} checked={choice === value} onSelect={() => setChoice(value)} className={TILE}>
                  <span className="text-sm font-semibold text-ink">{option.name}</span>
                  <span className="text-[12.5px] leading-snug text-ink-3">{option.note}</span>
                </Choice>
              ))}
            </div>
          </fieldset>
          <Alert tone="info">
            The Ley Federal del Trabajo pays overtime at double or triple and doesn’t provide for time off instead, so saving it is a company arrangement:
            check it with whoever handles your payroll. Overtime already saved keeps the rate it was saved at.
          </Alert>
          {error && <Alert>{error}</Alert>}
        </DialogBody>
        <DialogFooter>
          <button type="button" className="btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy || choice === saving}>{busy ? 'Saving…' : 'Save'}</button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

// Work logged on official rest days in the last year, which article 75 pays at double on top of
// the day's pay, so payroll can include it.
export function RestDayWorkSection({ days }) {
  const id = useId();
  return (
    <section aria-labelledby={`${id}-title`} aria-describedby={`${id}-note`}>
      <div className="mb-2 min-w-0">
        <h2 id={`${id}-title`} className="font-heading text-[21px] font-semibold leading-tight text-ink">Work on official rest days</h2>
        <p id={`${id}-note`} className="mt-0.5 text-[13px] text-ink-3">From logged tasks in the last year. Article 75 pays it at double, on top of the day’s pay.</p>
      </div>
      {!days.length ? (
        <p className="border-t-2 border-ink py-6 text-center text-sm font-medium text-ink-2">Nobody logged work on an official rest day in the last year.</p>
      ) : (
        <table className="data-table">
          <caption className="sr-only">Work on official rest days</caption>
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col">Date</th>
              <th scope="col" className="max-sm:hidden">Rest day</th>
              <th scope="col" className="num">Logged</th>
            </tr>
          </thead>
          <tbody>
            {days.map(day => (
              <tr key={`${day.user_id}-${day.date}`}>
                <td><PersonName name={day.person} /></td>
                <td className="whitespace-nowrap text-ink-2">
                  {dateText(day.date, { month: 'short' })}
                  <span className="block text-[12.5px] text-ink-3 sm:hidden">{day.name}</span>
                </td>
                <td className="text-ink-2 max-sm:hidden">{day.name}</td>
                <td className="num whitespace-nowrap font-semibold text-ink">{fmtDuration(day.minutes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
