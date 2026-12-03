import { createContext, useCallback, useContext, useEffect, useId, useMemo, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createUndoQueue } from '../../utils/undoQueue.js';
import Icon from '../Icon.jsx';

const ToastContext = createContext(null);
const MESSAGE_DELAY = 6000;

// After Undo or Dismiss the toast goes, so focus moves to the page rather than being lost.
const focusPage = () => document.getElementById('main-content')?.focus({ preventScroll: true });

// Whether the last thing pressed was a key or a pointer. Only keyboard users are moved to Undo:
// focus there holds the timer, which a mouse user who never looks at the toast would not undo.
let usingKeyboard = false;
function watchInput() {
  const key = () => { usingKeyboard = true; };
  const pointer = () => { usingKeyboard = false; };
  document.addEventListener('keydown', key, true);
  document.addEventListener('pointerdown', pointer, true);
  return () => {
    document.removeEventListener('keydown', key, true);
    document.removeEventListener('pointerdown', pointer, true);
  };
}

// Holds the timer while the pointer is over the toast or focus is inside it.
function usePauseWhileUsed(onPause, onResume) {
  const hovered = useRef(false);
  const focused = useRef(false);
  const update = () => (hovered.current || focused.current ? onPause() : onResume());
  return {
    onMouseEnter: () => { hovered.current = true; update(); },
    onMouseLeave: () => { hovered.current = false; update(); },
    onFocus: () => { focused.current = true; update(); },
    onBlur: event => {
      if (event.currentTarget.contains(event.relatedTarget)) return;
      focused.current = false;
      update();
    },
  };
}

function ToastFrame({ tone, messageId, message, children, ...handlers }) {
  return (
    <div {...handlers} role={tone === 'error' ? 'alert' : undefined}
      className="pointer-events-auto flex min-h-12 w-full max-w-md animate-sheet-in items-center gap-2 rounded-control bg-ink py-1.5 pl-4 pr-1.5 text-sm font-medium text-canvas sm:w-auto sm:min-w-[20rem]">
      {tone === 'error' && <Icon name="alert" className="h-4 w-4 shrink-0" />}
      <p id={messageId} className="min-w-0 flex-1 break-words py-1">{message}</p>
      {children}
    </div>
  );
}

function DismissButton({ onClick }) {
  return (
    <button type="button" aria-label="Dismiss" onClick={onClick} className="grid h-9 w-9 shrink-0 place-items-center rounded-[6px] text-canvas/70 transition-colors hover:bg-canvas/10 hover:text-canvas">
      <Icon name="close" className="h-4 w-4" />
    </button>
  );
}

// A change that is waiting to be sent. With the keyboard, focus moves to Undo when the change took
// the focused control off the page, such as a deleted row's Delete button.
function UndoToast({ message, onUndo, onDismiss, onPause, onResume }) {
  const messageId = useId();
  const undoRef = useRef(null);
  const handlers = usePauseWhileUsed(onPause, onResume);

  useEffect(() => {
    const lost = !document.activeElement || document.activeElement === document.body;
    if (usingKeyboard && lost) undoRef.current?.focus();
  }, []);

  return (
    <ToastFrame messageId={messageId} message={message} {...handlers}>
      <button ref={undoRef} type="button" aria-describedby={messageId} onClick={() => { focusPage(); onUndo(); }}
        className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[6px] px-2.5 font-semibold text-signal-inverse transition-colors hover:bg-canvas/10">
        <Icon name="undo" className="h-4 w-4" />Undo
      </button>
      <DismissButton onClick={() => { focusPage(); onDismiss(); }} />
    </ToastFrame>
  );
}

// A message. Errors stay until dismissed; anything else goes after a few seconds.
function MessageToast({ item, onDismiss }) {
  const messageId = useId();
  const [paused, setPaused] = useState(false);
  const remaining = useRef(MESSAGE_DELAY);
  const handlers = usePauseWhileUsed(() => setPaused(true), () => setPaused(false));

  useEffect(() => {
    if (paused || item.tone === 'error') return undefined;
    const started = Date.now();
    const timer = setTimeout(() => onDismiss(item.id), Math.max(remaining.current, 1000));
    return () => { clearTimeout(timer); remaining.current -= Date.now() - started; };
  }, [paused, item, onDismiss]);

  return (
    <ToastFrame tone={item.tone} messageId={messageId} message={item.message} {...handlers}>
      <DismissButton onClick={() => { focusPage(); onDismiss(item.id); }} />
    </ToastFrame>
  );
}

// Toasts for the whole app, at the bottom of the screen:
//   show(message, { tone: 'error' })   a short message
//   undoable({ key, message, commit, onCommitted, failureMessage })
//     hides the item at once (pendingKeys has its key) and calls commit({ keepalive }) after 8
//     seconds, when dismissed, when another change starts, or when the page is hidden. Undo
//     cancels it. If commit fails, the item comes back and an error toast says so.
//   flush()   sends a waiting change now, for instance before signing out.
export function ToastProvider({ children }) {
  const [version, changed] = useReducer(count => count + 1, 0);
  const [messages, setMessages] = useState([]);
  const nextId = useRef(0);
  const queueRef = useRef(null);
  if (!queueRef.current) queueRef.current = createUndoQueue({ onChange: changed });
  const queue = queueRef.current;

  const dismiss = useCallback(id => setMessages(list => list.filter(item => item.id !== id)), []);
  const show = useCallback((message, { tone = 'info' } = {}) => {
    const id = ++nextId.current;
    setMessages(list => [...list.slice(-2), { id, message, tone }]);
    return id;
  }, []);

  const undoable = useCallback(({ key, message, commit, onCommitted, onUndone, failureMessage = 'That change could not be saved.' }) => {
    queue.start({
      key, message, commit, onCommitted, onUndo: onUndone,
      onFailed: error => show([failureMessage, error?.message].filter(Boolean).join(' '), { tone: 'error' }),
    });
  }, [queue, show]);

  const flush = useCallback(() => queue.commit(), [queue]);

  useEffect(watchInput, []);

  // A change still waiting is sent before the page is closed or put in the background, where a
  // phone may discard it. keepalive lets the request finish after the page has gone.
  useEffect(() => {
    const send = () => queue.commit({ keepalive: true });
    const hidden = () => { if (document.visibilityState === 'hidden') send(); };
    window.addEventListener('pagehide', send);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pagehide', send);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [queue]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pendingKeys = useMemo(() => queue.pendingKeys(), [queue, version]);
  const value = useMemo(() => ({ show, undoable, flush, pendingKeys }), [show, undoable, flush, pendingKeys]);
  const action = queue.current;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div data-dialog-keep="" aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {messages.map(item => <MessageToast key={item.id} item={item} onDismiss={dismiss} />)}
          {action && <UndoToast key={action.key} message={action.message} onUndo={queue.undo} onDismiss={() => queue.commit()} onPause={queue.pause} onResume={queue.resume} />}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const toast = useContext(ToastContext);
  if (!toast) throw new Error('useToast must be used within ToastProvider');
  return toast;
}
