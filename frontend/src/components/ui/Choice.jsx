const FOCUS = 'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-signal';

// A radio button drawn as a tile, a segment or a pill. The input stays in the page, so the arrow
// keys move between the options and screen readers announce the group, and the label shows the
// focus ring. Style the chosen one with has-[:checked]: or peer-checked:.
export default function Choice({ name, checked, onSelect, className = '', children, ...props }) {
  return (
    <label {...props} className={`relative cursor-pointer ${FOCUS} ${className}`}>
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="peer sr-only" />
      {children}
    </label>
  );
}

// A segment of a two- or three-way switch, such as Mode or Density, inside a Segments group.
export const SEGMENT = 'inline-flex h-9 items-center gap-[7px] rounded-[7px] px-3.5 text-sm font-medium text-ink-2 transition-colors hover:text-ink has-[:checked]:bg-canvas has-[:checked]:font-semibold has-[:checked]:text-ink has-[:checked]:ring-1 has-[:checked]:ring-rule-2 max-sm:h-10';

export function Segments({ children, className = '' }) {
  return <div className={`inline-flex gap-0.5 rounded-[9px] bg-surface-2 p-[3px] ${className}`}>{children}</div>;
}

// A tile in a list of options with a title and a note, such as a rule; the chosen one has a
// heavier ring.
export const TILE = 'flex min-w-0 flex-col gap-0.5 rounded-control px-3.5 pb-3 pt-2.5 ring-1 ring-inset ring-rule-2 transition-shadow hover:ring-ink-3 has-[:checked]:ring-2 has-[:checked]:ring-ink';

// A pill in a row of filters, such as where notes came from; the chosen one is solid ink.
export const PILL = 'inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-full px-[11px] text-[13px] font-medium text-ink-2 ring-1 ring-inset ring-rule-2 transition-colors hover:text-ink has-[:checked]:bg-ink has-[:checked]:text-canvas has-[:checked]:ring-0';
