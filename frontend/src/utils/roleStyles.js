// Consistent color language for the three roles across the app.
export const ROLE_STYLES = {
  admin:    { badge: 'bg-fuchsia-100 text-fuchsia-700', gradient: 'from-fuchsia-500 to-rose-500' },
  employee: { badge: 'bg-cyan-100 text-cyan-700',        gradient: 'from-cyan-500 to-blue-500' },
  viewer:   { badge: 'bg-amber-100 text-amber-700',      gradient: 'from-amber-400 to-orange-500' },
};

export function initials(name = '') {
  return name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}

// A small cycling palette for charts / project chips that lack a stored color.
export const PALETTE = ['#8b5cf6', '#ec4899', '#06b6d4', '#f59e0b', '#10b981', '#f43f5e', '#6366f1', '#14b8a6'];

export function paletteColor(index) {
  return PALETTE[index % PALETTE.length];
}
