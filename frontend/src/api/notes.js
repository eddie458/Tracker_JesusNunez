import { api } from './client.js';

export function listNotes(before = null) {
  return api.get(before === null ? '/api/notes' : `/api/notes?before=${before}`);
}

export const createNote = (body) => api.post('/api/notes', body);
