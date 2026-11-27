import { api } from './client.js';

export const listIntegrationTokens = () => api.get('/api/integrations/tokens');
export const createIntegrationToken = (body) => api.post('/api/integrations/tokens', body);
export const revokeIntegrationToken = (id) => api.del(`/api/integrations/tokens/${id}`);
