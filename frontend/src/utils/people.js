// The people in Administration and on the People page: the name of each role and the initials
// in someone's avatar.
export const ROLE_NAMES = { admin: 'Admin', employee: 'Employee', viewer: 'Viewer' };

export const roleName = (role) => ROLE_NAMES[role] ?? role;

export function initials(name = '') {
  return name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}
