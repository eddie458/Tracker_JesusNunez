import { api } from './client.js';
export const attachmentLimits = () => api.get('/api/attachments/limits');
export const listAttachments = taskId => api.get(`/api/tasks/${taskId}/attachments`).then(data => data.attachments);
export const removeAttachment = id => api.del(`/api/attachments/${id}`);
export function uploadAttachment(taskId, file) {
  const form = new FormData();
  form.append('file', file);
  return api.upload(`/api/tasks/${taskId}/attachments`, form).then(data => data.attachment);
}
