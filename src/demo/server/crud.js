/** Simulated CRUD resources (contract: GET /api/meta of the real AchoHub, docs/API.md "CRUD resources"). */
import { HttpError, byId, contains, insert, invalid, notFound, parseId, removeWhere, route, sqlNow, table, validate } from './core.js';

export const FIELDS = {
  clients: {
    name: { type: 'text', required: true, max: 200 }, company: { type: 'text', max: 200 }, email: { type: 'text', max: 200 },
    phone: { type: 'text', max: 50 }, vat_id: { type: 'text', max: 50 }, address: { type: 'text', max: 500 },
    country: { type: 'text', max: 2, default: 'DE' }, notes: { type: 'text', max: 5000 },
  },
  opportunities: {
    title: { type: 'text', required: true, max: 300 }, company: { type: 'text', max: 200 }, client_id: { type: 'ref', ref: 'clients' },
    source: { type: 'text', max: 100 }, url: { type: 'text', max: 1000 },
    status: { type: 'enum', values: ['new', 'applied', 'interview', 'offer', 'won', 'rejected', 'archived'], default: 'new' },
    stage: { type: 'enum', values: ['saved', 'applied', 'screening', 'assessment', 'interview', 'offer', 'onboarding', 'accepted', 'rejected', 'withdrawn', 'archived'] },
    platform_id: { type: 'ref', ref: 'platforms' }, project_id: { type: 'ref', ref: 'projects' },
    rate_type: { type: 'enum', values: ['hourly', 'daily', 'fixed'] }, rate: { type: 'number', min: 0 },
    currency: { type: 'text', max: 3, default: 'EUR' }, location: { type: 'text', max: 200 }, remote: { type: 'boolean', default: 0 },
    applied_at: { type: 'date' }, next_action: { type: 'text', max: 500 }, next_action_date: { type: 'date' }, notes: { type: 'text', max: 10000 },
  },
  projects: {
    name: { type: 'text', required: true, max: 200 }, client_id: { type: 'ref', ref: 'clients' },
    status: { type: 'enum', values: ['planned', 'active', 'paused', 'completed', 'cancelled'], default: 'active' },
    billing_type: { type: 'enum', values: ['hourly', 'daily', 'fixed'], default: 'hourly' }, rate: { type: 'number', min: 0 },
    currency: { type: 'text', max: 3, default: 'EUR' }, start_date: { type: 'date' }, end_date: { type: 'date' }, notes: { type: 'text', max: 10000 },
  },
  'time-entries': {
    project_id: { type: 'ref', ref: 'projects', required: true }, task_id: { type: 'ref', ref: 'tasks' },
    date: { type: 'date', required: true }, minutes: { type: 'integer', required: true, min: 1 }, description: { type: 'text', max: 2000 },
    billable: { type: 'boolean', default: 1 }, invoiced: { type: 'boolean', default: 0 },
  },
  platforms: {
    name: { type: 'text', required: true, max: 200 }, website: { type: 'text', max: 500 }, active: { type: 'boolean', default: 1 },
    wallet_id: { type: 'ref', ref: 'wallets' }, transfer_wallet_id: { type: 'ref', ref: 'wallets' }, final_wallet_id: { type: 'ref', ref: 'wallets' },
    notes: { type: 'text', max: 5000 },
  },
};

const SEARCH = {
  clients: ['name', 'company', 'email'], opportunities: ['title', 'company', 'source', 'notes'], projects: ['name', 'notes'],
  'time-entries': ['description'], platforms: ['name', 'notes'],
};
const FILTERS = {
  clients: [], opportunities: ['status', 'stage', 'client_id', 'platform_id', 'project_id'], projects: ['status', 'client_id'],
  'time-entries': ['project_id', 'task_id', 'billable', 'invoiced'], platforms: ['active', 'wallet_id'],
};
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const ORDER = {
  clients: (a, b) => cmp(a.name.toLowerCase(), b.name.toLowerCase()),
  platforms: (a, b) => cmp(a.name.toLowerCase(), b.name.toLowerCase()),
  opportunities: (a, b) => cmp(a.next_action_date ?? '9999-12-31', b.next_action_date ?? '9999-12-31') || b.id - a.id,
  projects: (a, b) => b.id - a.id,
  'time-entries': (a, b) => cmp(b.date, a.date) || b.id - a.id,
};
export const TABLE = { clients: 'clients', opportunities: 'opportunities', projects: 'projects', 'time-entries': 'time_entries', platforms: 'platforms' };

export function listRows(resource, query, rows = table(TABLE[resource])) {
  let out = rows;
  const q = typeof query.q === 'string' ? query.q.trim() : '';
  if (q) out = out.filter((r) => SEARCH[resource].some((c) => r[c] != null && contains(r[c], q)));
  for (const col of FILTERS[resource]) {
    const v = query[col];
    if (typeof v === 'string' && v !== '') out = out.filter((r) => String(r[col]) === v);
  }
  const limit = Math.min(Number(query.limit) || 200, 500);
  const offset = Math.max(Number(query.offset) || 0, 0);
  return [...out].sort(ORDER[resource]).slice(offset, offset + limit);
}

/** Who still points at a row (409 on delete, like the foreign keys of the real database). */
const DEPENDENTS = {
  clients: [['projects', 'client_id'], ['incomes', 'client_id']],
  platforms: [['incomes', 'platform_id']],
  projects: [['time_entries', 'project_id'], ['incomes', 'project_id']],
  'time-entries': [['income_time_entries', 'time_entry_id']],
};
/** ON DELETE SET NULL links of the real schema. */
const NULLIFY = {
  clients: [['opportunities', 'client_id'], ['tasks', 'client_id']],
  platforms: [['opportunities', 'platform_id']],
  projects: [['opportunities', 'project_id']],
};

export function deleteRow(resource, id) {
  const t = TABLE[resource];
  if (!byId(t, id)) throw notFound(resource);
  for (const [dep, col] of DEPENDENTS[resource] ?? []) {
    if (table(dep).some((r) => r[col] === id)) throw new HttpError(409, 'Other records still depend on this one', { [dep]: 'in use' });
  }
  for (const [dep, col] of NULLIFY[resource] ?? []) for (const r of table(dep)) if (r[col] === id) r[col] = null;
  removeWhere(t, (r) => r.id === id);
}

export function createRow(resource, body) {
  const data = validate(FIELDS[resource], body);
  const at = sqlNow();
  return insert(TABLE[resource], { ...data, created_at: at, updated_at: at });
}

export function updateRow(resource, id, body) {
  const row = byId(TABLE[resource], id);
  if (!row) throw notFound(resource);
  const data = validate(FIELDS[resource], body, { partial: true });
  if (Object.keys(data).length) Object.assign(row, data, { updated_at: sqlNow() });
  return row;
}

export function registerCrud() {
  for (const resource of ['clients', 'projects', 'time-entries', 'platforms']) {
    const base = `/api/${resource}`;
    route('GET', base, (req) => listRows(resource, req.query));
    route('GET', `${base}/:id`, (req) => {
      const row = byId(TABLE[resource], parseId(req.params.id));
      if (!row) throw notFound(resource);
      return row;
    });
    if (resource !== 'projects') {
      route('POST', base, (req) => {
        if (resource === 'platforms' && table('platforms').some((p) => p.name.toLowerCase() === String(req.body.name ?? '').trim().toLowerCase())) {
          throw new HttpError(409, 'A platform with this name already exists', { name: 'duplicate' });
        }
        return createRow(resource, req.body);
      }, { status: 201 });
    }
    if (resource !== 'time-entries') {
      route('PATCH', `${base}/:id`, (req) => updateRow(resource, parseId(req.params.id), req.body));
    }
    if (resource !== 'projects') route('DELETE', `${base}/:id`, (req) => { deleteRow(resource, parseId(req.params.id)); });
  }

  // Time entries: an entry linked to an income cannot be deleted (409) and keeps its project.
  route('PATCH', '/api/time-entries/:id', (req) => updateRow('time-entries', parseId(req.params.id), req.body));

  // Projects (decision D5): never deletes tasks; asks the owner first when tasks point at it.
  route('POST', '/api/projects', (req) => createRow('projects', req.body), { status: 201 });
  route('DELETE', '/api/projects/:id', (req) => {
    const id = parseId(req.params.id);
    if (!byId('projects', id)) throw notFound('Project');
    const blockers = projectBlockers(id);
    const tasks = table('tasks').filter((t) => t.project_id === id);
    if (blockers.length) throw new HttpError(409, 'The project is used by other records', { reason: 'project_in_use', blockers, tasks: tasks.length });
    if (tasks.length) throw new HttpError(409, 'The project has tasks', { reason: 'project_has_tasks', tasks: tasks.map(taskLine) });
    deleteRow('projects', id);
  });
  route('POST', '/api/projects/:id/unlink-tasks-and-delete', (req) => {
    const id = parseId(req.params.id);
    if (!byId('projects', id)) throw notFound('Project');
    if (req.body.confirm !== true || !Array.isArray(req.body.task_ids)) invalid({ confirm: 'confirm: true and task_ids are required' });
    const blockers = projectBlockers(id);
    const tasks = table('tasks').filter((t) => t.project_id === id);
    if (blockers.length) throw new HttpError(409, 'The project is used by other records', { reason: 'project_in_use', blockers, tasks: tasks.length });
    const ids = tasks.map((t) => t.id).sort();
    const given = [...req.body.task_ids].map(Number).sort();
    if (ids.join() !== given.join()) throw new HttpError(409, 'The tasks of the project changed', { reason: 'project_tasks_changed', tasks: tasks.map(taskLine) });
    for (const t of tasks) t.project_id = null;
    deleteRow('projects', id);
    return { deleted: true, project_id: id, unlinked_task_ids: ids, deleted_tasks: 0 };
  });
}

const taskLine = (t) => ({ id: t.id, title: t.title, status: t.status, priority: t.priority, due_date: t.due_date });

function projectBlockers(id) {
  const out = [];
  const hours = table('time_entries').filter((r) => r.project_id === id).length;
  if (hours) out.push({ table: 'time_entries', label: 'Horas', count: hours });
  const incomes = table('incomes').filter((r) => r.project_id === id).length;
  if (incomes) out.push({ table: 'incomes', label: 'Ingresos', count: incomes });
  return out;
}
