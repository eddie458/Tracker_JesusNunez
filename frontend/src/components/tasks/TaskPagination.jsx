import { pagerItems } from '../../utils/taskGroups.js';

// Numbered on wider screens; phones get a compact "Page x of y" between the buttons.
export default function TaskPagination({ page, pageCount, first, last, total, onChange }) {
  return (
    <nav aria-label="Task pages" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p aria-live="polite" className="text-center text-xs font-medium tabular-nums text-slate-500 sm:text-left">
        Showing {first}–{last} of {total} tasks
      </p>
      <div className="flex items-center justify-between gap-2 sm:justify-end">
        <button type="button" disabled={page === 1} onClick={() => onChange(page - 1)} className="btn-outline">
          Previous
        </button>
        <span className="text-xs font-medium tabular-nums text-slate-500 sm:hidden">Page {page} of {pageCount}</span>
        <div className="hidden items-center gap-1 sm:flex">
          {pagerItems(page, pageCount).map((item, index) => (item === null ? (
            <span key={`gap-${index}`} aria-hidden="true" className="px-1 text-sm text-slate-400">…</span>
          ) : (
            <button
              key={item}
              type="button"
              aria-label={`Page ${item}`}
              aria-current={item === page ? 'page' : undefined}
              onClick={() => onChange(item)}
              className={`${item === page ? 'btn-primary' : 'btn-outline'} min-w-10 !px-2 tabular-nums`}
            >
              {item}
            </button>
          )))}
        </div>
        <button type="button" disabled={page === pageCount} onClick={() => onChange(page + 1)} className="btn-outline">
          Next
        </button>
      </div>
    </nav>
  );
}
