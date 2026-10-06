import Icon from '../Icon.jsx';

const tones = { teal: 'var(--tone-0)', blue: 'var(--tone-1)', violet: 'var(--tone-2)', amber: 'var(--tone-3)' };

export default function StatCard({ label, value, sub, icon = 'clock', compact = false, tone = 'teal' }) {
  return (
    <div className="surface-card stat-card p-5" style={{ '--stat-rgb': tones[tone] || tones.teal }}>
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <div className="stat-icon grid h-8 w-8 place-items-center rounded-lg">
          <Icon name={icon} className="h-[18px] w-[18px]" />
        </div>
      </div>
      <p className={`font-display mt-4 break-words font-semibold tabular-nums text-slate-900 ${compact ? 'text-lg leading-7 sm:text-xl' : 'text-2xl sm:text-3xl'}`}>{value}</p>
      {sub && <p className="mt-1 text-xs font-medium text-slate-500">{sub}</p>}
    </div>
  );
}
