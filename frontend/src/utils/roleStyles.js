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
export const PALETTE = ['#0f766e', '#83a79c', '#6886a0', '#c1a46b', '#567768', '#9a8f9e', '#94a3b8', '#b8c9c0'];

export function paletteColor(index) {
  return PALETTE[index % PALETTE.length];
}
