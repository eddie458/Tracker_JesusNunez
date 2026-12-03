import Icon from '../Icon.jsx';

// One headline figure. Figures use the pairing's figure face; a project name (compact) uses the
// heading face instead.
export default function StatCard({ label, value, sub, icon = 'clock', compact = false }) {
  return (
    <div className="surface-card p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-ink-2">{label}</p>
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-control bg-surface-2 text-ink-2">
          <Icon name={icon} className="h-[18px] w-[18px]" />
        </span>
      </div>
      <p className={`mt-4 break-words font-semibold leading-tight text-ink ${compact ? 'font-heading text-xl sm:text-2xl' : 'font-figures text-3xl tabular-nums sm:text-4xl'}`}>{value}</p>
      {sub && <p className="mt-1 font-figures text-sm font-semibold tabular-nums text-ink-2">{sub}</p>}
    </div>
  );
}
