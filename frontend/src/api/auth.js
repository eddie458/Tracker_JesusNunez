import { api, setCsrfToken } from './client.js';

export async function login(email, password) {
  const data = await api.post('/api/auth/login', { email, password });
  setCsrfToken(data.csrf_token);
  return data.user;
}

export async function logout() {
  await api.post('/api/auth/logout');
  setCsrfToken(null);
}

export async function me() {
  const data = await api.get('/api/auth/me');
  setCsrfToken(data.csrf_token);
  return data.user;
}
