// Fetch wrapper: same-origin cookies + CSRF header + JSON handling.

let csrfToken = null;
export function setCsrfToken(token) { csrfToken = token; }
export function getCsrfToken() { return csrfToken; }

async function request(method, path, body, options = {}) {
  const headers = { 'Accept': 'application/json' };
  const multipart = body instanceof FormData;
  if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json';
  if (csrfToken && ['POST', 'PUT', 'DELETE'].includes(method)) {
    headers['X-CSRF-Token'] = csrfToken;
  }

  const res = await fetch(path, {
    method,
    credentials: 'include',
    headers,
    body: multipart ? body : body !== undefined ? JSON.stringify(body) : undefined,
    // Lets a request finish after the page is closed, such as a delete still waiting for Undo.
    keepalive: !!options.keepalive,
  });

  if (options.raw) return res;

  if (res.status === 204) return null;

  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; }
  catch { throw new Error(`The server could not process the request (${res.status}). For uploads, check the server's file-size settings.`); }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b) => request('POST', p, b ?? {}),
  upload: (p, form) => request('POST', p, form),
  put: (p, b) => request('PUT', p, b ?? {}),
  del: (p, options) => request('DELETE', p, undefined, options),
  raw: (p) => request('GET', p, undefined, { raw: true }),
};
