const dashboard = { to: '/', label: 'Dashboard', icon: 'dashboard' };
const tasks = { to: '/tasks', label: 'Tasks', icon: 'tasks' };
const notes = { to: '/notes', label: 'Notes', icon: 'document' };
const account = { to: '/account', label: 'Account', icon: 'shield' };
const administration = { to: '/admin', label: 'Administration', icon: 'settings' };
const people = { to: '/viewer', label: 'People', icon: 'users' };

export function homePathForRole(role) {
  return role === 'viewer' ? '/viewer' : '/';
}

export function workspaceNavigation(role) {
  if (role === 'viewer') return [people];
  if (role === 'admin') return [dashboard, tasks, notes, administration, account];
  if (role === 'employee') return [dashboard, tasks, notes, account];
  return [];
}
