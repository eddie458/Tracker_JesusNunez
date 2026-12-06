import test from 'node:test';
import assert from 'node:assert/strict';
import { canLogTime, homePathForRole, isInSection, phoneNavigation, workspaceNavigation } from './workspaceNavigation.js';

const paths = items => items.map(item => item.to);

test('viewers land on People and can open their account for appearance settings', () => {
  assert.equal(homePathForRole('viewer'), '/viewer');
  assert.deepEqual(paths(workspaceNavigation('viewer')), ['/viewer', '/account']);
  assert.equal(canLogTime('viewer'), false);
});

test('employees and admins can open their notes, time off and account from the workspace', () => {
  for (const role of ['admin', 'employee']) {
    assert.equal(homePathForRole(role), '/');
    assert.equal(canLogTime(role), true);
  }
  assert.deepEqual(paths(workspaceNavigation('admin')), ['/', '/tasks', '/notes', '/time-off', '/admin', '/account']);
  assert.deepEqual(paths(workspaceNavigation('employee')), ['/', '/tasks', '/notes', '/time-off', '/account']);
  assert.deepEqual(workspaceNavigation(undefined), []);
  assert.equal(canLogTime(undefined), false);
});

test('the phone bar keeps everyday pages, with Log time in the middle and the rest under More', () => {
  const admin = phoneNavigation('admin');
  assert.deepEqual(paths(admin.before), ['/', '/tasks']);
  assert.deepEqual(paths(admin.after), ['/notes']);
  assert.deepEqual(paths(admin.more), ['/time-off', '/admin', '/account']);

  const employee = phoneNavigation('employee');
  assert.deepEqual(paths(employee.before), ['/', '/tasks']);
  assert.deepEqual(paths(employee.after), ['/notes']);
  assert.deepEqual(paths(employee.more), ['/time-off', '/account']);

  // In the bar the dashboard is named for what it leads with.
  assert.equal(admin.before[0].phoneLabel, 'Today');
  assert.equal(admin.before[0].label, 'Dashboard');

  // Viewers don't log time, so nothing sits after a Log button they don't have.
  const viewer = phoneNavigation('viewer');
  assert.deepEqual(paths(viewer.before), ['/viewer']);
  assert.deepEqual(viewer.after, []);
  assert.deepEqual(paths(viewer.more), ['/account']);
});

test('every page a role can reach is somewhere in its phone navigation', () => {
  for (const role of ['admin', 'employee', 'viewer']) {
    const { before, after, more } = phoneNavigation(role);
    assert.deepEqual(new Set(paths([...before, ...after, ...more])), new Set(paths(workspaceNavigation(role))));
  }
});

test('a person’s dashboard counts as part of Administration or People', () => {
  const [administration] = workspaceNavigation('admin').filter(item => item.to === '/admin');
  const [people] = workspaceNavigation('viewer');
  assert.equal(isInSection(administration, '/admin'), true);
  assert.equal(isInSection(administration, '/users/2'), true);
  assert.equal(isInSection(people, '/users/2'), true);
  assert.equal(isInSection(people, '/tasks'), false);
  const [dashboard] = workspaceNavigation('employee');
  assert.equal(isInSection(dashboard, '/'), true);
  assert.equal(isInSection(dashboard, '/tasks'), false);
});
