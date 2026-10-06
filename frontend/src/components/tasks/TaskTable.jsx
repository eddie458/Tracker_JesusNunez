import { fmtHours, dateOnly, timeOnly } from '../../utils/format.js';

// Read-only unless onEdit/onDelete are provided. Renders as a stack of
// glassy row-cards, each with a colored left accent matching its project.
export default function TaskTable({ tasks, onEdit, onDelete, showUser = false, hideDate = false }) {
  if (!tasks.length) {
    return (
      <div className="glass-card p-10 text-center">
        <p className="text-3xl">🗂️</p>
        <p className="mt-2 text-sm font-medium text-slate-400">No tasks yet.</p>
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
            className="glass-card flex flex-wrap items-start gap-x-3 gap-y-2.5 py-3.5 pl-4 pr-4 transition hover:-translate-y-0.5 hover:shadow-glow sm:items-center sm:gap-4 sm:pr-5"
            style={{ borderLeft: `4px solid ${color}` }}
          >
            <div className="w-full min-w-0 sm:w-auto sm:min-w-[10rem] sm:flex-1">
              <p className="break-words text-sm font-semibold text-slate-700">{t.name}</p>
              {t.notes && <p className="text-xs text-slate-400">{t.notes}</p>}
              {showUser && <p className="mt-0.5 text-xs font-medium text-violet-500">{t.user_name}</p>}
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
                <span className="badge bg-slate-100 text-slate-400">No project</span>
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

            <div className="rounded-lg bg-gradient-to-r from-violet-50 to-fuchsia-50 px-2.5 py-1 text-sm font-bold text-violet-700">
              {fmtHours(t.duration_minutes)}
            </div>

            {editable && (
            <div className="ml-auto flex w-full items-center justify-end gap-3 border-t border-slate-100 pt-2 sm:w-auto sm:border-0 sm:pt-0">
                {onEdit && (
                  <button onClick={() => onEdit(t)} className="text-xs font-semibold text-indigo-500 hover:text-indigo-600 hover:underline underline-offset-2">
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
          </div>
        );
      })}
    </div>
  );
}
