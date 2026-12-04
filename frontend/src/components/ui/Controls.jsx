import { useId } from 'react';
import Icon from '../Icon.jsx';

// The filter controls above a list: a search box and selects drawn as buttons.
export const CONTROL = 'h-10 w-full min-w-0 appearance-none rounded-control border border-rule-2 bg-canvas text-sm font-medium text-ink transition-colors hover:border-ink-3 focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal max-sm:h-11 max-sm:text-base';

// A native select drawn as a button: the chosen option is its text, so the label can stay hidden.
export function Select({ label, icon, showLabel = false, value, onChange, className = '', children }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className={showLabel ? 'field-label' : 'sr-only'}>{label}</span>
      <span className="relative flex items-center">
        {icon && <Icon name={icon} className="pointer-events-none absolute left-3 h-[17px] w-[17px] text-ink-2" />}
        <select value={value} onChange={event => onChange(event.target.value)} className={`${CONTROL} pr-9 ${icon ? 'pl-9' : 'pl-3.5'}`}>
          {children}
        </select>
        <Icon name="chevronDown" className="pointer-events-none absolute right-3 h-4 w-4 text-ink-3" />
      </span>
    </label>
  );
}

// A search box: what it searches is its label and placeholder.
export function SearchBox({ label, value, onChange, className = '' }) {
  const id = useId();
  return (
    <div role="search" className={`relative min-w-0 ${className}`}>
      <label htmlFor={id} className="sr-only">{label}</label>
      <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-ink-2" />
      <input id={id} type="search" value={value} onChange={event => onChange(event.target.value)} placeholder={label}
        className={`${CONTROL} pl-9 pr-3 font-normal placeholder:text-ink-3`} />
    </div>
  );
}
