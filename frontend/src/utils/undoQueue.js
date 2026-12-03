// One change at a time that waits before it is sent, so it can be undone. Lists hide the item at
// once (pendingKeys); the change is sent when the wait ends, when it is dismissed, when another
// change starts, or when the page is hidden. Undo cancels it and the item comes back.
export function createUndoQueue({
  delay = 8000,
  timers = { set: (callback, ms) => setTimeout(callback, ms), clear: id => clearTimeout(id), now: () => Date.now() },
  onChange = () => {},
} = {}) {
  let current = null;
  let timer = null;
  let deadline = 0;
  let remaining = 0;
  const sending = new Set();

  function stopTimer() {
    if (timer !== null) timers.clear(timer);
    timer = null;
  }

  function startTimer(ms) {
    stopTimer();
    deadline = timers.now() + ms;
    timer = timers.set(() => { timer = null; commit(); }, ms);
  }

  // Sends the waiting change now. Items stay hidden until the server answers, and come back if it fails.
  function commit(options = {}) {
    const action = current;
    if (!action) return Promise.resolve();
    stopTimer();
    current = null;
    sending.add(action);
    onChange();
    let request;
    try { request = Promise.resolve(action.commit(options)); } catch (error) { request = Promise.reject(error); }
    return request.then(
      result => { sending.delete(action); onChange(); action.onCommitted?.(result); },
      error => { sending.delete(action); onChange(); action.onFailed?.(error); },
    );
  }

  return {
    start(action) {
      if (current) commit();
      current = action;
      startTimer(delay);
      onChange();
    },
    undo() {
      const action = current;
      if (!action) return;
      stopTimer();
      current = null;
      onChange();
      action.onUndo?.();
    },
    commit,
    // Holds the wait while someone hovers over or tabs to the toast.
    pause() {
      if (!current || timer === null) return;
      remaining = Math.max(0, deadline - timers.now());
      stopTimer();
    },
    // At least a second, so the toast doesn't vanish the moment the pointer leaves it.
    resume() {
      if (!current || timer !== null) return;
      startTimer(Math.max(remaining, 1000));
    },
    get current() { return current; },
    pendingKeys() {
      return new Set([...(current ? [current.key] : []), ...[...sending].map(action => action.key)]);
    },
  };
}
