import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fileSize } from '../../utils/evidence.js';
import { galleryIndex, stepPhotoIndex } from '../../utils/photoGallery.js';
import Icon from '../Icon.jsx';

// A body-level portal also works when opened from inside the Edit task dialog.
export default function ImageViewer({ photos, initialPhotoId, onClose }) {
  const [selectedId, setSelectedId] = useState(initialPhotoId);
  const [loadStates, setLoadStates] = useState({});
  const [retry, setRetry] = useState(0);
  const overlayRef = useRef(null);
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const index = galleryIndex(photos, selectedId);
  const photo = photos[index];
  const stateRef = useRef(null);
  stateRef.current = { photos, index, onClose };

  function navigate(direction) {
    const current = stateRef.current;
    const next = stepPhotoIndex(current.index, direction, current.photos.length);
    if (next >= 0) setSelectedId(current.photos[next].id);
  }

  useEffect(() => {
    if (!dialogRef.current) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const background = [...document.body.children].filter(element => element !== overlayRef.current && !['SCRIPT','STYLE','LINK'].includes(element.tagName)).map(element => ({
      element, inert: element.inert, hidden: element.getAttribute('aria-hidden'),
    }));
    document.body.style.overflow = 'hidden';
    // Hide the underlying page/dialog from focus and assistive technology.
    for (const { element } of background) { element.inert = true; element.setAttribute('aria-hidden', 'true'); }
    closeButtonRef.current?.focus();
    function keydown(event) {
      if (event.key === 'Escape') {
        event.preventDefault(); event.stopImmediatePropagation();
        stateRef.current.onClose();
      } else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !event.altKey && !event.ctrlKey && !event.metaKey) {
        event.preventDefault(); event.stopImmediatePropagation();
        navigate(event.key === 'ArrowLeft' ? -1 : 1);
      } else if (event.key === 'Tab') {
        // Capture the event before an underlying task-form focus trap sees it.
        event.stopImmediatePropagation();
        const controls = [...dialogRef.current.querySelectorAll('button:not(:disabled), a[href]')];
        const first = controls[0], last = controls.at(-1);
        if (!dialogRef.current.contains(document.activeElement)) { event.preventDefault(); first?.focus(); }
        else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }
    document.addEventListener('keydown', keydown, true);
    return () => {
      document.removeEventListener('keydown', keydown, true);
      document.body.style.overflow = previousOverflow;
      for (const { element, inert, hidden } of background) {
        element.inert = inert;
        if (hidden === null) element.removeAttribute('aria-hidden'); else element.setAttribute('aria-hidden', hidden);
      }
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);

  if (!photo) return null;
  const status = loadStates[photo.id] || 'loading';
  function setStatus(value) { setLoadStates(previous => ({...previous, [photo.id]:value})); }

  return createPortal(
    <div ref={overlayRef} className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm sm:p-4" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="image-viewer-title" aria-describedby="image-viewer-name" className="flex h-[100dvh] w-full max-w-6xl flex-col overflow-hidden bg-white shadow-2xl sm:h-[90dvh] sm:rounded-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-teal-50 to-white p-4 sm:px-6">
          <div className="min-w-0"><h2 id="image-viewer-title" className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Icon name="image" className="h-4 w-4 text-teal-600" />Photo viewer</h2><p id="image-viewer-name" className="mt-1 truncate text-xs text-slate-500" title={photo.name}>{photo.name}</p></div>
          <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Close image viewer" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-slate-500 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600"><Icon name="close" /></button>
        </header>
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-slate-950 p-3 sm:p-6" aria-busy={status === 'loading'}>
          {status === 'loading' && <p role="status" className="absolute text-sm text-slate-300">Loading photo…</p>}
          {status === 'error' && <div role="alert" className="max-w-sm space-y-3 p-4 text-center text-sm text-slate-300"><p>This photo could not be loaded. Try again, or refresh the page if your session has expired.</p><button type="button" onClick={() => { setStatus('loading'); setRetry(value => value + 1); }} className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-800">Retry photo</button></div>}
          <img key={`${photo.id}-${retry}`} src={photo.preview_url} alt={photo.name} draggable={false} onLoad={() => setStatus('ready')} onError={() => setStatus('error')} className={`max-h-full max-w-full object-contain ${status === 'ready' ? '' : 'invisible absolute'}`} />
        </div>
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          <div><div className="flex items-center gap-2"><button type="button" disabled={photos.length < 2} onClick={() => navigate(-1)} aria-label="Previous photo" className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30"><Icon name="chevronLeft" /></button><p aria-live="polite" aria-atomic="true" className="min-w-[4rem] text-center text-xs font-medium text-slate-600"><span className="sr-only">{photo.name} · </span>{index + 1} of {photos.length}</p><button type="button" disabled={photos.length < 2} onClick={() => navigate(1)} aria-label="Next photo" className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30"><Icon name="chevronRight" /></button></div><p className="mt-1.5 hidden text-xs text-slate-400 sm:block">← → to browse · Esc to close · {fileSize(photo.size_bytes)}</p></div>
          <a href={photo.download_url} download className="btn-primary"><Icon name="download" className="h-4 w-4" />Download</a>
        </footer>
      </div>
    </div>, document.body
  );
}
