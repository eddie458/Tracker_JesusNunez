import Icon from '../Icon.jsx';

const TONES = { ok: 'text-ok', warn: 'text-warn', danger: 'text-danger', off: 'text-ink-3' };

// A state in words beside an icon, so it never rests on colour alone: Active, Inactive, Expired.
export default function Status({ tone = 'off', icon, children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[13.5px] font-medium ${TONES[tone] ?? TONES.off} ${className}`}>
      <Icon name={icon} className="h-4 w-4 shrink-0" />{children}
    </span>
  );
}

// Whether someone can sign in.
export function ActiveStatus({ active }) {
  return active ? <Status tone="ok" icon="checkCircle">Active</Status> : <Status icon="minusCircle">Inactive</Status>;
}
