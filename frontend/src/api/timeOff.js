import { api } from './client.js';

// Time off. The API works out every balance and date; see api/models/TimeOffRules.php.
export const getTimeOffSummary = (userId) => api.get(`/api/time-off/summary${userId ? `?user_id=${userId}` : ''}`);
export const getTimeOffCalendar = ({ from, to, userId }) =>
  api.get(`/api/time-off/calendar?${new URLSearchParams({ from, to, ...(userId ? { user_id: String(userId) } : {}) })}`);

// Administrators only.
export const listTimeOffPeople = () => api.get('/api/time-off/people');
export const saveEmployment = (userId, body) => api.put(`/api/time-off/people/${userId}`, body);
export const adjustVacation = (userId, body) => api.post(`/api/time-off/people/${userId}/adjustments`, body);
export const saveTimeOffPolicy = (body) => api.put('/api/time-off/policy', body);
