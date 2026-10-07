import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../Icon.jsx';

export default function AdminDialog({ title, description, onClose, busy = false, children, footer }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);
  closeRef.current = onClose;
  busyRef.current = busy;
  useEffect(() => {
    const previousFocus = document.activeElement;
    const overflow = document.body.style.overflow;
    const root = document.getElementById('root');
    const previousInert = root.inert;
    const previousAria = root.getAttribute('aria-hidden');
    root.inert = true;
    root.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector('input:not(:disabled), button:not(:disabled)')?.focus();
    const keydown = event => {
      if (event.key === 'Escape' && !busyRef.current) closeRef.current();
      if (event.key !== 'Tab') return;
      const controls = [...dialogRef.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]')];
      if (!controls.length) { event.preventDefault(); dialogRef.current.focus(); return; }
      const first = controls[0], last = controls.at(-1);
      if (!dialogRef.current.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keydown);
    return () => {
      document.body.style.overflow = overflow;
      root.inert = previousInert;
      if (previousAria === null) root.removeAttribute('aria-hidden'); else root.setAttribute('aria-hidden', previousAria);
      document.removeEventListener('keydown', keydown);
      previousFocus?.focus();
    };
  }, []);

  return createPortal(<div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/35 backdrop-blur-[2px] sm:items-center sm:p-4">
    <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="admin-dialog-title" aria-describedby="admin-dialog-description" className="flex max-h-[95dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-xl">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-teal-50 to-white p-4 sm:px-6">
        <div className="min-w-0"><h2 id="admin-dialog-title" className="text-lg font-semibold text-slate-900">{title}</h2><p id="admin-dialog-description" className="mt-1 break-words text-sm text-slate-500">{description}</p></div>
        <button type="button" disabled={busy} onClick={onClose} aria-label="Close user dialog" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-40"><Icon name="close" /></button>
      </header>
      <div className="min-h-0 overflow-y-auto p-4 sm:p-6">{children}</div>
      <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6">{footer}</footer>
    </div>
  </div>, document.body);
}
