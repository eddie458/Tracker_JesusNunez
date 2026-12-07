import { useId } from 'react';
import { fmtDuration } from '../../utils/format.js';
import { dateText, dayCount, durationText, rateText, requestAmount, requestKindText, requestWhen } from '../../utils/timeOff.js';
import Icon from '../Icon.jsx';
import { PersonName } from '../ui/Person.jsx';

// On phones the row's actions show only their icons, as square touch targets.
const ROW_ACTION = 'max-sm:h-11 max-sm:w-11 max-sm:justify-center max-sm:px-0';

function Warning({ children }) {
  return <span className="mt-0.5 flex items-start gap-1.5 font-medium text-warn"><Icon name="alert" className="mt-px h-4 w-4 shrink-0" />{children}</span>;
}

// What a request asks for: the kind, how much and when, what it leaves of the person's vacation
// or banked time, a warning when it's longer than the kind usually is, and the reason.
function Details({ request, asking }) {
  const terms = request.kind ? `${request.kind.paid ? 'paid' : 'unpaid'} permission` : request.type === 'permission' ? 'permission' : null;
  const after = asking > 1 ? `after these ${asking} requests` : 'after this';
  let left = null;
  if (request.left !== null) {
    left = <span className={request.left < 0 ? 'font-medium text-danger' : ''}>{dayCount(request.left)} of vacation left {after}</span>;
  } else if (request.bank_left != null) {
    left = <span className={request.bank_left < 0 ? 'font-medium text-danger' : ''}>{durationText(request.bank_left)} of banked time left {after}</span>;
  }
  return (
    <>
      <span className="block break-words font-semibold text-ink">{requestKindText(request)}, {requestAmount(request)}</span>
      <span className="block text-ink-2">{requestWhen(request)}{terms && ` · ${terms}`}</span>
      {left && <span className="block text-ink-2">{left}</span>}
      {request.warning && <Warning>{request.warning}</Warning>}
      {request.note && <span className="mt-0.5 block break-words text-ink-3">“{request.note}”</span>}
    </>
  );
}

// What overtime comes to: its hours, how it's compensated and at what rate in its week, what it
// adds to banked time, its task, and where it goes past the law's limits.
function OvertimeDetails({ entry }) {
  const saved = entry.compensation === 'saved';
  const rate = rateText(entry);
  return (
    <>
      <span className="block break-words font-semibold text-ink">Overtime, {saved ? 'saved as time off' : 'paid'}, {fmtDuration(entry.minutes)}</span>
      <span className="block text-ink-2">{dateText(entry.date, { weekday: 'short', month: 'short' })}, {entry.start_time}–{entry.end_time}{rate && ` · ${rate}`}</span>
      {saved && entry.banked !== null && <span className="block text-ink-2">Adds {fmtDuration(entry.banked)} to their banked time</span>}
      {entry.task && <span className="block break-words text-ink-3">For {entry.task.name}</span>}
      {entry.warnings.map(warning => <Warning key={warning}>{warning}</Warning>)}
    </>
  );
}

// Requests and overtime that wait for an administrator, soonest first. Approving a request keeps
// its days, and declining gives them back; approving overtime makes it count for pay or banked
// time. `requests` and `overtime` are null while they load.
export default function WaitingRequests({ requests, overtime, deciding, onDecide, onDecideOvertime }) {
  const id = useId();
  const loading = requests === null || overtime === null;
  // The vacation or banked time left counts every request still waiting, so it says when someone
  // has several.
  const asking = {};
  for (const request of requests ?? []) {
    if (request.left !== null || request.bank_left != null) {
      const key = `${request.user_id}-${request.left !== null ? 'vacation' : 'banked'}`;
      asking[key] = (asking[key] ?? 0) + 1;
    }
  }
  const items = loading ? [] : [
    ...requests.map(request => ({ key: `request-${request.id}`, date: request.start_date, time: request.start_time ?? '', request })),
    ...overtime.map(entry => ({ key: `overtime-${entry.id}`, date: entry.date, time: entry.start_time, entry })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));

  return (
    <section aria-labelledby={`${id}-title`}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={`${id}-title`} className="font-heading text-[21px] font-semibold leading-tight text-ink">Waiting for approval</h2>
        {items.length > 0 && <p className="text-[13px] text-ink-3">Soonest first</p>}
      </div>
      {loading && <p role="status" className="border-t-2 border-ink py-6 text-center text-sm text-ink-3">Loading requests…</p>}
      {!loading && !items.length && <p className="border-t-2 border-ink py-6 text-center text-sm font-medium text-ink-2">Nothing is waiting for approval.</p>}
      {items.length > 0 && (
        <table className="data-table">
          <caption className="sr-only">Requests and overtime waiting for approval</caption>
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col" className="max-sm:hidden">What</th>
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {items.map(({ key, request, entry }) => {
              const person = (request ?? entry).person;
              const label = request ? `${person}’s request for ${requestWhen(request)}`
                : `${person}’s overtime on ${dateText(entry.date, { month: 'short', year: false })}, ${entry.start_time}–${entry.end_time}`;
              const details = request
                ? <Details request={request} asking={asking[`${request.user_id}-${request.left !== null ? 'vacation' : 'banked'}`]} />
                : <OvertimeDetails entry={entry} />;
              const decide = (decision) => (request ? onDecide(request, decision) : onDecideOvertime(entry, decision));
              const busy = deciding !== null;
              return (
                <tr key={key}>
                  <td className="align-top sm:w-[34%]">
                    <PersonName name={person} />
                    <span className="mt-1.5 block pl-[42px] text-[13px] leading-snug sm:hidden">{details}</span>
                  </td>
                  <td className="align-top text-[13.5px] leading-snug max-sm:hidden">{details}</td>
                  <td className="w-px whitespace-nowrap text-right align-top">
                    <div className="flex items-center justify-end gap-1">
                      <button type="button" className={`btn-text ${ROW_ACTION}`} disabled={busy} aria-label={`Decline ${label}`} onClick={() => decide('decline')}>
                        <Icon name="close" className="h-4 w-4" /><span className="max-sm:sr-only">Decline</span>
                      </button>
                      <button type="button" className={`btn-outline min-h-9 gap-1.5 px-3 py-1.5 text-xs font-semibold ${ROW_ACTION}`} disabled={busy}
                        aria-label={`Approve ${label}`} onClick={() => decide('approve')}>
                        <Icon name="check" className="h-4 w-4" /><span className="max-sm:sr-only">{deciding === key ? 'Saving…' : 'Approve'}</span>
                      </button>
                    </div>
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
