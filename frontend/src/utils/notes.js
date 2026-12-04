// The Notes page: where each note came from, the filters by source, and search.

// Notes saved through an integration token carry the token's name, such as Claude Code; the rest
// were typed in Tracker.
export const MANUAL = 'Manual';
export const noteSource = (note) => note.source || MANUAL;

// Each source with how many notes came from it: the AI tools by name, then notes typed by hand.
export function sourceCounts(notes) {
  const counts = new Map();
  for (const note of notes) counts.set(noteSource(note), (counts.get(noteSource(note)) ?? 0) + 1);
  return [...counts]
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => (a.source === MANUAL) - (b.source === MANUAL) || a.source.localeCompare(b.source));
}

// Whether a note mentions every word of the search, in its title, text, project or source.
export function matchesNote(note, search) {
  const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const text = [note.title, note.body, note.project_name, noteSource(note)].filter(Boolean).join(' ').toLocaleLowerCase();
  return words.every(word => text.includes(word));
}

// "4 notes, 2 from AI tools", for the page heading. With older notes still to load, the count is
// of the latest ones.
export function notesSummary(notes, hasMore = false) {
  const fromTools = notes.filter(note => note.source).length;
  const count = `${hasMore ? 'The latest ' : ''}${notes.length} ${notes.length === 1 ? 'note' : 'notes'}`;
  return fromTools ? `${count}, ${fromTools} from AI tools` : count;
}
