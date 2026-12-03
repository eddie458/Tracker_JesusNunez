import { useCallback, useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CUSTOM_RANGE, RANGE_PRESETS, moveRangeEnd, rangeParams, rangePhrase, readRange } from '../utils/dateRange.js';
import { isoDate } from '../utils/format.js';
import Duration from './ui/Duration.jsx';
import Dialog, { DialogBody, DialogFooter } from './ui/Dialog.jsx';
import Icon from './Icon.jsx';

// The filters in the page's address, so a reload, Back or a shared link keeps them:
// ?range=week (or ?from=…&to=…), ?project_id=3, ?group_by=week and ?q=search. Changes replace the
// address rather than adding to the history, so Back leaves the page instead of undoing each change.
export function useFilters() {
  const [params, setParams] = useSearchParams();
  const range = readRange(params, isoDate());
  const projectId = params.get('project_id') ?? '';
  const groupBy = params.get('group_by') === 'week' ? 'week' : 'day';
  const search = params.get('q') ?? '';

  const update = useCallback((patch) => {
    setParams(current => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(patch)) {
        if (value) next.set(key, value); else next.delete(key);
      }
      return next;
    }, { replace: true });
  }, [setParams]);

  return {
    ...range, projectId, groupBy, search,
    setRange: next => update(rangeParams(next)),
    setSearch: text => update({ q: text }),
    setProjectId: id => update({ project_id: id }),
    setGroupBy: value => update({ group_by: value === 'week' ? value : null }),
    // In one change: each update starts from the address as it was when the page last rendered.
    clearOptions: () => update({ project_id: null, group_by: null }),
  };
}

const CONTROL = 'h-10 w-full min-w-0 appearance-none rounded-control border border-rule-2 bg-canvas text-sm font-medium text-ink transition-colors hover:border-ink-3 focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal max-sm:h-11 max-sm:text-base';

// A native select drawn as a button: the chosen option is its text, so the label can stay hidden.
function Select({ label, icon, showLabel = false, value, onChange, className = '', children }) {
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

function ProjectSelect({ filters, projects, ...props }) {
  return (
    <Select label="Project" value={filters.projectId} onChange={filters.setProjectId} {...props}>
      <option value="">All projects</option>
      {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
    </Select>
  );
}

function GroupSelect({ filters, showLabel, ...props }) {
  return (
    <Select label="Group by" showLabel={showLabel} value={filters.groupBy} onChange={filters.setGroupBy} {...props}>
      <option value="day">{showLabel ? 'Day' : 'Group by day'}</option>
      <option value="week">{showLabel ? 'Week' : 'Group by week'}</option>
    </Select>
  );
}

// From and to, shown once Custom dates is chosen.
function CustomDates({ filters }) {
  const change = (end, value) => filters.setRange({ preset: CUSTOM_RANGE, ...moveRangeEnd(filters, end, value) });
  const input = `${CONTROL} px-3 font-normal sm:w-auto`;
  return (
    <fieldset className="flex min-w-0 items-center gap-2 max-sm:order-1 max-sm:w-full">
      <legend className="sr-only">Custom dates</legend>
      <label className="min-w-0 flex-1 sm:flex-none">
        <span className="sr-only">From</span>
        <input type="date" value={filters.from} max={filters.to} onChange={event => change('from', event.target.value)} className={input} />
      </label>
      <span aria-hidden="true" className="text-sm text-ink-3">to</span>
      <label className="min-w-0 flex-1 sm:flex-none">
        <span className="sr-only">To</span>
        <input type="date" value={filters.to} min={filters.from} onChange={event => change('to', event.target.value)} className={input} />
      </label>
    </fieldset>
  );
}

// Searches the entries as you type. The text is kept as typed, and the address follows it.
function SearchField({ filters, open }) {
  const id = useId();
  const [text, setText] = useState(filters.search);
  // Back to the address's text when it changes from outside, such as Back or a link.
  useEffect(() => { setText(current => (current.trim() === filters.search ? current : filters.search)); }, [filters.search]);
  const change = (value) => { setText(value); filters.setSearch(value.trim()); };
  return (
    <div role="search" className={`relative min-w-0 max-sm:order-1 max-sm:w-full sm:block sm:w-60 ${open ? '' : 'max-sm:hidden'}`}>
      <label htmlFor={id} className="sr-only">Search entries</label>
      <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-ink-2" />
      <input id={id} type="search" value={text} onChange={event => change(event.target.value)} placeholder="Search entries"
        className={`${CONTROL} pl-9 pr-3 font-normal placeholder:text-ink-3`} />
    </div>
  );
}

// The filters for a list of time: a search on the Tasks page, a date range, a project and, on the
// dashboard, grouping by day or week, with the total for what's shown. On phones the project and
// grouping fold behind Filters, and the search behind its button.
export default function FilterBar({ filters, projects, groupBy = false, search = false, totalMinutes }) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(!!filters.search);
  const custom = filters.preset === CUSTOM_RANGE;
  const active = (filters.projectId ? 1 : 0) + (groupBy && filters.groupBy !== 'day' ? 1 : 0);

  const chooseRange = id => filters.setRange(id === CUSTOM_RANGE ? { ...filters, preset: CUSTOM_RANGE } : { preset: id });

  return (
    <div className="flex flex-wrap items-center gap-2">
      {search && <SearchField filters={filters} open={searchOpen} />}
      <Select label="Dates" icon="calendar" value={filters.preset} onChange={chooseRange} className="max-sm:flex-1 sm:w-44">
        {RANGE_PRESETS.map(preset => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
        <option value={CUSTOM_RANGE}>Custom dates</option>
      </Select>
      {custom && <CustomDates filters={filters} />}
      <div className="hidden sm:contents">
        <ProjectSelect filters={filters} projects={projects} className="sm:w-48" />
        {groupBy && <GroupSelect filters={filters} className="sm:w-44" />}
      </div>
      {search && (
        <button type="button" onClick={() => setSearchOpen(open => !open)} aria-expanded={searchOpen} aria-label="Search entries"
          className="btn-outline min-h-11 w-11 px-0 aria-expanded:border-ink-3 aria-expanded:bg-surface-2 sm:hidden">
          <Icon name="search" className="h-[18px] w-[18px]" />
        </button>
      )}
      <button type="button" onClick={() => setSheetOpen(true)} aria-haspopup="dialog" aria-expanded={sheetOpen} className="btn-outline min-h-11 px-3.5 sm:hidden">
        <Icon name="filter" className="h-[18px] w-[18px]" />Filters
        {active > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1.5 text-xs font-semibold text-canvas">{active}<span className="sr-only"> on</span></span>}
      </button>
      {totalMinutes != null && (
        <p className="text-sm text-ink-2 max-sm:order-2 max-sm:w-full sm:ml-auto">
          <Duration minutes={totalMinutes} className="mr-1.5 font-figures text-[21px] font-semibold tabular-nums text-ink" />{filters.search ? `matching, ${rangePhrase(filters.preset)}` : rangePhrase(filters.preset)}
        </p>
      )}

      {sheetOpen && (
        <Dialog title="Filters" onClose={() => setSheetOpen(false)} size="sm" closeOnScrim closeLabel="Close filters">
          <DialogBody className="space-y-4">
            <ProjectSelect filters={filters} projects={projects} showLabel />
            {groupBy && <GroupSelect filters={filters} showLabel />}
          </DialogBody>
          <DialogFooter>
            <button type="button" className="btn-outline" onClick={filters.clearOptions}>Clear filters</button>
            <button type="button" className="btn-primary" onClick={() => setSheetOpen(false)}>Done</button>
          </DialogFooter>
        </Dialog>
      )}
    </div>
  );
}
