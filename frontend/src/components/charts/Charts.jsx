import { Fragment, useId, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fillPeriods, formatChartDate, hourTicks, stackPeriods } from '../../utils/chartData.js';
import { fmtDuration, mondayOf } from '../../utils/format.js';
import Icon from '../Icon.jsx';
import Duration from '../ui/Duration.jsx';
import LineBadge from '../ui/LineBadge.jsx';

// The chart theme: thin marks in the signal colour, or in each project's own colour where a chart
// splits by project, hairline grids and recessive axes from the colour roles, so charts follow the
// palette, day and night. Tooltips show on hover and, with the chart focused, on the arrow keys.
// Every chart can be read as a table instead.
const AXIS_TICK = { fontSize: 11.5, fill: 'var(--ink-3)', fontFamily: 'var(--font-figures)' };
const GRID = 'var(--rule)';
const MARGIN = { top: 10, right: 6, left: 0, bottom: 0 };
const hourTick = value => `${value}h`;
const minutesOf = hours => Math.round(hours * 60);

// The y axis for hours, in round steps from zero to just past the highest value. A function rather
// than a component, because Recharts only reads axes that are its own elements.
function hourAxis(data) {
  const ticks = hourTicks(Math.max(0, ...data.map(row => row.hours)));
  return <YAxis ticks={ticks} domain={[0, ticks.at(-1)]} interval={0} tick={AXIS_TICK} tickFormatter={hourTick} tickLine={false} axisLine={false} width={34} />;
}

// A chart's section: heading, note, and a switch between the chart and a table of its figures.
function ChartSection({ title, note, table, empty, className = '', children }) {
  const id = useId();
  const [view, setView] = useState('chart');
  return (
    <section aria-labelledby={`${id}-title`} className={`min-w-0 ${className}`}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="font-heading text-[21px] font-semibold leading-tight text-ink">{title}</h2>
          {note && <p className="mt-0.5 text-[13px] leading-snug text-ink-3">{note}</p>}
        </div>
        {!empty && (
          <div role="group" aria-label={`Show ${title.toLocaleLowerCase()} as`} className="inline-flex shrink-0 gap-0.5 rounded-[9px] bg-surface-2 p-[3px]">
            {[['chart', 'Chart'], ['table', 'Table']].map(([option, name]) => (
              <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)}
                className="inline-flex h-8 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-medium text-ink-2 transition-colors hover:text-ink aria-pressed:bg-canvas aria-pressed:font-semibold aria-pressed:text-ink aria-pressed:ring-1 aria-pressed:ring-rule-2">
                <Icon name={option} className="h-4 w-4" />{name}
              </button>
            ))}
          </div>
        )}
      </div>
      {empty
        ? <p className="border-y border-rule py-10 text-center text-sm text-ink-3">Nothing logged in these dates</p>
        : view === 'chart' ? children : table}
    </section>
  );
}

// A chart's figures as a table: a heading cell for each row, and its duration. With `detail`, a
// last column lists each row's parts.
function FigureTable({ caption, columns, detail, rows }) {
  const hug = detail ? 'whitespace-nowrap' : '';
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="border-b-2 border-ink">
          {columns.map((column, index) => (
            <th key={column} scope="col" className={`pb-1.5 text-[13px] font-semibold text-ink-2 ${hug} ${index ? 'text-right' : 'text-left'}`}>{column}</th>
          ))}
          {detail && <th scope="col" className="w-full pb-1.5 pl-4 text-left text-[13px] font-semibold text-ink-2 sm:pl-6">{detail}</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ key, head, short, minutes, parts }) => (
          <tr key={key} className="border-b border-rule">
            <th scope="row" className={`py-2 text-left align-baseline font-normal text-ink-2 ${hug}`}>
              {/* On a phone the projects need the room, so dates go short there. */}
              {short ? <><span className="sm:hidden">{short}</span><span className="max-sm:hidden">{head}</span></> : head}
            </th>
            <td className={`py-2 text-right align-baseline font-figures text-base font-semibold tabular-nums text-ink ${hug}`}><Duration minutes={minutes} /></td>
            {detail && <td className="py-2 pl-4 align-baseline sm:pl-6"><ProjectParts parts={parts} /></td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// A day's or week's projects and their time, for the table: in the legend's order.
function ProjectParts({ parts }) {
  if (!parts.length) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5">
      {parts.map(part => (
        <li key={part.key} className="inline-flex items-center gap-1.5 text-[13px] text-ink-2">
          <LineBadge name={part.name} color={part.hex} />{part.name ?? 'No project'}
          <Duration minutes={part.minutes} className="whitespace-nowrap font-figures font-semibold tabular-nums text-ink" />
        </li>
      ))}
    </ul>
  );
}

// The readout: the date and its total and, on a chart split by project, each project's time from
// the top of the bar down, as the parts are stacked. Values lead and names follow, each keyed with
// a short stroke of its colour.
function ChartTooltip({ active, payload, label, week = false, series = [] }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const hours = series.length ? row.hours : Number(payload[0].value);
  const parts = series.filter(item => row[item.key] > 0).reverse();
  return (
    <div className="max-w-[300px] rounded-control border border-rule-2 bg-canvas px-3 py-2">
      <p className="text-xs font-semibold text-ink-2">{week ? 'Week of ' : ''}{formatChartDate(label, true)}</p>
      <p className="mt-0.5 font-figures text-lg font-semibold leading-tight tabular-nums text-ink">{fmtDuration(minutesOf(hours))}</p>
      {parts.length > 0 && (
        <div className="mt-1.5 grid grid-cols-[12px_auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1 text-[13px]">
          {parts.map(item => (
            <Fragment key={item.key}>
              <span aria-hidden="true" className="h-[3px] rounded-full" style={{ background: item.fill }} />
              <span className="text-right font-figures font-semibold tabular-nums text-ink">{fmtDuration(minutesOf(row[item.key]))}</span>
              <span className="break-words text-ink-2">{item.name ?? 'No project'}</span>
            </Fragment>
          ))}
        </div>
      )}
    </div>
  );
}

// The projects of a chart split by project, from the baseline up: the same badges as elsewhere.
function ProjectLegend({ series }) {
  return (
    <ul aria-label="Projects" className="mb-3 flex flex-wrap gap-x-[18px] gap-y-1.5 text-[13px] text-ink-2">
      {series.map(item => (
        <li key={item.key} className="inline-flex items-center gap-[7px]"><LineBadge name={item.name} color={item.hex} />{item.name ?? 'No project'}</li>
      ))}
    </ul>
  );
}

// One project's part of a bar. 2px of the panel shows between it and the part below, and the
// highest part carries the bar's 4px rounded end. A part too short for the gap stays a 1px sliver.
const GAP = 2;
function Segment({ x, y, width, height, fill, payload, dataKey }) {
  if (!(height > 0 && width > 0)) return null;
  const bottom = y + height - (payload.bottom === dataKey ? 0 : GAP);
  const top = Math.min(y, bottom - 1);
  const r = payload.top === dataKey ? Math.min(4, width / 2, bottom - top) : 0;
  const d = r
    ? `M${x},${bottom}V${top + r}A${r},${r} 0 0 1 ${x + r},${top}H${x + width - r}A${r},${r} 0 0 1 ${x + width},${top + r}V${bottom}Z`
    : `M${x},${top}H${x + width}V${bottom}H${x}Z`;
  return <path d={d} fill={fill} />;
}

// Hours per day or per week in the chosen dates, as thin bars split into each project's part, so
// every bar shows the mix of its time as well as the total. `stacked` holds each day's time by
// project; without it the bars are one colour.
export function HoursChart({ rows, stacked = [], from, to, period = 'day', className }) {
  const week = period === 'week';
  const stack = stacked.length ? stackPeriods(stacked, from, to, period) : null;
  const data = stack?.data ?? fillPeriods(rows, from, to, period);
  const series = stack?.series ?? [];
  const total = data.reduce((sum, row) => sum + minutesOf(row.hours), 0);
  const peak = data.reduce((best, row) => (row.hours > (best?.hours ?? -1) ? row : best), null);
  const note = peak && `${fmtDuration(total)} in all; most ${week ? 'in the week of' : 'on'} ${formatChartDate(peak.label)}, ${fmtDuration(minutesOf(peak.hours))}`;
  const title = week ? 'Hours per week' : 'Hours per day';
  const parts = row => series.filter(item => row[item.key] > 0)
    .map(item => ({ key: item.key, name: item.name, hex: item.hex, minutes: minutesOf(row[item.key]) }));
  const table = (
    <FigureTable caption={title} columns={[week ? 'Week of' : 'Day', 'Time']} detail={stack && 'Projects'}
      rows={data.map(row => ({
        key: row.label, head: formatChartDate(row.label, true), short: formatChartDate(row.label), minutes: minutesOf(row.hours), parts: parts(row),
      }))} />
  );
  return (
    <ChartSection title={title} note={note} table={table} empty={!total} className={className}>
      {series.length > 1 && <ProjectLegend series={series} />}
      <div className="h-56 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%" debounce={50}>
          <BarChart data={data} margin={MARGIN} barCategoryGap="28%" accessibilityLayer title={`${title}. The arrow keys move between ${week ? 'weeks' : 'days'}.`}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={AXIS_TICK} tickFormatter={value => formatChartDate(value)} tickLine={false} axisLine={{ stroke: 'var(--rule-2)' }} minTickGap={24} tickMargin={8} height={28} />
            {hourAxis(data)}
            <Tooltip content={<ChartTooltip week={week} series={series} />} cursor={{ fill: 'var(--surface-2)' }} wrapperStyle={{ zIndex: 20 }} isAnimationActive={false} />
            {stack
              ? series.map(item => (
                <Bar key={item.key} dataKey={item.key} name={item.name ?? 'No project'} stackId="projects" fill={item.fill} shape={<Segment />} maxBarSize={16} isAnimationActive={false} />
              ))
              : <Bar dataKey="hours" name="Hours" fill="var(--chart)" radius={[4, 4, 0, 0]} maxBarSize={14} isAnimationActive={false} />}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartSection>
  );
}

// Whole weeks from `from` to the chosen dates' last, as a 2px line. This week counts only the days
// so far.
export function WeeklyTrend({ rows, from, to, today, className }) {
  const data = fillPeriods(rows, from, to, 'week');
  const current = data.at(-1)?.label === mondayOf(today);
  const note = data.length > 1 && `Weeks of ${formatChartDate(data[0].label)} to ${formatChartDate(data.at(-1).label)}${current ? ', this week so far' : ''}`;
  const table = (
    <FigureTable caption="Weekly totals" columns={['Week of', 'Time']}
      rows={data.map(row => ({ key: row.label, head: formatChartDate(row.label, true), minutes: minutesOf(row.hours) }))} />
  );
  return (
    <ChartSection title="Weekly totals" note={note} table={table} empty={!data.some(row => row.hours)} className={className}>
      <div className="h-56 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%" debounce={50}>
          <LineChart data={data} margin={{ ...MARGIN, left: 4, right: 12 }} accessibilityLayer title="Weekly totals. The arrow keys move between weeks.">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={AXIS_TICK} tickFormatter={value => formatChartDate(value)} tickLine={false} axisLine={{ stroke: 'var(--rule-2)' }} minTickGap={24} tickMargin={8} height={28} />
            {hourAxis(data)}
            <Tooltip content={<ChartTooltip week />} cursor={{ stroke: 'var(--rule-2)' }} wrapperStyle={{ zIndex: 20 }} isAnimationActive={false} />
            <Line type="linear" dataKey="hours" name="Hours" stroke="var(--chart)" strokeWidth={2}
              dot={{ r: 4, fill: 'var(--chart)', stroke: 'var(--canvas)', strokeWidth: 2 }}
              activeDot={{ r: 5, fill: 'var(--chart)', stroke: 'var(--canvas)', strokeWidth: 2 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartSection>
  );
}
