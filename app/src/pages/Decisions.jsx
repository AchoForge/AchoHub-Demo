import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { ACTIONS, AREAS, CATEGORIES, EXECUTION, PAGE_SIZE, PRIORITIES, PROVENANCE, SOURCES, STATUSES, VIEWS, actionBody, countsText, eventText, listParams, ownerActions, rangeText, refLink } from '../inbox/labels.js';
const when = iso => iso ? new Date(iso).toLocaleString('es-ES') : '—';
function RefLinks({
  refs
}) {
  if (!refs?.length) return null;
  return <span>
      {refs.map((r, i) => {
      const l = refLink(r);
      return <span key={r}>{i > 0 && ', '}{l.href ? <a href={l.href}>{l.label}</a> : l.label}</span>;
    })}
    </span>;
}
function ActionForm({
  exception,
  onDone
}) {
  const [action, setAction] = useState('');
  const [form, setForm] = useState({
    result: 'succeeded'
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const actions = ownerActions(exception.status);
  const set = k => e => setForm(f => ({
    ...f,
    [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value
  }));
  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.post(`/api/inbox/exceptions/${exception.id}/actions`, actionBody(exception, action, form));
      setAction('');
      setForm({
        result: 'succeeded'
      });
      onDone('Decisión guardada.');
    } catch (err) {
      if (err.status === 409) onDone('', 'Ha cambiado mientras tanto; se ha recargado. Revísala y vuelve a decidir.');else setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  if (!actions.length) return null;
  const label = a => a === 'outcome' ? 'Registrar resultado de la ejecución' : a === 'reopen' ? 'Reabrir' : ACTIONS[a];
  return <form onSubmit={submit}>
      <div className="actions top">
        {actions.map(a => <button key={a} type="button" className={action === a ? 'primary' : ''} onClick={() => setAction(action === a ? '' : a)} disabled={busy}>
            {label(a)}
          </button>)}
      </div>
      {action && <div className="form-grid">
          {(action === 'answer' || action === 'delegate') && <label className="wide">
              {action === 'answer' ? 'Tu respuesta' : 'Indicaciones para Alina (opcional)'}
              <textarea rows={3} maxLength={1000} required={action === 'answer'} value={form.decision ?? ''} onChange={set('decision')} />
            </label>}
          {action === 'answer' && <label className="inline">
              No hay que ejecutar nada (la respuesta lo resuelve)
              <input type="checkbox" checked={Boolean(form.noExecution)} onChange={set('noExecution')} />
            </label>}
          {action === 'delegate' && <p className="empty wide">Alina lo resolverá con los permisos y el nivel de autonomía que ya tiene; delegar no le da ningún permiso nuevo.</p>}
          {action === 'defer' && <label>
              Aplazar hasta
              <input type="date" required value={form.deferredUntil ?? ''} onChange={set('deferredUntil')} />
            </label>}
          {action === 'outcome' && <>
              <label>
                Resultado
                <select value={form.result} onChange={set('result')}>
                  <option value="succeeded">Ejecutada correctamente</option>
                  <option value="failed">La ejecución falló</option>
                </select>
              </label>
              <label className="wide">
                Detalle
                <textarea rows={2} minLength={3} maxLength={1000} required value={form.detail ?? ''} onChange={set('detail')} />
              </label>
            </>}
          {['defer', 'dismiss', 'reopen'].includes(action) && <label className="wide">
              Nota (opcional)
              <textarea rows={2} maxLength={1000} value={form.note ?? ''} onChange={set('note')} />
            </label>}
          <div className="actions wide">
            <button type="submit" className={action === 'dismiss' ? 'danger' : 'primary'} disabled={busy}>Guardar</button>
            <button type="button" onClick={() => setAction('')} disabled={busy}>Cancelar</button>
          </div>
        </div>}
      {error && <p className="error" role="alert">{error}</p>}
    </form>;
}
function Detail({
  id,
  onChanged
}) {
  const [item, setItem] = useState(null);
  const [evidence, setEvidence] = useState(null);
  const [history, setHistory] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = useCallback(() => api.get(`/api/inbox/exceptions/${id}`).then(x => {
    setItem(x);
    setEvidence(x.evidence);
    setHistory(x.history);
  }).catch(e => setError(e.message)), [id]);
  useEffect(() => {
    load();
  }, [load]);
  const more = async (list, current, set) => {
    try {
      const x = await api.get(`/api/inbox/exceptions/${id}?${list}_offset=${current.next_offset}&${list}_limit=50`);
      set({
        ...x[list],
        offset: current.offset,
        items: [...current.items, ...x[list].items],
        returned: current.items.length + x[list].items.length
      });
    } catch (e) {
      setError(e.message);
    }
  };
  if (error) return <p className="error" role="alert">{error}</p>;
  if (!item || !evidence || !history) return <p className="empty">Cargando…</p>;
  const done = async (ok, warn) => {
    setNotice(ok || warn);
    await load();
    onChanged();
  };
  return <div>
      {item.description && <p className="notes">{item.description}</p>}
      {item.recommendation && <p><strong>Recomendación de Alina:</strong> {item.recommendation}</p>}
      {item.reasoning && <p className="empty"><strong>Razonamiento:</strong> {item.reasoning}</p>}
      {item.entity_refs.length > 0 && <p><strong>Registros relacionados:</strong> <RefLinks refs={item.entity_refs} /></p>}
      {item.decision && <div className="card">
          <p>
            <strong>Decisión:</strong> {ACTIONS[item.decision.action] ?? item.decision.action}
            {item.decision.text ? ` · ${item.decision.text}` : ''}
            {item.decision.deferred_until ? ` · hasta ${item.decision.deferred_until}` : ''}
          </p>
          <p className="empty">
            {PROVENANCE[item.decision.provenance] ?? item.decision.provenance} · {when(item.decision.recorded_at)}
            {item.decision.owner_statement ? ` · Lo que dijiste: «${item.decision.owner_statement}»` : ''}
          </p>
          {item.status === 'decided' && <p><strong>Ejecución:</strong> {EXECUTION[item.execution_state]}{item.execution_note ? ` · ${item.execution_note}` : ''}</p>}
        </div>}
      {item.resolution && <p><strong>Resolución:</strong> {item.resolution}</p>}
      <h3>Evidencias ({evidence.total})</h3>
      {evidence.total === 0 ? <p className="empty">Sin evidencias.</p> : <ul>
          {evidence.items.map(e => <li key={e.id}>
              <strong>{e.label}</strong>
              {e.kind === 'record' && <> · <RefLinks refs={[e.ref]} /></>}
              {e.kind === 'external' && <> · {SOURCES[e.source] ?? e.source}: {/^https:\/\//.test(e.ref) ? <a href={e.ref} target="_blank" rel="noreferrer noopener">{e.ref}</a> : e.ref}</>}
              {e.summary && <> · {e.summary}</>}
              {e.observed_at && <span className="empty"> · {e.observed_at}</span>}
            </li>)}
        </ul>}
      {evidence.has_more && <button type="button" onClick={() => more('evidence', evidence, setEvidence)}>Mostrar más evidencias</button>}
      {notice && <p className="saved-notice" role="status">{notice}</p>}
      <ActionForm exception={item} onDone={done} />
      <details className="history">
        <summary>Historial ({history.total}, lo más reciente primero)</summary>
        <ul>{history.items.map(h => <li key={h.revision}>{when(h.at)} · {eventText(h)}</li>)}</ul>
        {history.has_more && <button type="button" onClick={() => more('history', history, setHistory)}>Mostrar más del historial</button>}
      </details>
    </div>;
}
export default function Decisions() {
  const [view, setView] = useState('attention');
  const [filters, setFilters] = useState({
    area: '',
    priority: ''
  });
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState(null);
  const [open, setOpen] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      setPage(await api.get(`/api/inbox/exceptions?${listParams(view, filters, offset)}`));
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [view, filters, offset]);
  useEffect(() => {
    load();
  }, [load]);
  const setFilter = k => e => {
    setFilters(f => ({
      ...f,
      [k]: e.target.value
    }));
    setOffset(0);
    setOpen(null);
  };
  const goTo = n => {
    setOffset(Math.max(0, n));
    setOpen(null);
  };
  return <section>
      <header className="page-header">
        <h1>Decisiones de Alina</h1>
        {page && <span className="badge pending">{`${page.counts.needs_attention} pendiente${page.counts.needs_attention === 1 ? '' : 's'}`}</span>}
      </header>
      <p className="empty">
        Lo que Alina no ha podido resolver sola: datos que faltan o se contradicen, posibles duplicados, identidades dudosas,
        confirmaciones y decisiones que te corresponden, propuestas de mejora y problemas técnicos persistentes. El trabajo rutinario
        que permiten tus permisos y su nivel de autonomía no pasa por aquí. Una decisión no es su ejecución: Alina la lleva a cabo con
        sus permisos habituales e informa del resultado.
      </p>
      {page && <p className="empty">{countsText(page.counts)}</p>}
      <div className="toolbar">
        <select value={view} onChange={e => {
        setView(e.target.value);
        setOffset(0);
        setOpen(null);
      }} aria-label="Vista">
          {VIEWS.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>
        <select value={filters.area} onChange={setFilter('area')} aria-label="Área">
          <option value="">Todas las áreas</option>
          {Object.entries(AREAS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select value={filters.priority} onChange={setFilter('priority')} aria-label="Prioridad">
          <option value="">Todas las prioridades</option>
          {Object.entries(PRIORITIES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {page && <span className="toolbar-note">{page.total} en esta vista{page.total > page.returned ? ` · ${rangeText(page)}` : ''}</span>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {page && page.items.length === 0 && <p className="empty">Nada en esta vista.</p>}
      {page?.items.map(x => <article key={x.id} className="card">
          <header className="page-header">
            <h2>{x.title}</h2>
            <button type="button" onClick={() => setOpen(open === x.id ? null : x.id)} aria-expanded={open === x.id}>
              {open === x.id ? 'Ocultar' : 'Ver y decidir'}
            </button>
          </header>
          <p>
            <span className={`badge priority-${x.priority}`}>{PRIORITIES[x.priority]}</span>{' '}
            <span className={`badge status-${x.status}`}>{STATUSES[x.status]}</span>{' '}
            <span className="badge">{CATEGORIES[x.category] ?? x.category}</span>{' '}
            <span className="badge">{AREAS[x.area] ?? x.area}</span>
            {x.execution_state === 'failed' && <> <span className="badge priority-urgent">{EXECUTION.failed}</span></>}
          </p>
          <p className="empty">
            Detectada {when(x.first_detected_at)}
            {x.detection_count > 1 ? ` · vista ${x.detection_count} veces, la última ${when(x.last_detected_at)}` : ''}
            {x.due_date ? ` · plazo ${x.due_date}${x.overdue ? ' (vencido)' : ''}` : ''}
            {x.status === 'deferred' && x.deferred_until ? ` · aplazada hasta ${x.deferred_until}${x.deferred_due ? ' (ya toca revisarla)' : ''}` : ''}
            {x.closed_at ? ` · cerrada ${when(x.closed_at)}` : ''}
          </p>
          {open === x.id && <Detail id={x.id} onChanged={load} />}
        </article>)}
      {page && (page.offset > 0 || page.has_more) && <div className="actions">
          <button type="button" disabled={page.offset === 0} onClick={() => goTo(page.offset - PAGE_SIZE)}>Anteriores</button>
          <span className="toolbar-note">{rangeText(page)}</span>
          <button type="button" disabled={!page.has_more} onClick={() => goTo(page.next_offset)}>Siguientes</button>
        </div>}
    </section>;
}
