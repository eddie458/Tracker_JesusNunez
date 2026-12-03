// A dashboard section's heading, with a short note on the right.
export default function SectionHead({ id, title, note, className = '' }) {
  return (
    <div className={`mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 ${className}`}>
      <h2 id={id} className="font-heading text-[21px] font-semibold leading-tight text-ink">{title}</h2>
      {note && <p className="text-[13px] text-ink-3">{note}</p>}
    </div>
  );
}
