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

const HEX = /^#[\da-f]{6}$/i;

// A project's own colour, lightened at night (tokens.css --project-lift) so dark colours still
// show on the night canvas. Projects without one use the no-project grey.
export const projectColor = (hex) => HEX.test(hex ?? '') ? `color-mix(in oklab, ${hex}, #fff var(--project-lift))` : 'var(--no-project)';

// Preserve unique custom colors; distinguish projects sharing the default color.
// Sorting by name keeps assignments identical in the donut and stacked chart.
// Colours are CSS values that follow day and night: the chart roles first, then fixed extras.
export function buildProjectColors(rows, theme) {
  const projects = new Map();
  rows.forEach(row => projects.set(row.label, row.color || projects.get(row.label)));
  const counts = new Map();
  projects.forEach(color => counts.set(color?.toLowerCase(), (counts.get(color?.toLowerCase()) || 0) + 1));
  const colors = new Map();
  // The day hex of every colour handed out, so a project's own colour is never handed out again.
  const used = new Set();
  [...projects].sort(([a], [b]) => a.localeCompare(b)).forEach(([name, color]) => {
    if (name === '(none)') {
      colors.set(name, 'var(--no-project)');
      used.add(theme.neutral[500].toLowerCase());
    } else if (HEX.test(color) && color.toLowerCase() !== '#94a3b8' && counts.get(color.toLowerCase()) === 1) {
      colors.set(name, projectColor(color));
      used.add(color.toLowerCase());
    }
  });
  const palette = [
    { css: 'var(--chart-0)', hex: theme.accent[700] },
    ...theme.companions.map((hex, i) => ({ css: `var(--chart-${i + 1})`, hex })),
    ...['#b77935', '#bc596c', '#5b8748', '#5867b0', '#268494', '#98638f'].map(hex => ({ css: projectColor(hex), hex })),
  ];
  let index = 0;
  [...projects.keys()].sort().forEach(name => {
    if (colors.has(name)) return;
    let entry;
    do {
      const hsl = `hsl(${(index * 137.508).toFixed(3)}deg 48% ${38 + index % 3 * 7}%)`;
      entry = palette[index] || { css: `color-mix(in oklab, ${hsl}, #fff var(--project-lift))`, hex: hsl };
      index++;
    } while (used.has(entry.hex.toLowerCase()));
    colors.set(name, entry.css);
    used.add(entry.hex.toLowerCase());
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
