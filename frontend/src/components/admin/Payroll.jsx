import { useEffect, useId, useState } from 'react';
import { getPayroll, saveTimeOffPolicy } from '../../api/timeOff.js';
import { fmtDuration } from '../../utils/format.js';
import {
  ITEMS, PERIODS, detailsCsv, fileName, periodOf, periodProblem, shiftPeriod, summaryCsv,
} from '../../utils/payroll.js';
import { dayCount, rangeText } from '../../utils/timeOff.js';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import Choice, { SEGMENT, Segments, TILE } from '../ui/Choice.jsx';
import Dialog, { DialogBody, DialogFooter } from '../ui/Dialog.jsx';
import { PersonName } from '../ui/Person.jsx';

const HINT = 'mt-1.5 block text-[12.5px] leading-snug text-ink-3';
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// When the company pays the vacation premium of article 80, which the export counts in days.
export const PREMIUM = {
  when_taken: { name: 'When the days are taken', note: 'The export counts a premium day for each vacation day taken in the period' },
  on_anniversary: { name: 'On each anniversary', note: 'The export counts a year’s days on the date they arrive, for everyone still working here' },
};

// Saves a file made in the browser.
function save(name, contents) {
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/csv;charset=utf-8' }));
  const anchor = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// A figure in the table, or a dash for none, with a second line under it.
function Figure({ main, under }) {
  if (!main) return <><span aria-hidden="true" className="text-ink-3">—</span><span className="sr-only">None</span></>;
  return (
    <>
      <span className="block whitespace-nowrap font-semibold text-ink">{main}</span>
      {under && <span className="block whitespace-nowrap text-[12.5px] text-ink-3">{under}</span>}
    </>
  );
}

// Each of someone's figures in words, for the phone layout, where the columns don't fit.
function facts(person) {
  const { overtime, rest_day_work: rest, vacation, permissions, banked } = person;
  return [
    (overtime.double || overtime.triple) && [overtime.double && `${fmtDuration(overtime.double)} at double`, overtime.triple && `${fmtDuration(overtime.triple)} at triple`]
      .filter(Boolean).join(', '),
    overtime.saved && `${fmtDuration(overtime.saved)} of overtime saved, adding ${fmtDuration(overtime.banked)}`,
    rest.days && `${plural(rest.days, 'official rest day')} worked, ${fmtDuration(rest.minutes)}`,
    (vacation.days || vacation.premium_days) && [vacation.days && plural(vacation.days, 'vacation day'), vacation.premium_days && plural(vacation.premium_days, 'premium day')]
      .filter(Boolean).join(', '),
    permissions.paid_days && `${plural(permissions.paid_days, 'day')} of paid permission`,
    permissions.paid_minutes && `${fmtDuration(permissions.paid_minutes)} of paid permission`,
    permissions.unpaid_days && `${plural(permissions.unpaid_days, 'day')} of unpaid permission`,
    permissions.unpaid_minutes && `${fmtDuration(permissions.unpaid_minutes)} of unpaid permission`,
    banked.minutes && `${fmtDuration(banked.minutes)} of banked time taken`,
  ].filter(Boolean);
}

// Permissions in a cell: paid and unpaid, in days and hours.
function permissionText({ paid_days: paidDays, paid_minutes: paidMinutes, unpaid_days: unpaidDays, unpaid_minutes: unpaidMinutes }) {
  const amount = (days, minutes) => [days && dayCount(days), minutes && fmtDuration(minutes)].filter(Boolean).join(' + ');
  return [
    (paidDays || paidMinutes) && `${amount(paidDays, paidMinutes)} paid`,
    (unpaidDays || unpaidMinutes) && `${amount(unpaidDays, unpaidMinutes)} unpaid`,
  ].filter(Boolean);
}

// What an item comes to, in a few words.
function itemText(line) {
  const time = line.start_time ? `${line.start_time}–${line.end_time}` : null;
  switch (line.kind) {
    case 'overtime':
      return line.compensation === 'saved'
        ? `${fmtDuration(line.minutes)}, ${time}, saved as ${fmtDuration(line.banked)} of banked time`
        : `${fmtDuration(line.minutes)}, ${time}: ${fmtDuration(line.double)} at double${line.triple ? `, ${fmtDuration(line.triple)} at triple` : ''}`;
    case 'rest_day_work': return `${fmtDuration(line.minutes)} on ${line.name}`;
    case 'vacation': return [line.name, dayCount(line.days), line.premium_days && plural(line.premium_days, 'premium day')].filter(Boolean).join(', ');
    case 'premium': return `${plural(line.premium_days, 'premium day')} for year ${line.name.replace('Year ', '')} of service`;
    case 'permission': return [line.name, time, line.days ? dayCount(line.days) : fmtDuration(line.minutes), line.paid ? 'paid' : 'unpaid'].filter(Boolean).join(', ');
    default: return [time, line.days ? `${dayCount(line.days)}, ${fmtDuration(line.minutes)}` : fmtDuration(line.minutes)].filter(Boolean).join(', ');
  }
}

// What's waiting in the period, in words.
function waitingText({ requests, overtime }) {
  const items = [requests && plural(requests, 'request'), overtime && plural(overtime, 'entry of overtime', 'entries of overtime')].filter(Boolean);
  return `${items.join(' and ')} in this period ${requests + overtime === 1 ? 'waits' : 'wait'} for approval. The figures leave ${requests + overtime === 1 ? 'it' : 'them'} out until approved.`;
}

// What payroll needs for a pay period: everyone's approved overtime by rate, work on official
// rest days, vacation and premium days, permissions and banked time taken, as a table to check and
// two CSV files to import, a summary and every item. Fortnights run from the 1st to the 15th and
// from the 16th to the month's end.
export function PayrollSection({ today }) {
  const id = useId();
  const [kind, setKind] = useState('fortnight');
  const [period, setPeriod] = useState(() => periodOf('fortnight', today));
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const problem = kind === 'custom' ? periodProblem(period) : null;
  const choice = PERIODS.find(item => item.id === kind);

  // The last period's figures stay, dimmed, while the next one loads.
  useEffect(() => {
    if (problem) return undefined;
    let live = true;
    setResult(current => (current?.data ? { ...current, error: '' } : null));
    getPayroll(period)
      .then(data => { if (live) setResult({ data, error: '' }); })
      .catch(err => { if (live) setResult({ data: null, error: err.message }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period.from, period.to, problem, attempt]);

  const choose = (next) => {
    setKind(next);
    if (next !== 'custom') setPeriod(periodOf(next, period.from));
  };
  const data = problem ? null : result?.data ?? null;
  const ready = !!data && data.from === period.from && data.to === period.to;
  const waiting = data ? data.waiting.requests + data.waiting.overtime : 0;

  return (
    <section aria-labelledby={`${id}-title`} aria-describedby={`${id}-note`}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="font-heading text-[21px] font-semibold leading-tight text-ink">Payroll</h2>
          <p id={`${id}-note`} className="mt-0.5 text-[13px] text-ink-3">
            Approved overtime by rate, work on official rest days, vacation and premium days, permissions and banked time taken, by person.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-outline min-h-9 gap-1.5 px-3 py-1.5 text-xs font-semibold" disabled={!ready}
            onClick={() => save(fileName('summary', data), summaryCsv(data))}>
            <Icon name="download" className="h-4 w-4" />Download summary
          </button>
          <button type="button" className="btn-outline min-h-9 gap-1.5 px-3 py-1.5 text-xs font-semibold" disabled={!ready}
            onClick={() => save(fileName('details', data), detailsCsv(data))}>
            <Icon name="download" className="h-4 w-4" />Download each item
          </button>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <fieldset>
          <legend className="sr-only">Pay period</legend>
          <Segments className="max-sm:flex max-sm:w-full">
            {PERIODS.map(option => (
              <Choice key={option.id} name={`${id}-period`} checked={kind === option.id} onSelect={() => choose(option.id)}
                className={`${SEGMENT} h-8 px-3 max-sm:h-9 max-sm:flex-1 max-sm:justify-center`}>{option.label}</Choice>
            ))}
          </Segments>
        </fieldset>
        {kind === 'custom' ? (
          <div className="flex flex-wrap items-end gap-2">
            <label className="w-[9.5rem]">
              <span className="field-label">From</span>
              <input type="date" required min="2000-01-01" max="2100-12-31" className="input-field" value={period.from}
                onChange={event => setPeriod(current => ({ ...current, from: event.target.value }))} />
            </label>
            <label className="w-[9.5rem]">
              <span className="field-label">To</span>
              <input type="date" required min="2000-01-01" max="2100-12-31" className="input-field" value={period.to}
                aria-describedby={problem ? `${id}-problem` : undefined}
                onChange={event => setPeriod(current => ({ ...current, to: event.target.value }))} />
            </label>
            {problem && <p id={`${id}-problem`} className="pb-2.5 text-[12.5px] font-medium text-danger">{problem}</p>}
          </div>
        ) : (
          <div className="flex items-center gap-1 max-sm:w-full max-sm:justify-between">
            <button type="button" className="btn-quiet px-2.5" aria-label={`Previous ${choice.label.toLowerCase()}`} onClick={() => setPeriod(shiftPeriod(kind, period, -1))}>
              <Icon name="chevronLeft" className="h-[18px] w-[18px]" />
            </button>
            <p aria-live="polite" className="min-w-[12rem] text-center text-sm font-semibold text-ink">{rangeText(period.from, period.to, { month: 'long' })}</p>
            <button type="button" className="btn-quiet px-2.5" aria-label={`Next ${choice.label.toLowerCase()}`} onClick={() => setPeriod(shiftPeriod(kind, period, 1))}>
              <Icon name="chevronRight" className="h-[18px] w-[18px]" />
            </button>
          </div>
        )}
      </div>

      {result?.error && (
        <Alert action={<button type="button" className="btn-outline min-h-9 px-3 py-1.5 text-xs" onClick={() => setAttempt(value => value + 1)}>Try again</button>}>{result.error}</Alert>
      )}
      {!problem && !result?.error && !data && <p role="status" className="border-t-2 border-ink py-6 text-center text-sm text-ink-3">Loading payroll…</p>}
      {data && (
        <div aria-busy={!ready} className={`transition-opacity ${ready ? '' : 'opacity-60'}`}>
          {waiting > 0 && <Alert tone="warn" className="mb-3">{waitingText(data.waiting)}</Alert>}
          <table className="data-table">
            <caption className="sr-only">Payroll from {rangeText(data.from, data.to, { month: 'long' })}</caption>
            <thead>
              <tr>
                <th scope="col">Person</th>
                <th scope="col" className="max-sm:hidden">Double pay</th>
                <th scope="col" className="max-sm:hidden">Triple pay</th>
                <th scope="col" className="max-lg:hidden">Saved overtime</th>
                <th scope="col" className="max-lg:hidden">Rest days worked</th>
                <th scope="col" className="max-sm:hidden">Vacation</th>
                <th scope="col" className="max-md:hidden">Permissions</th>
                <th scope="col" className="max-md:hidden">Banked time</th>
              </tr>
            </thead>
            <tbody>
              {data.people.map(person => {
                const { overtime, rest_day_work: rest, vacation, banked } = person;
                const permissions = permissionText(person.permissions);
                const list = facts(person);
                return (
                  <tr key={person.id}>
                    <td>
                      <PersonName name={person.name}>
                        {person.name}
                        {!person.active && <span className="ml-2 inline-flex h-6 items-center rounded-chip px-2 align-[1px] text-[12px] font-semibold text-ink-2 ring-1 ring-inset ring-rule-2">Deactivated</span>}
                      </PersonName>
                      <span className="mt-1.5 flex flex-col gap-0.5 pl-[42px] text-[13px] text-ink-2 sm:hidden">
                        {list.length ? list.map(fact => <span key={fact}>{fact}</span>) : <span className="text-ink-3">Nothing approved</span>}
                      </span>
                    </td>
                    <td className="max-sm:hidden"><Figure main={overtime.double && fmtDuration(overtime.double)} under={plural(overtime.double_days, 'day')} /></td>
                    <td className="max-sm:hidden"><Figure main={overtime.triple && fmtDuration(overtime.triple)} under={plural(overtime.triple_days, 'day')} /></td>
                    <td className="max-lg:hidden"><Figure main={overtime.saved && fmtDuration(overtime.saved)} under={`adds ${fmtDuration(overtime.banked)}`} /></td>
                    <td className="max-lg:hidden"><Figure main={rest.days && dayCount(rest.days)} under={fmtDuration(rest.minutes)} /></td>
                    <td className="max-sm:hidden">
                      <Figure main={(vacation.days || vacation.premium_days) && dayCount(vacation.days)} under={plural(vacation.premium_days, 'premium day')} />
                    </td>
                    <td className="max-md:hidden"><Figure main={permissions[0]} under={permissions[1]} /></td>
                    <td className="max-md:hidden"><Figure main={banked.minutes && fmtDuration(banked.minutes)} under={banked.days ? `${dayCount(banked.days)} whole` : null} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!data.people.length && <p className="py-6 text-center text-sm font-medium text-ink-2">No administrators or employees yet.</p>}
          <p className="mt-3 text-[13px] text-ink-3">
            Premium days are counted {data.vacation_premium === 'on_anniversary' ? 'on each anniversary, for the year’s days' : 'as vacation days are taken'}, as the policy below says.
            Only what’s approved counts.
          </p>
          {data.lines.length > 0 && (
            <details className="group mt-4">
              <summary className="btn-text -ml-2.5 w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                <Icon name="chevronDown" className="h-4 w-4 -rotate-90 transition-transform group-open:rotate-0" />
                Each item ({data.lines.length})
              </summary>
              <table className="data-table mt-2 [&_td]:h-auto [&_td]:py-2">
                <caption className="sr-only">Each item from {rangeText(data.from, data.to, { month: 'long' })}</caption>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Person</th>
                    <th scope="col">Item</th>
                    <th scope="col" className="max-sm:hidden">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {data.lines.map(line => (
                    <tr key={`${line.user_id}-${line.kind}-${line.from}-${line.start_time ?? ''}-${line.name ?? ''}`}>
                      <td className="whitespace-nowrap text-ink-2">{rangeText(line.from, line.to, { year: false })}</td>
                      <td className="text-ink">{line.person}</td>
                      <td>
                        <span className="block font-semibold text-ink">{ITEMS[line.kind]}</span>
                        <span className="block text-[12.5px] text-ink-3 sm:hidden">{itemText(line)}</span>
                      </td>
                      <td className="text-ink-2 max-sm:hidden">{itemText(line)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

// When the company pays the vacation premium, which decides the premium days the export counts.
export function PremiumPanel({ premium, onSaved, onClose }) {
  const id = useId();
  const [choice, setChoice] = useState(premium);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await saveTimeOffPolicy({ vacation_premium: choice });
      await onSaved(choice);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog size="panel" title="Vacation premium" description="When the company pays it, so the payroll export counts its days then." onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="space-y-5">
          <fieldset disabled={busy}>
            <legend className="sr-only">Vacation premium</legend>
            <div className="grid gap-2">
              {Object.entries(PREMIUM).map(([value, option]) => (
                <Choice key={value} name={`${id}-premium`} checked={choice === value} onSelect={() => setChoice(value)} className={TILE}>
                  <span className="text-sm font-semibold text-ink">{option.name}</span>
                  <span className="text-[12.5px] leading-snug text-ink-3">{option.note}</span>
                </Choice>
              ))}
            </div>
          </fieldset>
          <Alert tone="info">
            Article 80 sets the premium at no less than 25% of the wages for the vacation days. Tracker counts the days; payroll works out the amount.
          </Alert>
          {error && <Alert>{error}</Alert>}
        </DialogBody>
        <DialogFooter>
          <button type="button" className="btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy || choice === premium}>{busy ? 'Saving…' : 'Save'}</button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

// The employer's name, as the yearly statements show it. Empty leaves it off.
export function EmployerPanel({ employer, onSaved, onClose }) {
  const id = useId();
  const [name, setName] = useState(employer ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await saveTimeOffPolicy({ employer: name.trim() });
      await onSaved(name.trim());
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog size="panel" title="Employer’s name" description="As the yearly statements of vacation days show it." onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="space-y-5">
          <div>
            <label className="block">
              <span className="field-label">Name</span>
              <input maxLength={120} className="input-field" value={name} disabled={busy} placeholder="Ejemplo Consultores S.C."
                onChange={event => setName(event.target.value)} aria-describedby={`${id}-hint`} />
            </label>
            <p id={`${id}-hint`} className={HINT}>The company’s legal name, its razón social. Leave it empty to print the statements without it.</p>
          </div>
          {error && <Alert>{error}</Alert>}
        </DialogBody>
        <DialogFooter>
          <button type="button" className="btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy || name.trim() === (employer ?? '')}>{busy ? 'Saving…' : 'Save'}</button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
