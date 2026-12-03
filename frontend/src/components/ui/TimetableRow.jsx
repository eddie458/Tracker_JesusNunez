import { useId } from 'react';
import { dateOnly, fmtDuration, fmtDurationLong, timeOnly } from '../../utils/format.js';
import Icon from '../Icon.jsx';
import LineBadge from './LineBadge.jsx';

// Words read only by screen readers, to pace the row's name: "08:30 to 10:30, Sprint planning, …".
const Said = ({ children }) => <span className="sr-only">{children}</span>;
// A comma read the same way. It stays inline, unlike sr-only text, so it joins the word before it:
// "10:30, Sprint planning" rather than "10:30 , Sprint planning".
const Comma = () => <span className="sr-comma">, </span>;

// One entry in the timetable: its start above its end, the project's badge, the title with notes
// and attachments, the project and the duration. On phones the project moves under the title.
// The row is a button that opens the entry in the side panel. Its name is what it shows, in order,
// so speech input can use any of it, with the notes as its description.
export default function TimetableRow({ task, onOpen }) {
  const id = useId();
  const start = timeOnly(task.start_datetime);
  const end = timeOnly(task.end_datetime);
  const overnight = dateOnly(task.start_datetime) !== dateOnly(task.end_datetime);
  const project = task.project_name || 'No project';
  const files = Number(task.attachment_count) || 0;

  return (
    <li>
      <button type="button" onClick={() => onOpen(task)} aria-haspopup="dialog" aria-describedby={task.notes ? `${id}-notes` : undefined} className="timetable-row">
        <span className="timetable-time">
          <b>{start}</b>
          <Said> to </Said>
          <span>
            {end}
            {overnight
              ? <><sup aria-hidden="true" className="ml-0.5 text-[10px] font-semibold">+1</sup><Said> the next day, </Said></>
              : <Comma />}
          </span>
        </span>
        <LineBadge name={task.project_name} color={task.project_color} />
        <span className="min-w-0">
          <span className="timetable-title">{task.name}<Comma /></span>
          <span className={`timetable-meta ${task.notes || files ? '' : 'sm:hidden'}`}>
            <span className="min-w-0 truncate sm:hidden">{project}<Comma /></span>
            {task.notes && <span id={`${id}-notes`} aria-hidden="true" className="min-w-0 truncate max-sm:hidden">{task.notes}</span>}
            {files > 0 && (
              <span className="inline-flex shrink-0 items-center gap-[3px]">
                <Icon name="paperclip" className="h-3.5 w-3.5" /><span aria-hidden="true">{files}</span>
              </span>
            )}
          </span>
        </span>
        <span className="timetable-project max-sm:hidden">{project}<Comma /></span>
        <span className="timetable-duration">
          <span aria-hidden="true">{fmtDuration(task.duration_minutes)}</span>
          <Said>{fmtDurationLong(task.duration_minutes)}{files > 0 && `, ${files} ${files === 1 ? 'attachment' : 'attachments'}`}</Said>
        </span>
        <Icon name="more" className="h-[18px] w-[18px] justify-self-end text-ink-3 max-sm:hidden" />
      </button>
    </li>
  );
}
