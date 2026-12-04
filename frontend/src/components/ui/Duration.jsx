import { fmtDuration, fmtDurationLong } from '../../utils/format.js';

// A duration as it reads in the app, "1h 45m", and as screen readers say it, "1 hour 45 minutes".
export default function Duration({ minutes, className }) {
  return (
    <span className={className}>
      <span aria-hidden="true">{fmtDuration(minutes)}</span>
      <span className="sr-only">{fmtDurationLong(minutes)}</span>
    </span>
  );
}
