import { useEffect, useId, useState } from 'react';
import { listTimeOffKinds, previewTimeOffRequest, sendTimeOffRequest } from '../../api/timeOff.js';
import { addDays, fmtDuration } from '../../utils/format.js';
import { dayCount, durationText, kindLength, kindTerms, skippedText, workingDayCount } from '../../utils/timeOff.js';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import Choice, { SEGMENT, Segments } from '../ui/Choice.jsx';
import Dialog, { DialogBody, DialogFooter } from '../ui/Dialog.jsx';

const HINT = 'mt-1.5 block text-[12.5px] leading-snug text-ink-3';
const TYPES = [{ id: 'vacation', label: 'Vacation' }, { id: 'banked', label: 'Banked time' }, { id: 'permission', label: 'Permission' }];
const SPANS = [{ id: 'days', label: 'Whole days' }, { id: 'part', label: 'Part of a day' }];

// The request's fields as the API takes them, or null while something is missing or out of order.
function requestFields({ type, kind, span, from, to, date, start, end }) {
  if (type === 'permission' && !kind) return null;
  const which = kind && type === 'permission' ? { kind_id: String(kind.id) } : {};
  if (span === 'part') {
    if (!date || !start || !end || end <= start) return null;
    return { type, ...which, start_date: date, start_time: start, end_time: end };
  }
  if (!from || (to && to < from)) return null;
  return { type, ...which, start_date: from, end_date: to || from };
}

function Problem({ children }) {
  return <p className="flex items-start gap-2 font-medium text-danger"><Icon name="alert" className="mt-px h-[18px] w-[18px] shrink-0" /><span>{children}</span></p>;
}

// What the request would use, from the API: the working days or hours, the vacation days or
// banked time left after it, the days it leaves out, and why it can't be sent, if it can't.
function Count({ ready, part, count, kind }) {
  let body;
  if (!ready) body = <p className="text-ink-3">{part ? 'Choose the date and times to see how long this is.' : 'Choose the dates to see how many days this uses.'}</p>;
  else if (!count) body = <p className="text-ink-3">Counting…</p>;
  else if (count.error || count.data.problem) body = <Problem>{count.error || count.data.problem}</Problem>;
  else {
    const { days, minutes, skipped, left, warning } = count.data;
    const amount = minutes !== null ? fmtDuration(minutes) : workingDayCount(days);
    const bank = count.data.bank_minutes ?? null;
    let uses = <> away. {kind ? kindTerms(kind) : ''}</>;
    if (count.data.uses_vacation) uses = <>, which leaves you {dayCount(count.data.left_after)} of your {left}.</>;
    else if (bank !== null) {
      uses = (
        <>
          {minutes === null && <>, <strong className="font-semibold">{fmtDuration(bank)}</strong></>} of banked time,
          which leaves you {durationText(count.data.bank_left_after)} of your {durationText(count.data.bank_left)}.
        </>
      );
    }
    body = (
      <>
        <p className="text-ink">
          <strong className="font-semibold">{amount}</strong>{uses}
        </p>
        {skipped.length > 0 && <p className="mt-1 text-ink-2">Leaves out {skippedText(skipped)}.</p>}
        {warning && <p className="mt-1.5 flex items-start gap-1.5 font-medium text-warn"><Icon name="alert" className="mt-px h-4 w-4 shrink-0" />{warning}</p>}
      </>
    );
  }
  return <div role="status" className="rounded-control bg-surface px-3.5 py-3 text-sm leading-relaxed">{body}</div>;
}

// A request for time off: vacation in whole days, banked time in hours or whole working days, or a
// permission of a kind the administrators keep, in whole days or part of one. As the dates change,
// the API counts the working days or hours it uses and what it leaves; the request then waits for
// an administrator. Banked time is on offer while the company saves overtime, or while the person
// has some left.
export default function RequestPanel({ today, banked = false, onSent, onClose }) {
  const id = useId();
  const [kinds, setKinds] = useState(null);
  const [type, setType] = useState('vacation');
  const [kindId, setKindId] = useState('');
  const [span, setSpan] = useState('days');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [count, setCount] = useState({ key: '', data: null, error: '' });

  useEffect(() => {
    let live = true;
    listTimeOffKinds().then(data => { if (live) setKinds(data.kinds); }).catch(err => { if (live) { setKinds([]); setError(err.message); } });
    return () => { live = false; };
  }, []);

  const kind = type === 'permission' ? kinds?.find(item => String(item.id) === kindId) ?? null : null;
  // Vacation, and kinds that use vacation days, are taken in whole days.
  const wholeOnly = type === 'vacation' || kind?.uses === 'vacation';
  const part = !wholeOnly && span === 'part';
  const fields = requestFields({ type, kind, span: part ? 'part' : 'days', from, to, date, start, end });
  const key = fields ? new URLSearchParams(fields).toString() : '';

  // Counts again a moment after the fields stop changing; an answer for older fields is ignored.
  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    const timer = setTimeout(() => {
      previewTimeOffRequest(Object.fromEntries(new URLSearchParams(key)))
        .then(data => { if (live) setCount({ key, data, error: '' }); })
        .catch(err => { if (live) setCount({ key, data: null, error: err.message }); });
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [key]);
  const current = key && count.key === key ? count : null;
  const sendable = !!current?.data && !current.data.problem;

  const earliest = type === 'vacation' ? today : addDays(today, -30);
  const latest = addDays(today, 730);

  async function submit(event) {
    event.preventDefault();
    if (busy || !sendable) return;
    setBusy(true);
    setError('');
    try {
      const body = { ...fields, ...(fields.kind_id ? { kind_id: Number(fields.kind_id) } : {}), ...(note.trim() ? { note: note.trim() } : {}) };
      const { request } = await sendTimeOffRequest(body);
      await onSent(request);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog size="panel" title="Request time off" description="An administrator approves it, and you can cancel it until it starts." onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody>
          <fieldset disabled={busy} className="space-y-5">
            <fieldset>
              <legend className="field-label">Time off</legend>
              <Segments>
                {TYPES.filter(option => banked || option.id !== 'banked').map(option => (
                  <Choice key={option.id} name={`${id}-type`} checked={type === option.id} onSelect={() => setType(option.id)} className={SEGMENT}>{option.label}</Choice>
                ))}
              </Segments>
            </fieldset>

            {type === 'permission' && (
              <div>
                <label className="block">
                  <span className="field-label">Kind of permission</span>
                  <span className="relative flex items-center">
                    <select required value={kindId} onChange={event => setKindId(event.target.value)} className="input-field appearance-none pr-9"
                      aria-describedby={kind ? `${id}-kind-hint` : undefined} disabled={!kinds}>
                      <option value="">{kinds ? 'Choose a kind' : 'Loading…'}</option>
                      {kinds?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                    <Icon name="chevronDown" className="pointer-events-none absolute right-3 h-4 w-4 text-ink-3" />
                  </span>
                </label>
                {kind && (
                  <p id={`${id}-kind-hint`} className={HINT}>
                    {kindTerms(kind)}{kindLength(kind) && ` Usually ${kindLength(kind)}.`}
                    {kind.note && <span className="block">{kind.note}</span>}
                  </p>
                )}
              </div>
            )}

            {!wholeOnly && (
              <fieldset>
                <legend className="field-label">How long</legend>
                <Segments>
                  {SPANS.map(option => (
                    <Choice key={option.id} name={`${id}-span`} checked={span === option.id} onSelect={() => setSpan(option.id)} className={SEGMENT}>{option.label}</Choice>
                  ))}
                </Segments>
              </fieldset>
            )}

            {part ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_minmax(0,1fr)] sm:gap-3">
                <label className="col-span-2 min-w-0 sm:col-span-1">
                  <span className="field-label">Date</span>
                  <input type="date" required min={earliest} max={latest} className="input-field px-2.5" value={date} onChange={event => setDate(event.target.value)} />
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
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <label className="min-w-0">
                  <span className="field-label">First day</span>
                  <input type="date" required min={earliest} max={latest} className="input-field px-2.5" value={from}
                    onChange={event => { setFrom(event.target.value); if (!to || to < event.target.value) setTo(event.target.value); }} />
                </label>
                <label className="min-w-0">
                  <span className="field-label">Last day</span>
                  <input type="date" required min={from || earliest} max={latest} className="input-field px-2.5" value={to} onChange={event => setTo(event.target.value)} />
                </label>
              </div>
            )}

            <Count ready={!!fields} part={part} count={current} kind={kind} />

            <div>
              <label className="block">
                <span className="field-label">Reason <span className="font-normal text-ink-3">(optional)</span></span>
                <input maxLength={200} className="input-field" value={note} onChange={event => setNote(event.target.value)} aria-describedby={`${id}-note-hint`} />
              </label>
              <p id={`${id}-note-hint`} className={HINT}>Only you and administrators see the reason.</p>
            </div>
          </fieldset>
          {error && <Alert className="mt-5">{error}</Alert>}
        </DialogBody>
        <DialogFooter>
          <button type="button" className="btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy || !sendable}>{busy ? 'Sending…' : 'Send request'}</button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
