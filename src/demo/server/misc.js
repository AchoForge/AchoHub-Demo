/** Dashboard, health, simulated backups and the read-only answers of features the demo leaves out. */
import { HttpError, byId, insert, invalid, nowIso, route, table, today } from './core.js';
import { FIELDS } from './crud.js';
import { taskRow } from './agenda.js';

const OPEN_STATUSES = ['new', 'applied', 'interview', 'offer'];

function monthRange() {
  const t = today();
  const [y, m] = t.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${t.slice(0, 7)}-01`, to: `${t.slice(0, 7)}-${String(last).padStart(2, '0')}` };
}

export function timeSummary({ from, to }) {
  const by = new Map();
  for (const e of table('time_entries')) {
    if (e.date < from || e.date > to) continue;
    const p = byId('projects', e.project_id);
    if (!by.has(e.project_id)) {
      by.set(e.project_id, { project_id: e.project_id, project_name: p?.name ?? null, billing_type: p?.billing_type ?? null, rate: p?.rate ?? null,
        currency: p?.currency ?? 'EUR', minutes: 0, billable_minutes: 0, uninvoiced_minutes: 0 });
    }
    const r = by.get(e.project_id);
    r.minutes += e.minutes;
    if (e.billable) r.billable_minutes += e.minutes;
    if (e.billable && !e.invoiced) r.uninvoiced_minutes += e.minutes;
  }
  return [...by.values()].sort((a, b) => b.minutes - a.minutes).map((r) => ({
    ...r, billable_amount: r.billing_type === 'hourly' && r.rate != null ? Math.round((r.billable_minutes / 60) * r.rate * 100) / 100 : null,
  }));
}

export function registerMisc() {
  route('GET', '/api/health', () => ({ status: 'ok', version: '0.1.0', authRequired: false }));
  route('GET', '/api/meta', () => ({
    name: 'AchoHub', version: '0.1.0',
    modules: Object.entries(FIELDS).map(([id, fields]) => ({ id, path: `/api/${id}`, fields })),
  }));
  route('GET', '/api/dashboard', () => {
    const opps = table('opportunities');
    const byStatus = {};
    for (const o of opps) byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
    const upcoming = opps.filter((o) => OPEN_STATUSES.includes(o.status) && o.next_action_date)
      .sort((a, b) => (a.next_action_date < b.next_action_date ? -1 : 1)).slice(0, 10)
      .map(({ id, title, company, status, next_action, next_action_date }) => ({ id, title, company, status, next_action, next_action_date }));
    const range = monthRange();
    const month = timeSummary(range);
    return {
      opportunitiesByStatus: byStatus,
      openOpportunities: OPEN_STATUSES.reduce((s, k) => s + (byStatus[k] ?? 0), 0),
      upcomingActions: upcoming,
      activeProjects: table('projects').filter((p) => p.status === 'active').length,
      openTasks: table('tasks').map(taskRow).filter((t) => t.status !== 'done').length,
      month: {
        ...range,
        minutes: month.reduce((s, r) => s + r.minutes, 0),
        billableMinutes: month.reduce((s, r) => s + r.billable_minutes, 0),
        billableAmount: Math.round(month.reduce((s, r) => s + (r.billable_amount ?? 0), 0) * 100) / 100,
        byProject: month,
      },
    };
  });
  route('GET', '/api/time-entries/summary', (req) => timeSummary({ from: req.query.from ?? '0000-01-01', to: req.query.to ?? '9999-12-31' }));

  // Copias de seguridad: simulated entries only. Nothing is written to any disk and nothing is restored.
  route('GET', '/api/backups', () => [...table('backups')].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .map(({ name, kind, createdAt, size }) => ({ name, kind, createdAt, size })));
  route('POST', '/api/backups', () => {
    const at = nowIso();
    const name = `achohub-${at.replace(/[-:]/g, '').replace('T', '-').slice(0, 15)}-manual.sqlite`;
    const b = insert('backups', { name, kind: 'manual', createdAt: at, size: 1843200 + table('backups').length * 4096 });
    return { __status: 201, body: { name: b.name, kind: b.kind, createdAt: b.createdAt, size: b.size } };
  });
  route('POST', '/api/backups/:name/restore', (req) => {
    if (req.body.confirm !== req.params.name) invalid({ confirm: 'Type the exact backup name to confirm' });
    throw new HttpError(409, 'Demo edition: restoring a backup is not simulated. Use «Reset demo data» to start again.');
  });

  // Features that need the owner's own cloud services are not part of the demo: they answer «not configured».
  route('GET', '/api/agenda/cloud/status', () => ({
    config: { mode: 'local', configured: false, host: null, problem: null, provisional_enabled: false, feeds_allowed: false },
    sync: { bound: false, state: 'normal' }, provisional: { enabled: false, active: false }, rollback: null,
  }));
  route('GET', '/api/notifications/muted', () => ({ task_ids: table('muted_tasks').map((m) => m.task_id) }));
  route('GET', '/api/notifications/tasks/:id', (req) => ({ enabled: !table('muted_tasks').some((m) => m.task_id === Number(req.params.id)) }));
  route('PUT', '/api/notifications/tasks/:id', (req) => {
    const id = Number(req.params.id);
    const t = table('muted_tasks');
    const i = t.findIndex((m) => m.task_id === id);
    if (req.body.enabled === false && i < 0) t.push({ id, task_id: id });
    if (req.body.enabled !== false && i >= 0) t.splice(i, 1);
    return { enabled: req.body.enabled !== false };
  });
}
