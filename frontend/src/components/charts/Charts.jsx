import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line,
} from 'recharts';
import { paletteColor } from '../../utils/roleStyles.js';

const TOOLTIP_STYLE = {
  borderRadius: 12,
  border: '1px solid #e9d5ff',
  boxShadow: '0 8px 24px -8px rgba(139,92,246,0.35)',
  fontSize: 12,
};

function ChartCard({ title, accent = 'from-violet-500 to-fuchsia-500', children, empty }) {
  return (
    <div className="glass-card p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-full bg-gradient-to-br ${accent}`} />
        <h3 className="text-sm font-bold text-slate-700">{title}</h3>
      </div>
      {empty ? (
        <div className="flex h-56 items-center justify-center text-sm font-medium text-slate-300">
          No data for this range
        </div>
      ) : (
        <div style={{ width: '100%', height: 220 }}>{children}</div>
      )}
    </div>
  );
}

// Bar chart — hours per day (or week), with a violet -> fuchsia gradient fill.
export function HoursBarChart({ data, xKey = 'label' }) {
  return (
    <ChartCard title="Hours per period" accent="from-violet-500 to-indigo-500" empty={!data.length}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
          <defs>
            <linearGradient id="barFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8b5cf6" />
              <stop offset="100%" stopColor="#6366f1" />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={{ stroke: '#e2e8f0' }} />
          <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={{ stroke: '#e2e8f0' }} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [`${v}h`, 'Hours']} />
          <Bar dataKey="hours" fill="url(#barFill)" radius={[6, 6, 0, 0]} maxBarSize={36} />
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
    <ChartCard title="Hours per day by project" accent="from-fuchsia-500 to-rose-500" empty={!data.length}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={{ stroke: '#e2e8f0' }} />
          <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={{ stroke: '#e2e8f0' }} />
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
    <ChartCard title="Distribution by project" accent="from-amber-400 to-orange-500" empty={!data.length}>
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
    <ChartCard title="Weekly trend" accent="from-cyan-500 to-emerald-500" empty={!data.length}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
          <defs>
            <linearGradient id="lineFill" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#06b6d4" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={{ stroke: '#e2e8f0' }} />
          <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={{ stroke: '#e2e8f0' }} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => `${v}h`} />
          <Line type="monotone" dataKey="hours" stroke="url(#lineFill)" strokeWidth={3}
            dot={{ r: 4, fill: '#8b5cf6', strokeWidth: 0 }} activeDot={{ r: 6 }} />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
