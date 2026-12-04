import { useLayoutEffect, useRef, useState } from 'react';
import { clockTime } from '../../utils/format.js';
import { routeTicks, routeWindow, thinStops } from '../../utils/timetable.js';

// Each size's stop diameter in pixels, as index.css draws it.
const STOP_SIZE = { s: 9, m: 11, l: 15 };

// A day drawn as a route: each entry is a segment in its project's colour, with stops at every
// start and end, on a track across the day's hours (08:00 to 18:00, widened to fit). Options add
// hour labels below, the current time as a Now marker, and `focus`, which dims every entry but one.
//
// entries: [{ key, start, end, color, title }], with start and end in minutes since midnight.
// With a `label`, the line is an image with that text alternative; without one it is decoration
// beside rows that say the same thing.
export default function RouteLine({ entries, size = 'm', ticks = false, now = null, focus = null, hours, label, className = '' }) {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);

  // Hour labels and stops depend on the line's width, measured before it is drawn and on resize.
  useLayoutEffect(() => {
    const element = ref.current;
    const measure = () => setWidth(element.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const span = hours ?? routeWindow(entries, { now });
  const origin = span.from * 60;
  const length = Math.max(60, (span.to - span.from) * 60);
  const share = (minutes) => ((minutes - origin) / length) * 100;
  // Stops keep a few pixels apart: their size, plus 3.
  const stopGap = width ? ((STOP_SIZE[size] ?? STOP_SIZE.m) + 3) / width * length : 0;
  const stops = thinStops(entries.flatMap(entry => [entry.start, entry.end]), stopGap);
  const nowShare = now == null ? null : share(now);
  const nowEdge = nowShare == null ? '' : nowShare < 8 ? 'route-now-start' : nowShare > 92 ? 'route-now-end' : '';

  const classes = ['route', size === 's' ? 'route-s' : size === 'l' ? 'route-l' : '', ticks ? 'route-has-ticks' : '', now != null ? 'route-has-now' : '', className];
  const image = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };

  return (
    <div ref={ref} className={classes.filter(Boolean).join(' ')} {...image}>
      <span className="route-track" />
      {entries.map((entry, index) => {
        const left = share(entry.start);
        const right = share(entry.end);
        return (
          <span key={entry.key ?? index} title={entry.title}
            className={`route-seg ${focus != null && focus !== entry.key ? 'route-seg-dim' : ''}`}
            style={{ left: `calc(${left}% + 1px)`, width: `calc(${right - left}% - 2px)`, '--seg-color': entry.color }} />
        );
      })}
      {stops.map(minutes => <span key={minutes} className="route-stop" style={{ left: `${share(minutes)}%` }} />)}
      {nowShare != null && (
        <span className={`route-now ${nowEdge}`} style={{ left: `${nowShare}%` }}>
          <span className="route-now-label">Now {clockTime(now)}</span>
        </span>
      )}
      {ticks && (
        <span className="route-ticks">
          {routeTicks(span, width).map(hour => (
            <span key={hour} className="route-tick" style={{ left: `${share(hour * 60)}%` }}>{hour === 24 ? '24:00' : clockTime(hour * 60)}</span>
          ))}
        </span>
      )}
    </div>
  );
}
