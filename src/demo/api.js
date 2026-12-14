/**
 * Demo replacement for AchoHub's client/src/api.js: the same exports, but every request is answered by the simulated
 * backend inside this browser tab (src/demo/server). There is no fetch, no token and no network access.
 */
import { boot, handle } from './server/index.js';

boot();

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const getToken = () => '';
export const setToken = () => {};
export const UNAUTHORIZED_EVENT = 'achohub:unauthorized';
/** Fired after every successful write, so demo panels can refresh. */
export const DEMO_CHANGED_EVENT = 'achohub-demo:changed';

const pause = () => new Promise((resolve) => setTimeout(resolve, 40 + Math.random() * 80));
const copy = (v) => (v === undefined || v === null ? v : JSON.parse(JSON.stringify(v)));

async function request(method, url, body, headers = {}) {
  await pause();
  const r = handle(method, url, body === undefined ? undefined : copy(body), headers);
  if (r.status >= 400) throw new ApiError(r.status, r.body?.error ?? 'Error', r.body?.details);
  if (method !== 'GET' && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(DEMO_CHANGED_EVENT, { detail: { method, url } }));
  const out = copy(r.body);
  if (out && typeof out === 'object' && '__file' in out) delete out.__file;
  return out;
}

function saveBlob(blob, name) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

/** CSV and other exports: the simulated backend returns { __file: { name, type, content } }; the file is built locally. */
async function download(url) {
  await pause();
  const r = handle('GET', url);
  if (r.status >= 400) throw new ApiError(r.status, r.body?.error ?? 'Error', r.body?.details);
  const file = r.body?.__file;
  if (!file) throw new ApiError(500, 'Nothing to download');
  saveBlob(new Blob([file.content ?? file.text], { type: file.type }), file.name);
}

async function exportJson(url, body) {
  await pause();
  const r = handle('POST', url, copy(body));
  if (r.status >= 400) throw new ApiError(r.status, r.body?.error ?? 'Error', r.body?.details);
  const { __file: file, items, profile, ...meta } = r.body;
  saveBlob(new Blob([file.content ?? file.text], { type: file.type }), file.name);
  return meta;
}

export const api = {
  exportJson,
  get: (url) => request('GET', url),
  download,
  post: (url, body) => request('POST', url, body),
  put: (url, body) => request('PUT', url, body),
  patch: (url, body) => request('PATCH', url, body),
  del: (url) => request('DELETE', url),
  send: (method, url, body, headers) => request(method, url, body, headers),
  verifyToken: () => request('GET', '/api/meta'),
};
