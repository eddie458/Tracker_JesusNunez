import { useId } from 'react';
import SectionHead from '../dashboard/SectionHead.jsx';
import Icon from '../Icon.jsx';
import Status from '../ui/Status.jsx';
import {
  REQUEST_STATES, canCancel, requestAmount, requestKindText, requestState, requestWhen,
} from '../../utils/timeOff.js';

// Your requests, newest first: what and when, how much each uses and where it stands. One that
// holds time can be cancelled until it starts, or later by an administrator, who passes
// `cancellable` from someone's page. `own` false words it about the person.
export default function RequestsList({ requests, today, onCancel, cancellable = canCancel, own = true, className = '' }) {
  const id = useId();
  return (
    <section aria-labelledby={`${id}-title`} className={className}>
      <SectionHead id={`${id}-title`} title="Requests" note={requests.length ? 'From the last year' : undefined} />
      {!requests.length ? (
        <p className="text-sm text-ink-3">
          {own ? 'No requests yet. Ask for vacation, banked time or a permission with Request time off.' : 'No requests in the last year.'}
        </p>
      ) : (
        <ul>
          {requests.map(request => {
            const state = REQUEST_STATES[requestState(request, today)];
            const terms = request.kind ? `${request.kind.paid ? 'paid' : 'unpaid'} permission` : request.type === 'permission' ? 'permission' : null;
            return (
              <li key={request.id} className="border-b border-rule py-2.5 last:border-b-0">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 break-words text-sm font-semibold text-ink">{requestKindText(request)}</p>
                  <Status tone={state.tone} icon={state.icon} className="text-[13px]">{state.label}</Status>
                </div>
                <div className="mt-0.5 flex items-baseline justify-between gap-3">
                  <p className="min-w-0 text-[13px] text-ink-2">
                    {requestWhen(request)} · {requestAmount(request)}{terms && `, ${terms}`}
                    {request.note && <span className="mt-0.5 block break-words text-ink-3">“{request.note}”</span>}
                  </p>
                  {onCancel && cancellable(request, today) && (
                    <button type="button" className="btn-text -my-1.5 -mr-2.5 shrink-0" aria-label={`Cancel ${requestKindText(request).toLowerCase()}, ${requestWhen(request)}`}
                      onClick={() => onCancel(request)}>
                      <Icon name="close" className="h-4 w-4" />Cancel
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
