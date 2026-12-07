import { useId } from 'react';
import SectionHead from '../dashboard/SectionHead.jsx';
import { fmtDuration } from '../../utils/format.js';
import { SAVING, dateText, durationText, signedDuration } from '../../utils/timeOff.js';

const change = (minutes) => (minutes ? signedDuration(minutes) : '0h');

// How the company saves overtime, in a sentence, to the person or about them.
function savingNote(saving, own) {
  if (saving === 'off') return `The company now pays all overtime, so no more is saved. What’s left is still ${own ? 'yours' : 'theirs'} to spend.`;
  const saved = own ? 'Overtime you save' : 'Overtime saved';
  if (saving === 'hour_for_hour') return `${saved} as time off adds an hour off for each hour.`;
  return `${saved} as time off adds 2 hours off for each double-rate hour and 3 for each triple-rate hour.`;
}

// Banked time: overtime saved as time off, and any hours an administrator added or took away,
// line by line to what's left. Requests waiting for approval already come off, as vacation days
// do; saved overtime waiting for approval doesn't count until it's approved, so it's said apart.
// `own` is false when someone else reads it.
export default function BankPanel({ summary, own = true, className = '' }) {
  const id = useId();
  const { bank, overtime_saving: saving, employment } = summary;
  const adjustments = [...(summary.bank_adjustments ?? [])].reverse();
  const day = employment?.day_minutes ?? 480;
  return (
    <section aria-labelledby={`${id}-title`} className={className}>
      <SectionHead id={`${id}-title`} title="Banked time" note={SAVING[saving].name} />
      <p className="text-sm text-ink-2">{savingNote(saving, own)}</p>
      <table className="data-table mt-4 [&_td]:h-auto [&_td]:py-2">
        <caption className="sr-only">How {own ? 'your' : 'the'} banked time adds up</caption>
        <thead>
          <tr>
            <th scope="col">What</th>
            <th scope="col" className="num">Hours</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>Saved from approved overtime</td><td className="num whitespace-nowrap">{change(bank.saved)}</td></tr>
          {adjustments.map(row => (
            <tr key={row.id}>
              <td className="break-words">
                {row.reason ?? 'Adjustment'}
                <span className="block text-[12.5px] text-ink-3">{dateText(row.effective_date, { month: 'short' })}{row.created_by && `, added by ${row.created_by}`}</span>
              </td>
              <td className="num whitespace-nowrap">{change(row.minutes)}</td>
            </tr>
          ))}
          <tr><td>Used</td><td className="num whitespace-nowrap">{change(-bank.used)}</td></tr>
          <tr><td>Requested, waiting for approval</td><td className="num whitespace-nowrap">{change(-bank.requested)}</td></tr>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Left after requests</th>
            <td className={`num ${bank.left < 0 ? 'text-danger' : ''}`}>{durationText(bank.left)}</td>
          </tr>
        </tfoot>
      </table>
      {bank.waiting > 0 && <p className="mt-3 text-sm text-ink-2">{fmtDuration(bank.waiting)} more once an administrator approves the overtime {own ? 'you saved' : 'saved'}.</p>}
      {own && <p className="mt-2 text-sm text-ink-2">Spend it with Request time off, in hours or {fmtDuration(day)} for a whole day.</p>}
    </section>
  );
}
