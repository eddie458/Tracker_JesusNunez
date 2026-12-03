import { useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, AreaChart, Area,
} from 'recharts';
import Icon from '../Icon.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { buildProjectColors, buildStackedChart, chartHours, formatChartDate, formatChartHours, projectLabel, weekLabel } from '../../utils/chartData.js';

// Recessive axes and hairline grids from the colour roles, so charts follow day and night.
const AXIS_TICK = { fontSize: 11, fill: 'var(--ink-3)' };
const GRID = 'var(--rule)';
const BAR_CURSOR = { fill: 'var(--surface-2)' };
const MARGIN = { top: 12, right: 16, left: 0, bottom: 4 };

function ChartCard({ title, description, icon = 'clock', metric, children, empty }) {
  return (
    <section aria-label={title} className="surface-card flex min-w-0 flex-col p-4 sm:p-5">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="icon-tile shrink-0"><Icon name={icon} className="h-4 w-4" /></span>
          <div className="min-w-0">
            <h3 className="font-heading text-lg font-semibold leading-tight text-ink">{title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-ink-3">{description}</p>
          </div>
        </div>
        {metric && <span className="shrink-0 rounded-chip bg-signal-soft px-2 py-1 font-figures text-sm font-semibold tabular-nums text-signal-ink">{metric}</span>}
      </div>
      {empty ? (
        <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-control border border-dashed border-rule-2 text-sm text-ink-3">
          <Icon name={icon} className="h-7 w-7 text-ink-3" />
          No data for this range
        </div>
      ) : children}
    </section>
  );
}

function ChartTooltip({ active, payload, label, weekly = false, total }) {
  if (!active || !payload?.length) return null;
  const entries = payload.filter(item => Number(item.value) > 0);
  if (!entries.length) return null;
  const hours = entries.reduce((sum, item) => sum + Number(item.value), 0);
  return (
    <div className="w-56 max-w-[calc(100vw-3rem)] rounded-control border border-rule bg-canvas p-3">
      <p className="mb-2 break-words text-xs font-semibold text-ink">
        {label ? `${weekly ? 'Week of ' : ''}${formatChartDate(label, true)}` : projectLabel(entries[0].name)}
      </p>
      <ul className="max-h-48 space-y-2 overflow-y-auto">
        {entries.map((item, i) => <li key={`${item.dataKey}-${i}`} className="flex items-start justify-between gap-3 text-xs">
          <span className="flex min-w-0 items-start gap-2 text-ink-2"><span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: item.color?.startsWith('url(') ? 'var(--chart-0)' : item.color || item.payload?.fill }} /><span className="break-words">{projectLabel(item.name)}</span></span>
          <span className="shrink-0 font-figures text-[13px] font-semibold tabular-nums text-ink">{formatChartHours(item.value)}</span>
        </li>)}
      </ul>
      {entries.length > 1 && <p className="mt-3 flex justify-between border-t border-rule pt-2 text-xs font-semibold text-ink"><span>Total</span><span className="font-figures text-[13px] tabular-nums">{formatChartHours(hours)}</span></p>}
      {total > 0 && <p className="mt-2 text-xs text-ink-3">{(hours / total * 100).toFixed(1)}% of total time</p>}
    </div>
  );
}

function ProjectLegend({ entries, total }) {
  return (
    <div className="mt-4 border-t border-rule pt-3">
      <ul aria-label="Project legend" tabIndex={0} className="grid max-h-48 grid-cols-1 gap-x-5 gap-y-2 overflow-y-auto pr-1 sm:grid-cols-2">
        {entries.map(item => <li key={item.name} className="flex min-w-0 items-start gap-2 text-xs leading-relaxed">
          <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: item.color }} />
          <span className="min-w-0 flex-1 break-words text-ink-2">{projectLabel(item.name)}</span>
          {total > 0 && <span className="shrink-0 text-right font-figures text-[13px] tabular-nums text-ink-2">{formatChartHours(item.hours)}<span className="block text-[10px] text-ink-3">{(item.hours / total * 100).toFixed(1)}%</span></span>}
        </li>)}
      </ul>
    </div>
  );
}

function useProjectColors(rows, provided) {
  const { theme } = useTheme();
  return useMemo(() => provided || buildProjectColors(rows, theme), [rows, provided, theme]);
}

function PeriodSummary({ rows, period }) {
  const total = rows.reduce((sum, row) => sum + row.hours, 0);
  const peak = rows.reduce((best, row) => row.hours > (best?.hours ?? -1) ? row : best, null);
  return <div className="mt-auto pt-4">
    <div className="grid grid-cols-2 gap-3 border-t border-rule pt-3">
      <div className="rounded-control bg-surface p-3">
        <p className="text-[11px] text-ink-2">Average per logged {period}</p>
        <p className="mt-1 font-figures text-xl font-semibold tabular-nums text-ink">{formatChartHours(total / (rows.length || 1))}</p>
        <p className="mt-1 text-[10px] text-ink-3">{rows.length} logged {period}{rows.length === 1 ? '' : 's'}</p>
      </div>
      <div className="rounded-control bg-signal-soft p-3">
        <p className="text-[11px] text-ink-2">Highest logged {period}</p>
        <p className="mt-1 font-figures text-xl font-semibold tabular-nums text-signal-ink">{formatChartHours(peak?.hours || 0)}</p>
        <p className="mt-1 text-[10px] text-ink-3">{period === 'week' ? 'Week of ' : ''}{formatChartDate(peak?.label)}</p>
      </div>
    </div>
  </div>;
}

export function HoursBarChart({ data, xKey = 'label', period = 'day' }) {
  const rows = data.map(row => ({ ...row, [xKey]: period === 'week' ? weekLabel(row[xKey]) : row[xKey], hours: chartHours(row) }));
  const total = rows.reduce((sum, row) => sum + row.hours, 0);
  return (
    <ChartCard title={period === 'week' ? 'Hours per week' : 'Hours per day'} description="Logged time in your selected range" icon="calendar" metric={rows.length ? formatChartHours(total) : null} empty={!rows.length}>
      <div className="h-64 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%" debounce={50}>
          <BarChart data={rows} margin={MARGIN} accessibilityLayer>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey={xKey} tick={AXIS_TICK} tickFormatter={value => formatChartDate(value)} tickLine={false} axisLine={false} minTickGap={28} tickMargin={12} height={36} />
            <YAxis tick={AXIS_TICK} tickFormatter={formatChartHours} tickLine={false} axisLine={false} width={42} tickCount={5} domain={[0, 'auto']} />
            <Tooltip wrapperStyle={{ zIndex: 20 }} content={<ChartTooltip weekly={period === 'week'} />} cursor={{ ...BAR_CURSOR, radius: 4 }} />
            <Bar name="Hours" dataKey="hours" fill="var(--chart-0)" radius={[4, 4, 0, 0]} maxBarSize={34} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <PeriodSummary rows={rows} period={period} />
    </ChartCard>
  );
}

export function StackedByProject({ stacked, projectColors }) {
  const colors = useProjectColors(stacked.map(row => ({ label: row.project, color: row.color })), projectColors);
  const { data, series } = buildStackedChart(stacked, colors);
  return (
    <ChartCard title="Daily project mix" description="How each day's time is shared across projects" icon="folder" empty={!data.length}>
      <div className="h-64 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%" debounce={50}>
          <BarChart data={data} margin={MARGIN} accessibilityLayer>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={AXIS_TICK} tickFormatter={value => formatChartDate(value)} tickLine={false} axisLine={false} minTickGap={28} tickMargin={12} height={36} />
            <YAxis tick={AXIS_TICK} tickFormatter={formatChartHours} tickLine={false} axisLine={false} width={42} tickCount={5} domain={[0, 'auto']} />
            <Tooltip wrapperStyle={{ zIndex: 20 }} content={<ChartTooltip />} cursor={BAR_CURSOR} />
            {/* A canvas-coloured edge keeps a gap between stacked segments. */}
            {series.map(item => <Bar key={item.key} name={item.name} dataKey={item.key} stackId="projects" fill={item.color} stroke="var(--canvas)" strokeWidth={1} maxBarSize={34} isAnimationActive={false} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ProjectLegend entries={series} />
    </ChartCard>
  );
}

export function ProjectDonut({ data, projectColors }) {
  const colors = useProjectColors(data, projectColors);
  const rows = data.map(row => ({ ...row, hours: chartHours(row), fill: colors.get(row.label) })).filter(row => row.hours > 0).sort((a, b) => b.hours - a.hours);
  const total = rows.reduce((sum, row) => sum + row.hours, 0);
  return (
    <ChartCard title="Time by project" description="Your project allocation, ranked by hours" icon="folder" empty={!rows.length}>
      <div className="relative h-64 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%" debounce={50}>
          <PieChart>
            <Pie data={rows} dataKey="hours" nameKey="label" cx="50%" cy="50%" innerRadius={72} outerRadius={100} paddingAngle={rows.length > 1 ? 0.6 : 0} cornerRadius={2} isAnimationActive={false}>
              {rows.map(row => <Cell key={row.label} fill={row.fill} stroke="var(--canvas)" strokeWidth={2} />)}
            </Pie>
            <Tooltip wrapperStyle={{ zIndex: 20 }} content={<ChartTooltip total={total} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-3">Total time</p>
          <p className="mt-1 max-w-32 break-words text-center font-figures text-2xl font-semibold tabular-nums text-ink">{formatChartHours(total)}</p>
          <p className="mt-1 text-xs text-ink-3">{rows.length} {rows.length === 1 ? 'project' : 'projects'}</p>
        </div>
      </div>
      <ProjectLegend entries={rows.map(row => ({ name: row.label, color: row.fill, hours: row.hours }))} total={total} />
    </ChartCard>
  );
}

export function WeeklyTrend({ data }) {
  const rows = data.map(row => ({ ...row, label: weekLabel(row.label), hours: chartHours(row) }));
  return (
    <ChartCard title="Weekly trend" description="Recent weekly totals · edge weeks may be partial" icon="calendar" empty={!rows.length}>
      <div className="h-64 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%" debounce={50}>
          <AreaChart data={rows} margin={MARGIN} accessibilityLayer>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={AXIS_TICK} tickFormatter={value => formatChartDate(value)} tickLine={false} axisLine={false} minTickGap={28} tickMargin={12} height={36} />
            <YAxis tick={AXIS_TICK} tickFormatter={formatChartHours} tickLine={false} axisLine={false} width={42} tickCount={5} domain={[0, 'auto']} />
            <Tooltip wrapperStyle={{ zIndex: 20 }} content={<ChartTooltip weekly />} cursor={{ stroke: 'var(--rule-2)' }} />
            <Area type="monotone" name="Hours" dataKey="hours" stroke="var(--chart-0)" strokeWidth={2} fill="var(--chart-0)" fillOpacity={0.1} dot={{ r: rows.length < 20 ? 3 : 0, fill: 'var(--chart-0)', stroke: 'var(--canvas)', strokeWidth: 2 }} activeDot={{ r: 5, stroke: 'var(--canvas)', strokeWidth: 2 }} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <PeriodSummary rows={rows} period="week" />
      <p className="mt-3 text-[11px] leading-relaxed text-ink-3">Weeks starting {formatChartDate(rows[0]?.label)} – {formatChartDate(rows.at(-1)?.label)}. Partial weeks aren't full-week comparisons.</p>
    </ChartCard>
  );
}
