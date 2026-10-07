import { fmtHours, dateOnly, timeOnly } from '../../utils/format.js';
import Icon from '../Icon.jsx';
import { useState } from 'react';
import TaskEvidence from './TaskEvidence.jsx';

// Read-only unless onEdit/onDelete are provided. Renders as a stack of
// cards with a full-width title and a separate metadata/action footer.
export default function TaskTable({ tasks, onEdit, onDelete, showUser = false, hideDate = false, onAttachmentsChanged }) {
  const [expanded, setExpanded] = useState(new Set());
  if (!tasks.length) {
    return (
      <div className="surface-card p-10 text-center">
        <span className="empty-icon"><Icon name="tasks" /></span>
        <p className="mt-2 text-sm font-medium text-slate-500">No tasks yet.</p>
      </div>
    );
  }
  const editable = onEdit || onDelete;

  return (
    <div className="space-y-2.5">
      {tasks.map((t) => {
        const crosses = dateOnly(t.start_datetime) !== dateOnly(t.end_datetime);
        const color = t.project_color || '#94a3b8';
        return (
          <div
            key={t.id}
            className="surface-card min-w-0 p-4 transition hover:border-slate-300 sm:px-5"
            style={{ borderLeft: `3px solid ${color}` }}
          >
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold leading-relaxed text-slate-800">{t.name}</p>
              {t.notes && <p className="mt-1 break-words text-xs leading-relaxed text-slate-500">{t.notes}</p>}
            </div>

            <div className="mt-3 flex min-w-0 flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                {t.project_name ? (
                  <span
                    className="badge max-w-full break-words whitespace-normal"
                    style={{ backgroundColor: `${color}1a`, color }}
                  >
                    {t.project_name}
                  </span>
                ) : (
                  <span className="badge bg-slate-100 text-slate-500">No project</span>
                )}

                {!hideDate && (
                  <div className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-slate-500">
                    <Icon name="calendar" className="h-3.5 w-3.5 shrink-0" />
                    {dateOnly(t.start_datetime)}
                  </div>
                )}

                <div className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium tabular-nums text-slate-500">
                  <Icon name="clock" className="h-3.5 w-3.5 shrink-0" />
                  {timeOnly(t.start_datetime)}–{timeOnly(t.end_datetime)}
                  {crosses && (
                    <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-600">
                      +1d
                    </span>
                  )}
                </div>

                <div className="shrink-0 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-700">
                  {fmtHours(t.duration_minutes)}
                </div>
                {showUser && <p className="min-w-0 break-words text-xs font-medium text-slate-500">{t.user_name}</p>}
              </div>

              {(t.attachment_count > 0 || editable) && <div className="flex shrink-0 flex-wrap items-center gap-1 self-end sm:self-auto">
                {(t.attachment_count > 0 || onEdit) && <button type="button" aria-expanded={expanded.has(t.id)} aria-controls={`evidence-${t.id}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-teal-50 px-2.5 py-2 text-xs font-medium text-teal-700 hover:bg-teal-100" onClick={() => setExpanded(previous => {
                  const next = new Set(previous); if (next.has(t.id)) next.delete(t.id); else next.add(t.id); return next;
                })}><Icon name="paperclip" className="h-3.5 w-3.5" />Evidence{t.attachment_count > 0 ? ` (${t.attachment_count})` : ''}</button>}

                {onEdit && (
                  <button onClick={() => onEdit(t)} className="btn-text min-h-10">
                    Edit
                  </button>
                )}
                {onDelete && (
                  <button onClick={() => onDelete(t)} className="btn-danger-ghost min-h-10">
                    Delete
                  </button>
                )}
              </div>}
            </div>
            {expanded.has(t.id) && <div id={`evidence-${t.id}`} className="mt-3 border-t border-slate-200 pt-4"><TaskEvidence taskId={t.id} canManage={!!onEdit} onChanged={onAttachmentsChanged} /></div>}
          </div>
        );
      })}
    </div>
  );
}
