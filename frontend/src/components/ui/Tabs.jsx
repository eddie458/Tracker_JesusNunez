import { useId, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

// The tab a page shows, kept in the address as ?tab=, so a reload or a shared link opens the same
// one. The first tab leaves the address clean.
export function useTab(tabs, param = 'tab') {
  const [params, setParams] = useSearchParams();
  const ids = tabs.map(tab => tab.id);
  const current = ids.includes(params.get(param)) ? params.get(param) : ids[0];
  const select = (id) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (id === ids[0]) next.delete(param); else next.set(param, id);
    return next;
  }, { replace: true });
  return [current, select];
}

// Tabs that switch between the parts of a page. The arrow keys, Home and End move between the tabs
// and show each one, as in the ARIA tabs pattern, and Tab moves on into the panel.
export default function Tabs({ label, tabs, current, onSelect, className = '', children }) {
  const id = useId();
  const buttons = useRef({});
  const move = (event, index) => {
    const targets = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
    if (!(event.key in targets)) return;
    event.preventDefault();
    const next = tabs[(targets[event.key] + tabs.length) % tabs.length];
    onSelect(next.id);
    buttons.current[next.id]?.focus();
  };
  return (
    <div className={className}>
      <div role="tablist" aria-label={label} className="flex gap-[26px] border-b border-rule">
        {tabs.map((tab, index) => (
          <button key={tab.id} ref={element => { buttons.current[tab.id] = element; }} type="button" role="tab"
            id={`${id}-${tab.id}`} aria-controls={`${id}-panel`} aria-selected={tab.id === current}
            tabIndex={tab.id === current ? 0 : -1} onClick={() => onSelect(tab.id)} onKeyDown={event => move(event, index)}
            className="whitespace-nowrap pb-[11px] pt-2.5 text-[15px] font-medium text-ink-3 transition-colors hover:text-ink aria-selected:font-semibold aria-selected:text-ink aria-selected:shadow-[inset_0_-3px_0_var(--ink)]">
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${current}`} className="pt-6">{children}</div>
    </div>
  );
}
