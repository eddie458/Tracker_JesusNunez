export const EVIDENCE_EXTENSIONS = ['jpg','jpeg','png','gif','webp','pdf','txt','csv','md','rtf','doc','docx','xls','xlsx','ppt','pptx','odt','ods','odp'];
export const EVIDENCE_ACCEPT = EVIDENCE_EXTENSIONS.map(ext => `.${ext}`).join(',');
export function fileSize(bytes) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB` : `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
}
export function validateEvidenceFiles(files, maxBytes) {
  for (const file of files) {
    const ext = file.name.split('.').at(-1).toLowerCase();
    if (!EVIDENCE_EXTENSIONS.includes(ext)) throw new Error(`${file.name}: this file type is not supported.`);
    if (!file.size) throw new Error(`${file.name}: empty files cannot be attached.`);
    if (file.size > maxBytes) throw new Error(`${file.name}: each file must be ${fileSize(maxBytes)} or smaller.`);
  }
}

// Commit each successful upload to the UI before attempting the next file.
// Callers retain only the unuploaded files if a later request fails.
export async function uploadEvidenceQueue(files, upload, onUploaded, onProgress) {
  for (const [index, file] of files.entries()) {
    onProgress?.(index + 1, files.length);
    const attachment = await upload(file);
    onUploaded(file, attachment);
  }
}
