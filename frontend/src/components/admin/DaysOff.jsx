import { useId, useState } from 'react';
import { addDaysOff } from '../../api/timeOff.js';
import { addDays } from '../../utils/format.js';
import { DAY_OFF_KINDS, dateText, dayCount } from '../../utils/timeOff.js';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import Choice, { SEGMENT, Segments } from '../ui/Choice.jsx';
import Dialog, { DialogBody, DialogFooter } from '../ui/Dialog.jsx';

const HINT = 'mt-1.5 block text-[12.5px] leading-snug text-ink-3';
const ERROR_HINT = 'mt-1.5 block text-[12.5px] font-medium leading-snug text-danger';
// On phones the row's actions show only their icons, as square touch targets.
const ROW_ACTION = 'max-sm:h-11 max-sm:w-11 max-sm:justify-center max-sm:px-0';
const MOST = 31;
const PLACEHOLDERS = { company: 'Christmas Eve', election: 'Federal election' };

const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;

// The company's own days off and election days in two years, besides the official rest days,
// which Tracker already counts. Vacation on any of them gives the day back.
export function DaysOffSection({ daysOff, years, onAdd, onRemove }) {
  const id = useId();
  return (
    <section aria-labelledby={`${id}-title`} aria-describedby={`${id}-note`}>
      <div className="mb-2 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="font-heading text-[21px] font-semibold leading-tight text-ink">Days off</h2>
          <p id={`${id}-note`} className="mt-0.5 text-[13px] text-ink-3">The company’s own and election days, in {years.join(' and ')}. Official rest days are already counted.</p>
        </div>
        <button type="button" className="btn-outline min-h-9 gap-1.5 px-3 py-1.5 text-xs font-semibold" onClick={onAdd}><Icon name="plus" className="h-4 w-4" />Add day off</button>
      </div>
      {!daysOff.length ? (
        <p className="border-t-2 border-ink py-6 text-center text-sm font-medium text-ink-2">No days off added for {years.join(' or ')} yet.</p>
      ) : (
        <table className="data-table">
          <caption className="sr-only">Days off in {years.join(' and ')}</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Name</th>
              <th scope="col" className="max-sm:hidden">Kind</th>
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {daysOff.map(day => {
              const date = dateText(day.date, { weekday: 'short', month: 'short' });
              return (
                <tr key={day.id}>
                  <td className="whitespace-nowrap text-ink-2">{date}</td>
                  <td>
                    <span className="block break-words font-semibold text-ink">{day.name}</span>
                    <span className="block text-[12.5px] text-ink-3 sm:hidden">{DAY_OFF_KINDS[day.kind].name}</span>
                  </td>
                  <td className="text-ink-2 max-sm:hidden">{DAY_OFF_KINDS[day.kind].name}</td>
                  <td className="w-px whitespace-nowrap text-right">
                    <button type="button" className={`btn-text ${ROW_ACTION}`} aria-label={`Remove ${day.name}, ${date}`} onClick={() => onRemove(day)}>
                      <Icon name="trash" className="h-4 w-4" /><span className="max-sm:sr-only">Remove</span>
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

// A day off, or several in a row, with a name: the company's own, or an election day. Official
// rest days and dates that are already off are left out.
export function DayOffPanel({ onSaved, onClose }) {
  const id = useId();
  const [kind, setKind] = useState('company');
  const [name, setName] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const length = from && to && to >= from ? daysBetween(from, to) : 0;
  const tooLong = length > MOST;

  async function submit(event) {
    event.preventDefault();
    if (busy || !length || tooLong) return;
    setBusy(true);
    setError('');
    try {
      const { days_off: added } = await addDaysOff({ start_date: from, end_date: to, name: name.trim(), kind });
      const left = length - added.length;
      const what = added.length === 1 ? `${added[0].name}, ${dateText(added[0].date, { weekday: 'long' })}` : `${added[0].name}: ${dayCount(added.length)} off`;
      await onSaved(`Added ${what}.${left ? ` ${left === 1 ? 'One date was' : `${left} dates were`} already a day off.` : ''}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog size="panel" title="Add a day off" description="For everyone. Vacation on it gives the day back." onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody>
          <fieldset disabled={busy} className="space-y-5">
            <fieldset>
              <legend className="field-label">Kind</legend>
              <Segments>
                {Object.entries(DAY_OFF_KINDS).map(([value, option]) => (
                  <Choice key={value} name={`${id}-kind`} checked={kind === value} onSelect={() => setKind(value)} className={SEGMENT}>{option.name}</Choice>
                ))}
              </Segments>
            </fieldset>
            <label className="block">
              <span className="field-label">Name</span>
              <input required maxLength={80} className="input-field" placeholder={PLACEHOLDERS[kind]} value={name} onChange={event => setName(event.target.value)} />
            </label>
            <div>
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <label className="min-w-0">
                  <span className="field-label">First day</span>
                  <input type="date" required min="2000-01-01" max="2100-12-31" className="input-field px-2.5" value={from} aria-describedby={`${id}-dates-hint`}
                    onChange={event => { setFrom(event.target.value); if (!to || to < event.target.value) setTo(event.target.value); }} />
                </label>
                <label className="min-w-0">
                  <span className="field-label">Last day</span>
                  <input type="date" required min={from || '2000-01-01'} max={from ? addDays(from, MOST - 1) : '2100-12-31'} className="input-field px-2.5" value={to}
                    aria-describedby={`${id}-dates-hint`} onChange={event => setTo(event.target.value)} />
                </label>
              </div>
              <p id={`${id}-dates-hint`} className={tooLong ? ERROR_HINT : HINT}>
                {tooLong ? `That’s ${length} days. Add at most ${MOST} at a time.` : `The same day for one day off, or up to ${MOST} in a row.`}
              </p>
            </div>
            {kind === 'election' && <Alert tone="info">Article 74 makes the day of an ordinary election an official rest day. Electoral law sets the date each time.</Alert>}
          </fieldset>
          {error && <Alert className="mt-5">{error}</Alert>}
        </DialogBody>
        <DialogFooter>
          <button type="button" className="btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy || !name.trim() || !length || tooLong}>{busy ? 'Adding…' : 'Add day off'}</button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
