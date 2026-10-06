import test from 'node:test';
import assert from 'node:assert/strict';
import { EVIDENCE_ACCEPT, fileSize, uploadEvidenceQueue, validateEvidenceFiles } from './evidence.js';
const limit = 10 * 1024 * 1024;
test('accepts supported evidence types and the exact file-size boundary', () => {
  for (const name of ['photo.JPG','report.pdf','notes.txt','document.docx','sheet.xlsx','slides.pptx','document.odt']) assert.doesNotThrow(() => validateEvidenceFiles([{name, size:limit}], limit));
  assert.ok(EVIDENCE_ACCEPT.includes('.pdf'));
  assert.ok(EVIDENCE_ACCEPT.includes('.txt'));
});
test('partial upload failures retain successful files and retry only the remaining queue', async () => {
  const files = [{name:'first.txt'}, {name:'second.pdf'}, {name:'third.png'}];
  let remaining = [...files];
  const saved = [], progress = [];
  const onUploaded = (file, row) => { saved.push(row); remaining = remaining.filter(queued => queued !== file); };
  await assert.rejects(uploadEvidenceQueue(files, async file => {
    if (file === files[1]) throw new Error('Upload failed');
    return {name:file.name};
  }, onUploaded, (index,total) => progress.push([index,total])), /Upload failed/);
  assert.deepEqual(saved, [{name:'first.txt'}]);
  assert.deepEqual(remaining, files.slice(1));
  assert.deepEqual(progress, [[1,3],[2,3]]);
  await uploadEvidenceQueue(remaining, async file => ({name:file.name}), onUploaded);
  assert.equal(saved.length,3);
  assert.equal(remaining.length,0);
});
test('rejects empty, oversized, executable, and macro-enabled files', () => {
  for (const file of [{name:'empty.txt',size:0},{name:'large.pdf',size:limit+1},{name:'script.php',size:1},{name:'document.docm',size:1},{name:'photo.jpg.exe',size:1}]) assert.throws(() => validateEvidenceFiles([file],limit));
});
test('uses the server limit rather than assuming the server allows 10 MB', () => {
  assert.throws(() => validateEvidenceFiles([{name:'photo.png',size:3*1024*1024}],2*1024*1024), /2 MB/);
  assert.equal(fileSize(limit), '10 MB');
  assert.equal(fileSize(10), '1 KB');
});
