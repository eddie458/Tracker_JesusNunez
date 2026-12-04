// A page's title with a line about what it shows, and the page's actions on the right.
export default function PageHeader({ title, meta, actions, className = '' }) {
  return (
    <header className={`flex flex-wrap items-end justify-between gap-x-4 gap-y-2 ${className}`}>
      <div className="min-w-0">
        <h1 className="page-heading break-words">{title}</h1>
        {meta && <p className="mt-1 text-sm text-ink-3">{meta}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1 lg:gap-2">{actions}</div>}
    </header>
  );
}
