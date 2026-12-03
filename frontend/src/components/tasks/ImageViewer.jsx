import { useState } from 'react';
import { fileSize } from '../../utils/evidence.js';
import { galleryIndex, stepPhotoIndex } from '../../utils/photoGallery.js';
import Icon from '../Icon.jsx';
import Dialog from '../ui/Dialog.jsx';

// Opens over the page or over the Edit task dialog; the dialog stack keeps only the newest active.
export default function ImageViewer({ photos, initialPhotoId, onClose }) {
  const [selectedId, setSelectedId] = useState(initialPhotoId);
  const [loadStates, setLoadStates] = useState({});
  const [retry, setRetry] = useState(0);
  const index = galleryIndex(photos, selectedId);
  const photo = photos[index];

  if (!photo) return null;
  const status = loadStates[photo.id] || 'loading';
  const setStatus = value => setLoadStates(previous => ({ ...previous, [photo.id]: value }));
  const navigate = direction => {
    const next = stepPhotoIndex(index, direction, photos.length);
    if (next >= 0) setSelectedId(photos[next].id);
  };
  const stepButton = 'grid h-11 w-11 place-items-center rounded-control border border-rule-2 text-ink-2 transition-colors hover:bg-surface hover:text-ink disabled:opacity-30';

  return (
    <Dialog size="viewer" title="Photo viewer" description={photo.name} onClose={onClose} closeOnScrim closeLabel="Close image viewer"
      onKeyDown={event => {
        if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
          event.preventDefault();
          navigate(event.key === 'ArrowLeft' ? -1 : 1);
        }
      }}>
      {/* The photo sits on black in day and night alike, so its own colours read true. */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black p-3 sm:p-6" aria-busy={status === 'loading'}>
        {status === 'loading' && <p role="status" className="absolute text-sm text-white/70">Loading photo…</p>}
        {status === 'error' && <div role="alert" className="max-w-sm space-y-3 p-4 text-center text-sm text-white/80"><p>This photo could not be loaded. Try again, or refresh the page if your session has expired.</p><button type="button" onClick={() => { setStatus('loading'); setRetry(value => value + 1); }} className="rounded-control bg-white px-4 py-2 text-sm font-semibold text-black">Retry photo</button></div>}
        <img key={`${photo.id}-${retry}`} src={photo.preview_url} alt={photo.name} draggable={false} onLoad={() => setStatus('ready')} onError={() => setStatus('error')} className={`max-h-full max-w-full object-contain ${status === 'ready' ? '' : 'invisible absolute'}`} />
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-rule p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
        <div>
          <div className="flex items-center gap-2">
            <button type="button" disabled={photos.length < 2} onClick={() => navigate(-1)} aria-label="Previous photo" className={stepButton}><Icon name="chevronLeft" /></button>
            <p aria-live="polite" aria-atomic="true" className="min-w-[4rem] text-center font-figures text-sm font-semibold tabular-nums text-ink-2"><span className="sr-only">{photo.name} · </span>{index + 1} of {photos.length}</p>
            <button type="button" disabled={photos.length < 2} onClick={() => navigate(1)} aria-label="Next photo" className={stepButton}><Icon name="chevronRight" /></button>
          </div>
          <p className="mt-1.5 hidden text-xs text-ink-3 sm:block">← → to browse · Esc to close · {fileSize(photo.size_bytes)}</p>
        </div>
        <a href={photo.download_url} download className="btn-primary"><Icon name="download" className="h-4 w-4" />Download</a>
      </div>
    </Dialog>
  );
}
