/**
 * Agenda (ADR 0036 contract) and the Tareas resource. One table: every agenda task is also a row of Tareas (same id,
 * same hours); /api/tasks mirrors its status and priority like the real server.
 */
import { HttpError, TIME_ZONE, byId, contains, insert, invalid, isDate, isoOf, notFound, nowIso, parseId, removeWhere, route, sqlNow, table, today, addDays } from './core.js';
import { authorizeRead, authorizeWrite } from './policy.js';

const STATUSES = ['pending', 'in_progress', 'completed', 'cancelled'];
const OPEN = ['pending', 'in_progress'];
const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const CATEGORIES = ['professional', 'personal', 'family', 'administrative'];
const SOURCES = ['manual', 'chatgpt', 'alina', 'email', 'integration'];
const VIEWS = ['pending', 'upcoming', 'completed', 'cancelled', 'all'];
const PRIORITY_RANK = { urgent: 0, high: 1, normal: 2, low: 3 };
const EDITABLE = ['title', 'description', 'status', 'priority', 'category', 'due_date', 'due_time', 'project_id', 'opportunity_id', 'client_id', 'company', 'notes'];

/** Berlin wall time → UTC instant (handles summer time; the demo does not reproduce the DST-gap 400). */
function zonedToUtc(date, time) {
  const guess = new Date(`${date}T${time}:00Z`);
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(guess).reduce((o, p) => ({ ...o, [p.type]: p.value }), {});
  const asLocal = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour) % 24, Number(parts.minute));
  return new Date(guess.getTime() - (asLocal - guess.getTime())).toISOString();
}

export function taskView(t) {
  const now = new Date();
  const tday = today();
  const open = OPEN.includes(t.status);
  const at = t.due_date && t.due_time ? zonedToUtc(t.due_date, t.due_time) : null;
  const overdue = Boolean(open && t.due_date && (at ? new Date(at) < now : t.due_date < tday));
  const project = t.project_id ? byId('projects', t.project_id) : null;
  const opp = t.opportunity_id ? byId('opportunities', t.opportunity_id) : null;
  const client = t.client_id ? byId('clients', t.client_id) : null;
  const entries = table('time_entries').filter((e) => e.task_id === t.id);
  return {
    ref: `achohub:agenda/task/${t.id}`, id: t.id, title: t.title, description: t.description ?? null, status: t.status, priority: t.priority,
    category: t.category, due: t.due_date ? { date: t.due_date, time: t.due_time ?? null, time_zone: TIME_ZONE, at, overdue, today: t.due_date === tday } : null,
    project: project ? { id: project.id, name: project.name, status: project.status } : null,
    opportunity: opp ? { id: opp.id, title: opp.title, company: opp.company ?? null, status: opp.status } : null,
    client: client ? { id: client.id, name: client.name } : null,
    company: t.company ?? null, source: t.source, source_ref: t.source_ref ?? null, notes: t.notes ?? null,
    time_entries: { count: entries.length, minutes: entries.reduce((s, e) => s + e.minutes, 0) },
    created_at: isoOf(t.created_at), updated_at: t.updated_iso ?? isoOf(t.updated_at), completed_at: t.completed_at ?? null, cancelled_at: t.cancelled_at ?? null,
  };
}

/** The row Tareas (/api/tasks) shows: the mirrored status and priority. */
export function taskRow(t) {
  return {
    id: t.id, title: t.title, project_id: t.project_id ?? null,
    status: t.status === 'in_progress' ? 'in_progress' : OPEN.includes(t.status) ? 'todo' : 'done',
    priority: t.priority === 'urgent' ? 'high' : t.priority, due_date: t.due_date ?? null, notes: t.notes ?? null,
    created_at: t.created_at, updated_at: t.updated_at,
  };
}

function logEvent(taskId, actor, action, source, changes) {
  insert('agenda_task_events', { task_id: taskId, actor, action, source, changes, created_at: nowIso().replace('Z', '.000Z') });
}

function validateTask(body, { partial, current = null }) {
  const errors = {};
  const out = {};
  for (const k of Object.keys(body)) if (!EDITABLE.includes(k)) errors[k] = 'Unknown field';
  const text = (k, max) => {
    if (body[k] === undefined) return;
    if (body[k] === null || body[k] === '') { out[k] = null; return; }
    if (typeof body[k] !== 'string' || body[k].length > max) errors[k] = `At most ${max} characters`;
    else out[k] = body[k].trim() || null;
  };
  text('title', 300); text('description', 4000); text('company', 200); text('notes', 10000);
  if (!partial && !out.title) errors.title = 'Required';
  if (partial && 'title' in body && !out.title) errors.title = 'Required';
  for (const [k, values] of [['status', STATUSES], ['priority', PRIORITIES], ['category', CATEGORIES]]) {
    if (body[k] === undefined) continue;
    if (!values.includes(body[k])) errors[k] = `Must be one of ${values.join(', ')}`;
    else out[k] = body[k];
  }
  if (body.due_date !== undefined) {
    if (body.due_date === null || body.due_date === '') out.due_date = null;
    else if (!isDate(body.due_date)) errors.due_date = 'Must be a date YYYY-MM-DD';
    else out.due_date = body.due_date;
  }
  if (body.due_time !== undefined) {
    if (body.due_time === null || body.due_time === '') out.due_time = null;
    else if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(body.due_time)) errors.due_time = 'Must be HH:MM';
    else out.due_time = body.due_time;
  }
  for (const [k, t] of [['project_id', 'projects'], ['opportunity_id', 'opportunities'], ['client_id', 'clients']]) {
    if (body[k] === undefined) continue;
    if (body[k] === null || body[k] === '') { out[k] = null; continue; }
    if (!byId(t, Number(body[k]))) errors[k] = `Unknown ${t} id`;
    else out[k] = Number(body[k]);
  }
  const dueDate = 'due_date' in out ? out.due_date : current?.due_date;
  const dueTime = 'due_time' in out ? out.due_time : current?.due_time;
  if (dueTime && !dueDate) errors.due_time = 'A time needs a date';
  if ('due_date' in out && out.due_date === null && current?.due_time && !('due_time' in out)) out.due_time = null;
  if (Object.keys(errors).length) invalid(errors);
  return out;
}

export function createTask(body, { actor = 'ui', source = 'manual', sourceRef = null } = {}) {
  const data = validateTask(body, { partial: false });
  const at = sqlNow();
  const t = insert('tasks', {
    title: data.title, description: data.description ?? null, status: data.status ?? 'pending', priority: data.priority ?? 'normal',
    category: data.category ?? 'professional', due_date: data.due_date ?? null, due_time: data.due_time ?? null, project_id: data.project_id ?? null,
    opportunity_id: data.opportunity_id ?? null, client_id: data.client_id ?? null, company: data.company ?? null, notes: data.notes ?? null,
    source, source_ref: sourceRef, created_at: at, updated_at: at, completed_at: null, cancelled_at: null,
  });
  if (t.status === 'completed') t.completed_at = nowIso();
  if (t.status === 'cancelled') t.cancelled_at = nowIso();
  logEvent(t.id, actor, 'create', source, Object.fromEntries(Object.entries(data).filter(([, v]) => v != null).map(([k, v]) => [k, [null, v]])));
  return t;
}

export function updateTask(id, body, { actor = 'ui', source = 'manual' } = {}) {
  const t = byId('tasks', id);
  if (!t) throw notFound('Task');
  const data = validateTask(body, { partial: true, current: t });
  const changes = {};
  for (const [k, v] of Object.entries(data)) if ((t[k] ?? null) !== v) changes[k] = [t[k] ?? null, v];
  if (!Object.keys(changes).length) return { task: t, changed: false };
  if (changes.status) {
    const to = changes.status[1];
    t.completed_at = to === 'completed' ? nowIso() : null;
    t.cancelled_at = to === 'cancelled' ? nowIso() : null;
  }
  for (const [k, [, v]] of Object.entries(changes)) t[k] = v;
  t.updated_at = sqlNow();
  logEvent(id, actor, 'update', source, changes);
  return { task: t, changed: true };
}

function transition(id, action, { actor = 'ui', source = 'manual' } = {}) {
  const t = byId('tasks', id);
  if (!t) throw notFound('Task');
  if (action === 'complete') {
    if (t.status === 'cancelled') throw new HttpError(409, 'A cancelled task cannot be completed; reopen it first');
    if (t.status === 'completed') return { task: t, changed: false };
    logEvent(id, actor, 'complete', source, { status: [t.status, 'completed'] });
    Object.assign(t, { status: 'completed', completed_at: nowIso(), cancelled_at: null, updated_at: sqlNow() });
  } else if (action === 'cancel') {
    if (t.status === 'completed') throw new HttpError(409, 'A completed task cannot be cancelled; reopen it first');
    if (t.status === 'cancelled') return { task: t, changed: false };
    logEvent(id, actor, 'cancel', source, { status: [t.status, 'cancelled'] });
    Object.assign(t, { status: 'cancelled', cancelled_at: nowIso(), completed_at: null, updated_at: sqlNow() });
  } else {
    if (OPEN.includes(t.status)) return { task: t, changed: false };
    logEvent(id, actor, 'reopen', source, { status: [t.status, 'pending'] });
    Object.assign(t, { status: 'pending', cancelled_at: null, completed_at: null, updated_at: sqlNow() });
  }
  return { task: t, changed: true };
}

const list = (v) => (typeof v === 'string' && v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);

export function listTasks(query, { maxLimit = 100 } = {}) {
  const view = query.view ?? 'pending';
  if (!VIEWS.includes(view)) invalid({ view: `view must be one of: ${VIEWS.join(', ')}` });
  let rows = table('tasks');
  const status = list(query.status);
  if (status.length) rows = rows.filter((t) => status.includes(t.status));
  else if (view === 'pending' || view === 'upcoming') rows = rows.filter((t) => OPEN.includes(t.status));
  else if (view === 'completed') rows = rows.filter((t) => t.status === 'completed');
  else if (view === 'cancelled') rows = rows.filter((t) => t.status === 'cancelled');
  for (const k of ['priority', 'category']) { const l = list(query[k]); if (l.length) rows = rows.filter((t) => l.includes(t[k])); }
  if (query.project_id) rows = rows.filter((t) => String(t.project_id) === String(query.project_id));
  if (query.opportunity_id) rows = rows.filter((t) => String(t.opportunity_id) === String(query.opportunity_id));
  if (view === 'upcoming') rows = rows.filter((t) => t.due_date);
  if (query.due_from) rows = rows.filter((t) => t.due_date && t.due_date >= query.due_from);
  if (query.due_to) rows = rows.filter((t) => t.due_date && t.due_date <= query.due_to);
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  if (query.sort === 'recent') rows = [...rows].sort((a, b) => b.id - a.id);
  else if (view === 'completed') rows = [...rows].sort((a, b) => cmp(b.completed_at ?? '', a.completed_at ?? '') || b.id - a.id);
  else if (view === 'cancelled') rows = [...rows].sort((a, b) => cmp(b.cancelled_at ?? '', a.cancelled_at ?? '') || b.id - a.id);
  else rows = [...rows].sort((a, b) => (!a.due_date - !b.due_date) || cmp(a.due_date ?? '', b.due_date ?? '') || (!a.due_time - !b.due_time)
    || cmp(a.due_time ?? '', b.due_time ?? '') || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.id - b.id);
  let items = rows.map(taskView);
  if (query.q) {
    const words = String(query.q).trim().split(/\s+/);
    items = items.filter((i) => words.every((w) => contains([i.title, i.description, i.notes, i.company, i.project?.name, i.opportunity?.title, i.opportunity?.company, i.client?.name].join(' '), w)));
  }
  if (query.overdue) items = items.filter((i) => i.due?.overdue);
  const limit = Math.min(Number(query.limit) || 50, maxLimit);
  const offset = Number(query.offset) || 0;
  const page = items.slice(offset, offset + limit);
  const hasMore = offset + page.length < items.length;
  return { view, time_zone: TIME_ZONE, today: today(), total: items.length, offset, limit, returned: page.length, has_more: hasMore, next_offset: hasMore ? offset + page.length : null, items: page };
}

function deadlines(days = 7) {
  const tday = today();
  const to = addDays(tday, days);
  const items = listTasks({ view: 'pending', due_to: to, limit: 1000 }, { maxLimit: 1000 }).items.filter((i) => i.due && (i.due.overdue || i.due.date >= tday));
  return { time_zone: TIME_ZONE, today: tday, from: tday, to, days, overdue: items.filter((i) => i.due.overdue), upcoming: items.filter((i) => !i.due.overdue), truncated: false };
}

export function registerAgenda() {
  route('GET', '/api/agenda/meta', () => {
    const tday = today();
    const dow = (new Date(`${tday}T12:00:00Z`).getUTCDay() + 6) % 7;
    return {
      time_zone: TIME_ZONE, today: tday, week: { from: addDays(tday, -dow), to: addDays(tday, 6 - dow) }, statuses: STATUSES, open_statuses: OPEN,
      priorities: PRIORITIES, categories: CATEGORIES, sources: SOURCES, views: VIEWS,
      projects: table('projects').filter((p) => ['planned', 'active', 'paused'].includes(p.status)).map((p) => ({ id: p.id, name: p.name, status: p.status })),
    };
  });
  route('GET', '/api/agenda/tasks', (req) => listTasks(req.query));
  route('GET', '/api/agenda/deadlines', (req) => deadlines(Math.min(Math.max(Number(req.query.days ?? 7) || 0, 0), 366)));
  route('GET', '/api/agenda/tasks/:id', (req) => {
    const id = parseId(req.params.id);
    const t = byId('tasks', id);
    if (!t) throw notFound('Task');
    const events = table('agenda_task_events').filter((e) => e.task_id === id).sort((a, b) => b.id - a.id)
      .map((e) => ({ id: e.id, actor: e.actor, action: e.action, source: e.source, changes: e.changes, created_at: e.created_at }));
    return { task: taskView(t), events };
  });
  route('POST', '/api/agenda/tasks', (req) => ({ task: taskView(createTask(req.body)) }), { status: 201 });
  route('PATCH', '/api/agenda/tasks/:id', (req) => {
    const r = updateTask(parseId(req.params.id), req.body);
    return { task: taskView(r.task), changed: r.changed };
  });
  for (const action of ['complete', 'cancel', 'reopen']) {
    route('POST', `/api/agenda/tasks/:id/${action}`, (req) => {
      const r = transition(parseId(req.params.id), action);
      return { task: taskView(r.task), changed: r.changed };
    });
  }
  route('POST', '/api/agenda/tasks/:id/delete', (req) => {
    const id = parseId(req.params.id);
    const t = byId('tasks', id);
    if (!t) throw notFound('Task');
    if (req.body.confirm_title !== t.title) invalid({ confirm_title: 'Type the exact title of the task to delete it' });
    let unlinked = 0;
    for (const e of table('time_entries')) if (e.task_id === id) { e.task_id = null; unlinked += 1; }
    logEvent(id, 'ui', 'delete', 'manual', { title: [t.title, null], time_entries_unlinked: unlinked });
    removeWhere('tasks', (x) => x.id === id);
    return { deleted: true, ref: `achohub:agenda/task/${id}`, time_entries_unlinked: unlinked };
  });

  // Tareas (generic resource view of the same rows).
  route('GET', '/api/tasks', (req) => {
    let rows = table('tasks').map(taskRow);
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q) rows = rows.filter((r) => contains(r.title, q) || (r.notes && contains(r.notes, q)));
    for (const k of ['status', 'project_id', 'priority']) if (req.query[k]) rows = rows.filter((r) => String(r[k]) === req.query[k]);
    rows.sort((a, b) => ((a.status === 'done') - (b.status === 'done')) || ((a.due_date ?? '9999-12-31') < (b.due_date ?? '9999-12-31') ? -1 : (a.due_date ?? '9999-12-31') > (b.due_date ?? '9999-12-31') ? 1 : b.id - a.id));
    const limit = Math.min(Number(req.query.limit) || 200, 500);
    return rows.slice(0, limit);
  });
  route('GET', '/api/tasks/:id', (req) => {
    const t = byId('tasks', parseId(req.params.id));
    if (!t) throw notFound('Task');
    return taskRow(t);
  });
  const fromTaskRow = (body, current) => {
    const out = {};
    const allowed = ['title', 'project_id', 'status', 'priority', 'due_date', 'notes'];
    for (const k of Object.keys(body)) if (!allowed.includes(k)) invalid({ [k]: 'Unknown field' });
    for (const k of ['title', 'project_id', 'due_date', 'notes']) if (k in body) out[k] = body[k];
    if ('status' in body) {
      if (!['todo', 'in_progress', 'done'].includes(body.status)) invalid({ status: 'Must be one of todo, in_progress, done' });
      out.status = body.status === 'todo' ? 'pending' : body.status === 'done' ? (current?.status === 'cancelled' ? 'cancelled' : 'completed') : 'in_progress';
    }
    if ('priority' in body) {
      if (!['low', 'normal', 'high'].includes(body.priority)) invalid({ priority: 'Must be one of low, normal, high' });
      out.priority = body.priority === 'high' && current?.priority === 'urgent' ? 'urgent' : body.priority;
    }
    return out;
  };
  route('POST', '/api/tasks', (req) => taskRow(createTask(fromTaskRow(req.body))), { status: 201 });
  route('PATCH', '/api/tasks/:id', (req) => {
    const id = parseId(req.params.id);
    const current = byId('tasks', id);
    if (!current) throw notFound('Task');
    return taskRow(updateTask(id, fromTaskRow(req.body, current)).task);
  });
  route('DELETE', '/api/tasks/:id', (req) => {
    const id = parseId(req.params.id);
    if (!byId('tasks', id)) throw notFound('Task');
    for (const e of table('time_entries')) if (e.task_id === id) e.task_id = null;
    removeWhere('tasks', (x) => x.id === id);
  });

  // AchoBridge agenda routes the simulated Alina uses (consent + autonomy policy, ADR 0036/0054).
  const writeConsent = { group: 'agenda_fields', value: 'write', name: 'agenda_write' };
  route('GET', '/api/bridge/agenda/tasks', (req) => { authorizeRead('agenda_fields', 'read', 'agenda_read'); return listTasks(req.query, { maxLimit: 50 }); });
  route('POST', '/api/bridge/agenda/tasks', (req) => {
    authorizeWrite('agenda', writeConsent);
    const { source = 'alina', request_key: key, allow_duplicate: allowDup, source_ref: sourceRef, ...data } = req.body;
    if (!['alina', 'chatgpt'].includes(source)) invalid({ source: 'source must be chatgpt or alina' });
    if (!key) invalid({ request_key: 'request_key is required' });
    const replay = table('bridge_requests').find((r) => r.key === key);
    if (replay) return { __status: 200, body: { task: taskView(byId('tasks', replay.task_id)), created: false, replayed: true } };
    const dup = table('tasks').find((t) => OPEN.includes(t.status) && t.title.trim().toLowerCase() === String(data.title ?? '').trim().toLowerCase());
    if (dup && !allowDup) throw new HttpError(409, 'An open task with the same title exists', { duplicate: 'possible_duplicate', task_id: dup.id });
    const t = createTask(data, { actor: 'bridge', source, sourceRef: sourceRef ?? null });
    insert('bridge_requests', { key, task_id: t.id });
    return { __status: 201, body: { task: taskView(t), created: true, replayed: false } };
  });
  route('POST', '/api/bridge/agenda/tasks/:id/complete', (req) => {
    authorizeWrite('agenda', writeConsent);
    const r = transition(parseId(req.params.id), 'complete', { actor: 'bridge', source: req.body.source ?? 'alina' });
    return { task: taskView(r.task), changed: r.changed };
  });
}
