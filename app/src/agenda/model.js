export const STATUS_LABELS = {
  pending: 'Pendiente',
  in_progress: 'En curso',
  completed: 'Completada',
  cancelled: 'Cancelada'
};
export const PRIORITY_LABELS = {
  low: 'Baja',
  normal: 'Normal',
  high: 'Alta',
  urgent: 'Urgente'
};
export const CATEGORY_LABELS = {
  professional: 'Profesional',
  personal: 'Personal',
  family: 'Familiar',
  administrative: 'Administrativa'
};
export const SOURCE_LABELS = {
  manual: 'Manual',
  chatgpt: 'ChatGPT',
  alina: 'Alina',
  email: 'Correo',
  integration: 'Integración'
};
export const ACTION_LABELS = {
  create: 'Creada',
  update: 'Modificada',
  complete: 'Completada',
  cancel: 'Cancelada',
  reopen: 'Reabierta',
  delete: 'Eliminada'
};
export const ACTOR_LABELS = {
  ui: 'AchoHub',
  bridge: 'AchoBridge'
};
export const TABS = [{
  id: 'pending',
  label: 'Pendientes'
}, {
  id: 'deadlines',
  label: 'Próximos vencimientos'
}, {
  id: 'completed',
  label: 'Completadas'
}, {
  id: 'cancelled',
  label: 'Canceladas'
}, {
  id: 'calendar',
  label: 'Calendario'
}];
export const EMPTY_FORM = {
  title: '',
  description: '',
  status: 'pending',
  priority: 'normal',
  category: 'professional',
  due_date: '',
  due_time: '',
  project_id: '',
  opportunity_id: '',
  company: '',
  notes: ''
};
export function formFromTask(task) {
  if (!task) return {
    ...EMPTY_FORM
  };
  return {
    title: task.title ?? '',
    description: task.description ?? '',
    status: task.status,
    priority: task.priority,
    category: task.category,
    due_date: task.due?.date ?? '',
    due_time: task.due?.time ?? '',
    project_id: task.project ? String(task.project.id) : '',
    opportunity_id: task.opportunity ? String(task.opportunity.id) : '',
    company: task.company ?? '',
    notes: task.notes ?? ''
  };
}
export function payloadFromForm(values, original = null) {
  const out = {};
  const before = original ? formFromTask(original) : EMPTY_FORM;
  for (const [k, raw] of Object.entries(values)) {
    if (!(k in EMPTY_FORM)) continue;
    const v = typeof raw === 'string' ? raw.trim() : raw;
    if (original && v === before[k]) continue;
    if (!original && v === '') continue;
    if (k === 'project_id' || k === 'opportunity_id') out[k] = v === '' ? null : Number(v);else out[k] = v === '' ? null : v;
  }
  const errors = {};
  if (!String(values.title ?? '').trim()) errors.title = 'El título es obligatorio.';
  if (String(values.due_time ?? '').trim() && !String(values.due_date ?? '').trim()) errors.due_time = 'Una hora necesita una fecha.';
  return {
    body: out,
    errors
  };
}
export function formatDue(due) {
  if (!due) return 'Sin fecha';
  const [y, m, d] = due.date.split('-');
  return `${d}.${m}.${y}${due.time ? `, ${due.time}` : ''}`;
}
export function dueState(task) {
  if (!task.due || !['pending', 'in_progress'].includes(task.status)) return null;
  if (task.due.overdue) return {
    label: 'Vencida',
    className: 'due-overdue'
  };
  if (task.due.today) return {
    label: 'Hoy',
    className: 'due-today'
  };
  return null;
}
export function listQuery(view, filters = {}) {
  const params = new URLSearchParams({
    view,
    limit: '100'
  });
  for (const key of ['q', 'category', 'priority', 'status', 'project_id', 'sort']) {
    const v = filters[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') params.set(key, String(v).trim());
  }
  return params.toString();
}
const DONE_LABELS = {
  create: 'Tarea creada',
  update: 'Tarea guardada',
  complete: 'Tarea completada',
  cancel: 'Tarea cancelada',
  reopen: 'Tarea reabierta',
  delete: 'Tarea eliminada'
};
export function doneText(action, title) {
  return `${DONE_LABELS[action] ?? 'Guardado'}: «${title}».`;
}
export function errorText(err) {
  const details = err?.details && typeof err.details === 'object' ? Object.values(err.details).filter(v => typeof v === 'string') : [];
  return `${err?.message ?? 'Error'}${details.length ? ` (${details.join('; ')})` : ''}`;
}
export function monthGrid(month, tasks = []) {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const byDate = new Map();
  for (const t of tasks) {
    if (!t.due) continue;
    if (!byDate.has(t.due.date)) byDate.set(t.due.date, []);
    byDate.get(t.due.date).push(t);
  }
  const cells = Math.ceil((offset + daysInMonth) / 7) * 7;
  const weeks = [];
  for (let i = 0; i < cells; i += 1) {
    const date = new Date(Date.UTC(y, m - 1, 1 + i - offset)).toISOString().slice(0, 10);
    if (i % 7 === 0) weeks.push([]);
    weeks.at(-1).push({
      date,
      inMonth: date.slice(0, 7) === month,
      tasks: byDate.get(date) ?? []
    });
  }
  return weeks;
}
export function shiftMonth(month, n) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}
export function monthTitle(month) {
  const [y, m] = month.split('-').map(Number);
  const name = new Intl.DateTimeFormat('es-ES', {
    month: 'long',
    timeZone: 'UTC'
  }).format(new Date(Date.UTC(y, m - 1, 1)));
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y}`;
}
export function monthEnd(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
