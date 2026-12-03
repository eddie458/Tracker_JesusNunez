import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../Icon.jsx';

// Every open dialog, oldest first. Only the newest answers Escape and keeps Tab inside it, and the
// rest of the page, older dialogs included, is inert until it closes. A dialog opened from inside
// another, such as a confirmation over the task form, stacks on top of it.
const openDialogs = [];
// What the page's own elements had before the first dialog opened, put back when the last closes.
const pageState = new Map();
let pageOverflow = null;

const TABBABLE = 'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
const FIELD = 'input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled)';

const tabbable = (panel) => [...panel.querySelectorAll(TABBABLE)].filter(element => element.getClientRects().length > 0);

// A dialog whose overlay has left the page is closing, even if its cleanup has not run yet.
const topDialog = () => openDialogs.filter(dialog => dialog.overlay.isConnected).at(-1);

function syncPage() {
  const top = topDialog();
  if (!top) {
    for (const [element, { inert, hidden }] of pageState) {
      element.inert = inert;
      if (hidden === null) element.removeAttribute('aria-hidden'); else element.setAttribute('aria-hidden', hidden);
    }
    pageState.clear();
    if (pageOverflow !== null) document.body.style.overflow = pageOverflow;
    pageOverflow = null;
    return;
  }
  if (pageOverflow === null) {
    pageOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  for (const element of document.body.children) {
    // Toasts stay live, so a failure is still announced while a dialog is open.
    if (['SCRIPT', 'STYLE', 'LINK', 'TEMPLATE'].includes(element.tagName) || element.hasAttribute('data-dialog-keep')) continue;
    if (!pageState.has(element)) pageState.set(element, { inert: element.inert, hidden: element.getAttribute('aria-hidden') });
    const active = element === top.overlay;
    element.inert = !active;
    if (active) element.removeAttribute('aria-hidden'); else element.setAttribute('aria-hidden', 'true');
  }
}

function handleKey(event) {
  const top = topDialog();
  if (!top) return;
  if (event.key === 'Escape') {
    // Something inside the dialog, such as an open menu, already used this Escape.
    if (event.defaultPrevented) return;
    event.preventDefault();
    const { busy, onClose } = top.latest.current;
    if (!busy) onClose?.();
  } else if (event.key === 'Tab') {
    const controls = tabbable(top.panel);
    const first = controls[0];
    const last = controls.at(-1);
    if (!first) { event.preventDefault(); top.panel.focus(); }
    else if (!top.panel.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
    else if (event.shiftKey && (document.activeElement === first || document.activeElement === top.panel)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
}

const SIZES = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-2xl',
  viewer: 'h-[100dvh] max-w-6xl sm:h-[90dvh]',
};

// A side panel instead: full height on the right from tablet width, so the page stays in view
// beside it, and the usual bottom sheet on phones.
const PANEL = 'dialog-panel sm:h-[100dvh] sm:max-h-none sm:max-w-[460px] sm:rounded-none sm:border-y-0 sm:border-r-0';

// A modal dialog: a sheet from the bottom on phones, centred above, or a side panel with
// size="panel". It labels itself with the title, keeps focus inside, makes the page behind inert,
// locks scrolling, and returns focus to whatever opened it. Escape and the close button call
// onClose unless busy.
//
// Pass footer for the usual scrolling body and action row; leave it out to lay out the content
// yourself with DialogBody and DialogFooter, for instance inside a form.
export default function Dialog({
  title, description, onClose, busy = false, size = 'md', role = 'dialog', closeLabel = 'Close',
  hideClose = false, divided = true, closeOnScrim = false, initialFocusRef, footer, children, onKeyDown,
}) {
  const overlayRef = useRef(null);
  const panelRef = useRef(null);
  const scrimPress = useRef(false);
  const latest = useRef(null);
  latest.current = { busy, onClose };
  const titleId = useId();
  const descriptionId = useId();
  const panel = size === 'panel';

  useEffect(() => {
    const entry = { overlay: overlayRef.current, panel: panelRef.current, latest };
    const opener = document.activeElement;
    if (!openDialogs.length) document.addEventListener('keydown', handleKey);
    openDialogs.push(entry);
    syncPage();
    const panel = entry.panel;
    const target = initialFocusRef?.current ?? panel.querySelector('[data-autofocus]') ?? panel.querySelector(FIELD) ?? panel;
    target.focus();
    return () => {
      const index = openDialogs.indexOf(entry);
      if (index >= 0) openDialogs.splice(index, 1);
      if (!openDialogs.length) document.removeEventListener('keydown', handleKey);
      syncPage();
      // Back to the control that opened the dialog, or else to the dialog beneath or the page. A
      // container such as the page itself takes focus without scrolling, or the page would jump to
      // its top. (Safari doesn't focus a clicked button, so the opener can be the page.)
      const fallback = topDialog()?.panel ?? document.getElementById('main-content');
      const target = opener?.isConnected && opener !== document.body && !opener.closest('[inert]') ? opener : fallback;
      target?.focus({ preventScroll: !target.matches(TABBABLE) });
    };
    // Runs once: the dialog keeps the focus and page state it set up until it closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Forms disable their controls while busy, and a disabled control drops focus to the page. When
  // the work ends with the dialog still open, such as a failed save, focus goes back to the control
  // that had it, or else to the panel.
  const lastFocus = useRef(null);
  const wasBusy = useRef(busy);
  useEffect(() => {
    const ended = wasBusy.current && !busy;
    wasBusy.current = busy;
    const panel = panelRef.current;
    if (!ended || !panel || topDialog()?.panel !== panel || panel.contains(document.activeElement)) return;
    const previous = lastFocus.current;
    if (previous?.isConnected && panel.contains(previous) && previous.matches(TABBABLE)) previous.focus();
    else panel.focus();
  }, [busy]);

  return createPortal(
    <div ref={overlayRef} className={`fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-scrim ${panel ? 'sm:items-stretch sm:justify-end' : 'sm:items-center sm:p-4'}`}
      onPointerDown={event => { scrimPress.current = event.target === event.currentTarget; }}
      onClick={event => {
        // Only a press that starts and ends on the scrim, not a text selection dragged out of the panel.
        if (closeOnScrim && !busy && scrimPress.current && event.target === event.currentTarget) onClose?.();
      }}>
      <div ref={panelRef} tabIndex={-1} role={role} aria-modal="true" aria-labelledby={titleId} aria-describedby={description ? descriptionId : undefined} onKeyDown={onKeyDown}
        onFocus={event => { lastFocus.current = event.target; }}
        className={`flex max-h-[95dvh] w-full animate-sheet-in flex-col overflow-hidden rounded-t-sheet border border-rule-2 bg-canvas text-ink focus:outline-none ${panel ? PANEL : `sm:rounded-sheet ${SIZES[size] ?? SIZES.md}`}`}>
        <header className={`flex shrink-0 items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5 ${divided ? 'border-b border-rule pb-4' : 'pb-2'}`}>
          <div className="min-w-0">
            <h2 id={titleId} className={`font-heading font-semibold leading-tight text-ink ${panel ? 'text-[24px] sm:text-[28px]' : 'text-[22px]'}`}>{title}</h2>
            {description && <p id={descriptionId} className="mt-1 break-words text-sm leading-relaxed text-ink-2">{description}</p>}
          </div>
          {!hideClose && <button type="button" disabled={busy} onClick={onClose} aria-label={closeLabel} className="-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-control text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-40"><Icon name="close" /></button>}
        </header>
        {footer === undefined ? children : <><DialogBody>{children}</DialogBody><DialogFooter>{footer}</DialogFooter></>}
      </div>
    </div>,
    document.body,
  );
}

export function DialogBody({ className = '', children }) {
  return <div className={`min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 ${className}`}>{children}</div>;
}

export function DialogFooter({ divided = true, className = '', children }) {
  return (
    <div className={`flex shrink-0 flex-col-reverse gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6 ${divided ? 'border-t border-rule' : ''} ${className}`}>
      {children}
    </div>
  );
}
