import test from 'node:test';
import assert from 'node:assert/strict';
import { MANUAL, matchesNote, noteSource, notesSummary, sourceCounts } from './notes.js';

const notes = [
  { id: 6, title: 'Checkout QA summary', body: 'Two bugs filed.', project_name: 'Client portal', source: 'Claude Code' },
  { id: 5, title: 'Pipeline incident follow-up', body: 'Added a timeout.', project_name: 'Data pipeline', source: 'Codex' },
  { id: 4, title: 'Design review notes', body: 'Logo direction B.', project_name: 'Brand refresh', source: null },
  { id: 3, title: 'Weekly planning', body: 'Release prep.', project_name: null, source: '' },
];

test('notes without a token are typed by hand, and sources list the tools first', () => {
  assert.equal(noteSource(notes[2]), MANUAL);
  assert.deepEqual(sourceCounts(notes), [
    { source: 'Claude Code', count: 1 }, { source: 'Codex', count: 1 }, { source: MANUAL, count: 2 },
  ]);
  assert.deepEqual(sourceCounts([]), []);
});

test('a search matches every word anywhere in a note, whatever the case', () => {
  assert.deepEqual(notes.filter(note => matchesNote(note, 'client QA')).map(note => note.id), [6]);
  assert.deepEqual(notes.filter(note => matchesNote(note, 'manual')).map(note => note.id), [4, 3]);
  assert.deepEqual(notes.filter(note => matchesNote(note, '  ')).map(note => note.id), [6, 5, 4, 3]);
  assert.equal(matchesNote(notes[0], 'invoice'), false);
});

test('the summary counts notes and those from AI tools', () => {
  assert.equal(notesSummary(notes), '4 notes, 2 from AI tools');
  assert.equal(notesSummary(notes.slice(2)), '2 notes');
  assert.equal(notesSummary(notes.slice(0, 1), true), 'The latest 1 note, 1 from AI tools');
});
