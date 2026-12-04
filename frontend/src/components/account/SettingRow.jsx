import { useId } from 'react';

// One setting: what it is on the left, its controls on the right, stacked on narrow screens. A
// group of choices is a radiogroup named and described by the title and the line under it.
export default function SettingRow({ title, description, radiogroup = false, children }) {
  const id = useId();
  const named = { role: 'radiogroup', 'aria-labelledby': `${id}-title`, 'aria-describedby': description ? `${id}-description` : undefined };
  return (
    <div className={`grid gap-3 py-4 md:grid-cols-[230px_minmax(0,1fr)] md:gap-8 ${radiogroup ? 'md:items-center' : 'md:py-6'}`}>
      <div>
        <h2 id={`${id}-title`} className="font-text text-[15.5px] font-semibold leading-snug text-ink">{title}</h2>
        {description && <p id={`${id}-description`} className="mt-0.5 text-[13px] text-ink-3">{description}</p>}
      </div>
      <div {...(radiogroup ? named : {})} className="min-w-0">{children}</div>
    </div>
  );
}
