import test from 'node:test';
import assert from 'node:assert/strict';
import { homePathForRole, workspaceNavigation } from './workspaceNavigation.js';

test('viewers land on People and only have People in their workspace navigation', () => {
  assert.equal(homePathForRole('viewer'), '/viewer');
  assert.deepEqual(workspaceNavigation('viewer'), [{ to: '/viewer', label: 'People', icon: 'users' }]);
});

test('employees and admins can open their notes and account from the workspace', () => {
  for (const role of ['admin', 'employee']) assert.equal(homePathForRole(role), '/');
  assert.deepEqual(workspaceNavigation('admin').map(item => item.to), ['/', '/tasks', '/notes', '/admin', '/account']);
  assert.deepEqual(workspaceNavigation('employee').map(item => item.to), ['/', '/tasks', '/notes', '/account']);
  assert.deepEqual(workspaceNavigation(undefined), []);
});
