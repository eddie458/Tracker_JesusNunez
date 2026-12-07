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

// The ids that tie a tab list to its panel, which sit apart: the list on the page's band, the
// chosen part of the page below it on a panel.
export function useTabIds() {
  const id = useId();
  return { tab: tabId => `${id}-${tabId}`, panel: `${id}-panel` };
}

// Tabs that switch between the parts of a page, on the page's band. The arrow keys, Home and End
// move between the tabs and show each one, as in the ARIA tabs pattern, and Tab moves on into the
// panel. A tab with a count, such as requests waiting, shows it beside the label; countLabel says
// it in words for screen readers.
export function TabList({ ids, label, tabs, current, onSelect, className = '' }) {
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
    <div role="tablist" aria-label={label} className={`flex gap-5 border-b border-band-rule min-[390px]:gap-[26px] ${className}`}>
      {tabs.map((tab, index) => (
        <button key={tab.id} ref={element => { buttons.current[tab.id] = element; }} type="button" role="tab"
          id={ids.tab(tab.id)} aria-controls={ids.panel} aria-selected={tab.id === current}
          tabIndex={tab.id === current ? 0 : -1} onClick={() => onSelect(tab.id)} onKeyDown={event => move(event, index)}
          className="whitespace-nowrap pb-[11px] pt-2.5 text-[15px] font-medium text-band-ink-2 transition-colors hover:text-band-ink aria-selected:font-semibold aria-selected:text-band-ink aria-selected:shadow-[inset_0_-3px_0_var(--band-ink)]">
          {tab.label}
          {tab.count > 0 && (
            <span className="ml-2 inline-grid h-5 min-w-5 place-items-center rounded-full bg-band-action px-1.5 align-[1px] text-[11.5px] font-bold leading-none text-on-band-action">
              <span aria-hidden="true">{tab.count}</span><span className="sr-only">, {tab.countLabel ?? tab.count}</span>
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

// The chosen tab's part of the page, on a panel.
export function TabPanel({ ids, current, className = '', children }) {
  return <div role="tabpanel" id={ids.panel} aria-labelledby={ids.tab(current)} className={`panel ${className}`}>{children}</div>;
}
