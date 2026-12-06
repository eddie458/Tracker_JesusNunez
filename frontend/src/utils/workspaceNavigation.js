// Where each role can go. The desktop rail lists every item; on phones the bottom bar keeps the
// everyday ones and the items marked `more` move into the More sheet. `section` lists other paths
// that belong to an item, such as a person's dashboard opened from Administration or People.
// `phoneLabel` names an item differently in the phone bar, where the dashboard is Today.
const dashboard = { to: '/', label: 'Dashboard', phoneLabel: 'Today', icon: 'dashboard' };
const tasks = { to: '/tasks', label: 'Tasks', icon: 'tasks' };
const notes = { to: '/notes', label: 'Notes', icon: 'document' };
const timeOff = { to: '/time-off', label: 'Time off', icon: 'calendar', more: true };
const account = { to: '/account', label: 'Account', icon: 'account', more: true };
const administration = { to: '/admin', label: 'Administration', icon: 'settings', more: true, section: ['/users/'] };
const people = { to: '/viewer', label: 'People', icon: 'users', section: ['/users/'] };

export function homePathForRole(role) {
  return role === 'viewer' ? '/viewer' : '/';
}

// Admins and employees log their own time; viewers only read.
export function canLogTime(role) {
  return role === 'admin' || role === 'employee';
}

export function workspaceNavigation(role) {
  if (role === 'viewer') return [people, account];
  if (role === 'admin') return [dashboard, tasks, notes, timeOff, administration, account];
  if (role === 'employee') return [dashboard, tasks, notes, timeOff, account];
  return [];
}

// The phone bar's links, with Log time in the middle for those who log time, and what's under More.
export function phoneNavigation(role) {
  const items = workspaceNavigation(role);
  const bar = items.filter(item => !item.more);
  const middle = Math.ceil(bar.length / 2);
  return {
    before: bar.slice(0, canLogTime(role) ? middle : bar.length),
    after: canLogTime(role) ? bar.slice(middle) : [],
    more: items.filter(item => item.more),
  };
}

// Whether the page at `pathname` is the item's page or part of its section.
export function isInSection(item, pathname) {
  return pathname === item.to || !!item.section?.some(prefix => pathname.startsWith(prefix));
}
