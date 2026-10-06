import { api } from './client.js';

export function getSummary(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.append(k, v);
  });
  const q = qs.toString();
  return api.get('/api/stats/summary' + (q ? `?${q}` : ''));
}
