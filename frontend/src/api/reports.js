import { getCsrfToken } from './client.js';

// Downloads the weekly TXT report by streaming the response to a blob.
export async function downloadWeeklyReport({ user_id, week_start }) {
  const qs = new URLSearchParams();
  if (user_id) qs.append('user_id', user_id);
  if (week_start) qs.append('week_start', week_start);

  const res = await fetch('/api/reports/weekly?' + qs.toString(), {
    credentials: 'include',
    headers: { 'X-CSRF-Token': getCsrfToken() || '' },
  });
  if (!res.ok) throw new Error('Could not generate the report');

  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match ? match[1] : 'weekly-report.txt';

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
