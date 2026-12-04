import { useLayoutEffect, useRef, useState } from 'react';
import { clockTime, fmtDuration } from '../../utils/format.js';
import { blockLabel, blockSummary, routeBlocks, routeStops, routeTicks, routeWindow } from '../../utils/timetable.js';

// A block prints its project's code once it is this many pixels wide.
const CODE_ROOM = 34;

// A day drawn as a route: its entries as blocks in their projects' colours, with back-to-back
// entries of one project joined into one block and a 2px cut where the project changes. Stops mark
// where the day's first entry starts and its last one ends, on a track across the day's hours
// (08:00 to 18:00, widened to fit). Options add hour labels below (`ticks`, `spacing` pixels apart
// at least), a faint hour grid (`grid`), project codes in blocks wide enough (`codes`), the current
// time as a Now marker, and `focus`, which dims every entry but one.
//
// entries: from routeEntries(), with start and end in minutes since midnight.
// With a `label`, the line is a group of that name whose blocks are images in one Tab stop: hovering
// or focusing a block shows a card with its times, project and entries, the arrow keys move between
// blocks, and Escape hides the card. Without a label the line is decoration beside rows that say the
// same thing.
export default function RouteLine({
  entries, size = 'm', ticks = false, grid = false, spacing = 52, codes = false, now = null, focus = null, hours, label,
  className = '',
}) {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  const [hovered, setHovered] = useState(null);
  const [focused, setFocused] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [current, setCurrent] = useState(0);

  // Hour labels, the grid and codes depend on the line's width, measured before it is drawn and on
  // resize.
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
  const blocks = routeBlocks(entries, { keep: focus });
  const marks = width && (ticks || grid) ? routeTicks(span, width, spacing) : [];
  const nowShare = now == null ? null : share(now);
  const nowEdge = nowShare == null ? '' : nowShare < 8 ? 'route-now-start' : nowShare > 92 ? 'route-now-end' : '';

  const interactive = Boolean(label) && blocks.length > 0;
  const tabbable = Math.min(current, blocks.length - 1);
  const shown = dismissed ? null : (hovered ?? focused);
  const show = (setter) => (index) => { setDismissed(false); setter(index); };
  const hover = show(setHovered);
  const focusOn = show(setFocused);

  const moveTo = (index) => {
    const next = Math.max(0, Math.min(blocks.length - 1, index));
    setCurrent(next);
    ref.current.querySelectorAll('.route-block')[next]?.focus();
  };
  const onKeyDown = (event) => {
    if (event.key === 'Escape' && shown != null) { setDismissed(true); return; }
    const targets = { ArrowRight: tabbable + 1, ArrowLeft: tabbable - 1, Home: 0, End: blocks.length - 1 };
    if (!(event.key in targets)) return;
    event.preventDefault();
    moveTo(targets[event.key]);
  };

  const classes = [
    'route', size === 's' ? 'route-s' : size === 'l' ? 'route-l' : '', ticks ? 'route-has-ticks' : '',
    now != null ? 'route-has-now' : '', className,
  ];
  let role = { 'aria-hidden': true };
  if (interactive) role = { role: 'group', 'aria-label': label, onKeyDown, onMouseLeave: () => setHovered(null) };
  else if (label) role = { role: 'img', 'aria-label': label };

  return (
    <div ref={ref} className={classes.filter(Boolean).join(' ')} {...role}>
      <span className="route-track" />
      {grid && marks.map(hour => <span key={hour} className="route-grid" style={{ left: `${share(hour * 60)}%` }} />)}
      {blocks.map((block, index) => {
        const left = share(block.start);
        const right = share(block.end);
        const room = ((right - left) / 100) * width - 2;
        const summary = blockSummary(block);
        const parts = [
          'route-block', block.roundStart ? 'route-block-start' : '', block.roundEnd ? 'route-block-end' : '',
          focus != null && !block.entries.some(entry => entry.key === focus) ? 'route-block-dim' : '',
        ];
        const style = {
          left: `calc(${left}% + 1px)`, width: `calc(${right - left}% - 2px)`, '--block-color': block.color,
          '--block-ink': block.inks?.day, '--block-ink-night': block.inks?.night,
        };
        const access = interactive
          ? { role: 'img', 'aria-label': blockLabel(block), tabIndex: index === tabbable ? 0 : -1, onFocus: () => { setCurrent(index); focusOn(index); }, onBlur: () => setFocused(null), onMouseEnter: () => hover(index) }
          : { title: `${summary.from}–${summary.until} · ${summary.project} · ${fmtDuration(summary.minutes)}${summary.what ? `\n${summary.what}` : ''}` };
        return (
          <span key={block.key ?? index} className={parts.filter(Boolean).join(' ')} style={style} {...access}>
            {codes && block.code && block.inks && room >= CODE_ROOM ? block.code : null}
          </span>
        );
      })}
      {routeStops(entries).map(minutes => <span key={minutes} className="route-stop" style={{ left: `${share(minutes)}%` }} />)}
      {nowShare != null && (
        <span className={`route-now ${nowEdge}`} style={{ left: `${nowShare}%` }}>
          <span className="route-now-label">Now {clockTime(now)}</span>
        </span>
      )}
      {ticks && (
        <span className="route-ticks">
          {marks.map(hour => (
            <span key={hour} className="route-tick" style={{ left: `${share(hour * 60)}%` }}>{hour === 24 ? '24:00' : clockTime(hour * 60)}</span>
          ))}
        </span>
      )}
      {shown != null && blocks[shown] && <RouteCard block={blocks[shown]} at={(share(blocks[shown].start) + share(blocks[shown].end)) / 2} />}
    </div>
  );
}

// The card over a block: its project, times and length, and what was done. Near either end of the
// line it lines up with that end instead of centring on the block. Screen readers hear the same
// from the block's own name, so the card is hidden from them.
function RouteCard({ block, at }) {
  const { project, from, until, minutes, what } = blockSummary(block);
  let place = { left: `${at}%` };
  if (at < 22) place = { left: 0, transform: 'none' };
  else if (at > 78) place = { right: 0, transform: 'none' };
  return (
    <span aria-hidden="true" className="route-card" style={place}>
      <b>{project}</b>
      <span>{from}–{until}, {fmtDuration(minutes)}</span>
      {what && <span className="route-card-what">{what}</span>}
    </span>
  );
}
