import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line,
} from 'recharts';
import { paletteColor } from '../../utils/roleStyles.js';

const TOOLTIP_STYLE = {
  borderRadius: 8,
  border: '1px solid rgb(var(--neutral-200))',
  color: 'rgb(var(--neutral-800))',
  backgroundColor: 'white',
  boxShadow: '0 4px 16px rgba(28,45,40,0.08)',
  fontSize: 12,
};

function ChartCard({ title, children, empty }) {
  return (
    <div className="surface-card p-4 sm:p-5">
      <div className="mb-5 flex items-center gap-2">
        <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
      </div>
      {empty ? (
        <div className="flex h-56 items-center justify-center rounded-lg bg-slate-50 text-sm text-slate-500">
          No data for this range
        </div>
      ) : (
        <div style={{ width: '100%', height: 220 }}>{children}</div>
      )}
    </div>
  );
}

// Bar chart — hours per day or week.
export function HoursBarChart({ data, xKey = 'label' }) {
  return (
    <ChartCard title="Hours per period" empty={!data.length}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--neutral-100))" />
          <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: 'rgb(var(--neutral-500))' }} axisLine={{ stroke: 'rgb(var(--neutral-200))' }} />
          <YAxis tick={{ fontSize: 11, fill: 'rgb(var(--neutral-500))' }} axisLine={{ stroke: 'rgb(var(--neutral-200))' }} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [`${v}h`, 'Hours']} />
          <Bar dataKey="hours" fill="var(--chart-0)" radius={[4, 4, 0, 0]} maxBarSize={32} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

// Stacked bar — hours per day by project.
export function StackedByProject({ stacked }) {
  const byDate = {};
  const projects = {};
  stacked.forEach((r, i) => {
    byDate[r.label] = byDate[r.label] || { label: r.label };
    byDate[r.label][r.project] = (byDate[r.label][r.project] || 0) + r.hours;
    if (!projects[r.project]) projects[r.project] = r.color && r.color !== '#94a3b8' ? r.color : paletteColor(Object.keys(projects).length);
  });
  const data = Object.values(byDate);
  const projectNames = Object.keys(projects);

  return (
    <ChartCard title="Hours per day by project" empty={!data.length}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--neutral-100))" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'rgb(var(--neutral-500))' }} axisLine={{ stroke: 'rgb(var(--neutral-200))' }} />
          <YAxis tick={{ fontSize: 11, fill: 'rgb(var(--neutral-500))' }} axisLine={{ stroke: 'rgb(var(--neutral-200))' }} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => `${v}h`} />
          <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" />
          {projectNames.map((name) => (
            <Bar key={name} dataKey={name} stackId="a" fill={projects[name]} radius={[4, 4, 0, 0]} maxBarSize={36} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

// Donut — distribution by project.
export function ProjectDonut({ data }) {
  return (
    <ChartCard title="Distribution by project" empty={!data.length}>
      <ResponsiveContainer>
        <PieChart>
          <Pie
            data={data}
            dataKey="hours"
            nameKey="label"
            innerRadius={55}
            outerRadius={90}
            paddingAngle={3}
            cornerRadius={6}
          >
            {data.map((d, i) => (
              <Cell key={i} fill={d.color && d.color !== '#94a3b8' ? d.color : paletteColor(i)} stroke="white" strokeWidth={2} />
            ))}
          </Pie>
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => `${v}h`} />
          <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

// Line — weekly trend.
export function WeeklyTrend({ data }) {
  return (
    <ChartCard title="Weekly trend" empty={!data.length}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--neutral-100))" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'rgb(var(--neutral-500))' }} axisLine={{ stroke: 'rgb(var(--neutral-200))' }} />
          <YAxis tick={{ fontSize: 11, fill: 'rgb(var(--neutral-500))' }} axisLine={{ stroke: 'rgb(var(--neutral-200))' }} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => `${v}h`} />
          <Line type="monotone" dataKey="hours" stroke="var(--chart-0)" strokeWidth={2.5}
            dot={{ r: 3, fill: 'var(--chart-0)', strokeWidth: 0 }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
