import { useEffect, useId, useState } from 'react';
import {
  adjustVacation, getTimeOffSummary, listDaysOff, listTimeOffKinds, listTimeOffPeople, saveEmployment, saveTimeOffPolicy,
} from '../../api/timeOff.js';
import { addDays, fmtDuration } from '../../utils/format.js';
import {
  RULES, WEEKDAYS, dateText, dayCount, dueState, durationText, savingText, serviceText, signedDays, workDaysText,
} from '../../utils/timeOff.js';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import Choice, { SEGMENT, Segments, TILE } from '../ui/Choice.jsx';
import Dialog, { DialogBody, DialogFooter } from '../ui/Dialog.jsx';
import { PersonName } from '../ui/Person.jsx';
import { DaysOffSection } from './DaysOff.jsx';
import { LimitsSection, RestDayWorkSection, weekLimitText } from './Overtime.jsx';
import { KindsSection } from './PermissionKinds.jsx';
import WaitingRequests from './WaitingRequests.jsx';

const FOCUS = 'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-signal';
const HINT = 'mt-1.5 block text-[12.5px] leading-snug text-ink-3';
// On phones the row's actions show only their icons, as square touch targets.
const ROW_ACTION = 'max-sm:h-11 max-sm:w-11 max-sm:justify-center max-sm:px-0';

const ruleText = (rule) => `${RULES[rule].name}, ${RULES[rule].note}`;

// A warning when someone's oldest days are due soon or overdue.
function DueWarning({ vacation, today }) {
  const due = vacation.due[0] && dueState(vacation.due[0].use_by, today).state;
  if (due !== 'soon' && due !== 'past') return null;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-[12.5px] font-medium text-warn">
      <Icon name="alert" className="h-4 w-4" />{due === 'past' ? 'Overdue' : `Due ${dateText(vacation.due[0].use_by, { month: 'short', year: false })}`}
    </span>
  );
}

// Someone's banked time left, and what's asked for.
function BankLeft({ bank }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={`font-semibold ${bank.left < 0 ? 'text-danger' : 'text-ink'}`}>{durationText(bank.left)}</span>
      {bank.requested > 0 && <span className="text-ink-3">{fmtDuration(bank.requested)} requested</span>}
    </span>
  );
}

// What a person has left, out of this year's days.
function VacationLeft({ vacation, today }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className="font-semibold text-ink">{vacation.left}</span>
      {vacation.current && <span className="text-ink-3">of {vacation.current.days}</span>}
      <DueWarning vacation={vacation} today={today} />
    </span>
  );
}

// Everyone's details and balance, the kinds of permission, and the days off this year and next.
async function loadTimeOff() {
  const [people, kinds] = await Promise.all([listTimeOffPeople(), listTimeOffKinds({ all: true })]);
  const year = Number(people.today.slice(0, 4));
  const years = [year, year + 1];
  const daysOff = await Promise.all(years.map(listDaysOff));
  return { ...people, kinds: kinds.kinds, years, daysOff: daysOff.flatMap(result => result.days_off) };
}

// Requests and overtime waiting for approval, everyone's start date, working days, rule, balance
// and banked time, work on official rest days, the company's days off, the kinds of permission,
// the policy and the law's overtime limits. Changing a balance means adding an adjustment with a
// reason, so it can always be explained. `waiting` comes from the page, which shows how many
// items there are on the tab.
export default function TimeOffTab({
  revision, waiting, deciding, onDecide, onDecideOvertime, onEdit, onAdjust, onPolicy, onSaving, onLimits, onAddDayOff, onRemoveDayOff, onEditKind,
}) {
  const id = useId();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setError('');
    loadTimeOff().then(result => { if (live) setData(result); }).catch(err => { if (live) setError(err.message); });
    return () => { live = false; };
  }, [revision, attempt]);

  if (error) {
    return <Alert action={<button type="button" className="btn-outline min-h-9 px-3 py-1.5 text-xs" onClick={() => setAttempt(value => value + 1)}>Try again</button>}>{error}</Alert>;
  }
  if (!data) return <p role="status" className="py-10 text-center text-sm text-ink-3">Loading time off…</p>;

  const { people, today } = data;
  const companyRule = data.company_rule;
  const exceptions = people.filter(person => person.employment && person.employment.rule !== companyRule).length;
  const missing = people.filter(person => !person.employment).length;
  const context = { companyRule, today };
  const limits = data.overtime_limits ?? [];
  const saving = data.overtime_saving ?? 'pay_rate';

  return (
    <div className="space-y-8">
      <WaitingRequests requests={waiting?.requests ?? null} overtime={waiting?.overtime ?? null} deciding={deciding} onDecide={onDecide} onDecideOvertime={onDecideOvertime} />

      <section aria-labelledby={`${id}-people`}>
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id={`${id}-people`} className="font-heading text-[21px] font-semibold leading-tight text-ink">People</h2>
          {missing > 0 && <p className="text-[13px] text-ink-3">{missing === 1 ? '1 person needs' : `${missing} people need`} a start date</p>}
        </div>
        <table className="data-table">
          <caption className="sr-only">Start dates and vacation days</caption>
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col" className="max-sm:hidden">Started</th>
              <th scope="col" className="max-lg:hidden">Service</th>
              <th scope="col" className="max-md:hidden">Vacation days start</th>
              <th scope="col" className="max-lg:hidden">Works</th>
              <th scope="col" className="max-sm:hidden">Vacation left</th>
              <th scope="col" className="max-sm:hidden">Banked time</th>
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {people.map(person => {
              const { employment, vacation } = person;
              const own = employment && employment.rule !== companyRule;
              return (
                <tr key={person.id}>
                  <td>
                    <PersonName name={person.name} />
                    <span className="mt-1.5 flex flex-col gap-0.5 pl-[42px] text-[13px] text-ink-2 sm:hidden">
                      {employment ? (
                        <>
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">{dayCount(vacation.left)} left<DueWarning vacation={vacation} today={today} /></span>
                          <span>Started {dateText(employment.start_date, { month: 'short' })}</span>
                        </>
                      ) : 'No start date yet'}
                      {person.bank && (person.bank.left !== 0 || person.bank.requested > 0) && <span>{durationText(person.bank.left)} of banked time</span>}
                    </span>
                  </td>
                  {employment ? (
                    <>
                      <td className="whitespace-nowrap text-ink-2 max-sm:hidden">{dateText(employment.start_date, { month: 'short' })}</td>
                      <td className="whitespace-nowrap text-ink-2 max-lg:hidden">{employment.start_date > today ? 'Not started' : serviceText(employment.service)}</td>
                      <td className="text-ink-2 max-md:hidden">
                        {RULES[employment.rule].name}
                        {own && <span className="ml-2 inline-flex h-6 items-center rounded-chip px-2 text-[12px] font-semibold text-ink-2 ring-1 ring-inset ring-rule-2">Own rule</span>}
                      </td>
                      <td className="whitespace-nowrap text-ink-2 max-lg:hidden">{workDaysText(employment.work_days, { short: true })} · {fmtDuration(employment.day_minutes ?? 480)}</td>
                      <td className="max-sm:hidden"><VacationLeft vacation={vacation} today={today} /></td>
                    </>
                  ) : (
                    // One cell per column, hidden at the same widths, so the actions stay in line.
                    <>
                      <td className="whitespace-nowrap text-ink-3 max-sm:hidden">No start date yet</td>
                      <td className="max-lg:hidden" />
                      <td className="max-md:hidden" />
                      <td className="max-lg:hidden" />
                      <td className="max-sm:hidden" />
                    </>
                  )}
                  <td className="max-sm:hidden">{person.bank && <BankLeft bank={person.bank} />}</td>
                  <td className="w-px whitespace-nowrap text-right">
                    {employment ? (
                      <>
                        <button type="button" className={`btn-text ${ROW_ACTION}`} aria-label={`Edit details for ${person.name}`} onClick={() => onEdit(person, context)}>
                          <Icon name="edit" className="h-4 w-4" /><span className="max-sm:sr-only">Edit</span>
                        </button>
                        <button type="button" className={`btn-text ${ROW_ACTION}`} aria-label={`Adjust vacation days for ${person.name}`} onClick={() => onAdjust(person, context)}>
                          <Icon name="settings" className="h-4 w-4" /><span className="max-sm:sr-only">Adjust</span>
                        </button>
                      </>
                    ) : (
                      <button type="button" className="btn-text" aria-label={`Add a start date for ${person.name}`} onClick={() => onEdit(person, context)}>
                        <Icon name="plus" className="h-4 w-4" />Add start date
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!people.length && <p className="py-8 text-center text-sm font-medium text-ink-2">No administrators or employees yet.</p>}
      </section>

      <RestDayWorkSection days={data.rest_day_work ?? []} />
      <DaysOffSection daysOff={data.daysOff} years={data.years} onAdd={onAddDayOff} onRemove={onRemoveDayOff} />
      <KindsSection kinds={data.kinds} onAdd={() => onEditKind(null)} onEdit={onEditKind} />

      <section aria-labelledby={`${id}-policy`}>
        <h2 id={`${id}-policy`} className="font-heading text-[21px] font-semibold leading-tight text-ink">Policy</h2>
        <dl className="mt-2 border-t-2 border-ink text-sm">
          <div className="grid gap-x-6 gap-y-1 border-b border-rule py-3 sm:grid-cols-[200px_minmax(0,1fr)_auto] sm:items-center">
            <dt className="font-semibold text-ink">Vacation days start</dt>
            <dd className="text-ink-2">
              {ruleText(companyRule)}
              {exceptions > 0 && <span className="text-ink-3"> · {exceptions === 1 ? '1 person has' : `${exceptions} people have`} their own rule</span>}
            </dd>
            <dd><button type="button" className="btn-text -ml-2.5 sm:ml-0" aria-label="Change when vacation days start" onClick={() => onPolicy(context)}><Icon name="edit" className="h-4 w-4" />Change</button></dd>
          </div>
          <div className="grid gap-x-6 gap-y-1 border-b border-rule py-3 sm:grid-cols-[200px_minmax(0,1fr)_auto]">
            <dt className="font-semibold text-ink">Unused days</dt>
            <dd className="text-ink-2">Kept, with a warning as the six months after each anniversary run out (article 81)</dd>
          </div>
          <div className="grid gap-x-6 gap-y-1 border-b border-rule py-3 sm:grid-cols-[200px_minmax(0,1fr)_auto]">
            <dt className="font-semibold text-ink">Approvals</dt>
            <dd className="text-ink-2">An administrator approves requests and overtime</dd>
          </div>
          <div className="grid gap-x-6 gap-y-1 border-b border-rule py-3 sm:grid-cols-[200px_minmax(0,1fr)_auto] sm:items-center">
            <dt className="font-semibold text-ink">Overtime saved as time off</dt>
            <dd className="text-ink-2">{savingText(saving)}</dd>
            <dd><button type="button" className="btn-text -ml-2.5 sm:ml-0" aria-label="Change how overtime is saved as time off" onClick={() => onSaving(saving)}><Icon name="edit" className="h-4 w-4" />Change</button></dd>
          </div>
          <div className="grid gap-x-6 gap-y-1 border-b border-rule py-3 sm:grid-cols-[200px_minmax(0,1fr)_auto]">
            <dt className="font-semibold text-ink">Weekly limit</dt>
            <dd className="text-ink-2">{weekLimitText(limits, today)}</dd>
          </div>
        </dl>
      </section>

      <LimitsSection limits={limits} today={today} onAdd={() => onLimits(null)} onEdit={onLimits} />
    </div>
  );
}

// The rule for when vacation days start, as tiles: the law, or a year ahead. `company` adds a
// first tile that follows the company's rule.
function RuleTiles({ name, value, onChange, company, disabled }) {
  const options = [
    ...(company ? [{ id: '', title: `The company’s rule: ${RULES[company].name.toLowerCase()}`, note: 'Changes when the company’s rule does' }] : []),
    { id: 'after_year', title: 'After one year, as the law says', note: 'Each year’s days arrive when it’s complete: 12 on the first anniversary, 14 on the second, and so on' },
    { id: 'from_start', title: 'From the first day, a year ahead', note: '12 days on the start date, 14 on the first anniversary, and so on. More generous than the law, which is allowed' },
  ];
  return (
    <div className="grid gap-2">
      {options.map(option => (
        <Choice key={option.id || 'company'} name={name} checked={value === option.id} onSelect={() => onChange(option.id)} className={`${TILE} ${disabled ? 'pointer-events-none opacity-60' : ''}`}>
          <span className="text-sm font-semibold text-ink">{option.title}</span>
          <span className="text-[12.5px] leading-snug text-ink-3">{option.note}</span>
        </Choice>
      ))}
    </div>
  );
}

// The working day's usual lengths by shift, article 61's most.
const SHIFTS = [
  { minutes: 480, label: '8 hours, a day shift' },
  { minutes: 450, label: '7½ hours, a mixed shift' },
  { minutes: 420, label: '7 hours, a night shift' },
];

// Someone's start date, working days, the length of their working day and their rule, in the side
// panel.
export function EmploymentPanel({ person, companyRule, today, onSaved, onClose }) {
  const id = useId();
  const saved = person.employment;
  const [start, setStart] = useState(saved?.start_date ?? '');
  const [workDays, setWorkDays] = useState(saved?.work_days ?? [1, 2, 3, 4, 5]);
  const savedMinutes = saved?.day_minutes ?? 480;
  const [shift, setShift] = useState(SHIFTS.some(item => item.minutes === savedMinutes) ? String(savedMinutes) : 'other');
  const [hours, setHours] = useState(String(savedMinutes / 60));
  const [rule, setRule] = useState(saved?.vacation_rule ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const latest = addDays(today, 365);
  const toggle = (day) => setWorkDays(days => (days.includes(day) ? days.filter(value => value !== day) : [...days, day].sort((a, b) => a - b)));
  // Another length is in hours, in quarters of an hour from 1 to 12.
  const dayMinutes = shift === 'other' ? Math.round(Number(hours) * 60) : Number(shift);
  const lengthValid = Number.isInteger(dayMinutes) && dayMinutes >= 60 && dayMinutes <= 720 && dayMinutes % 15 === 0 && hours.trim() !== '';

  async function submit(event) {
    event.preventDefault();
    if (busy || !lengthValid) return;
    setBusy(true);
    setError('');
    try {
      await saveEmployment(person.id, { start_date: start, work_days: workDays, day_minutes: dayMinutes, vacation_rule: rule || null });
      await onSaved(person);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog size="panel" title={saved ? 'Edit time off details' : 'Add a start date'} description={person.name} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody>
          <fieldset disabled={busy} className="space-y-6">
            <div>
              <label className="block">
                <span className="field-label">Start date</span>
                <input type="date" required min="1950-01-01" max={latest} className="input-field" value={start} onChange={event => setStart(event.target.value)} aria-describedby={`${id}-start-hint`} />
              </label>
              <p id={`${id}-start-hint`} className={HINT}>The day they started working for the company, their fecha de ingreso. Vacation days count from it.</p>
            </div>
            <fieldset aria-describedby={`${id}-days-hint`}>
              <legend className="field-label">Working days</legend>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((name, index) => {
                  const day = index + 1;
                  return (
                    <label key={name} className={`relative inline-flex h-9 min-w-[52px] cursor-pointer items-center justify-center rounded-control px-3 text-sm font-medium text-ink-2 ring-1 ring-inset ring-rule-2 transition-colors hover:text-ink has-[:checked]:bg-ink has-[:checked]:font-semibold has-[:checked]:text-canvas has-[:checked]:ring-ink ${FOCUS}`}>
                      <input type="checkbox" className="sr-only" aria-label={name} checked={workDays.includes(day)} onChange={() => toggle(day)} />
                      <span aria-hidden="true">{name.slice(0, 3)}</span>
                    </label>
                  );
                })}
              </div>
              <p id={`${id}-days-hint`} className={HINT}>{workDays.length ? `${workDaysText(workDays)}. The other days show as days off on their calendar.` : 'Choose at least one working day.'}</p>
            </fieldset>
            <div>
              <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_120px] sm:gap-3">
                <label className="min-w-0">
                  <span className="field-label">Working day</span>
                  <span className="relative flex items-center">
                    <select className="input-field appearance-none pr-9" value={shift} aria-describedby={`${id}-length-hint`}
                      onChange={event => { setShift(event.target.value); if (event.target.value !== 'other') setHours(String(Number(event.target.value) / 60)); }}>
                      {SHIFTS.map(item => <option key={item.minutes} value={item.minutes}>{item.label}</option>)}
                      <option value="other">Another length</option>
                    </select>
                    <Icon name="chevronDown" className="pointer-events-none absolute right-3 h-4 w-4 text-ink-3" />
                  </span>
                </label>
                {shift === 'other' && (
                  <label className="min-w-0">
                    <span className="field-label">Hours</span>
                    <input type="number" inputMode="decimal" required step={0.25} min={1} max={12} className="input-field" value={hours}
                      aria-describedby={`${id}-length-hint`} onChange={event => setHours(event.target.value)} />
                  </label>
                )}
              </div>
              <p id={`${id}-length-hint`} className={`${HINT} ${shift === 'other' && !lengthValid ? '!text-danger font-medium' : ''}`}>
                {shift === 'other' && !lengthValid ? 'Choose from 1 to 12 hours, in quarters of an hour.'
                  : 'Overtime counts from the end of the working day, and a whole day of banked time is this long. The law allows at most 8 hours by day, 7 by night and 7½ for a mixed shift (article 61).'}
              </p>
            </div>
            <fieldset>
              <legend className="field-label">Vacation days start</legend>
              <RuleTiles name={`${id}-rule`} value={rule} onChange={setRule} company={companyRule} />
            </fieldset>
          </fieldset>
          {error && <Alert className="mt-5">{error}</Alert>}
        </DialogBody>
        <DialogFooter>
          <button type="button" className="btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy || !start || !workDays.length || !lengthValid}>{busy ? 'Saving…' : 'Save details'}</button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

const CHANGES = [
  { id: 'remove', label: 'Take away' },
  { id: 'add', label: 'Add' },
  { id: 'set', label: 'Set what’s left' },
];

// Days added to or taken away from someone's balance, or the balance set, with a date and a
// reason they see. Adjustments stay: a mistake is undone with an opposite one.
export function AdjustPanel({ person, today, onSaved, onClose }) {
  const id = useId();
  const first = person.name.split(' ')[0];
  const [history, setHistory] = useState(null);
  const [change, setChange] = useState('remove');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [left, setLeft] = useState(person.vacation.left);

  useEffect(() => {
    let live = true;
    getTimeOffSummary(person.id).then(summary => {
      if (!live) return;
      setHistory(summary.adjustments);
      setLeft(summary.vacation.left);
    }).catch(() => { if (live) setHistory([]); });
    return () => { live = false; };
  }, [person.id]);

  const number = Number(amount);
  const whole = amount.trim() !== '' && Number.isInteger(number);
  const days = change === 'remove' ? -number : change === 'add' ? number : number - left;
  const valid = whole && (change === 'set' ? number >= -999 && number <= 999 && days !== 0 : number >= 1 && number <= 999);

  async function submit(event) {
    event.preventDefault();
    if (busy || !valid) return;
    setBusy(true);
    setError('');
    try {
      const body = change === 'set' ? { left: number } : { days };
      await adjustVacation(person.id, { ...body, effective_date: date, reason: reason.trim() });
      await onSaved(person);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  let preview = `${first} has ${dayCount(left)} left.`;
  if (valid) preview = `${change === 'set' ? `Records ${signedDays(days)} ${Math.abs(days) === 1 ? 'day' : 'days'}, so ${first}` : `${first}`} will have ${dayCount(left + days)} left.`;
  else if (whole && change === 'set' && days === 0) preview = `${first} already has ${dayCount(left)} left.`;

  return (
    <Dialog size="panel" title="Adjust vacation days" description={person.name} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody>
          <fieldset disabled={busy} className="space-y-5">
            <fieldset>
              <legend className="field-label">Change</legend>
              <Segments>
                {CHANGES.map(option => (
                  <Choice key={option.id} name={`${id}-change`} checked={change === option.id} onSelect={() => setChange(option.id)} className={SEGMENT}>{option.label}</Choice>
                ))}
              </Segments>
            </fieldset>
            <div className="grid grid-cols-2 gap-3">
              <label className="min-w-0">
                <span className="field-label">{change === 'set' ? 'Days left' : 'Days'}</span>
                <input type="number" inputMode="numeric" required step={1} min={change === 'set' ? -999 : 1} max={999} className="input-field"
                  value={amount} onChange={event => setAmount(event.target.value)} />
              </label>
              <label className="min-w-0">
                <span className="field-label">Date</span>
                <input type="date" required min="1950-01-01" max={today} className="input-field" value={date} onChange={event => setDate(event.target.value)} />
              </label>
            </div>
            <div>
              <label className="block">
                <span className="field-label">Reason</span>
                <input required maxLength={200} className="input-field" placeholder="Days taken before Tracker" value={reason} onChange={event => setReason(event.target.value)} aria-describedby={`${id}-reason-hint`} />
              </label>
              <p id={`${id}-reason-hint`} className={HINT}>{first} sees the reason with their balance.</p>
            </div>
            <p role="status" className="rounded-control bg-surface px-3.5 py-3 text-sm font-medium text-ink">{preview}</p>
          </fieldset>
          {error && <Alert className="mt-4">{error}</Alert>}
          <section aria-labelledby={`${id}-history`} className="mt-6">
            <h3 id={`${id}-history`} className="font-heading text-lg font-semibold leading-tight text-ink">Earlier adjustments</h3>
            <p className="mt-0.5 text-xs text-ink-3">They can’t be changed or removed. To undo one, add the opposite.</p>
            {history === null && <p role="status" className="py-2.5 text-sm text-ink-3">Loading…</p>}
            {history?.length === 0 && <p className="py-2.5 text-sm text-ink-3">None yet.</p>}
            {!!history?.length && (
              <ul className="mt-2">
                {history.map(row => (
                  <li key={row.id} className="flex items-baseline gap-3 border-b border-rule py-2 text-sm">
                    <span className="w-[86px] shrink-0 text-ink-3">{dateText(row.effective_date, { month: 'short' })}</span>
                    <span className="min-w-0 flex-1 break-words text-ink-2">{row.reason}</span>
                    <span className="shrink-0 font-figures font-semibold tabular-nums text-ink">{signedDays(row.days)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </DialogBody>
        <DialogFooter>
          <button type="button" className="btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy || !valid || !reason.trim() || !date}>{busy ? 'Saving…' : 'Save adjustment'}</button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

// The company's rule for when vacation days start, for everyone without their own.
export function PolicyPanel({ companyRule, onSaved, onClose }) {
  const id = useId();
  const [rule, setRule] = useState(companyRule);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await saveTimeOffPolicy({ vacation_rule: rule });
      await onSaved(rule);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog size="panel" title="When vacation days start" description="For everyone who doesn’t have their own rule." onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="space-y-5">
          <fieldset disabled={busy}>
            <legend className="sr-only">Vacation days start</legend>
            <RuleTiles name={`${id}-rule`} value={rule} onChange={setRule} disabled={busy} />
          </fieldset>
          <Alert tone="info">Balances follow at once. Someone with their own rule keeps it.</Alert>
          {error && <Alert>{error}</Alert>}
        </DialogBody>
        <DialogFooter>
          <button type="button" className="btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy || rule === companyRule}>{busy ? 'Saving…' : 'Save rule'}</button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
