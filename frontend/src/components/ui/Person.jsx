import { initials, roleName } from '../../utils/people.js';

// Someone's initials in a circle. Their name is always written beside it, so it is hidden from
// screen readers.
export function Avatar({ name, large = false, className = '' }) {
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-surface-2 font-bold text-ink-2 ${large ? 'h-12 w-12 text-[15px]' : 'h-8 w-8 text-xs'} ${className}`}>
      {initials(name)}
    </span>
  );
}

// A role as a chip, Admin drawn solid so it stands out in a list.
export function RoleChip({ role }) {
  const admin = role === 'admin';
  return (
    <span className={`inline-flex h-6 items-center whitespace-nowrap rounded-chip px-2 text-[12.5px] font-semibold ${admin ? 'bg-ink text-canvas' : 'text-ink-2 ring-1 ring-inset ring-rule-2'}`}>
      {roleName(role)}
    </span>
  );
}

// A name with the email under it, beside the avatar: the first cell of a row about a person.
export function PersonName({ name, email, children }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar name={name} />
      <span className="min-w-0">
        <span className="block break-words text-[14.5px] font-semibold leading-snug text-ink">{children ?? name}</span>
        {email && <span className="block break-all text-[12.5px] text-ink-3">{email}</span>}
      </span>
    </span>
  );
}
