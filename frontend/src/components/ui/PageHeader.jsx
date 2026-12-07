// A page's title with a line about what it shows, and the page's actions on the right. It sits on
// the page's band, so its text is in the band's inks; actions use .btn-band and .btn-band-primary.
// `actionsClassName` styles the row of actions, say to let it fill the width on phones.
export default function PageHeader({ title, meta, actions, before, className = '', actionsClassName = '' }) {
  return (
    <header className={`flex flex-wrap items-end justify-between gap-x-4 gap-y-3 ${className}`}>
      <div className="min-w-0">
        {before}
        <h1 className="page-heading break-words">{title}</h1>
        {meta && <p className="mt-1 break-words text-sm text-band-ink-2">{meta}</p>}
      </div>
      {actions && <div className={`flex flex-wrap items-center gap-2 ${actionsClassName}`}>{actions}</div>}
    </header>
  );
}
