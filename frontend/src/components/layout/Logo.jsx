// The Tracker mark: two stops joined by a bar, like a stretch of time on a route line. On the rail
// it takes the rail's colours; anywhere else, the page's.
const TONES = {
  rail: { bar: 'fill-rail-signal', stop: 'fill-rail stroke-rail-ink' },
  page: { bar: 'fill-signal', stop: 'fill-canvas stroke-ink' },
};

export default function Logo({ tone = 'page', className = 'h-[22px] w-[34px]' }) {
  const { bar, stop } = TONES[tone];
  return (
    <svg viewBox="0 0 34 22" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="4" y="8" width="26" height="6" rx="3" className={bar} />
      <circle cx="8" cy="11" r="5" strokeWidth="2.6" className={stop} />
      <circle cx="26" cy="11" r="5" strokeWidth="2.6" className={stop} />
    </svg>
  );
}

// The logo and name, set in the Timetable face whichever type pairing is chosen.
export function Wordmark({ tone = 'page', className = '' }) {
  return (
    <span className={`flex items-center gap-2.5 font-brand text-2xl font-semibold leading-none ${className}`}>
      <Logo tone={tone} />Time Tracker
    </span>
  );
}
