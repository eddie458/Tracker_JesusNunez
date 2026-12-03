import { fmtDurationLong } from '../../utils/format.js';
import Duration from '../ui/Duration.jsx';

// The last seven weeks as small bars, this week's in the signal colour.
function Sparkline({ weeks }) {
  const peak = Math.max(1, ...weeks.map(week => week.minutes));
  const totals = weeks.map(week => fmtDurationLong(week.minutes));
  const label = `Weekly totals, oldest first: ${totals.slice(0, -1).join(', ')}, then ${totals.at(-1)} this week`;
  return (
    <span role="img" aria-label={label} className="spark">
      {weeks.map((week, index) => (
        <span key={week.week} className={`spark-bar ${index === weeks.length - 1 ? 'spark-bar-now' : ''}`}
          style={{ height: `max(2px, ${(week.minutes / peak) * 100}%)` }} />
      ))}
    </span>
  );
}

// A figure in the strip. On phones it is a row, the label and note beside the value; from small
// screens up it is a column, the value under the label.
function Metric({ label, minutes, note, className = '' }) {
  return (
    <div className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t border-rule py-2.5 sm:flex sm:flex-col sm:items-start sm:gap-1.5 sm:border-l sm:border-t-0 sm:px-5 sm:pb-4 sm:pt-3.5 sm:first:border-l-0 sm:first:pl-0 xl:first:border-l xl:first:pl-5 ${className}`}>
      <p className="text-sm font-medium text-ink-2 sm:text-[13.5px] sm:font-semibold">{label}</p>
      <Duration minutes={minutes} className="row-span-2 font-figures text-2xl font-semibold leading-none tabular-nums text-ink sm:text-[32px] xl:text-[36px]" />
      <p className="col-start-1 flex min-w-0 items-center gap-2 text-[13px] leading-snug text-ink-3">{note}</p>
    </div>
  );
}

// Today, large, then this week, this month and the chosen dates. On phones the strip's box goes
// (display: contents), so its parts can sit around today's route: the hero first (order 1), the
// route (order 2, set by the page), then this week and this month (order 3). The chosen dates'
// total shows on phones beside the projects instead, under the filters.
export default function MetricsStrip({ own, today, week, month, range, className = '' }) {
  return (
    <div className={`max-sm:contents sm:border-b sm:border-t-2 sm:border-b-rule sm:border-t-ink xl:grid xl:grid-cols-[minmax(0,1.35fr)_minmax(0,3fr)] ${className}`}>
      <div className="flex min-w-0 flex-col gap-1.5 border-t-2 border-ink pt-3 max-sm:order-1 sm:border-b sm:border-t-0 sm:border-rule sm:pb-4 sm:pt-3.5 xl:border-b-0 xl:pr-5">
        {/* On your own dashboard the page is already called Today on phones. */}
        <p className={`text-[13.5px] font-semibold text-ink-2 ${own ? 'max-sm:sr-only' : ''}`}>Today</p>
        <Duration minutes={today.minutes} className="font-figures text-[60px] font-semibold leading-[0.95] tabular-nums text-ink sm:text-[64px]" />
        <p className="text-[13.5px] text-ink-3 sm:text-[13px]">{today.note}</p>
      </div>
      <div className="max-sm:order-3 sm:grid sm:grid-cols-3">
        <Metric label="This week" minutes={week.minutes} note={<><Sparkline weeks={week.weeks} />Last 7 weeks</>} />
        <Metric label="This month" minutes={month.minutes} note={`${month.days} ${month.days === 1 ? 'day' : 'days'} logged`} />
        <Metric label={range.label} minutes={range.minutes} note={range.note} className="max-sm:hidden" />
      </div>
    </div>
  );
}
