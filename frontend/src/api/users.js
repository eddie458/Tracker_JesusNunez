import { api } from './client.js';

export const listUsers = () => api.get('/api/users').then((d) => d.users);
export const getUser = (id) => api.get(`/api/users/${id}`).then((d) => d.user);
export const createUser = (body) => api.post('/api/users', body).then((d) => d.user);
export const updateUser = (id, body) => api.put(`/api/users/${id}`, body).then((d) => d.user);
export const changePassword = (id, body) => api.put(`/api/users/${id}/password`, body);
export const deactivateUser = (id) => api.del(`/api/users/${id}`);
export const getUserLogins = (id, before) => api.get(`/api/users/${id}/logins${before ? `?before=${before}` : ''}`);
export const getViewerTargets = (id) => api.get(`/api/users/${id}/viewer-targets`).then(d => d.targets);

// Projects
export const listProjects = () => api.get('/api/projects').then((d) => d.projects);
export const createProject = (body) => api.post('/api/projects', body).then((d) => d.project);
export const updateProject = (id, body) => api.put(`/api/projects/${id}`, body).then((d) => d.project);
export const deleteProject = (id) => api.del(`/api/projects/${id}`);

// Viewer assignments
export const getUserViewers = (id) => api.get(`/api/users/${id}/viewers`).then((d) => d.viewers);
export const assignViewer = (body) => api.post('/api/viewer-assignments', body).then((d) => d.assignment);
export const revokeViewer = (id) => api.del(`/api/viewer-assignments/${id}`);
export const myTargets = () => api.get('/api/viewer-assignments/mine').then((d) => d.targets);
