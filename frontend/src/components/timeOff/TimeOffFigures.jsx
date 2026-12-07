import Icon from '../Icon.jsx';
import { fmtDuration, fmtDurationLong } from '../../utils/format.js';
import {
  dateText, dayCount, dueState, durationText, holdsTime, ordinal, requestAmount, requestKindText, restDayText,
} from '../../utils/timeOff.js';

const EDGE = 'border-l border-band-rule pl-4 sm:pl-5';
// The first figure beside Vacation left has its edge only from tablet widths, where they share a row.
const FIRST_EDGE = 'sm:border-l sm:border-band-rule sm:pl-5';
const COLUMNS = {
  1: 'sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]',
  2: 'sm:grid-cols-[minmax(0,1.2fr)_repeat(2,minmax(0,1fr))]',
  3: 'sm:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))]',
};

// A figure on the band: its label, the figure and a note.
function Figure({ label, figure, spoken, note, big = false, edge = EDGE, className = '' }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 pb-0.5 pt-3 sm:gap-1.5 sm:pr-5 sm:pt-3.5 ${edge} ${className}`}>
      <p className="text-[13px] font-medium text-band-ink-2 sm:text-[13.5px]">{label}</p>
      <p className={`font-figures font-semibold leading-none tabular-nums ${big ? 'text-[44px] sm:text-[50px]' : 'text-2xl sm:text-[30px]'}`}>
        <span aria-hidden="true">{figure}</span><span className="sr-only">{spoken}</span>
      </p>
      <p className="flex min-w-0 items-center gap-1.5 text-[12.5px] leading-snug text-band-ink-2 sm:text-[13px]">{note}</p>
    </div>
  );
}

// What the vacation figure's note says: when the oldest days left are due, or when more arrive.
function leftNote({ left, due, current, next }, today) {
  if (left > 0 && due.length) {
    const { state } = dueState(due[0].use_by, today);
    const when = dateText(due[0].use_by, { month: 'short' });
    if (state === 'past') return <><Icon name="alert" className="h-4 w-4 shrink-0" />Some were due by {when}</>;
    return state === 'soon' ? <><Icon name="alert" className="h-4 w-4 shrink-0" />Use by {when}</> : `Use by ${when}`;
  }
  if (left > 0) return 'Added days, with no use-by date';
  return `${current ? 'More' : `The first ${next.days}`} on ${dateText(next.date, { month: 'short' })}`;
}

// What the banked time figure's note says: what's asked for or waiting, else where it comes from.
function bankNote(bank, saving) {
  if (bank.requested) return `${fmtDuration(bank.requested)} requested`;
  if (bank.waiting) return `${fmtDuration(bank.waiting)} more waiting for approval`;
  if (bank.saved) return 'Saved from overtime';
  return saving === 'off' ? 'Overtime is paid' : 'Save overtime as time off';
}

// Banked time shows once the company saves overtime as time off, or someone has some.
export const showsBank = ({ bank, overtime_saving: saving }) => saving !== 'off' || Object.values(bank).some(Boolean);

// Your time off under way, or the next to come, that's approved or waiting for approval.
export function nextTimeOff(requests, today) {
  return requests.filter(request => holdsTime(request) && request.end_date >= today)
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.id - b.id)[0] ?? null;
}

// The Time off band's figures: vacation days left, banked time, your next time off, the next
// vacation days to arrive and the next official rest day. From tablet widths up to four share a
// row, the next vacation days giving way when there are banked time and time off to show; on
// phones two pair up under the first, and the next vacation days give way to your next time off.
export default function TimeOffFigures({ summary }) {
  const { vacation, next_rest_day: rest, requests = [], today, bank } = summary;
  const { left, next } = vacation;
  const away = nextTimeOff(requests, today);
  const now = away && away.start_date <= today;
  const banked = bank && showsBank(summary);
  const figures = [
    banked && {
      key: 'bank', label: 'Banked time', figure: durationText(bank.left),
      spoken: `${bank.left < 0 ? 'minus ' : ''}${fmtDurationLong(Math.abs(bank.left))}`, note: bankNote(bank, summary.overtime_saving),
    },
    away && {
      key: 'away', label: now ? 'Away until' : 'Next time off', figure: dateText(now ? away.end_date : away.start_date, { month: 'short', year: false }),
      spoken: dateText(now ? away.end_date : away.start_date, { weekday: 'long' }),
      note: `${requestKindText(away)}, ${requestAmount(away)}${away.status === 'pending' ? ', waiting' : ''}`,
    },
    !(banked && away) && {
      key: 'next', label: 'Next vacation days', figure: `+${next.days}`, spoken: dayCount(next.days), note: `${dateText(next.date, { month: 'short' })}, ${ordinal(next.year)} year`,
    },
    rest && {
      key: 'rest', label: 'Next official rest day', figure: dateText(rest.date, { month: 'short', year: false }),
      spoken: dateText(rest.date, { weekday: 'long' }), note: restDayText(rest),
    },
  ].filter(Boolean);
  // Phones show two: the next vacation days only when there's no time off to come.
  const phone = figures.filter(item => !(item.key === 'next' && away)).slice(0, 2).map(item => item.key);
  return (
    <div className={`grid border-t border-band-rule ${COLUMNS[figures.length] ?? ''}`}>
      <Figure big label="Vacation left" edge="" className="pb-3.5 sm:pb-0.5"
        figure={<>{left}<span className="ml-2 text-xl font-medium sm:text-2xl">{Math.abs(left) === 1 ? 'day' : 'days'}</span></>}
        spoken={dayCount(left)} note={leftNote(vacation, today)} />
      <div className="grid grid-cols-2 border-t border-band-rule sm:contents">
        {figures.map(({ key, ...item }, index) => (
          <Figure key={key} {...item} edge={index === 0 ? FIRST_EDGE : EDGE} className={phone.includes(key) ? '' : 'max-sm:hidden'} />
        ))}
      </div>
    </div>
  );
}
