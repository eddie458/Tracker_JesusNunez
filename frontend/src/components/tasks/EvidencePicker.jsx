import { useEffect, useState } from 'react';
import { attachmentLimits } from '../../api/attachments.js';
import { EVIDENCE_ACCEPT, fileSize, validateEvidenceFiles } from '../../utils/evidence.js';
import Icon from '../Icon.jsx';

export default function EvidencePicker({ files, onChange, disabled = false }) {
  const [limits, setLimits] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    attachmentLimits().then(data => { if (active) setLimits(data); }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, []);
  function choose(event) {
    const selected = [...event.target.files];
    event.target.value = ''; // Allow selecting the same file again after correcting an error.
    setError('');
    try {
      validateEvidenceFiles(selected, limits.max_file_bytes);
      const next = [...files];
      for (const file of selected) {
        if (!next.some(existing => existing.name === file.name && existing.size === file.size && existing.lastModified === file.lastModified)) next.push(file);
      }
      onChange(next);
    } catch (err) { setError(err.message); }
  }
  return <div className="space-y-2">
    <label className="block"><span className="field-label">Add evidence files</span>
      <input type="file" accept={EVIDENCE_ACCEPT} multiple disabled={disabled || !limits} onChange={choose} className="input-field min-w-0 text-xs file:mr-2 file:rounded-md file:border-0 file:bg-teal-50 file:px-2 file:py-1 file:font-medium file:text-teal-700" />
    </label>
    <p className="text-xs leading-relaxed text-slate-500">Photos, PDFs, text files, and Office documents. {limits ? `${fileSize(limits.max_file_bytes)} per file · ${fileSize(limits.max_task_bytes)} per task.` : 'Loading upload limits…'}</p>
    {error && <p role="alert" className="break-words text-xs text-rose-700">{error}</p>}
    {files.length > 0 && <ul className="space-y-1.5" aria-label="Files ready to upload">
      {files.map((file, index) => <li key={`${file.name}-${file.size}-${file.lastModified}`} className="flex items-center gap-2 rounded-lg border border-teal-100 bg-teal-50/50 p-2 text-xs">
        <Icon name="paperclip" className="h-4 w-4 shrink-0 text-teal-600" /><span className="min-w-0 flex-1 break-words text-slate-700">{file.name}<span className="ml-2 text-slate-400">{fileSize(file.size)}</span></span>
        <button type="button" disabled={disabled} aria-label={`Remove queued file ${file.name}`} onClick={() => onChange(files.filter((_, i) => i !== index))} className="shrink-0 rounded-md p-1 text-slate-500 hover:bg-white"><Icon name="close" className="h-4 w-4" /></button>
      </li>)}
    </ul>}
  </div>;
}
