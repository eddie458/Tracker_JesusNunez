// Consistent color language for the three roles across the app.
export const ROLE_STYLES = {
  admin:    { badge: 'bg-surface-2 text-ink-2' },
  employee: { badge: 'bg-signal-soft text-signal-ink' },
  viewer:   { badge: 'bg-surface-2 text-ink-2' },
};

export function initials(name = '') {
  return name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}
