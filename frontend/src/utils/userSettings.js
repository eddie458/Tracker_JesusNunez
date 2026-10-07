export function loginTimestamp(value) {
  if (!value) return null;
  const iso = value.includes('T') ? value : value.replace(' ', 'T') + 'Z';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatLoginTime(value) {
  const date = loginTimestamp(value);
  return date ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date) : 'No recorded sign-ins';
}

export function userSettingsPayload(form, targetIds) {
  const body = { name: form.name.trim(), email: form.email.trim(), role: form.role, is_active: form.is_active };
  if (form.password) body.password = form.password;
  if (form.role === 'viewer') body.viewer_target_ids = [...new Set(targetIds.map(Number))];
  return body;
}
