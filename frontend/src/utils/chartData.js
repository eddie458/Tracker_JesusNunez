export const projectLabel = name => name === '(none)' ? 'No project' : name;
export const chartHours = row => Number.isFinite(Number(row.minutes)) && row.minutes != null
  ? Number(row.minutes) / 60 : Number(row.hours) || 0;
export const formatChartHours = value => `${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })}h`;

export function formatChartDate(value, full = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return String(value ?? '');
  return new Intl.DateTimeFormat(undefined, {
    month: full ? 'long' : 'short', day: 'numeric', ...(full ? { year: 'numeric' } : {}), timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}

export function weekLabel(value) {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.toISOString().slice(0, 10);
}

// Preserve unique custom colors; distinguish projects sharing the default color.
// Sorting by name keeps assignments identical in the donut and stacked chart.
export function buildProjectColors(rows, theme) {
  const projects = new Map();
  rows.forEach(row => projects.set(row.label, row.color || projects.get(row.label)));
  const counts = new Map();
  projects.forEach(color => counts.set(color?.toLowerCase(), (counts.get(color?.toLowerCase()) || 0) + 1));
  const colors = new Map();
  const used = new Set();
  [...projects].sort(([a], [b]) => a.localeCompare(b)).forEach(([name, color]) => {
    if (name === '(none)') {
      colors.set(name, theme.neutral[500]);
      used.add(theme.neutral[500].toLowerCase());
    } else if (/^#[\da-f]{6}$/i.test(color) && color.toLowerCase() !== '#94a3b8' && counts.get(color.toLowerCase()) === 1) {
      colors.set(name, color);
      used.add(color.toLowerCase());
    }
  });
  const palette = [theme.accent[700], ...theme.companions, '#b77935', '#bc596c', '#5b8748', '#5867b0', '#268494', '#98638f'];
  let index = 0;
  [...projects.keys()].sort().forEach(name => {
    if (colors.has(name)) return;
    let color;
    do {
      color = palette[index] || `hsl(${(index * 137.508).toFixed(3)}deg 48% ${38 + index % 3 * 7}%)`;
      index++;
    } while (used.has(color.toLowerCase()));
    colors.set(name, color);
    used.add(color.toLowerCase());
  });
  return colors;
}

export function buildStackedChart(rows, colors) {
  const names = [...new Set(rows.map(row => row.project))].sort();
  const series = names.map((name, i) => ({ name, key: `project${i}`, color: colors.get(name) }));
  const keys = new Map(series.map(item => [item.name, item.key]));
  const dates = new Map();
  rows.forEach(row => {
    if (!dates.has(row.label)) dates.set(row.label, { label: row.label, ...Object.fromEntries(series.map(item => [item.key, 0])) });
    const day = dates.get(row.label);
    day[keys.get(row.project)] += chartHours(row);
  });
  return { data: [...dates.values()].sort((a, b) => a.label.localeCompare(b.label)), series };
}
