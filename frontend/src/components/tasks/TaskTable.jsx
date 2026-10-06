import { fmtHours, dateOnly, timeOnly } from '../../utils/format.js';
import Icon from '../Icon.jsx';
import { useState } from 'react';
import TaskEvidence from './TaskEvidence.jsx';

// Read-only unless onEdit/onDelete are provided. Renders as a stack of
// row cards, each with a colored left accent matching its project.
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
            className="surface-card flex flex-wrap items-start gap-x-3 gap-y-2.5 py-3.5 pl-4 pr-4 transition hover:border-slate-300 sm:items-center sm:gap-4 sm:pr-5"
            style={{ borderLeft: `3px solid ${color}` }}
          >
            <div className="w-full min-w-0 sm:w-auto sm:min-w-[10rem] sm:flex-1">
              <p className="break-words text-sm font-semibold text-slate-700">{t.name}</p>
              {t.notes && <p className="mt-1 break-words text-xs leading-relaxed text-slate-500">{t.notes}</p>}
              {showUser && <p className="mt-0.5 text-xs font-medium text-teal-500">{t.user_name}</p>}
            </div>

            <div className="flex items-center gap-1.5">
              {t.project_name ? (
                <span
                  className="badge"
                  style={{ backgroundColor: `${color}1a`, color }}
                >
                  {t.project_name}
                </span>
              ) : (
                <span className="badge bg-slate-100 text-slate-500">No project</span>
              )}
            </div>

            {!hideDate && (
              <div className="text-xs font-medium text-slate-500">
                {dateOnly(t.start_datetime)}
              </div>
            )}

            <div className="text-xs font-medium text-slate-500">
              {timeOnly(t.start_datetime)}–{timeOnly(t.end_datetime)}
              {crosses && (
                <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-600">
                  +1d
                </span>
              )}
            </div>

            <div className="rounded-md bg-slate-100 px-2.5 py-1 text-sm font-semibold tabular-nums text-slate-700">
              {fmtHours(t.duration_minutes)}
            </div>

            {(t.attachment_count > 0 || onEdit) && <button type="button" aria-expanded={expanded.has(t.id)} aria-controls={`evidence-${t.id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-teal-50 px-2.5 py-1.5 text-xs font-medium text-teal-700" onClick={() => setExpanded(previous => {
              const next = new Set(previous); if (next.has(t.id)) next.delete(t.id); else next.add(t.id); return next;
            })}><Icon name="paperclip" className="h-3.5 w-3.5" />Evidence{t.attachment_count > 0 ? ` (${t.attachment_count})` : ''}</button>}

            {editable && (
            <div className="ml-auto flex w-full items-center justify-end gap-3 border-t border-slate-100 pt-2 sm:w-auto sm:border-0 sm:pt-0">
                {onEdit && (
                  <button onClick={() => onEdit(t)} className="btn-text">
                    Edit
                  </button>
                )}
                {onDelete && (
                  <button onClick={() => onDelete(t)} className="btn-danger-ghost">
                    Delete
                  </button>
                )}
              </div>
            )}
            {expanded.has(t.id) && <div id={`evidence-${t.id}`} className="w-full border-t border-slate-200 pt-4"><TaskEvidence taskId={t.id} canManage={!!onEdit} onChanged={onAttachmentsChanged} /></div>}
          </div>
        );
      })}
    </div>
  );
}
