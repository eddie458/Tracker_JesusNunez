import { api } from './client.js';

// Time off. The API works out every balance, date, count and overtime split; see
// api/models/TimeOffRules.php, api/models/TimeOffRequests.php and api/models/Overtime.php.
export const getTimeOffSummary = (userId) => api.get(`/api/time-off/summary${userId ? `?user_id=${userId}` : ''}`);
export const getTimeOffCalendar = ({ from, to, userId }) =>
  api.get(`/api/time-off/calendar?${new URLSearchParams({ from, to, ...(userId ? { user_id: String(userId) } : {}) })}`);
// Who's away: everyone's time off between two dates, without reasons.
export const getTimeOffTeam = ({ from, to }) => api.get(`/api/time-off/team?${new URLSearchParams({ from, to })}`);
export const listTimeOffKinds = ({ all = false } = {}) => api.get(`/api/time-off/kinds${all ? '?all=1' : ''}`);

// Your own requests: what one would use before it's sent, sending it, and cancelling it.
export const previewTimeOffRequest = (fields) => api.get(`/api/time-off/requests/preview?${new URLSearchParams(fields)}`);
export const sendTimeOffRequest = (body) => api.post('/api/time-off/requests', body);
export const cancelTimeOffRequest = (id) => api.post(`/api/time-off/requests/${id}/cancel`);

// Your own overtime: what it would come to before it's logged, logging it, and cancelling it
// while it waits. See api/models/Overtime.php.
export const previewOvertime = (fields) => api.get(`/api/time-off/overtime/preview?${new URLSearchParams(fields)}`);
export const logOvertime = (body) => api.post('/api/time-off/overtime', body);
export const cancelOvertime = (id) => api.post(`/api/time-off/overtime/${id}/cancel`);

// Administrators only.
export const listTimeOffPeople = () => api.get('/api/time-off/people');
export const saveEmployment = (userId, body) => api.put(`/api/time-off/people/${userId}`, body);
export const adjustVacation = (userId, body) => api.post(`/api/time-off/people/${userId}/adjustments`, body);
export const saveTimeOffPolicy = (body) => api.put('/api/time-off/policy', body);
// What waits for approval: { requests, overtime }.
export const listWaitingRequests = () => api.get('/api/time-off/requests');
// decision is 'approve' or 'decline'.
export const decideTimeOffRequest = (id, decision) => api.post(`/api/time-off/requests/${id}/${decision}`);
export const decideOvertime = (id, decision) => api.post(`/api/time-off/overtime/${id}/${decision}`);
// The law's overtime limits from a date: a new set, or a correction to the set with this id.
export const saveOvertimeLimits = (id, body) => (id ? api.put(`/api/time-off/overtime-limits/${id}`, body) : api.post('/api/time-off/overtime-limits', body));
export const saveTimeOffKind = (id, body) => (id ? api.put(`/api/time-off/kinds/${id}`, body) : api.post('/api/time-off/kinds', body));
export const listDaysOff = (year) => api.get(`/api/time-off/days-off?year=${year}`);
export const addDaysOff = (body) => api.post('/api/time-off/days-off', body);
export const removeDayOff = (id) => api.del(`/api/time-off/days-off/${id}`);
