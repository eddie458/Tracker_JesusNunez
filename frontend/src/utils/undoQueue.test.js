import test from 'node:test';
import assert from 'node:assert/strict';
import { createUndoQueue } from './undoQueue.js';

// A clock the test moves by hand.
function fakeTimers() {
  let now = 0;
  let nextId = 1;
  const pending = new Map();
  return {
    set: (callback, ms) => { const id = nextId++; pending.set(id, { at: now + ms, callback }); return id; },
    clear: id => pending.delete(id),
    now: () => now,
    advance(ms) {
      now += ms;
      for (const [id, timer] of [...pending].sort((a, b) => a[1].at - b[1].at)) {
        if (timer.at <= now && pending.delete(id)) timer.callback();
      }
    },
    get size() { return pending.size; },
  };
}

const settle = () => new Promise(resolve => setImmediate(resolve));

function action(key, log, { fail = false } = {}) {
  return {
    key,
    commit: options => { log.push(['commit', key, options]); return fail ? Promise.reject(new Error('Server down')) : Promise.resolve('done'); },
    onCommitted: result => log.push(['committed', key, result]),
    onFailed: error => log.push(['failed', key, error.message]),
    onUndo: () => log.push(['undone', key]),
  };
}

test('a change waits for the delay, hiding its item until the server has it', async () => {
  const timers = fakeTimers();
  const log = [];
  const queue = createUndoQueue({ delay: 8000, timers });
  queue.start(action('task:1', log));
  assert.deepEqual([...queue.pendingKeys()], ['task:1']);
  timers.advance(7999);
  assert.deepEqual(log, []);
  timers.advance(1);
  assert.deepEqual(log, [['commit', 'task:1', {}]]);
  assert.equal(queue.current, null);
  assert.deepEqual([...queue.pendingKeys()], ['task:1'], 'still hidden while the request is in flight');
  await settle();
  assert.deepEqual(log.at(-1), ['committed', 'task:1', 'done']);
  assert.equal(queue.pendingKeys().size, 0);
});

test('Undo cancels the change, and the item comes back', () => {
  const timers = fakeTimers();
  const log = [];
  const queue = createUndoQueue({ timers });
  queue.start(action('task:1', log));
  queue.undo();
  timers.advance(60000);
  assert.deepEqual(log, [['undone', 'task:1']]);
  assert.equal(queue.pendingKeys().size, 0);
  assert.equal(timers.size, 0);
  queue.undo();
  assert.deepEqual(log, [['undone', 'task:1']], 'a second Undo does nothing');
});

test('starting another change sends the waiting one first', async () => {
  const timers = fakeTimers();
  const log = [];
  const queue = createUndoQueue({ timers });
  queue.start(action('task:1', log));
  queue.start(action('task:2', log));
  assert.deepEqual(log, [['commit', 'task:1', {}]]);
  assert.equal(queue.current.key, 'task:2');
  assert.deepEqual([...queue.pendingKeys()].sort(), ['task:1', 'task:2']);
  await settle();
  assert.deepEqual([...queue.pendingKeys()], ['task:2']);
  queue.undo();
  assert.deepEqual(log.at(-1), ['undone', 'task:2']);
});

test('sending now passes keepalive through, for a page that is closing', async () => {
  const timers = fakeTimers();
  const log = [];
  const queue = createUndoQueue({ timers });
  queue.start(action('task:1', log));
  await queue.commit({ keepalive: true });
  assert.deepEqual(log, [['commit', 'task:1', { keepalive: true }], ['committed', 'task:1', 'done']]);
  assert.equal(timers.size, 0);
  await queue.commit({ keepalive: true });
  assert.equal(log.length, 2, 'nothing waiting, nothing sent');
});

test('a failed change shows its item again and reports the error', async () => {
  const timers = fakeTimers();
  const log = [];
  const queue = createUndoQueue({ timers });
  queue.start(action('task:1', log, { fail: true }));
  timers.advance(8000);
  await settle();
  assert.deepEqual(log, [['commit', 'task:1', {}], ['failed', 'task:1', 'Server down']]);
  assert.equal(queue.pendingKeys().size, 0);
});

test('a commit that throws before returning a promise is reported as a failure', async () => {
  const log = [];
  const queue = createUndoQueue({ timers: fakeTimers() });
  queue.start({ key: 'x', commit: () => { throw new Error('Offline'); }, onFailed: error => log.push(error.message) });
  await queue.commit();
  assert.deepEqual(log, ['Offline']);
});

test('hovering or focusing the toast pauses the wait, which resumes with the time that was left', () => {
  const timers = fakeTimers();
  const log = [];
  const queue = createUndoQueue({ delay: 8000, timers });
  queue.start(action('task:1', log));
  timers.advance(5000);
  queue.pause();
  timers.advance(60000);
  assert.deepEqual(log, [], 'nothing is sent while paused');
  queue.pause();
  queue.resume();
  timers.advance(2999);
  assert.deepEqual(log, []);
  timers.advance(1);
  assert.deepEqual(log, [['commit', 'task:1', {}]]);
  queue.resume();
  assert.equal(timers.size, 0, 'resuming with nothing waiting starts no timer');
});

test('every change of state is reported, so lists can hide and show items', async () => {
  let changes = 0;
  const queue = createUndoQueue({ timers: fakeTimers(), onChange: () => { changes++; } });
  queue.start(action('a', []));
  assert.equal(changes, 1);
  queue.undo();
  assert.equal(changes, 2);
  queue.start(action('b', []));
  await queue.commit();
  assert.equal(changes, 5, 'start, sent, then answered');
});
