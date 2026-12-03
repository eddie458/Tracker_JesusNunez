import { api } from './client.js';

export function listTasks(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.append(k, v);
  });
  const q = qs.toString();
  return api.get('/api/tasks' + (q ? `?${q}` : '')).then((d) => d.tasks);
}

export const createTask = (body) => api.post('/api/tasks', body).then((d) => d.task);
export const updateTask = (id, body) => api.put(`/api/tasks/${id}`, body).then((d) => d.task);
export const deleteTask = (id, options) => api.del(`/api/tasks/${id}`, options);
export const previewTaskImport = (tasks) => api.post('/api/tasks/import/preview', { tasks });
export const importTasks = (tasks) => api.post('/api/tasks/import', { tasks });
