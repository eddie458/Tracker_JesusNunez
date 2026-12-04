import { projectColor } from '../../utils/chartData.js';
import { badgeInks } from '../../utils/projectColours.js';
import { projectCode } from '../../utils/timetable.js';

// A project's line badge: its two-letter code on its own colour, in white or black, whichever
// reads better on that colour by day and on its lighter night shade. A project without a colour
// gets a grey badge, and an entry without a project an outlined dash. The project's name is always
// written beside the badge or read out with it, so the badge itself is hidden from screen readers.
//
// A badge in a preview of one mode, such as the colour picker's night tile, is told its mode, since
// the page around it may be in the other.
export default function LineBadge({ name, color, mode, className = '' }) {
  if (!name) return <span aria-hidden="true" className={`line-badge line-badge-none ${className}`}>–</span>;
  const inks = badgeInks(color);
  const [day, night] = mode && inks ? [inks[mode], inks[mode]] : [inks?.day, inks?.night];
  const style = inks ? { '--badge': projectColor(color), '--badge-ink': day, '--badge-ink-night': night } : undefined;
  return <span aria-hidden="true" className={`line-badge ${className}`} style={style}>{projectCode(name)}</span>;
}
