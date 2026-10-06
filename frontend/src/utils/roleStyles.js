// Consistent color language for the three roles across the app.
export const ROLE_STYLES = {
  admin:    { badge: 'bg-slate-100 text-slate-600' },
  employee: { badge: 'bg-teal-50 text-teal-700' },
  viewer:   { badge: 'bg-stone-100 text-stone-600' },
};

export function initials(name = '') {
  return name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}

// A small cycling palette for charts / project chips that lack a stored color.
export const PALETTE = ['var(--chart-0)', 'var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'rgb(var(--accent-500))', 'rgb(var(--neutral-500))', 'rgb(var(--accent-300))', 'rgb(var(--neutral-300))'];

export function paletteColor(index) {
  return PALETTE[index % PALETTE.length];
}
