import { useEffect, useState } from 'react';
import { listAttachments, removeAttachment, uploadAttachment } from '../../api/attachments.js';
import { fileSize, uploadEvidenceQueue } from '../../utils/evidence.js';
import EvidencePicker from './EvidencePicker.jsx';
import Icon from '../Icon.jsx';
import ImageViewer from './ImageViewer.jsx';

export default function TaskEvidence({ taskId, canManage = false, allowUpload = true, disabled = false, onChanged }) {
  const [attachments, setAttachments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState('');
  const [revision, setRevision] = useState(0);
  const [viewingId, setViewingId] = useState(null);
  const photos = attachments.filter(file => file.is_image);
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    listAttachments(taskId).then(rows => { if (active) setAttachments(rows); }).catch(err => { if (active) setError(err.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [taskId, revision]);
  async function upload() {
    setBusy('Uploading…'); setError('');
    try {
      await uploadEvidenceQueue(files, file => uploadAttachment(taskId, file), (file, row) => {
        setAttachments(previous => [...previous, row]);
        setFiles(previous => previous.filter(queued => queued !== file));
      }, (index, total) => setBusy(`Uploading ${index} of ${total}…`));
    } catch (err) { setError(`Some files could not be attached: ${err.message}. Successful uploads are saved; remaining files can be retried.`); }
    finally { setBusy(''); await onChanged?.(); }
  }
  async function remove(file) {
    if (!confirm(`Permanently remove evidence file "${file.name}"? This cannot be undone.`)) return;
    setBusy('Removing…'); setError('');
    try {
      await removeAttachment(file.id);
      setAttachments(previous => previous.filter(row => row.id !== file.id));
    } catch (err) { setError(err.message); }
    finally { setBusy(''); await onChanged?.(); }
  }
  return <section className="space-y-3" aria-label="Task evidence">
    <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Icon name="paperclip" className="h-4 w-4 text-teal-600" />Evidence attachments</div>
    {loading ? <p className="text-xs text-slate-500">Loading attachments…</p> : <>
      {!attachments.length && <p className="text-xs text-slate-500">No evidence attached yet.</p>}
      <ul className="space-y-2">
        {attachments.map(file => <li key={file.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
          {file.is_image ? <button type="button" onClick={() => setViewingId(file.id)} className="shrink-0 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600" aria-label={`View photo ${file.name}`}><img src={file.preview_url} alt={file.name} loading="lazy" className="h-14 w-14 rounded-lg border border-slate-100 object-cover" /></button> : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400"><Icon name="document" /></span>}
          <div className="min-w-0 flex-1"><p className="break-words text-xs font-medium text-slate-700">{file.name}</p><p className="mt-1 text-xs text-slate-400">{fileSize(file.size_bytes)}</p></div>
          <div className="flex w-full flex-wrap items-center gap-3 border-t border-slate-100 pt-2 sm:w-auto sm:border-0 sm:pt-0"><a href={file.download_url} download className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"><Icon name="download" className="h-4 w-4" />Download</a>
            {canManage && <button type="button" disabled={disabled || !!busy} onClick={() => remove(file)} className="text-xs font-medium text-rose-600 disabled:opacity-40">Remove</button>}
          </div>
        </li>)}
      </ul>
    </>}
    {error && <div role="alert" className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}<button type="button" onClick={() => setRevision(value => value + 1)} disabled={!!busy || disabled} className="ml-2 font-semibold underline">Reload attachments</button></div>}
    {canManage && allowUpload && !loading && <div className="space-y-2 rounded-xl border border-dashed border-teal-200 bg-teal-50/30 p-3">
      <EvidencePicker files={files} onChange={setFiles} disabled={disabled || !!busy} />
      {files.length > 0 && <button type="button" disabled={disabled || !!busy} onClick={upload} className="btn-primary text-xs"><Icon name="upload" className="h-4 w-4" />{busy || `Upload ${files.length} file(s)`}</button>}
    </div>}
    <p role="status" aria-live="polite" className="text-xs text-teal-700">{busy}</p>
    {viewingId !== null && photos.length > 0 && <ImageViewer photos={photos} initialPhotoId={viewingId} onClose={() => setViewingId(null)} />}
  </section>;
}
