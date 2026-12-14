/**
 * Core of the simulated backend: an in-memory state kept in localStorage, a tiny router and the helpers every simulated
 * module uses. Nothing here talks to a network: requests are plain function calls inside the visitor's browser.
 */

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
export const notFound = (what) => new HttpError(404, `${what} not found`);
export const invalid = (details, message = 'Validation failed') => { throw new HttpError(400, message, details); };

// ---- state --------------------------------------------------------------------------------------------------------

export const STORAGE_KEY = 'achohub-demo.state.v1';
let state = null;
let seedFn = null;

const memoryStore = new Map();
const storage = () => {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch { /* blocked */ }
  return { getItem: (k) => memoryStore.get(k) ?? null, setItem: (k, v) => memoryStore.set(k, v), removeItem: (k) => memoryStore.delete(k) };
};

export function setSeed(fn) { seedFn = fn; }

export function db() {
  if (state) return state;
  try {
    const raw = storage().getItem(STORAGE_KEY);
    if (raw) state = JSON.parse(raw);
  } catch { state = null; }
  if (!state || state.version !== 1) state = freshState();
  return state;
}

function freshState() {
  const s = { version: 1, seededAt: nowIso(), seq: {}, tables: {} };
  state = s;
  seedFn?.(s);
  save();
  return s;
}

export function save() {
  try {
    storage().setItem(STORAGE_KEY, JSON.stringify(state));
  } catch { /* quota or blocked: the demo keeps working until reload */ }
}

export function resetState() {
  storage().removeItem(STORAGE_KEY);
  state = null;
  return db();
}

/** Runs fn; any error puts the state back as it was (one request = one transaction, like the real server). */
export function transaction(fn) {
  const before = JSON.stringify(db());
  try {
    const result = fn();
    save();
    return result;
  } catch (err) {
    state = JSON.parse(before);
    throw err;
  }
}

export const table = (name) => {
  const s = db();
  if (!s.tables[name]) s.tables[name] = [];
  return s.tables[name];
};
export const nextId = (name) => {
  const s = db();
  s.seq[name] = (s.seq[name] ?? 0) + 1;
  return s.seq[name];
};
export const byId = (name, id) => table(name).find((r) => r.id === Number(id));
export const insert = (name, row) => {
  const r = { id: nextId(name), ...row };
  table(name).push(r);
  return r;
};
export const removeWhere = (name, pred) => {
  const t = table(name);
  for (let i = t.length - 1; i >= 0; i -= 1) if (pred(t[i])) t.splice(i, 1);
};

// ---- time (Europe/Berlin like the real server) --------------------------------------------------------------------

export const TIME_ZONE = 'Europe/Berlin';
export function nowIso() { return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'); }
/** "YYYY-MM-DD HH:MM:SS" (UTC), the SQLite datetime('now') format the original rows use. */
export function sqlNow() { return nowIso().replace('T', ' ').replace('Z', ''); }
export function today(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
export function addDays(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
export const daysFromToday = (n) => addDays(today(), n);
/** ISO instant n days (and optional hours) from now. */
export function instant(days = 0, hours = 0) {
  return new Date(Date.now() + days * 86400000 + hours * 3600000).toISOString().replace(/\.\d{3}Z$/, 'Z');
}
export function isoOf(sql) { return sql ? `${sql.replace(' ', 'T')}Z` : null; }

// ---- validation helpers -------------------------------------------------------------------------------------------

export const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/**
 * Validates a body against a field spec like the one GET /api/meta describes: { name: { type, required, max, min,
 * values, default, ref } }. Unknown fields → 400. Empty strings → null. Booleans → 0/1.
 */
export function validate(fields, body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) invalid({ body: 'Expected a JSON object' });
  const errors = {};
  const out = {};
  for (const key of Object.keys(body)) if (!fields[key]) errors[key] = 'Unknown field';
  for (const [name, spec] of Object.entries(fields)) {
    let v = body[name];
    if (v === undefined) {
      if (!partial) {
        if (spec.required) errors[name] = 'Required';
        else if (spec.default !== undefined) out[name] = spec.default;
        else out[name] = null;
      }
      continue;
    }
    if (v === '') v = null;
    if (v === null) {
      if (spec.required) errors[name] = 'Required';
      else out[name] = null;
      continue;
    }
    switch (spec.type) {
      case 'text':
        if (typeof v !== 'string') errors[name] = 'Must be text';
        else if (spec.max && v.length > spec.max) errors[name] = `At most ${spec.max} characters`;
        else out[name] = v.trim() === '' ? null : v;
        break;
      case 'enum':
        if (!spec.values.includes(v)) errors[name] = `Must be one of ${spec.values.join(', ')}`;
        else out[name] = v;
        break;
      case 'number':
      case 'integer': {
        const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
        if (typeof n !== 'number' || Number.isNaN(n)) errors[name] = 'Must be a number';
        else if (spec.type === 'integer' && !Number.isInteger(n)) errors[name] = 'Must be an integer';
        else if (spec.min !== undefined && n < spec.min) errors[name] = `Must be at least ${spec.min}`;
        else out[name] = n;
        break;
      }
      case 'boolean':
        out[name] = v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0;
        break;
      case 'date':
        if (!isDate(v)) errors[name] = 'Must be a date YYYY-MM-DD';
        else out[name] = v;
        break;
      case 'ref': {
        const id = Number(v);
        if (!Number.isInteger(id) || id < 1) errors[name] = 'Must be an id';
        else if (!byId(spec.ref, id)) errors[name] = `Unknown ${spec.ref} id`;
        else out[name] = id;
        break;
      }
      default:
        out[name] = v;
    }
  }
  if (Object.keys(errors).length) invalid(errors);
  return out;
}

// ---- router -------------------------------------------------------------------------------------------------------

const routes = [];

/** route('GET', '/api/clients/:id', (req) => result). A result of undefined means 204. */
export function route(method, pattern, handler, { status = 200 } = {}) {
  const keys = [];
  const re = new RegExp(`^${pattern.replace(/:([a-z_]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}$`);
  routes.push({ method, re, keys, handler, status });
}

export function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(400, 'Invalid id');
  return id;
}

/** Answers one request: { status, body }. Never throws. */
export function handle(method, url, body, headers = {}) {
  const u = new URL(url, 'http://demo.invalid');
  const query = Object.fromEntries(u.searchParams.entries());
  const path = u.pathname;
  let matchedPath = false;
  for (const r of routes) {
    const m = r.re.exec(path);
    if (!m) continue;
    matchedPath = true;
    if (r.method !== method) continue;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    const req = { method, path, params, query, body: body ?? {}, headers };
    try {
      const run = () => r.handler(req);
      const result = method === 'GET' ? run() : transaction(run);
      if (result && result.__status) return { status: result.__status, body: result.body };
      if (result === undefined) return { status: 204, body: null };
      return { status: r.status, body: result };
    } catch (err) {
      if (err instanceof HttpError) return { status: err.status, body: { error: err.message, ...(err.details ? { details: err.details } : {}) } };
      console.error('[demo api]', method, path, err);
      return { status: 500, body: { error: `Demo backend error: ${err.message}` } };
    }
  }
  return { status: matchedPath ? 405 : 404, body: { error: matchedPath ? 'Method not allowed' : 'Not found' } };
}

export const withStatus = (status, body) => ({ __status: status, body });

// ---- misc ---------------------------------------------------------------------------------------------------------

export const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
export const cents = (v) => Math.round(v);
export const decimal = (c) => (c == null ? null : (c / 100).toFixed(2));
export function parseAmount(v, field = 'amount') {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) invalid({ [field]: 'Invalid amount' });
    return Math.round(v * 100);
  }
  if (typeof v !== 'string' || !/^-?\d+([.,]\d{1,2})?$/.test(v.trim())) invalid({ [field]: 'Amount like 1234.56 (max. two decimals, no thousands separator)' });
  return Math.round(Number(v.trim().replace(',', '.')) * 100);
}
export const normalize = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const contains = (hay, q) => normalize(hay).includes(normalize(q));
