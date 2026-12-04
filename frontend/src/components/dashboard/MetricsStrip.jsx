import { fmtDurationLong } from '../../utils/format.js';
import Duration from '../ui/Duration.jsx';

// The last seven weeks as small bars, this week's the brightest.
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

// A figure in the strip: its label, the time, and a note. Rules in the band's colour divide them;
// `edge` is the rule and space on its left.
const EDGE = 'border-l border-band-rule pl-4 sm:pl-5';

function Metric({ label, minutes, note, edge = EDGE, className = '' }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 pb-0.5 pt-3 sm:gap-1.5 sm:pr-5 sm:pt-3.5 ${edge} ${className}`}>
      <p className="text-[13px] font-medium text-band-ink-2 sm:text-[13.5px]">{label}</p>
      <Duration minutes={minutes} className="font-figures text-2xl font-semibold leading-none tabular-nums sm:text-[30px]" />
      <p className="flex min-w-0 items-center gap-2 text-[12.5px] leading-snug text-band-ink-2 sm:text-[13px]">{note}</p>
    </div>
  );
}

// The dashboard's figures, on its band: today, large, then this week, this month and the chosen
// dates. From desktop widths they share one row; on tablets today has a row of its own; on phones
// this week and this month pair up under it, and the chosen dates' total shows beside the projects
// instead, under the filters.
export default function MetricsStrip({ own, today, week, month, range, className = '' }) {
  return (
    <div className={`grid border-t border-band-rule sm:grid-cols-3 lg:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))] ${className}`}>
      <div className="flex min-w-0 flex-col gap-1.5 pb-3.5 pt-3.5 sm:col-span-3 sm:border-b sm:border-band-rule sm:pb-4 lg:col-span-1 lg:border-b-0 lg:pb-0.5 lg:pr-5">
        {/* On your own dashboard the page is already called Today on phones. */}
        <p className={`text-[13.5px] font-semibold text-band-ink-2 ${own ? 'max-sm:sr-only' : ''}`}>Today</p>
        <Duration minutes={today.minutes} className="font-figures text-[50px] font-semibold leading-[0.95] tabular-nums sm:text-[58px]" />
        <p className="text-[13px] text-band-ink-2">{today.note}</p>
      </div>
      <div className="grid grid-cols-2 border-t border-band-rule sm:contents">
        <Metric label="This week" minutes={week.minutes} note={<><Sparkline weeks={week.weeks} />Last 7 weeks</>} edge="lg:border-l lg:border-band-rule lg:pl-5" />
        <Metric label="This month" minutes={month.minutes} note={`${month.days} ${month.days === 1 ? 'day' : 'days'} logged`} />
      </div>
      <Metric label={range.label} minutes={range.minutes} note={range.note} className="max-sm:hidden" />
    </div>
  );
}
