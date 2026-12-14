import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { ACTION_LABELS, ACTOR_LABELS, CATEGORY_LABELS, PRIORITY_LABELS, SOURCE_LABELS, STATUS_LABELS, TABS, dueState, errorText, formFromTask, doneText, formatDue, listQuery, monthEnd, monthGrid, monthTitle, payloadFromForm, shiftMonth } from '../agenda/model.js';
import { refreshCloudStatus } from '../agendaCloud/CloudBanner.jsx';
import { cloudErrorOf, newRequestKey, staleDiff, writeHeaders } from '../agendaCloud/model.js';
const options = labels => Object.entries(labels);
const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
function TaskForm({
  task,
  projects,
  opportunities,
  onSaved,
  onClose
}) {
  const [values, setValues] = useState(() => formFromTask(task));
  const [error, setError] = useState('');
  const [events, setEvents] = useState([]);
  const [reminders, setReminders] = useState(true);
  const [remindersLoaded, setRemindersLoaded] = useState(true);
  const [baseVersion, setBaseVersion] = useState(task?.version ?? null);
  const [retryKey, setRetryKey] = useState(null);
  const [stale, setStale] = useState(null);
  const set = k => e => {
    setRetryKey(null);
    setValues(v => ({
      ...v,
      [k]: e.target.value
    }));
  };
  useEffect(() => {
    if (task?.id) api.get(`/api/agenda/tasks/${task.id}`).then(r => setEvents(r.events)).catch(() => setEvents([]));
    if (task?.id) {
      api.get(`/api/notifications/tasks/${task.id}`).then(r => {
        setReminders(r.enabled);
        setRemindersLoaded(r.enabled);
      }).catch(() => {});
    }
  }, [task?.id]);
  const save = async (version = baseVersion) => {
    const {
      body,
      errors
    } = payloadFromForm(values, task);
    if (Object.keys(errors).length) {
      setError(Object.values(errors).join(' '));
      return;
    }
    const requestKey = retryKey ?? newRequestKey();
    const headers = writeHeaders({
      version,
      requestKey
    });
    try {
      let id = task?.id;
      if (id) {
        if (Object.keys(body).length) await api.send('PATCH', `/api/agenda/tasks/${id}`, body, headers);
      } else id = (await api.send('POST', '/api/agenda/tasks', body, headers)).task.id;
      setRetryKey(null);
      if (reminders !== remindersLoaded) await api.put(`/api/notifications/tasks/${id}`, {
        enabled: reminders
      });
      refreshCloudStatus();
      onSaved({
        id,
        title: values.title.trim(),
        action: task?.id ? 'update' : 'create'
      });
    } catch (err) {
      const c = cloudErrorOf(err);
      if (c.kind === 'not_confirmed') setRetryKey(c.requestKey ?? requestKey);
      if (c.kind === 'stale') {
        setStale({
          current: c.current,
          diff: staleDiff(body, c.current)
        });
        setError('');
        return;
      }
      if (c.kind) refreshCloudStatus();
      setError(errorText(err));
    }
  };
  const submit = e => {
    e.preventDefault();
    save();
  };
  const applyOverCurrent = () => {
    const version = stale?.current?.version ?? null;
    setBaseVersion(version);
    setStale(null);
    save(version);
  };
  return <form className="card form" onSubmit={submit}>
      <h2>{task?.id ? 'Editar tarea' : 'Nueva tarea'}</h2>
      <div className="form-grid">
        <label className="wide"><span>Título *</span><input value={values.title} onChange={set('title')} required maxLength={300} /></label>
        <label className="wide"><span>Descripción</span><textarea rows={2} value={values.description} onChange={set('description')} maxLength={4000} /></label>
        <label><span>Estado</span>
          <select value={values.status} onChange={set('status')}>{options(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
        <label><span>Prioridad</span>
          <select value={values.priority} onChange={set('priority')}>{options(PRIORITY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
        <label><span>Categoría</span>
          <select value={values.category} onChange={set('category')}>{options(CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
        <label><span>Fecha límite</span><input type="date" value={values.due_date} onChange={set('due_date')} /></label>
        <label><span>Hora (Berlín)</span><input type="time" value={values.due_time} onChange={set('due_time')} disabled={!values.due_date} /></label>
        <label><span>Proyecto</span>
          <select value={values.project_id} onChange={set('project_id')}>
            <option value="">—</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label><span>Oportunidad / candidatura</span>
          <select value={values.opportunity_id} onChange={set('opportunity_id')}>
            <option value="">—</option>
            {opportunities.map(o => <option key={o.id} value={o.id}>{o.company ? `${o.title} · ${o.company}` : o.title}</option>)}
          </select>
        </label>
        <label><span>Empresa</span><input value={values.company} onChange={set('company')} maxLength={200} /></label>
        <label className="wide"><span>Notas</span><textarea rows={3} value={values.notes} onChange={set('notes')} maxLength={10000} /></label>
        <label className={`choice wide${reminders ? ' selected' : ''}`}>
          <input type="checkbox" checked={reminders} onChange={e => setReminders(e.target.checked)} />
          <span>
            <strong>Recordatorios por Discord</strong>
            <small className="sub">Según las reglas de Preferencias → Notificaciones. Desactívalo para que esta tarea no avise nunca.</small>
          </span>
        </label>
      </div>
      {stale && <div className="cloud-banner warning" role="alert">
          <strong>Esta tarea cambió mientras tanto</strong> (en Discord, Alina u otro dispositivo). No se ha guardado nada.
          {stale.diff.length > 0 && <ul>{stale.diff.map(d => <li key={d.field}>{d.label}: ahora «{d.current ?? '—'}», tú: «{d.mine ?? '—'}»</li>)}</ul>}
          <div className="actions">
            <button type="button" onClick={applyOverCurrent}>Aplicar mis cambios sobre la versión actual</button>
            <button type="button" onClick={() => {
          setStale(null);
          onSaved();
        }}>Descartar mis cambios</button>
          </div>
        </div>}
      {error && <p className="error" role="alert">{error}</p>}
      {retryKey && <button type="button" onClick={() => save()}>Reintentar (no se aplicará dos veces)</button>}
      <div className="actions">
        <button type="submit" className="primary">Guardar</button>
        <button type="button" onClick={onClose}>Cancelar</button>
      </div>
      {task?.id && <details className="history">
          <summary>Historial ({events.length}) · origen: {SOURCE_LABELS[task.source] ?? task.source}</summary>
          <ul>
            {events.map(ev => <li key={ev.id}>
                {new Date(ev.created_at).toLocaleString('es-ES', {
            timeZone: 'Europe/Berlin'
          })} · {ACTION_LABELS[ev.action] ?? ev.action} desde{' '}
                {ACTOR_LABELS[ev.actor] ?? ev.actor}{ev.source && ev.actor === 'bridge' ? ` (${SOURCE_LABELS[ev.source] ?? ev.source})` : ''}
                {Object.keys(ev.changes ?? {}).length > 0 && <small className="sub">{Object.keys(ev.changes).join(', ')}</small>}
              </li>)}
          </ul>
        </details>}
    </form>;
}
function TaskRow({
  task,
  muted,
  onEdit,
  onAction
}) {
  const state = dueState(task);
  const open = ['pending', 'in_progress'].includes(task.status);
  const link = task.project?.name ?? task.opportunity?.title ?? task.company ?? '';
  return <tr>
      <td>
        <strong>{task.title}</strong>
        {muted && open && <small className="sub">Sin recordatorios</small>}
        {task.description && <small className="sub">{task.description}</small>}
      </td>
      <td>
        {formatDue(task.due)} {state && <span className={`badge ${state.className}`}>{state.label}</span>}
      </td>
      <td><span className={`badge priority-${task.priority}`}>{PRIORITY_LABELS[task.priority]}</span></td>
      <td>{CATEGORY_LABELS[task.category]}</td>
      <td>{link}</td>
      <td>
        <span className={`badge status-${task.status}`}>{STATUS_LABELS[task.status]}</span>
        {task.source !== 'manual' && <small className="sub">{SOURCE_LABELS[task.source]}</small>}
      </td>
      <td className="row-actions">
        {open && <button type="button" className="primary" onClick={() => onAction(task, 'complete')}>Completar</button>}
        <button type="button" onClick={() => onEdit(task)}>Editar</button>
        {open && <button type="button" onClick={() => onAction(task, 'cancel')}>Cancelar</button>}
        {!open && <button type="button" onClick={() => onAction(task, 'reopen')}>Reabrir</button>}
        <button type="button" className="danger" onClick={() => onAction(task, 'delete')}>Eliminar</button>
      </td>
    </tr>;
}
function TaskTable({
  items,
  empty,
  muted = [],
  onEdit,
  onAction
}) {
  return <div className="card table-wrap">
      <table>
        <thead>
          <tr><th>Tarea</th><th>Vence</th><th>Prioridad</th><th>Categoría</th><th>Relacionada con</th><th>Estado</th><th /></tr>
        </thead>
        <tbody>
          {items.length === 0 && <tr><td colSpan={7} className="empty">{empty}</td></tr>}
          {items.map(t => <TaskRow key={t.id} task={t} muted={muted.includes(t.id)} onEdit={onEdit} onAction={onAction} />)}
        </tbody>
      </table>
    </div>;
}
function Calendar({
  month,
  setMonth,
  items,
  today,
  onEdit
}) {
  const weeks = monthGrid(month, items);
  return <div className="card">
      <div className="toolbar">
        <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Mes anterior">‹</button>
        <strong className="calendar-title">{monthTitle(month)}</strong>
        <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Mes siguiente">›</button>
        <button type="button" onClick={() => setMonth(today.slice(0, 7))}>Hoy</button>
      </div>
      <div className="calendar" role="grid" aria-label={monthTitle(month)}>
        {WEEKDAYS.map(d => <div key={d} className="calendar-head" role="columnheader">{d}</div>)}
        {weeks.flat().map(cell => <div key={cell.date} role="gridcell" className={`calendar-day${cell.inMonth ? '' : ' outside'}${cell.date === today ? ' today' : ''}`}>
            <span className="calendar-date">{Number(cell.date.slice(8))}</span>
            {cell.tasks.map(t => <button key={t.id} type="button" className={`calendar-task priority-${t.priority} status-${t.status}`} onClick={() => onEdit(t)} title={`${t.title}${t.due.time ? ` · ${t.due.time}` : ''}`}>
                {t.due.time ? `${t.due.time} ` : ''}{t.title}
              </button>)}
          </div>)}
      </div>
      <p className="empty">Solo aparecen las tareas con fecha límite. Las fechas y horas son de Berlín.</p>
    </div>;
}
export default function Agenda() {
  const [tab, setTab] = useState('pending');
  const [filters, setFilters] = useState({});
  const [data, setData] = useState(null);
  const [meta, setMeta] = useState(null);
  const [opportunities, setOpportunities] = useState([]);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [retryAction, setRetryAction] = useState(null);
  const [month, setMonth] = useState(null);
  const [muted, setMuted] = useState([]);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    api.get('/api/agenda/meta').then(m => {
      setMeta(m);
      setMonth(cur => cur ?? m.today.slice(0, 7));
    }).catch(e => setError(errorText(e)));
    api.get('/api/opportunities?limit=500').then(setOpportunities).catch(() => setOpportunities([]));
  }, []);
  const load = useCallback(async () => {
    try {
      if (tab === 'deadlines') setData(await api.get('/api/agenda/deadlines?days=14'));else if (tab === 'calendar') {
        if (!month) return;
        const q = new URLSearchParams(listQuery('all', filters));
        q.set('due_from', `${month}-01`);
        q.set('due_to', monthEnd(month));
        setData(await api.get(`/api/agenda/tasks?${q}`));
      } else setData(await api.get(`/api/agenda/tasks?${listQuery(tab, filters)}`));
      api.get('/api/notifications/muted').then(r => setMuted(r.task_ids)).catch(() => setMuted([]));
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [tab, filters, month]);
  useEffect(() => {
    load();
  }, [load]);
  const setFilter = key => e => setFilters(f => ({
    ...f,
    [key]: e.target.value
  }));
  const act = async (task, action, again = null) => {
    const requestKey = again?.requestKey ?? newRequestKey();
    const headers = writeHeaders({
      version: task.version,
      requestKey
    });
    let typed = again?.typed;
    setRetryAction(null);
    setNotice('');
    try {
      if (action === 'delete') {
        if (typed === undefined) {
          typed = window.prompt(`Eliminar la tarea definitivamente${task.time_entries?.count ? ` (sus ${task.time_entries.count} registros de horas se conservan sin tarea)` : ''}. ` + 'Si solo ya no hace falta, usa «Cancelar».\nEscribe el título exacto para confirmar:');
          if (typed === null) return;
        }
        await api.send('POST', `/api/agenda/tasks/${task.id}/delete`, {
          confirm_title: typed
        }, headers);
      } else if (action === 'cancel') {
        if (!again && !window.confirm(`¿Cancelar «${task.title}»? Se conserva como cancelada y puedes reabrirla.`)) return;
        await api.send('POST', `/api/agenda/tasks/${task.id}/cancel`, {}, headers);
      } else await api.send('POST', `/api/agenda/tasks/${task.id}/${action}`, {}, headers);
      refreshCloudStatus();
      setNotice(doneText(action, task.title));
      await load();
    } catch (e) {
      const c = cloudErrorOf(e);
      if (c.kind === 'not_confirmed') setRetryAction({
        task,
        action,
        requestKey: c.requestKey ?? requestKey,
        typed
      });
      if (c.kind === 'stale') {
        setError('Esta tarea cambió mientras tanto (en Discord, Alina u otro dispositivo); la lista muestra ya la versión actual. Revisa y repite la acción si sigue haciendo falta.');
        await load();
        return;
      }
      if (c.kind) refreshCloudStatus();
      setError(errorText(e));
    }
  };
  const saved = async done => {
    setEditing(null);
    setNotice(done ? doneText(done.action, done.title) : '');
    await load();
  };
  const showFilters = tab !== 'deadlines';
  return <section>
      <header className="page-header">
        <h1>Agenda</h1>
        <button type="button" className="primary" onClick={() => {
        setNotice('');
        setEditing({});
      }}>+ Nueva tarea</button>
      </header>

      <div className="tabs" role="tablist">
        {TABS.map(t => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'active' : ''} onClick={() => {
        setTab(t.id);
        setData(null);
      }}>{t.label}</button>)}
      </div>

      {showFilters && <div className="toolbar">
          <input type="search" placeholder="Buscar…" value={filters.q ?? ''} onChange={setFilter('q')} />
          <select value={filters.category ?? ''} onChange={setFilter('category')} aria-label="Categoría">
            <option value="">Categoría: todas</option>
            {options(CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select value={filters.priority ?? ''} onChange={setFilter('priority')} aria-label="Prioridad">
            <option value="">Prioridad: todas</option>
            {options(PRIORITY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select value={filters.project_id ?? ''} onChange={setFilter('project_id')} aria-label="Proyecto">
            <option value="">Proyecto: todos</option>
            {(meta?.projects ?? []).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          {(tab === 'pending' || tab === 'calendar') && <select value={filters.status ?? ''} onChange={setFilter('status')} aria-label="Estado">
              <option value="">Estado: {tab === 'pending' ? 'abiertas' : 'todos'}</option>
              {(tab === 'pending' ? ['pending', 'in_progress'] : Object.keys(STATUS_LABELS)).map(v => <option key={v} value={v}>{STATUS_LABELS[v]}</option>)}
            </select>}
          {tab !== 'calendar' && <select value={filters.sort ?? ''} onChange={setFilter('sort')} aria-label="Orden">
              <option value="">Orden: por fecha</option>
              <option value="recent">Orden: recientes primero</option>
            </select>}
          {meta && <span className="toolbar-note">Hoy: {formatDue({
          date: meta.today
        })} (Berlín)</span>}
        </div>}

      {error && <p className="error" role="alert">{error}</p>}
      {notice && !error && <p className="saved-notice" role="status">
          {notice}
          {filters.sort !== 'recent' && tab === 'pending' && <> <button type="button" onClick={() => setFilters(f => ({
          ...f,
          sort: 'recent'
        }))}>Ver recientes primero</button></>}
        </p>}
      {retryAction && <button type="button" onClick={() => act(retryAction.task, retryAction.action, retryAction)}>Reintentar (no se aplicará dos veces)</button>}

      {editing && <TaskForm key={editing.id ?? 'new'} task={editing.id ? editing : null} projects={meta?.projects ?? []} opportunities={opportunities} onSaved={saved} onClose={() => setEditing(null)} />}

      {data && tab === 'deadlines' && <>
          <h2 className="table-title">Vencidas</h2>
          <TaskTable muted={muted} items={data.overdue} empty="Nada vencido." onEdit={setEditing} onAction={act} />
          <h2 className="table-title">Próximos 14 días</h2>
          <TaskTable muted={muted} items={data.upcoming} empty="Ningún vencimiento en los próximos 14 días." onEdit={setEditing} onAction={act} />
        </>}
      {data && tab === 'calendar' && month && meta && <Calendar month={month} setMonth={setMonth} items={data.items} today={meta.today} onEdit={setEditing} />}
      {data && ['pending', 'completed', 'cancelled'].includes(tab) && <>
          <TaskTable muted={muted} items={data.items} onEdit={setEditing} onAction={act} empty={tab === 'pending' ? 'No tienes tareas pendientes.' : tab === 'completed' ? 'Aún no has completado tareas.' : 'No hay tareas canceladas.'} />
          {data.has_more && <p className="empty">Se muestran {data.returned} de {data.total}. Usa los filtros para acotar.</p>}
        </>}
      {data?.has_more && tab === 'calendar' && <p className="empty">Hay más tareas este mes de las que se muestran; usa los filtros.</p>}
    </section>;
}
