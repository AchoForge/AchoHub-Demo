import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { DOSSIER_FIELD_LABELS, DOSSIER_SECTION_OF, ENTITY_LABELS, SOURCE_LABELS, changeRows, eventLabel, stageLabel } from '../applications/labels.js';
import { CONTRIBUTIONS, SECTIONS as DOSSIER_SECTIONS, TERM_KINDS } from '../dossier/model.js';
import { resources } from '../resources.js';
const RESOURCE_OF = {
  opportunity: 'opportunities',
  client: 'clients',
  platform: 'platforms',
  project: 'projects'
};
const FILTERS = [['', 'Todos'], ['active', 'Vigentes'], ['reverted', 'Revertidos']];
const ACTIONS = {
  create: 'Creó',
  update: 'Cambió'
};
const isDossier = entity => entity.startsWith('dossier_');
const dossierSpec = (entity, field) => DOSSIER_SECTIONS[DOSSIER_SECTION_OF[entity]]?.fields.find(f => f.name === field);
function fieldLabel(entity, field) {
  if (isDossier(entity)) return DOSSIER_FIELD_LABELS[field] ?? dossierSpec(entity, field)?.label ?? field;
  if (entity === 'opportunity_event') {
    return {
      type: 'Tipo',
      occurred_on: 'Fecha',
      title: 'Resumen',
      details: 'Detalles',
      evidence_url: 'Evidencia (enlace)',
      evidence_ref: 'Evidencia (referencia)',
      stage: 'Etapa',
      opportunity_id: 'Oportunidad'
    }[field] ?? field;
  }
  if (field === 'status' && entity === 'opportunity') return 'Estado general';
  return resources[RESOURCE_OF[entity]]?.fields.find(f => f.name === field)?.label ?? field;
}
function valueText(entity, field, value) {
  if (value === null || value === undefined || value === '') return '—';
  if (isDossier(entity)) {
    if (field === 'skill_links' && Array.isArray(value)) {
      return value.map(l => `#${l.skill_id}: ${CONTRIBUTIONS[l.contribution] ?? l.contribution}`).join(', ') || '—';
    }
    if (field === 'terms' && Array.isArray(value)) {
      return value.map(t => `${t.term} (${t.lang ? t.lang.toUpperCase() : 'neutro'}, ${(TERM_KINDS[t.kind] ?? t.kind).toLowerCase()}${t.status === 'proposed' ? ', propuesta' : ''})`).join('; ') || '—';
    }
    if (Array.isArray(value)) return value.map(v => typeof v === 'object' && v ? v.label || v.url : String(v)).join(', ') || '—';
    if (typeof value === 'boolean') return value ? 'Sí' : 'No';
    const spec = dossierSpec(entity, field);
    if (spec?.options) return spec.options.find(([v]) => v === value)?.[1] ?? String(value);
    const text = String(value);
    return text.length > 300 ? `${text.slice(0, 300)}…` : text;
  }
  if (field === 'stage') return stageLabel(value);
  if (field === 'status' && entity === 'opportunity') {
    return {
      new: 'Nueva',
      applied: 'Candidatura enviada',
      interview: 'En proceso',
      offer: 'Oferta',
      won: 'Ganada',
      rejected: 'Rechazada',
      archived: 'Archivada'
    }[value] ?? String(value);
  }
  if (entity === 'opportunity_event' && field === 'type') return eventLabel(value);
  const spec = resources[RESOURCE_OF[entity]]?.fields.find(f => f.name === field);
  if (spec?.type === 'select') return spec.options.find(([v]) => v === value)?.[1] ?? String(value);
  if (spec?.type === 'checkbox') return value ? 'Sí' : 'No';
  const text = String(value);
  return text.length > 300 ? `${text.slice(0, 300)}…` : text;
}
export default function AiChanges() {
  const [state, setState] = useState('');
  const [page, setPage] = useState({
    items: [],
    total: 0
  });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setPage(await api.get(`/api/applications/changes?limit=100${state ? `&state=${state}` : ''}`));
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [state]);
  useEffect(() => {
    load();
  }, [load]);
  const revert = async change => {
    const what = change.action === 'create' && change.entity !== 'opportunity_event' ? 'Se archivará (o desactivará) el registro creado; no se borra.' : 'Volverán los valores anteriores.';
    if (!window.confirm(`¿Revertir este cambio? ${what}`)) return;
    setBusy(true);
    setNotice('');
    try {
      await api.post(`/api/applications/changes/${change.id}/revert`, {});
      setNotice('Cambio revertido.');
    } catch (err) {
      if (err.status === 409 && err.details?.reason === 'conflict') {
        const fields = String(err.details.fields ?? '').split(', ').map(f => fieldLabel(change.entity, f)).join(', ');
        if (window.confirm(`Estos campos han cambiado después: ${fields}. ¿Revertir igualmente y sobrescribirlos?`)) {
          try {
            await api.post(`/api/applications/changes/${change.id}/revert`, {
              force: true
            });
            setNotice('Cambio revertido.');
          } catch (err2) {
            setError(err2.message);
          }
        }
      } else setError(err.message);
    } finally {
      setBusy(false);
      await load();
    }
  };
  return <section>
      <header className="page-header"><h1>Cambios de Alina</h1></header>
      <p className="empty">
        Lo que Alina ha creado o cambiado en Oportunidades, Clientes, Plataformas y Proyectos con la gestión autónoma
        (Preferencias → AchoBridge → Oportunidades) y en tu Expediente Profesional con su mantenimiento autónomo (Preferencias →
        AchoBridge → Expediente Profesional). Cada cambio guarda los valores anteriores y el motivo, y puedes revertirlo.
      </p>
      <div className="toolbar">
        <select value={state} onChange={e => setState(e.target.value)} aria-label="Filtrar cambios">
          {FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <span className="empty">{page.total} cambio{page.total === 1 ? '' : 's'}</span>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {notice && !error && <p className="saved-notice" role="status">{notice}</p>}
      {page.items.length === 0 && <p className="empty">Sin cambios registrados.</p>}
      {page.items.map(c => <article key={c.id} className="card">
          <header className="page-header">
            <h2>
              {ACTIONS[c.action] ?? c.action} · {ENTITY_LABELS[c.entity] ?? c.entity}{c.entity_label ? `: ${c.entity_label}` : ''}
            </h2>
            {!c.reverted_at && <button type="button" className="danger" disabled={busy || !c.entity_exists && c.entity !== 'opportunity_event'} onClick={() => revert(c)}>
                Revertir
              </button>}
          </header>
          <p className="empty">
            {new Date(c.at).toLocaleString('es-ES')} · {SOURCE_LABELS[c.source] ?? c.source}
            {c.parent_id ? ' · junto con la entrada del historial' : ''}
            {c.reverted_at ? ` · Revertido el ${new Date(c.reverted_at).toLocaleString('es-ES')}` : ''}
          </p>
          {c.reason && <p><strong>Motivo:</strong> {c.reason}</p>}
          <div className="table-wrap">
            <table>
              <thead><tr><th>Campo</th><th>Antes</th><th>Después</th></tr></thead>
              <tbody>
                
                {changeRows(c).filter(r => c.action !== 'create' || !(r.after === null || Array.isArray(r.after) && r.after.length === 0)).map(r => <tr key={r.field}>
                    <td>{fieldLabel(c.entity, r.field)}</td>
                    <td>{c.action === 'create' ? '—' : valueText(c.entity, r.field, r.before)}</td>
                    <td>{valueText(c.entity, r.field, r.after)}</td>
                  </tr>)}
              </tbody>
            </table>
          </div>
        </article>)}
    </section>;
}
