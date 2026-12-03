import { projectColor } from '../../utils/chartData.js';
import { badgeInks, projectCode } from '../../utils/timetable.js';

// A project's line badge: its two-letter code on its own colour, in white or black, whichever
// reads better on that colour by day and on its lighter night shade. A project without a colour
// gets a grey badge, and an entry without a project an outlined dash. The project's name is always
// written beside the badge or read out with it, so the badge itself is hidden from screen readers.
export default function LineBadge({ name, color, className = '' }) {
  if (!name) return <span aria-hidden="true" className={`line-badge line-badge-none ${className}`}>–</span>;
  const inks = badgeInks(color);
  const style = inks ? { '--badge': projectColor(color), '--badge-ink': inks.day, '--badge-ink-night': inks.night } : undefined;
  return <span aria-hidden="true" className={`line-badge ${className}`} style={style}>{projectCode(name)}</span>;
}
