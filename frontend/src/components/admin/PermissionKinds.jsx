import { useId, useState } from 'react';
import { saveTimeOffKind } from '../../api/timeOff.js';
import { kindLength } from '../../utils/timeOff.js';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import Choice, { SEGMENT, Segments } from '../ui/Choice.jsx';
import Dialog, { DialogBody, DialogFooter } from '../ui/Dialog.jsx';

const HINT = 'mt-1.5 block text-[12.5px] leading-snug text-ink-3';
const ERROR_HINT = 'mt-1.5 block text-[12.5px] font-medium leading-snug text-danger';
// On phones the row's actions show only their icons, as square touch targets.
const ROW_ACTION = 'max-sm:h-11 max-sm:w-11 max-sm:justify-center max-sm:px-0';

const payText = (kind) => (kind.paid ? 'Paid' : 'Unpaid');
const usesText = (kind) => (kind.uses === 'vacation' ? 'Uses vacation days' : 'Uses none');

function RetiredChip() {
  return <span className="ml-2 inline-flex h-6 items-center whitespace-nowrap rounded-chip px-2 align-middle text-[12px] font-semibold text-ink-3 ring-1 ring-inset ring-rule-2">Retired</span>;
}

// The kinds of permission people choose from when they ask: whether each is paid, whether it
// uses vacation days, and its usual length. Retired kinds come last.
export function KindsSection({ kinds, onAdd, onEdit }) {
  const id = useId();
  const sorted = [...kinds].sort((a, b) => Number(b.active) - Number(a.active));
  return (
    <section aria-labelledby={`${id}-title`} aria-describedby={`${id}-note`}>
      <div className="mb-2 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="font-heading text-[21px] font-semibold leading-tight text-ink">Kinds of permission</h2>
          <p id={`${id}-note`} className="mt-0.5 text-[13px] text-ink-3">What people choose from when they ask for a permission.</p>
        </div>
        <button type="button" className="btn-outline min-h-9 gap-1.5 px-3 py-1.5 text-xs font-semibold" onClick={onAdd}><Icon name="plus" className="h-4 w-4" />Add kind</button>
      </div>
      {!kinds.length ? (
        <p className="border-t-2 border-ink py-6 text-center text-sm font-medium text-ink-2">No kinds of permission yet, so people can ask only for vacation.</p>
      ) : (
        <table className="data-table">
          <caption className="sr-only">Kinds of permission</caption>
          <thead>
            <tr>
              <th scope="col">Kind</th>
              <th scope="col" className="max-md:hidden">Pay</th>
              <th scope="col" className="max-md:hidden">Vacation days</th>
              <th scope="col" className="max-lg:hidden">Usual length</th>
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {sorted.map(kind => (
              <tr key={kind.id}>
                <td>
                  <span className={`break-words font-semibold ${kind.active ? 'text-ink' : 'text-ink-3'}`}>{kind.name}</span>
                  {!kind.active && <RetiredChip />}
                  <span className="block text-[12.5px] leading-snug text-ink-2 md:hidden">
                    {[payText(kind), usesText(kind).toLowerCase(), kindLength(kind) && `usually ${kindLength(kind)}`].filter(Boolean).join(' · ')}
                  </span>
                  <span className="block text-[12.5px] leading-snug text-ink-2 max-md:hidden lg:hidden">{kindLength(kind) && `Usually ${kindLength(kind)}`}</span>
                  {kind.note && <span className="mt-0.5 block break-words text-[12.5px] leading-snug text-ink-3">{kind.note}</span>}
                </td>
                <td className="whitespace-nowrap text-ink-2 max-md:hidden">{payText(kind)}</td>
                <td className="whitespace-nowrap text-ink-2 max-md:hidden">{usesText(kind)}</td>
                <td className="whitespace-nowrap text-ink-2 max-lg:hidden">{kindLength(kind) ?? <span className="text-ink-3">Not set</span>}</td>
                <td className="w-px whitespace-nowrap text-right">
                  <button type="button" className={`btn-text ${ROW_ACTION}`} aria-label={`Edit ${kind.name}`} onClick={() => onEdit(kind)}>
                    <Icon name="edit" className="h-4 w-4" /><span className="max-sm:sr-only">Edit</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

const PAY = [{ id: true, label: 'Paid' }, { id: false, label: 'Unpaid' }];
const USES = [{ id: 'none', label: 'Uses none' }, { id: 'vacation', label: 'Uses vacation days' }];
const OFFERED = [{ id: true, label: 'On offer' }, { id: false, label: 'Retired' }];

// A kind of permission, new or changed. A kind is never deleted, only retired, so the requests
// made with it keep its name.
export function KindPanel({ kind, onSaved, onClose }) {
  const id = useId();
  const [name, setName] = useState(kind?.name ?? '');
  const [paid, setPaid] = useState(kind?.paid ?? true);
  const [uses, setUses] = useState(kind?.uses ?? 'none');
  const [days, setDays] = useState(kind?.days ? String(kind.days) : '');
  const [unit, setUnit] = useState(kind?.day_unit ?? 'working');
  const [note, setNote] = useState(kind?.note ?? '');
  const [active, setActive] = useState(kind?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const length = days.trim() === '' ? null : Number(days);
  const validLength = length === null || (Number.isInteger(length) && length >= 1 && length <= 366);

  async function submit(event) {
    event.preventDefault();
    if (busy || !validLength) return;
    setBusy(true);
    setError('');
    try {
      const body = {
        name: name.trim(), paid, uses, days: length, day_unit: length === null ? null : unit, note: note.trim() || null, active,
      };
      const { kind: saved } = await saveTimeOffKind(kind?.id, body);
      await onSaved(saved);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const segments = (options, value, set, field) => (
    <Segments>
      {options.map(option => (
        <Choice key={String(option.id)} name={`${id}-${field}`} checked={value === option.id} onSelect={() => set(option.id)} className={SEGMENT}>{option.label}</Choice>
      ))}
    </Segments>
  );

  return (
    <Dialog size="panel" title={kind ? 'Edit kind of permission' : 'Add a kind of permission'} description={kind?.name} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody>
          <fieldset disabled={busy} className="space-y-5">
            <label className="block">
              <span className="field-label">Name</span>
              <input required maxLength={60} className="input-field" placeholder="Medical appointment" value={name} onChange={event => setName(event.target.value)} />
            </label>
            <fieldset>
              <legend className="field-label">Pay</legend>
              {segments(PAY, paid, setPaid, 'paid')}
            </fieldset>
            <fieldset aria-describedby={`${id}-uses-hint`}>
              <legend className="field-label">Vacation days</legend>
              {segments(USES, uses, setUses, 'uses')}
              <p id={`${id}-uses-hint`} className={HINT}>
                {uses === 'vacation' ? 'Taken in whole days, from the person’s vacation days.' : 'Can be whole days or part of a day.'}
                {kind && ' This can’t change once someone has asked for it.'}
              </p>
            </fieldset>
            <div>
              <span id={`${id}-length`} className="field-label">Usual length <span className="font-normal text-ink-3">(optional)</span></span>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-2.5 sm:gap-3" role="group" aria-labelledby={`${id}-length`} aria-describedby={`${id}-length-hint`}>
                <input type="number" inputMode="numeric" step={1} min={1} max={366} className="input-field" aria-label="Days" placeholder="Not set"
                  value={days} onChange={event => setDays(event.target.value)} aria-invalid={!validLength || undefined} />
                <span className="relative flex items-center">
                  <select className="input-field appearance-none pr-9" aria-label="Counted in" value={unit} onChange={event => setUnit(event.target.value)} disabled={length === null}>
                    <option value="working">working days</option>
                    <option value="calendar">calendar days</option>
                  </select>
                  <Icon name="chevronDown" className="pointer-events-none absolute right-3 h-4 w-4 text-ink-3" />
                </span>
              </div>
              <p id={`${id}-length-hint`} className={validLength ? HINT : ERROR_HINT}>
                {validLength ? 'When the law or the company sets one. A longer request shows a warning, but can still be sent.' : 'Enter a whole number of days from 1 to 366, or leave it empty.'}
              </p>
            </div>
            <div>
              <label className="block">
                <span className="field-label">Note <span className="font-normal text-ink-3">(optional)</span></span>
                <input maxLength={200} className="input-field" placeholder="Article 132 of the Ley Federal del Trabajo" value={note} onChange={event => setNote(event.target.value)}
                  aria-describedby={`${id}-note-hint`} />
              </label>
              <p id={`${id}-note-hint`} className={HINT}>People see it when they choose this kind.</p>
            </div>
            {kind && (
              <fieldset aria-describedby={`${id}-active-hint`}>
                <legend className="field-label">Offered</legend>
                {segments(OFFERED, active, setActive, 'active')}
                <p id={`${id}-active-hint`} className={HINT}>A retired kind can’t be chosen for new requests. Requests already made with it keep its name.</p>
              </fieldset>
            )}
          </fieldset>
          {error && <Alert className="mt-5">{error}</Alert>}
        </DialogBody>
        <DialogFooter>
          <button type="button" className="btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy || !name.trim() || !validLength}>{busy ? 'Saving…' : kind ? 'Save kind' : 'Add kind'}</button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
