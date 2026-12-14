import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import ExternalLink, { webHref } from '../components/ExternalLink.jsx';
import { formatDate, todayYmd } from '../format.js';
import { EVENT_OPTIONS, SOURCE_LABELS, STAGE_OPTIONS, eventLabel, stageLabel } from './labels.js';
const EMPTY = {
  type: 'note',
  occurred_on: '',
  title: '',
  details: '',
  evidence_url: '',
  evidence_ref: '',
  stage: ''
};
export default function OpportunityTimeline({
  id,
  onChanged
}) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      setItems((await api.get(`/api/applications/opportunities/${id}/events`)).items);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);
  const set = key => e => setForm(f => ({
    ...f,
    [key]: e.target.value
  }));
  const add = async e => {
    e.preventDefault();
    const body = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ''));
    try {
      const res = await api.post(`/api/applications/opportunities/${id}/events`, body);
      setForm(null);
      await load();
      if (res.stage_changed) await onChanged?.();
    } catch (err) {
      const details = err.details && typeof err.details === 'object' ? Object.values(err.details).filter(v => typeof v === 'string') : [];
      setError(`${err.message}${details.length ? ` (${details.join('; ')})` : ''}`);
    }
  };
  const remove = async event => {
    if (!window.confirm(`¿Eliminar la entrada «${event.title}» del historial?`)) return;
    try {
      await api.del(`/api/applications/events/${event.id}`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };
  return <section className="card" aria-labelledby={`timeline-${id}`}>
      <header className="page-header">
        <h2 id={`timeline-${id}`}>Historial de la candidatura</h2>
        {!form && <button type="button" onClick={() => setForm({
        ...EMPTY,
        occurred_on: todayYmd()
      })}>+ Añadir entrada</button>}
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      {form && <form className="form" onSubmit={add}>
          <div className="form-grid">
            <label><span>Tipo *</span>
              <select value={form.type} onChange={set('type')}>{EVENT_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
            <label><span>Fecha *</span><input type="date" value={form.occurred_on} onChange={set('occurred_on')} required /></label>
            <label className="wide"><span>Resumen *</span><input type="text" value={form.title} onChange={set('title')} maxLength={300} required /></label>
            <label className="wide"><span>Detalles</span><textarea value={form.details} onChange={set('details')} maxLength={5000} /></label>
            <label><span>Evidencia (enlace)</span><input type="text" value={form.evidence_url} onChange={set('evidence_url')} placeholder="https://…" /></label>
            <label><span>Evidencia (referencia)</span><input type="text" value={form.evidence_ref} onChange={set('evidence_ref')} placeholder="Asunto del correo, archivo…" /></label>
            <label><span>Mover a la etapa</span>
              <select value={form.stage} onChange={set('stage')}>
                <option value="">Sin cambio</option>
                {STAGE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          </div>
          <div className="actions">
            <button type="submit" className="primary">Añadir</button>
            <button type="button" onClick={() => setForm(null)}>Cancelar</button>
          </div>
        </form>}
      {items.length === 0 ? <p className="empty">Sin entradas todavía.</p> : <div className="table-wrap">
          <table>
            <thead><tr><th>Fecha</th><th>Tipo</th><th>Resumen</th><th>Evidencia</th><th>Autor</th><th /></tr></thead>
            <tbody>
              {items.map(ev => <tr key={ev.id}>
                  <td>{formatDate(ev.occurred_on)}</td>
                  <td>{eventLabel(ev.type)}{ev.stage ? ` → ${stageLabel(ev.stage)}` : ''}</td>
                  <td>
                    <strong>{ev.title}</strong>
                    {ev.details && <small className="sub">{ev.details}</small>}
                  </td>
                  <td>
                    {webHref(ev.evidence_url) && <ExternalLink href={webHref(ev.evidence_url)}>Enlace</ExternalLink>}
                    {ev.evidence_ref && <small className="sub">{ev.evidence_ref}</small>}
                  </td>
                  <td>{ev.actor === 'ai' ? SOURCE_LABELS[ev.source] ?? ev.source : 'Tú'}</td>
                  <td className="row-actions"><button type="button" className="danger" onClick={() => remove(ev)}>Eliminar</button></td>
                </tr>)}
            </tbody>
          </table>
        </div>}
    </section>;
}
