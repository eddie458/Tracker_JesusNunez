import { useId } from 'react';
import { dayCount, requestAmount, requestKindText, requestWhen } from '../../utils/timeOff.js';
import Icon from '../Icon.jsx';
import { PersonName } from '../ui/Person.jsx';

// On phones the row's actions show only their icons, as square touch targets.
const ROW_ACTION = 'max-sm:h-11 max-sm:w-11 max-sm:justify-center max-sm:px-0';

// What a request asks for: the kind, how much and when, what it leaves of the person's vacation,
// a warning when it's longer than the kind usually is, and the reason.
function Details({ request, asking }) {
  const terms = request.kind ? `${request.kind.paid ? 'paid' : 'unpaid'} permission` : request.type === 'permission' ? 'permission' : null;
  let left = null;
  if (request.left !== null) {
    const after = asking > 1 ? `after these ${asking} requests` : 'after this';
    left = <span className={request.left < 0 ? 'font-medium text-danger' : ''}>{dayCount(request.left)} of vacation left {after}</span>;
  }
  return (
    <>
      <span className="block break-words font-semibold text-ink">{requestKindText(request)}, {requestAmount(request)}</span>
      <span className="block text-ink-2">{requestWhen(request)}{terms && ` · ${terms}`}</span>
      {left && <span className="block text-ink-2">{left}</span>}
      {request.warning && (
        <span className="mt-0.5 flex items-start gap-1.5 font-medium text-warn"><Icon name="alert" className="mt-px h-4 w-4 shrink-0" />{request.warning}</span>
      )}
      {request.note && <span className="mt-0.5 block break-words text-ink-3">“{request.note}”</span>}
    </>
  );
}

// Requests that wait for an administrator, soonest first. Approving one keeps its days; declining
// gives them back. `requests` is null while it loads.
export default function WaitingRequests({ requests, deciding, onDecide }) {
  const id = useId();
  // The vacation left counts every request still waiting, so it says when someone has several.
  const asking = {};
  for (const request of requests ?? []) {
    if (request.left !== null) asking[request.user_id] = (asking[request.user_id] ?? 0) + 1;
  }

  return (
    <section aria-labelledby={`${id}-title`}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={`${id}-title`} className="font-heading text-[21px] font-semibold leading-tight text-ink">Waiting for approval</h2>
        {!!requests?.length && <p className="text-[13px] text-ink-3">Soonest first</p>}
      </div>
      {requests === null && <p role="status" className="border-t-2 border-ink py-6 text-center text-sm text-ink-3">Loading requests…</p>}
      {requests?.length === 0 && <p className="border-t-2 border-ink py-6 text-center text-sm font-medium text-ink-2">Nothing is waiting for approval.</p>}
      {!!requests?.length && (
        <table className="data-table">
          <caption className="sr-only">Requests waiting for approval</caption>
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col" className="max-sm:hidden">Time off</th>
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {requests.map(request => {
              const label = `${request.person}’s request for ${requestWhen(request)}`;
              const busy = deciding !== null;
              return (
                <tr key={request.id}>
                  <td className="align-top sm:w-[34%]">
                    <PersonName name={request.person} />
                    <span className="mt-1.5 block pl-[42px] text-[13px] leading-snug sm:hidden"><Details request={request} asking={asking[request.user_id]} /></span>
                  </td>
                  <td className="align-top text-[13.5px] leading-snug max-sm:hidden"><Details request={request} asking={asking[request.user_id]} /></td>
                  <td className="w-px whitespace-nowrap text-right align-top">
                    <div className="flex items-center justify-end gap-1">
                      <button type="button" className={`btn-text ${ROW_ACTION}`} disabled={busy} aria-label={`Decline ${label}`} onClick={() => onDecide(request, 'decline')}>
                        <Icon name="close" className="h-4 w-4" /><span className="max-sm:sr-only">Decline</span>
                      </button>
                      <button type="button" className={`btn-outline min-h-9 gap-1.5 px-3 py-1.5 text-xs font-semibold ${ROW_ACTION}`} disabled={busy}
                        aria-label={`Approve ${label}`} onClick={() => onDecide(request, 'approve')}>
                        <Icon name="check" className="h-4 w-4" /><span className="max-sm:sr-only">{deciding === request.id ? 'Saving…' : 'Approve'}</span>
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
