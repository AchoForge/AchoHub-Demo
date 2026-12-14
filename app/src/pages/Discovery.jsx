import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { formatDate } from '../format.js';
import ExternalLink from '../components/ExternalLink.jsx';
import MissionBoard from '../components/MissionBoard.jsx';
import { useIsGremio } from '../useTheme.js';
import { VIEW_KEYS, useStoredView } from '../viewPreference.js';
import { ELIGIBILITY_LABELS, EMPLOYMENT_LABELS, PAY_KIND_LABELS, REMOTE_LABELS, SCOPE_LABELS, STATUS_LABELS, effectiveEligibility, effectiveEmployment, payNotGuaranteed, salaryText } from '../discovery/labels.js';
const STATUS_FILTERS = [['active', 'Activas'], ['new', 'Nuevas'], ['saved', 'Guardadas'], ['promoted', 'En Oportunidades'], ['discarded', 'Descartadas'], ['', 'Todas']];
const SCOPE_FILTERS = [['available', 'Disponibles desde Alemania'], ['germany', 'Alemania'], ['europe', 'Remoto Europa'], ['worldwide', 'Remoto mundial'], ['unknown', 'País desconocido'], ['us_only', 'Solo EE. UU.'], ['other_country', 'Otros países'], ['', 'Todas']];
const DEFAULT_FILTERS = {
  status: 'active',
  scope: 'available',
  q: '',
  specialty: '',
  employment: '',
  remote: '',
  min_score: '',
  company: '',
  source_id: '',
  sort: 'score',
  eligibility: '',
  hide_incompatible: '',
  seniority: '',
  duplicates: '',
  posting_kind: ''
};
const ELIGIBILITY_CLASS = {
  compatible: 'badge eligible-yes',
  to_verify: 'badge eligible-check',
  incompatible: 'badge eligible-no'
};
const EVIDENCE_FIELD = {
  title: 'Título',
  description: 'Descripción',
  location: 'Ubicación según la fuente'
};
const ELIGIBILITY_VIEWS = [['Todas (incompatibles al final)', '', ''], ['Ocultar incompatibles', '', '1'], ['Solo compatibles', 'compatible', ''], ['Solo por verificar', 'to_verify', ''], ['Solo incompatibles', 'incompatible', '']];
const STATUS_MARK = {
  met: '✓',
  unmet: '✗',
  unknown: '?'
};
const STRENGTH_LABELS = {
  required: 'obligatorio',
  preferred: 'preferido',
  unclear: 'no queda claro si es obligatorio'
};
const SENIORITY_LABELS = {
  junior: 'Junior',
  entry: 'Entry-level',
  mid: 'Mid-level',
  senior: 'Senior',
  lead: 'Lead',
  principal: 'Principal / Staff',
  manager: 'Manager',
  head: 'Head',
  director: 'Director'
};
const DUPLICATE_VIEWS = [['', 'Ocultar las copias que marcaste'], ['possible', 'Solo posibles duplicados'], ['secondary', 'Solo copias (no principales)'], ['all', 'Mostrar todo']];
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'native'];
const errorText = err => `${err.message}${err.details ? ` (${Object.entries(err.details).map(([k, v]) => `${k}: ${v}`).join('; ')})` : ''}`;
const dateTime = iso => iso ? `${formatDate(iso.slice(0, 10))} ${iso.slice(11, 16)} UTC` : '—';
const SALARY_SOURCE_LABELS = {
  structured: 'campo de la fuente',
  source_text: 'texto de la fuente',
  description: 'leída en la descripción',
  manual: 'introducida a mano'
};
function salaryOrigin(j) {
  if (!j.salary_min && !j.salary_max) return null;
  const parts = [SALARY_SOURCE_LABELS[j.salary_source], j.salary_confidence === 'estimate' ? 'estimación' : j.salary_confidence === 'reliable' ? 'importe explícito' : null];
  return parts.filter(Boolean).join(' · ');
}
function EligibilityBadge({
  job
}) {
  const e = effectiveEligibility(job);
  if (e === 'compatible' && !job.eligibility_override && job.eligibility_basis === 'no_requirements_found') {
    return <span className="badge eligible-none" title="No se detectaron requisitos en el texto; solo la ubicación de la fuente lo permite">Sin impedimentos detectados</span>;
  }
  return <span className={ELIGIBILITY_CLASS[e]}>{ELIGIBILITY_LABELS[e]}{job.eligibility_override ? ' (a mano)' : ''}</span>;
}
function EligibilityPanel({
  job,
  onSave
}) {
  const [override, setOverride] = useState(job.eligibility_override ?? '');
  const [note, setNote] = useState(job.eligibility_override_note ?? '');
  useEffect(() => {
    setOverride(job.eligibility_override ?? '');
    setNote(job.eligibility_override_note ?? '');
  }, [job.id, job.eligibility_override, job.eligibility_override_note]);
  const reasons = job.eligibility_reasons ?? [];
  const main = reasons.filter(r => r.strength !== 'preferred' && r.kind !== 'note');
  const extra = reasons.filter(r => r.strength === 'preferred' || r.kind === 'note');
  const item = (r, i) => <li key={`${r.kind}-${r.value}-${i}`} className={`requirement ${r.status}`}>
      <span className="mark" aria-hidden="true">{r.kind === 'note' ? '!' : STATUS_MARK[r.status]}</span>
      {' '}{r.label}{r.kind !== 'note' && <small> · {STRENGTH_LABELS[r.strength]}</small>}
      {r.evidence && <blockquote className="evidence">
          <small>{EVIDENCE_FIELD[r.field] ?? r.field}:</small> {r.evidence_partial ? '…' : ''}{r.evidence}{r.evidence_partial ? '…' : ''}
        </blockquote>}
    </li>;
  return <div className="eligibility">
      <h3>Elegibilidad: <EligibilityBadge job={job} /></h3>
      {job.eligibility_override && <p className="empty">
          Corregida a mano ({ELIGIBILITY_LABELS[job.eligibility]} según las reglas){job.eligibility_override_note ? `: ${job.eligibility_override_note}` : ''}.
        </p>}
      {job.eligibility === 'compatible' && job.eligibility_basis === 'no_requirements_found' && !job.eligibility_override && <p className="empty">No se detectaron requisitos en el texto de la oferta: no es una elegibilidad confirmada. Léela antes de solicitar.</p>}
      {main.length ? <ul className="requirements">{main.map(item)}</ul> : <p className="empty">No se han identificado requisitos obligatorios en el texto.</p>}
      {extra.length > 0 && <>
          <h4>Preferidos y avisos (no descartan)</h4>
          <ul className="requirements">{extra.map(item)}</ul>
        </>}
      <div className="toolbar">
        <select value={override} onChange={e => setOverride(e.target.value)} aria-label="Corregir elegibilidad">
          <option value="">Usar la clasificación automática</option>
          {Object.entries(ELIGIBILITY_LABELS).map(([k, l]) => <option key={k} value={k}>Corregir a: {l}</option>)}
        </select>
        <input type="text" placeholder="Motivo (opcional)" value={note} onChange={e => setNote(e.target.value)} maxLength={1000} />
        <button type="button" onClick={() => onSave({
        eligibility_override: override || null,
        eligibility_note: override ? note || null : null
      })}>Guardar corrección</button>
      </div>
    </div>;
}
function DuplicatesPanel({
  job,
  onChanged,
  onError
}) {
  const pairs = job.duplicates ?? [];
  if (!pairs.length) return null;
  const decide = async (pair, body) => {
    try {
      onChanged(await api.patch(`/api/discovery/duplicates/${pair.id}`, body));
    } catch (err) {
      onError(err);
    }
  };
  return <div className="eligibility">
      <h3>Posible duplicado</h3>
      <ul className="requirements">
        {pairs.map(p => <li key={p.id}>
            {p.decision === 'confirmed' ? p.role === 'primary' ? 'Principal frente a ' : 'Copia de ' : 'Parece la misma oferta que '}
            «{p.other_title}» ({STATUS_LABELS[p.other_status]}) · {Math.round(p.similarity * 100)} % de texto igual
            <small className="sub">{p.reasons.join(' · ')}</small>
            <div className="toolbar">
              {p.decision === 'suggested' ? <>
                  <button type="button" onClick={() => decide(p, {
              decision: 'confirmed',
              primary_id: job.id
            })}>Conservar esta como principal</button>
                  <button type="button" onClick={() => decide(p, {
              decision: 'confirmed',
              primary_id: p.other_id
            })}>Conservar la otra como principal</button>
                  <button type="button" onClick={() => decide(p, {
              decision: 'dismissed'
            })}>No es duplicado</button>
                </> : <button type="button" onClick={() => decide(p, {
            decision: 'suggested'
          })}>Deshacer decisión</button>}
            </div>
          </li>)}
      </ul>
      <p className="empty">Ninguna oferta se fusiona ni se borra: la copia solo se oculta de la bandeja y conserva su estado, notas y fuentes.</p>
    </div>;
}
function scoreClass(score) {
  if (score >= 70) return 'score high';
  if (score >= 45) return 'score mid';
  return 'score low';
}
function RunSummary({
  result,
  onClose
}) {
  return <div className="card">
      <header className="page-header">
        <h2>Resultado de la búsqueda</h2>
        <button type="button" onClick={onClose}>Cerrar</button>
      </header>
      <p>
        {result.totals.new_count} ofertas nuevas, {result.totals.updated_count} actualizadas
        {result.totals.closed_count ? `, ${result.totals.closed_count} posiblemente cerradas` : ''}.
      </p>
      <table>
        <thead><tr><th>Fuente</th><th>Resultado</th><th>Leídas</th><th>Relevantes</th><th>Nuevas</th><th>Detalle</th></tr></thead>
        <tbody>
          {result.sources.map(s => <tr key={s.source_id}>
              <td>{s.source_name}</td>
              <td><span className={`badge run-${s.status}`}>{{
                ok: 'Correcto',
                error: 'Error',
                skipped: 'Omitida'
              }[s.status] ?? s.status}</span></td>
              <td>{s.fetched}</td>
              <td>{s.relevant}</td>
              <td>{s.new_count}</td>
              <td>
                {s.status === 'skipped' ? `Aún no toca: próxima consulta permitida ${dateTime(s.next_run_at)}` : s.message ?? ''}
                {s.status === 'error' && s.next_run_at ? ` · reintento a partir de ${dateTime(s.next_run_at)}` : ''}
              </td>
            </tr>)}
        </tbody>
      </table>
    </div>;
}
function ManualForm({
  onSaved,
  onCancel
}) {
  const [v, setV] = useState({
    url: '',
    title: '',
    company: '',
    location: '',
    remote: 'unknown',
    employment_type: '',
    salary_min: '',
    salary_max: '',
    salary_currency: 'EUR',
    salary_period: 'hour',
    published_at: '',
    description: '',
    notes: ''
  });
  const [error, setError] = useState(null);
  const set = k => e => setV(p => ({
    ...p,
    [k]: e.target.value
  }));
  const save = async e => {
    e.preventDefault();
    const body = {
      url: v.url,
      title: v.title
    };
    for (const k of ['company', 'location', 'description', 'notes', 'published_at', 'employment_type']) if (v[k]) body[k] = v[k];
    body.remote = v.remote;
    if (v.salary_min || v.salary_max) Object.assign(body, {
      salary_min: v.salary_min || null,
      salary_max: v.salary_max || null,
      salary_currency: v.salary_currency,
      salary_period: v.salary_period
    });
    try {
      onSaved(await api.post('/api/discovery/jobs/manual', body));
    } catch (err) {
      setError(errorText(err));
    }
  };
  return <form className="card form" onSubmit={save}>
      <h2>Añadir una oferta a mano</h2>
      <p className="empty">Para fuentes sin API (freelancermap, LinkedIn, Malt, portales de empresas…). Copia aquí lo que lees: AchoHub no descarga la página.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-grid">
        <label className="wide"><span>Enlace original *</span><input type="text" required placeholder="https://…" value={v.url} onChange={set('url')} /></label>
        <label className="wide"><span>Título *</span><input type="text" required value={v.title} onChange={set('title')} /></label>
        <label><span>Empresa</span><input type="text" value={v.company} onChange={set('company')} /></label>
        <label><span>Ubicación / países admitidos</span><input type="text" placeholder="Deutschland, EU, Worldwide…" value={v.location} onChange={set('location')} /></label>
        <label><span>Modalidad</span>
          <select value={v.remote} onChange={set('remote')}>{Object.entries(REMOTE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label><span>Contrato</span>
          <select value={v.employment_type} onChange={set('employment_type')}>
            <option value="">Detectar del texto</option>
            {Object.entries(EMPLOYMENT_LABELS).filter(([k]) => k !== 'unknown').map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select></label>
        <label><span>Remuneración mínima</span><input type="text" inputMode="decimal" value={v.salary_min} onChange={set('salary_min')} /></label>
        <label><span>Remuneración máxima</span><input type="text" inputMode="decimal" value={v.salary_max} onChange={set('salary_max')} /></label>
        <label><span>Moneda</span><input type="text" maxLength={3} value={v.salary_currency} onChange={set('salary_currency')} /></label>
        <label><span>Por</span>
          <select value={v.salary_period} onChange={set('salary_period')}>
            {Object.entries({
            hour: 'Hora',
            day: 'Día',
            month: 'Mes',
            year: 'Año'
          }).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select></label>
        <label><span>Publicada</span><input type="date" value={v.published_at} onChange={set('published_at')} /></label>
        <label className="wide"><span>Descripción (pega el texto de la oferta)</span><textarea rows={6} value={v.description} onChange={set('description')} /></label>
        <label className="wide"><span>Notas</span><input type="text" value={v.notes} onChange={set('notes')} /></label>
      </div>
      <div className="actions">
        <button type="submit" className="primary">Añadir a la bandeja</button>
        <button type="button" onClick={onCancel}>Cancelar</button>
      </div>
    </form>;
}
function JobDetail({
  job,
  onChanged,
  onClose,
  onReload
}) {
  const [notes, setNotes] = useState(job.notes ?? '');
  const [error, setError] = useState(null);
  const [promoted, setPromoted] = useState(null);
  useEffect(() => {
    setNotes(job.notes ?? '');
    setPromoted(null);
    setError(null);
  }, [job.id, job.notes]);
  const act = async fn => {
    try {
      const result = await fn();
      onChanged(result?.job ?? result);
      return result;
    } catch (err) {
      setError(errorText(err));
      return null;
    }
  };
  const setStatus = status => act(() => api.patch(`/api/discovery/jobs/${job.id}`, {
    status
  }));
  const promote = async () => {
    const r = await act(() => api.post(`/api/discovery/jobs/${job.id}/promote`, {}));
    if (r) setPromoted(r.opportunity);
  };
  const saveNotes = () => act(() => api.patch(`/api/discovery/jobs/${job.id}`, {
    notes: notes || null
  }));
  const saveEligibility = body => act(() => api.patch(`/api/discovery/jobs/${job.id}`, body));
  return <div className="card job-detail">
      <header className="page-header">
        <div>
          <h2>{job.title}</h2>
          <small className="sub">{job.company ?? 'Empresa no indicada'} · {job.location_text ?? 'sin ubicación'}</small>
        </div>
        <div className="row-actions"><button type="button" onClick={onClose}>Cerrar</button></div>
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      {job.availability === 'possibly_closed' && <p className="error">La oferta ya no aparece en su fuente: posiblemente está cerrada.</p>}

      <div className="actions top">
        <ExternalLink href={job.url}><span className="button-link primary">Abrir oferta original</span></ExternalLink>
        {job.apply_url && <ExternalLink href={job.apply_url}><span className="button-link">Página de solicitud</span></ExternalLink>}
        {job.status === 'promoted' ? <a className="button-link" href="#/opportunities">Ver en Oportunidades</a> : <>
            <button type="button" className="primary" onClick={promote}>Pasar a oportunidad</button>
            {job.status !== 'saved' && <button type="button" onClick={() => setStatus('saved')}>Guardar</button>}
            {job.status !== 'discarded' && <button type="button" className="danger" onClick={() => setStatus('discarded')}>Descartar</button>}
            {job.status === 'discarded' && <button type="button" onClick={() => setStatus('seen')}>Recuperar</button>}
          </>}
      </div>
      {promoted && <p>Creada la oportunidad «{promoted.title}». La encontrarás en <a href="#/opportunities">Oportunidades</a> con la próxima acción para hoy.</p>}

      <EligibilityPanel job={job} onSave={saveEligibility} />
      <DuplicatesPanel job={job} onChanged={async r => {
      await act(async () => r.jobs.find(x => x.id === job.id));
      onReload();
    }} onError={err => setError(errorText(err))} />

      <div className="detail-grid">
        <div>
          <h3>Compatibilidad con tu perfil: {job.score}/100</h3>
          <ul className="breakdown">
            {job.score_breakdown.map(b => <li key={b.key}><span className={b.points > 0 ? 'plus' : b.points < 0 ? 'minus' : 'zero'}>{b.points > 0 ? `+${b.points}` : b.points}</span> {b.label}</li>)}
          </ul>
          {job.unknowns.length > 0 && <p className="empty">Sin información (no penaliza, compruébalo): {job.unknowns.join(', ')}.</p>}
        </div>
        <dl className="facts">
          <div><dt>Estado</dt><dd>{STATUS_LABELS[job.status]}</dd></div>
          <div><dt>Desde Alemania</dt><dd>{SCOPE_LABELS[job.location_scope]}</dd></div>
          <div><dt>Modalidad</dt><dd>{REMOTE_LABELS[job.remote_type]}</dd></div>
          <div><dt>Contrato</dt><dd>{EMPLOYMENT_LABELS[effectiveEmployment(job)]}
            {job.employment_effective && job.employment_effective !== job.employment_type && <small className="sub">La fuente indica «{EMPLOYMENT_LABELS[job.employment_type]}»; la descripción lo corrige</small>}
            {job.employment_evidence && <small className="sub">«{job.employment_evidence}»</small>}</dd></div>
          <div><dt>Nivel</dt><dd>{job.seniority ? SENIORITY_LABELS[job.seniority] : 'No indicado en el título'}</dd></div>
          <div><dt>Publicación</dt><dd>{job.posting_kind === 'talent_pool' ? 'Comunidad de talento: no es una vacante inmediata' : 'Vacante'}
            {job.posting_evidence && <small className="sub">«{job.posting_evidence}»</small>}</dd></div>
          <div><dt>Remuneración</dt><dd>{salaryText(job)}
            {job.pay_kind && job.pay_kind !== 'unknown' && <small className="sub">{PAY_KIND_LABELS[job.pay_kind]}</small>}
            {(job.pay_conditional === 1 || job.pay_kind === 'hourly_advertised') && <small className="sub warning-text">Importe anunciado o condicionado: no es un ingreso garantizado</small>}
            {salaryOrigin(job) && <small className="sub">{salaryOrigin(job)}</small>}
            {job.salary_text && <small className="sub">«{job.salary_text}»</small>}
            {job.pay_evidence && job.pay_evidence !== job.salary_text && <small className="sub">«{job.pay_evidence}»</small>}</dd></div>
          <div><dt>Idiomas exigidos</dt><dd>{job.required_languages.length ? job.required_languages.join(', ') : '—'}</dd></div>
          <div><dt>Publicada</dt><dd>{job.published_at ? formatDate(job.published_at.slice(0, 10)) : '—'}</dd></div>
          <div><dt>Primera vez vista</dt><dd>{dateTime(job.first_seen_at)}</dd></div>
          <div><dt>Última comprobación</dt><dd>{dateTime(job.last_checked_at)}</dd></div>
        </dl>
      </div>

      <h3>Fuentes</h3>
      <ul className="plain">
        {job.sources.map(s => <li key={`${s.label}-${s.url}`}>
            <ExternalLink href={s.url}>{s.label}</ExternalLink> · vista {dateTime(s.first_seen_at)} · comprobada {dateTime(s.last_checked_at)}
          </li>)}
      </ul>

      <label className="field wide-field"><span>Notas</span>
        <textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} onBlur={() => notes !== (job.notes ?? '') && saveNotes()} /></label>

      {job.description && <details className="description" open>
          <summary>Descripción (texto de la fuente)</summary>
          <p className="notes">{job.description}</p>
        </details>}
      {job.tags.length > 0 && <p className="empty">Etiquetas: {job.tags.join(', ')}</p>}
    </div>;
}
function ExportPanel({
  filters,
  selectedIds,
  onClose
}) {
  const [mode, setMode] = useState(selectedIds.length ? 'selected' : 'filtered');
  const [includeProfile, setIncludeProfile] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    const body = {
      mode,
      include_profile: includeProfile
    };
    if (mode === 'filtered') body.filters = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== ''));
    if (mode === 'selected') body.ids = selectedIds;
    try {
      setDone(await api.exportJson('/api/exports/discovery', body));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return <div className="card">
      <h3>Exportar ofertas en JSON</h3>
      <p className="toolbar-note">Para analizarlas con ChatGPT, Claude u otras herramientas. AchoHub no envía nada: solo se descarga un archivo.</p>
      <div className="toolbar">
        <label><input type="radio" name="export-mode" checked={mode === 'filtered'} onChange={() => setMode('filtered')} /> Las que cumplen los filtros actuales (todas, no solo las visibles)</label>
        <label><input type="radio" name="export-mode" checked={mode === 'selected'} disabled={!selectedIds.length} onChange={() => setMode('selected')} /> Las seleccionadas ({selectedIds.length})</label>
        <label><input type="radio" name="export-mode" checked={mode === 'all'} onChange={() => setMode('all')} /> Todas las ofertas guardadas</label>
      </div>
      <div className="toolbar">
        <label><input type="checkbox" checked={includeProfile} onChange={e => setIncludeProfile(e.target.checked)} /> Incluir mi perfil profesional (idiomas, país de residencia y permisos, experiencia, competencias)</label>
      </div>
      {error && <p className="error" role="alert">No se pudo exportar: {error}</p>}
      {done && (done.completeness.complete ? <p>Exportación completa: {done.completeness.exported} ofertas guardadas en el archivo.</p> : <p className="error" role="alert">Exportación INCOMPLETA: el archivo contiene {done.completeness.exported} de {done.completeness.total_matching} ofertas (límite {done.completeness.limit}). El archivo lo indica en «completeness». Afina los filtros para exportar el resto.</p>)}
      {done?.warnings?.some(w => w.code === 'stale_analysis') && <p className="warning-text">{done.warnings.find(w => w.code === 'stale_analysis').count} ofertas se exportaron con un análisis antiguo (sin recalcular). Abre la Bandeja para actualizarlas y vuelve a exportar.</p>}
      {done?.selection?.missing_ids?.length > 0 && <p className="warning-text">{done.selection.missing_ids.length} ofertas seleccionadas ya no existen y no se han incluido.</p>}
      <div className="toolbar">
        <button type="button" className="primary" onClick={run} disabled={busy || mode === 'selected' && !selectedIds.length}>{busy ? 'Exportando…' : 'Descargar JSON'}</button>
        <button type="button" onClick={onClose}>Cerrar</button>
      </div>
    </div>;
}
const INBOX_VIEWS = [['board', 'Tablón'], ['table', 'Tabla']];
function Inbox({
  profile,
  sources
}) {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [jobs, setJobs] = useState(null);
  const [stats, setStats] = useState(null);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState(null);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState(null);
  const [manual, setManual] = useState(false);
  const [searches, setSearches] = useState([]);
  const [message, setMessage] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [checked, setChecked] = useState(() => new Set());
  const isGremio = useIsGremio();
  const [storedView, chooseView] = useStoredView(VIEW_KEYS.discovery);
  const view = isGremio ? storedView : 'table';
  const toggle = id => setChecked(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);else next.add(id);
    return next;
  });
  const query = useMemo(() => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v !== '') p.set(k, v);
    p.set('limit', '300');
    return p.toString();
  }, [filters]);
  const load = useCallback(() => {
    api.get(`/api/discovery/jobs?${query}`).then(rows => {
      setJobs(rows);
      setError(null);
    }).catch(err => setError(errorText(err)));
    api.get('/api/discovery/jobs/stats').then(setStats).catch(() => {});
  }, [query]);
  useEffect(() => {
    load();
  }, [load]);
  const loadSearches = useCallback(() => api.get('/api/discovery/searches').then(setSearches).catch(() => {}), []);
  useEffect(() => {
    loadSearches();
  }, [loadSearches]);
  const set = k => e => setFilters(f => ({
    ...f,
    [k]: e.target.value
  }));
  const runNow = async () => {
    setRunning(true);
    setError(null);
    try {
      setRunResult(await api.post('/api/discovery/run', {}));
      load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setRunning(false);
    }
  };
  const open = async job => {
    setManual(false);
    if (job.status === 'new') {
      try {
        job = await api.patch(`/api/discovery/jobs/${job.id}`, {
          status: 'seen'
        });
        setJobs(rows => rows.map(r => r.id === job.id ? job : r));
      } catch {}
    }
    setSelected(job);
  };
  const changed = job => {
    if (job?.id) {
      setSelected(job);
      setJobs(rows => rows.map(r => r.id === job.id ? job : r));
    }
    api.get('/api/discovery/jobs/stats').then(setStats).catch(() => {});
  };
  const setStatus = async (job, status) => {
    try {
      const updated = await api.patch(`/api/discovery/jobs/${job.id}`, {
        status
      });
      if (selected?.id === updated.id) setSelected(updated);
      setJobs(rows => rows.map(r => r.id === updated.id ? updated : r));
      api.get('/api/discovery/jobs/stats').then(setStats).catch(() => {});
    } catch (err) {
      setError(errorText(err));
    }
  };
  useEffect(() => {
    if (selected?.id && view === 'board') document.querySelector('.job-detail')?.scrollIntoView({
      block: 'start'
    });
  }, [selected?.id, view]);
  const saveSearch = async () => {
    const name = window.prompt('Nombre de la búsqueda (por ejemplo «QA en alemán» o «QA freelance»):', '');
    if (!name) return;
    const {
      status,
      sort,
      ...params
    } = filters;
    try {
      await api.post('/api/discovery/searches', {
        name,
        params: {
          ...params,
          status,
          sort
        }
      });
      setMessage(`Búsqueda «${name}» guardada.`);
      loadSearches();
    } catch (err) {
      setError(errorText(err));
    }
  };
  const applySearch = e => {
    const s = searches.find(x => String(x.id) === e.target.value);
    if (s) setFilters({
      ...DEFAULT_FILTERS,
      status: '',
      scope: '',
      ...s.params
    });
  };
  const deleteSearch = async () => {
    const id = window.prompt(`Escribe el nombre exacto de la búsqueda a borrar:\n${searches.map(s => s.name).join('\n')}`);
    const s = searches.find(x => x.name === id);
    if (!s) return;
    await api.del(`/api/discovery/searches/${s.id}`).catch(err => setError(errorText(err)));
    loadSearches();
  };
  const markAllSeen = async () => {
    await api.post('/api/discovery/jobs/mark-all-seen', {}).catch(err => setError(errorText(err)));
    load();
  };
  return <>
      <div className="toolbar">
        <button type="button" className="primary" onClick={runNow} disabled={running}>{running ? 'Buscando… (puede tardar un minuto)' : 'Buscar ahora'}</button>
        <button type="button" onClick={() => {
        setManual(true);
        setSelected(null);
      }}>+ Añadir oferta a mano</button>
        <button type="button" onClick={markAllSeen}>Marcar todas como vistas</button>
        <button type="button" onClick={() => setExporting(v => !v)}>Exportar JSON</button>
        {checked.size > 0 && <button type="button" onClick={() => setChecked(new Set())}>Quitar selección ({checked.size})</button>}
        {stats && <span className="toolbar-note">
            {stats.byStatus.new} nuevas · {stats.byStatus.saved} guardadas
            {stats.byEligibility ? ` · activas: ${stats.byEligibility.compatible} compatibles, ${stats.byEligibility.to_verify} por verificar, ${stats.byEligibility.incompatible} incompatibles` : ''}
            {stats.duplicates?.possible ? ` · ${stats.duplicates.possible} posibles duplicados por revisar` : ''}
            {' '}· última búsqueda correcta {dateTime(stats.lastSuccessfulRunAt)}
          </span>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p>{message}</p>}
      {exporting && <ExportPanel filters={filters} selectedIds={[...checked].sort((a, b) => a - b)} onClose={() => setExporting(false)} />}
      {runResult && <RunSummary result={runResult} onClose={() => setRunResult(null)} />}
      {manual && <ManualForm onCancel={() => setManual(false)} onSaved={r => {
      setManual(false);
      setMessage(r.duplicate ? 'Esa oferta ya estaba en la bandeja.' : 'Oferta añadida.');
      setSelected(r.job);
      load();
    }} />}
      {selected && <JobDetail job={selected} onChanged={changed} onReload={load} onClose={() => {
      setSelected(null);
      load();
    }} />}

      <div className="toolbar">
        <input type="search" placeholder="Buscar en título, empresa, texto…" value={filters.q} onChange={set('q')} />
        <select value={filters.status} onChange={set('status')} aria-label="Estado">
          {STATUS_FILTERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <select value={filters.scope} onChange={set('scope')} aria-label="Disponibilidad">
          {SCOPE_FILTERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <select value={String(ELIGIBILITY_VIEWS.findIndex(([, e, h]) => e === filters.eligibility && h === filters.hide_incompatible))} onChange={e => {
        const [, eligibility, hide] = ELIGIBILITY_VIEWS[Number(e.target.value)] ?? ELIGIBILITY_VIEWS[0];
        setFilters(f => ({
          ...f,
          eligibility,
          hide_incompatible: hide
        }));
      }} aria-label="Elegibilidad">
          {ELIGIBILITY_VIEWS.map(([l], i) => <option key={l} value={String(i)}>{l}</option>)}
        </select>
        <select value={filters.specialty} onChange={set('specialty')} aria-label="Especialidad">
          <option value="">Todas las especialidades</option>
          {(profile?.specialties ?? []).map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <select value={filters.employment} onChange={set('employment')} aria-label="Contrato">
          <option value="">Cualquier contrato</option>
          {Object.entries(EMPLOYMENT_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <select value={filters.remote} onChange={set('remote')} aria-label="Modalidad">
          <option value="">Cualquier modalidad</option>
          {Object.entries(REMOTE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <select value={filters.seniority} onChange={set('seniority')} aria-label="Nivel">
          <option value="">Cualquier nivel</option>
          {Object.entries(SENIORITY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <select value={filters.posting_kind} onChange={set('posting_kind')} aria-label="Tipo de publicación">
          <option value="">Vacantes y comunidades</option>
          <option value="vacancy">Solo vacantes activas</option>
          <option value="talent_pool">Solo comunidades de talento</option>
        </select>
        <select value={filters.duplicates} onChange={set('duplicates')} aria-label="Duplicados">
          {DUPLICATE_VIEWS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <input type="text" className="narrow-input" placeholder="Empresa" value={filters.company} onChange={set('company')} />
        <select value={filters.source_id} onChange={set('source_id')} aria-label="Fuente">
          <option value="">Todas las fuentes</option>
          {sources.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <input type="number" className="narrow-input" min="0" max="100" placeholder="Puntos mín." value={filters.min_score} onChange={set('min_score')} />
        <select value={filters.sort} onChange={set('sort')} aria-label="Orden">
          <option value="score">Elegibles primero, luego compatibilidad</option>
          <option value="recent">Más recientes</option>
        </select>
        {isGremio && <div className="view-switch" role="group" aria-label="Vista de la bandeja">
            {INBOX_VIEWS.map(([id, label]) => <button key={id} type="button" aria-pressed={view === id} className={view === id ? 'active' : ''} onClick={() => chooseView(id)}>{label}</button>)}
          </div>}
      </div>
      <div className="toolbar">
        <select value="" onChange={applySearch} aria-label="Búsquedas guardadas">
          <option value="">Búsquedas guardadas…</option>
          {searches.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button type="button" onClick={saveSearch}>Guardar esta búsqueda</button>
        {searches.length > 0 && <button type="button" onClick={deleteSearch}>Borrar una búsqueda</button>}
        <button type="button" onClick={() => setFilters(DEFAULT_FILTERS)}>Restablecer filtros</button>
      </div>

      {view === 'board' && jobs && jobs.length > 0 ? <MissionBoard jobs={jobs} resetKey={query} selectedId={selected?.id} onOpen={open} onStatus={setStatus} /> : <div className="card table-wrap">
        {!jobs ? <p>Cargando…</p> : jobs.length === 0 ? <p className="empty">No hay ofertas con estos filtros. Pulsa «Buscar ahora» para consultar las fuentes.</p> : <table>
            <thead><tr>
              <th>
                <input type="checkbox" aria-label="Seleccionar todas las visibles" checked={jobs.every(j => checked.has(j.id))} onChange={e => setChecked(prev => {
                const next = new Set(prev);
                for (const j of jobs) if (e.target.checked) next.add(j.id);else next.delete(j.id);
                return next;
              })} />
              </th>
              <th>Elegibilidad</th><th>Compatibilidad</th><th>Oferta</th><th>Desde Alemania</th><th>Contrato</th><th>Remuneración</th><th>Fuente</th><th>Publicada</th>
            </tr></thead>
            <tbody>
              {jobs.map(j => <tr key={j.id} className={`clickable${selected?.id === j.id ? ' selected' : ''}`} onClick={() => open(j)}>
                  <td onClick={e => e.stopPropagation()}>
                    <input type="checkbox" aria-label={`Seleccionar ${j.title}`} checked={checked.has(j.id)} onChange={() => toggle(j.id)} />
                  </td>
                  <td><EligibilityBadge job={j} /></td>
                  <td><span className={scoreClass(j.score)}>{j.score}</span></td>
                  <td>
                    {j.title}
                    {j.status === 'new' && <span className="badge pending"> Nueva</span>}
                    {j.status === 'saved' && <span className="badge paid"> Guardada</span>}
                    {j.status === 'promoted' && <span className="badge"> En Oportunidades</span>}
                    {j.availability === 'possibly_closed' && <span className="badge cancelled"> ¿cerrada?</span>}
                    {j.duplicates?.some(d => d.decision === 'suggested') && <span className="badge duplicate"> Posible duplicado</span>}
                    {j.duplicates?.some(d => d.role === 'secondary') && <span className="badge duplicate"> Copia</span>}
                    {j.seniority && <span className="badge"> {SENIORITY_LABELS[j.seniority]}</span>}
                    {j.posting_kind === 'talent_pool' && <span className="badge talent-pool" title={j.posting_evidence ?? ''}> Comunidad de talento</span>}
                    <small className="sub">{j.company ?? '—'}</small>
                  </td>
                  <td>{SCOPE_LABELS[j.location_scope]}<small className="sub">{REMOTE_LABELS[j.remote_type]}</small></td>
                  <td>{EMPLOYMENT_LABELS[effectiveEmployment(j)]}{j.employment_effective && j.employment_effective !== j.employment_type && <small className="sub">según la descripción</small>}</td>
                  <td>{salaryText(j)}{j.salary_source === 'description' && <small className="sub">de la descripción</small>}
                    {payNotGuaranteed(j) && <small className="sub warning-text">{PAY_KIND_LABELS[j.pay_kind]}, no garantizada</small>}</td>
                  <td>{j.sources.map(s => s.label).join(', ')}</td>
                  <td>{j.published_at ? formatDate(j.published_at.slice(0, 10)) : '—'}</td>
                </tr>)}
            </tbody>
          </table>}
      </div>}
      {jobs && jobs.length === 300 && <p className="empty">Se muestran las 300 primeras; afina los filtros para ver otras.</p>}
    </>;
}
function Companies() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(null);
  const load = useCallback(() => api.get('/api/discovery/companies').then(setRows).catch(err => setError(errorText(err))), []);
  useEffect(() => {
    load();
  }, [load]);
  const reviewed = async c => {
    await api.post(`/api/discovery/companies/${c.id}/reviewed`, {}).catch(err => setError(errorText(err)));
    load();
  };
  const save = async e => {
    e.preventDefault();
    try {
      await api.post('/api/discovery/companies', {
        name: form.name,
        website: form.website || null,
        review_every_days: Number(form.days) || 7,
        notes: form.notes || null
      });
      setForm(null);
      load();
    } catch (err) {
      setError(errorText(err));
    }
  };
  const remove = async c => {
    if (!window.confirm(`¿Dejar de seguir a ${c.name}?`)) return;
    await api.del(`/api/discovery/companies/${c.id}`).catch(err => setError(errorText(err)));
    load();
  };
  return <>
      <p className="empty">
        Empresas que quieres seguir. Las de tipo API se consultan con «Buscar ahora»; las manuales no tienen API pública:
        AchoHub te recuerda revisarlas y guarda cuándo lo hiciste.
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="toolbar"><button type="button" onClick={() => setForm({
        name: '',
        website: '',
        days: '7',
        notes: ''
      })}>+ Seguir otra empresa</button></div>
      {form && <form className="card form" onSubmit={save}>
          <div className="form-grid">
            <label><span>Nombre *</span><input type="text" required value={form.name} onChange={e => setForm({
            ...form,
            name: e.target.value
          })} /></label>
            <label><span>Página de empleo</span><input type="text" placeholder="https://…" value={form.website} onChange={e => setForm({
            ...form,
            website: e.target.value
          })} /></label>
            <label><span>Revisar cada (días)</span><input type="number" min="1" max="365" value={form.days} onChange={e => setForm({
            ...form,
            days: e.target.value
          })} /></label>
            <label className="wide"><span>Notas</span><input type="text" value={form.notes} onChange={e => setForm({
            ...form,
            notes: e.target.value
          })} /></label>
          </div>
          <div className="actions"><button type="submit" className="primary">Guardar</button><button type="button" onClick={() => setForm(null)}>Cancelar</button></div>
        </form>}
      <div className="card table-wrap">
        {!rows ? <p>Cargando…</p> : <table>
            <thead><tr><th>Empresa</th><th>Acceso</th><th>Ofertas nuevas</th><th>Última revisión</th><th>Notas</th><th /></tr></thead>
            <tbody>
              {rows.map(c => <tr key={c.id}>
                  <td>
                    <ExternalLink href={c.website}>{c.name}</ExternalLink>
                    {c.review_due && <span className="badge pending"> Revisar</span>}
                  </td>
                  <td>{c.access === 'api' ? `API (${c.source_name ?? 'fuente borrada'})` : 'Manual'}</td>
                  <td>{c.access === 'api' ? c.new_jobs : '—'}</td>
                  <td>{c.last_reviewed_at ? formatDate(c.last_reviewed_at) : 'Nunca'}{c.next_review_date && <small className="sub">próxima: {formatDate(c.next_review_date)}</small>}</td>
                  <td className="notes">{c.notes ?? ''}</td>
                  <td className="row-actions">
                    <button type="button" onClick={() => reviewed(c)}>Revisada hoy</button>
                    <button type="button" className="danger" onClick={() => remove(c)}>Quitar</button>
                  </td>
                </tr>)}
            </tbody>
          </table>}
      </div>
    </>;
}
function Sources({
  sources,
  reload
}) {
  const [runs, setRuns] = useState([]);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(null);
  useEffect(() => {
    api.get('/api/discovery/runs?limit=30').then(setRuns).catch(() => {});
  }, [sources]);
  const toggle = async s => {
    await api.patch(`/api/discovery/sources/${s.id}`, {
      enabled: !s.enabled
    }).catch(err => setError(errorText(err)));
    reload();
  };
  const remove = async s => {
    if (!window.confirm(`¿Borrar la fuente ${s.name}? Las ofertas ya recogidas se conservan.`)) return;
    await api.del(`/api/discovery/sources/${s.id}`).catch(err => setError(errorText(err)));
    reload();
  };
  const save = async e => {
    e.preventDefault();
    try {
      await api.post('/api/discovery/sources', {
        connector: form.connector,
        name: form.name,
        config: {
          board: form.board,
          company: form.company || form.name
        }
      });
      setForm(null);
      reload();
    } catch (err) {
      setError(errorText(err));
    }
  };
  return <>
      <p className="empty">
        Solo fuentes con API o bolsa pública cuyas condiciones permiten este uso. Cada una tiene un intervalo mínimo entre consultas
        que AchoHub respeta aunque pulses «Buscar ahora» varias veces. Cita siempre la fuente y usa el enlace original.
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="toolbar"><button type="button" onClick={() => setForm({
        connector: 'lever',
        name: '',
        board: '',
        company: ''
      })}>+ Bolsa de una empresa (Lever / Greenhouse)</button></div>
      {form && <form className="card form" onSubmit={save}>
          <div className="form-grid">
            <label><span>Plataforma</span>
              <select value={form.connector} onChange={e => setForm({
            ...form,
            connector: e.target.value
          })}>
                <option value="lever">Lever (jobs.lever.co/…)</option>
                <option value="greenhouse">Greenhouse (job-boards.greenhouse.io/…)</option>
              </select></label>
            <label><span>Nombre *</span><input type="text" required value={form.name} onChange={e => setForm({
            ...form,
            name: e.target.value
          })} /></label>
            <label><span>Identificador de la bolsa *</span><input type="text" required placeholder="p. ej. northwind" value={form.board} onChange={e => setForm({
            ...form,
            board: e.target.value
          })} /></label>
            <label><span>Empresa</span><input type="text" value={form.company} onChange={e => setForm({
            ...form,
            company: e.target.value
          })} /></label>
          </div>
          <div className="actions"><button type="submit" className="primary">Añadir</button><button type="button" onClick={() => setForm(null)}>Cancelar</button></div>
        </form>}
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Fuente</th><th>Activa</th><th>Ofertas</th><th>Última consulta correcta</th><th>Próxima permitida</th><th>Condiciones</th><th /></tr></thead>
          <tbody>
            {sources.map(s => <tr key={s.id}>
                <td>{s.name}<small className="sub">{s.connector_label}{s.config?.board ? ` · ${s.config.board}` : ''}</small>
                  {s.access_mode === 'missing_key' && <small className="sub warning-text">Necesita una clave API gratuita: añade {s.api_key_env} a .env y reinicia AchoHub</small>}
                  {s.access_mode === 'anonymous_test' && <small className="sub warning-text">
                      Modo de pruebas sin clave ({s.test_mode_env}=1): solo para desarrollo, máximo 5 páginas por búsqueda.
                      Para un uso continuado, {s.connector_label} exige registrar la aplicación y usar {s.api_key_env}.
                    </small>}
                  {s.last_error && <small className="sub error">Último error: {s.last_error}</small>}</td>
                <td><input type="checkbox" checked={Boolean(s.enabled)} onChange={() => toggle(s)} aria-label={`Activar ${s.name}`} /></td>
                <td>{s.jobs}{s.new_jobs ? <small className="sub">{s.new_jobs} nuevas</small> : null}</td>
                <td>{dateTime(s.last_success_at)}</td>
                <td>{s.next_run_at ? dateTime(s.next_run_at) : 'Ya'}<small className="sub">mínimo cada {Math.round(s.min_interval_minutes / 60)} h</small></td>
                <td><ExternalLink href={s.terms_url}>Ver condiciones</ExternalLink><small className="sub">{s.attribution}</small></td>
                <td className="row-actions"><button type="button" className="danger" onClick={() => remove(s)}>Borrar</button></td>
              </tr>)}
          </tbody>
        </table>
      </div>
      <h2>Últimas consultas</h2>
      <div className="card table-wrap">
        {runs.length === 0 ? <p className="empty">Todavía no se ha consultado ninguna fuente.</p> : <table>
            <thead><tr><th>Fecha</th><th>Fuente</th><th>Resultado</th><th>Leídas</th><th>Relevantes</th><th>Nuevas</th><th>Actualizadas</th><th>Detalle</th></tr></thead>
            <tbody>
              {runs.map(r => <tr key={r.id}>
                  <td>{dateTime(r.started_at)}</td><td>{r.source_name}</td>
                  <td><span className={`badge run-${r.status}`}>{{
                  ok: 'Correcto',
                  error: 'Error',
                  skipped: 'Omitida',
                  running: 'En curso'
                }[r.status]}</span></td>
                  <td>{r.fetched}</td><td>{r.relevant}</td><td>{r.new_count}</td><td>{r.updated_count}</td><td>{r.message ?? ''}</td>
                </tr>)}
            </tbody>
          </table>}
      </div>
    </>;
}
const toLines = list => (list ?? []).join(', ');
const fromLines = text => text.split(/[,\n]/).map(s => s.trim()).filter(Boolean);
const yearsOf = text => String(text).trim() === '' ? null : Number(String(text).replace(',', '.'));
const slug = text => text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
function parseCatalog(text, previous) {
  return String(text).split('\n').map(line => line.trim()).filter(Boolean).map(line => {
    const [name, terms = ''] = line.includes(':') ? [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1)] : [line, line];
    const id = slug(name);
    return {
      id,
      label: name.trim(),
      terms: fromLines(terms),
      related: previous.find(c => c.id === id)?.related ?? []
    };
  });
}
function Profile({
  profile,
  onSaved
}) {
  const isGremio = useIsGremio();
  const [v, setV] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!profile) return;
    setV({
      ...profile,
      languages: profile.languages.map(l => ({
        code: l.code,
        level: l.level ?? '',
        approximate: Boolean(l.approximate)
      })),
      residence_country: profile.residence?.country ?? '',
      work_authorization: toLines(profile.residence?.work_authorization),
      professional_years: profile.experience?.professional_years ?? '',
      personal_projects_years: profile.experience?.personal_projects_years ?? '',
      management_years: profile.experience?.management_years ?? '',
      enrolled_student: profile.experience?.enrolled_student === true ? 'yes' : profile.experience?.enrolled_student === false ? 'no' : '',
      professional_skills: toLines(profile.experience?.professional_skills),
      personal_project_skills: toLines(profile.experience?.personal_project_skills),
      community_contributions: toLines(profile.experience?.community_contributions),
      missing_skills: toLines(profile.experience?.missing_skills),
      skill_catalog_text: (profile.skill_catalog ?? []).map(c => `${c.label}: ${c.terms.join(', ')}`).join('\n'),
      skills: toLines(profile.experience?.skills),
      domains: toLines(profile.experience?.domains),
      min_hourly_rate: profile.min_hourly_rate ?? '',
      flexibility_keywords: toLines(profile.flexibility_keywords),
      dealbreakers: toLines(profile.dealbreakers),
      negative_keywords: toLines(profile.negative_keywords),
      specialties: profile.specialties.map(s => ({
        ...s,
        keywords: toLines(s.keywords)
      }))
    });
  }, [profile]);
  if (!v) return <p>Cargando…</p>;
  const set = k => e => {
    setSaved(false);
    setV(p => ({
      ...p,
      [k]: e.target.value
    }));
  };
  const setSpecialty = (i, k) => e => {
    setSaved(false);
    setV(p => ({
      ...p,
      specialties: p.specialties.map((s, j) => j === i ? {
        ...s,
        [k]: e.target.value
      } : s)
    }));
  };
  const setLanguage = (i, k) => e => {
    setSaved(false);
    const value = k === 'approximate' ? e.target.checked : e.target.value;
    setV(p => ({
      ...p,
      languages: p.languages.map((l, j) => j === i ? {
        ...l,
        [k]: value
      } : l)
    }));
  };
  const addLanguage = () => setV(p => ({
    ...p,
    languages: [...p.languages, {
      code: '',
      level: '',
      approximate: false
    }]
  }));
  const removeLanguage = i => setV(p => ({
    ...p,
    languages: p.languages.filter((_, j) => j !== i)
  }));
  const toggleEmployment = type => setV(p => ({
    ...p,
    preferred_employment: p.preferred_employment.includes(type) ? p.preferred_employment.filter(t => t !== type) : [...p.preferred_employment, type]
  }));
  const save = async e => {
    e.preventDefault();
    try {
      const body = {
        specialties: v.specialties.map(s => ({
          id: s.id,
          label: s.label,
          weight: Number(s.weight),
          keywords: fromLines(s.keywords)
        })),
        languages: v.languages.filter(l => l.code.trim()).map(l => ({
          code: l.code.trim().toLowerCase(),
          level: l.level || null,
          ...(l.approximate ? {
            approximate: true
          } : {})
        })),
        residence: {
          country: v.residence_country.trim().toUpperCase() || null,
          work_authorization: fromLines(v.work_authorization).map(c => c.toUpperCase())
        },
        experience: {
          years: profile.experience?.years ?? null,
          professional_years: yearsOf(v.professional_years),
          professional_skills: fromLines(v.professional_skills),
          personal_projects_years: yearsOf(v.personal_projects_years),
          personal_project_skills: fromLines(v.personal_project_skills),
          community_contributions: fromLines(v.community_contributions),
          management_years: yearsOf(v.management_years),
          enrolled_student: v.enrolled_student === 'yes' ? true : v.enrolled_student === 'no' ? false : null,
          missing_skills: fromLines(v.missing_skills),
          skills: fromLines(v.skills),
          domains: fromLines(v.domains)
        },
        skill_catalog: parseCatalog(v.skill_catalog_text, profile.skill_catalog ?? []),
        min_hourly_rate: v.min_hourly_rate === '' ? null : Number(String(v.min_hourly_rate).replace(',', '.')),
        currency: v.currency,
        preferred_employment: v.preferred_employment,
        work_modes: profile.work_modes ?? [],
        availability: profile.availability ?? null,
        flexibility_keywords: fromLines(v.flexibility_keywords),
        dealbreakers: fromLines(v.dealbreakers),
        negative_keywords: fromLines(v.negative_keywords)
      };
      onSaved(await api.put('/api/discovery/profile', body));
      setSaved(true);
      setError(null);
    } catch (err) {
      setError(errorText(err));
    }
  };
  const doc = (title, plainTitle, children) => isGremio ? <section className="form-doc"><h3>{title}</h3>{children}</section> : <>{plainTitle && <h3>{plainTitle}</h3>}{children}</>;
  const yearFields = <>
      <label><span>Años de experiencia profesional remunerada</span><input type="text" inputMode="decimal" placeholder="Sin indicar" value={v.professional_years} onChange={set('professional_years')} /></label>
      <label><span>Años en proyectos personales</span><input type="text" inputMode="decimal" placeholder="Sin indicar" value={v.personal_projects_years} onChange={set('personal_projects_years')} /></label>
      <label><span>Años dirigiendo equipos</span><input type="text" inputMode="decimal" placeholder="Sin indicar" value={v.management_years} onChange={set('management_years')} /></label>
      <label><span>Matriculado en una universidad (puestos Werkstudent)</span>
        <select value={v.enrolled_student} onChange={set('enrolled_student')}>
          <option value="">Sin indicar</option>
          <option value="yes">Sí</option>
          <option value="no">No</option>
        </select></label>
    </>;
  const skillFields = <>
      <label className="wide"><span>Competencias usadas en trabajos remunerados</span><textarea rows={2} value={v.professional_skills} onChange={set('professional_skills')} /></label>
      <label className="wide"><span>Competencias de proyectos personales</span><textarea rows={2} value={v.personal_project_skills} onChange={set('personal_project_skills')} /></label>
      <label className="wide"><span>Contribuciones a la comunidad (open source, GitHub, foros…)</span><textarea rows={2} value={v.community_contributions} onChange={set('community_contributions')} /></label>
      <label className="wide"><span>Competencias prácticas sin precisar dónde (qa, test automation, javascript…)</span><textarea rows={2} value={v.skills} onChange={set('skills')} /></label>
      <label className="wide"><span>Competencias que sabes que no tienes (si una oferta las exige, sale incompatible)</span><textarea rows={2} value={v.missing_skills} onChange={set('missing_skills')} /></label>
      <label className="wide"><span>Competencias propias para el catálogo, una por línea: «Nombre: término, término» (p. ej. «Appium: appium»)</span><textarea rows={3} value={v.skill_catalog_text} onChange={set('skill_catalog_text')} /></label>
      <label className="wide"><span>Campos especializados que dominas (p. ej. cfd, cad, mechanical engineering, law). Sin ellos, las ofertas que los exigen salen como incompatibles.</span><textarea rows={2} value={v.domains} onChange={set('domains')} /></label>
    </>;
  const intro = <>
      <h2>Perfil profesional</h2>
      <p className="empty">Al guardar se recalculan la elegibilidad y la puntuación de todas las ofertas (las correcciones a mano se conservan). Las listas se separan por comas.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {saved && <p>Perfil guardado y puntuaciones recalculadas.</p>}
    </>;
  return <form className={isGremio ? 'form form-documents' : 'card form'} onSubmit={save}>
      {isGremio ? <section className="form-doc form-doc--intro">{intro}</section> : intro}
      {doc('Contratos y tarifas', null, <>
          <div className="form-grid">
            <label><span>Tarifa mínima por hora</span><input type="text" inputMode="decimal" placeholder="Sin mínimo" value={v.min_hourly_rate} onChange={set('min_hourly_rate')} /></label>
            <label><span>Moneda de la tarifa</span><input type="text" maxLength={3} value={v.currency} onChange={set('currency')} /></label>
            <fieldset className="wide checks">
              <legend>Contratos preferidos (suman puntos)</legend>
              {['freelance', 'contract', 'part_time', 'temporary', 'full_time'].map(t => <label key={t} className="inline"><input type="checkbox" checked={v.preferred_employment.includes(t)} onChange={() => toggleEmployment(t)} /> {EMPLOYMENT_LABELS[t]}</label>)}
            </fieldset>
          </div>
        </>)}
      {doc('Idiomas', 'Idiomas', <>
          <p className="empty">Código de dos letras (es, en, de, fr…) y nivel. «Aproximado» convierte una diferencia de un nivel en «por verificar» en lugar de «incompatible».</p>
          {v.languages.map((l, i) => <div className="form-grid language-row" key={i}>
              <label><span>Idioma</span><input type="text" maxLength={3} value={l.code} onChange={setLanguage(i, 'code')} /></label>
              <label><span>Nivel</span>
                <select value={l.level} onChange={setLanguage(i, 'level')}>
                  <option value="">Sin indicar</option>
                  {LEVELS.map(x => <option key={x} value={x}>{x === 'native' ? 'Nativo' : x}</option>)}
                </select></label>
              <label className="inline"><input type="checkbox" checked={l.approximate} onChange={setLanguage(i, 'approximate')} /> Aproximado</label>
              <div className="row-actions"><button type="button" className="danger" onClick={() => removeLanguage(i)}>Quitar</button></div>
            </div>)}
          <div className="actions"><button type="button" onClick={addLanguage}>+ Añadir idioma</button></div>
        </>)}
      {doc('Residencia y permisos', 'Residencia', <div className="form-grid">
          <label><span>País de residencia (código: DE, ES…)</span><input type="text" maxLength={2} value={v.residence_country} onChange={set('residence_country')} /></label>
          <label><span>Permisos de trabajo (DE, EU, US…)</span><input type="text" value={v.work_authorization} onChange={set('work_authorization')} /></label>
        </div>)}
      {doc('Experiencia', 'Experiencia', <>
          <p className="empty">Cada tipo de experiencia se guarda por separado: los años en proyectos personales nunca cuentan como experiencia laboral. Deja en blanco lo que no quieras indicar (queda «sin indicar», no cuenta como cero).</p>
          {profile.experience?.years !== null && profile.experience?.years !== undefined && <p className="empty">Tu perfil anterior indicaba {profile.experience.years} años de experiencia sin precisar si fueron remunerados. Se conserva tal cual; indica abajo los años remunerados para que se comparen.</p>}
          {isGremio ? <div className="form-grid">{yearFields}</div> : <div className="form-grid">{yearFields}{skillFields}</div>}
        </>)}
      {isGremio && doc('Competencias', null, <div className="form-grid">{skillFields}</div>)}
      {doc('Especialidades y palabras clave', 'Especialidades', <>
          {v.specialties.map((s, i) => <div className="form-grid specialty" key={s.id}>
              <label><span>Nombre</span><input type="text" value={s.label} onChange={setSpecialty(i, 'label')} /></label>
              <label><span>Peso (0 = ignorar, 1 = máximo)</span><input type="number" min="0" max="1" step="0.1" value={s.weight} onChange={setSpecialty(i, 'weight')} /></label>
              <label className="wide"><span>Palabras clave</span><textarea rows={2} value={s.keywords} onChange={setSpecialty(i, 'keywords')} /></label>
            </div>)}
          <div className="form-grid">
            <label className="wide"><span>Indicadores de flexibilidad horaria (suman puntos)</span><textarea rows={2} value={v.flexibility_keywords} onChange={set('flexibility_keywords')} /></label>
            <label className="wide"><span>Requisitos que no cumples (si aparecen, la oferta queda «por verificar»; no restan puntos)</span><textarea rows={2} value={v.dealbreakers} onChange={set('dealbreakers')} /></label>
            <label className="wide"><span>Palabras que prefieres evitar (restan)</span><textarea rows={2} value={v.negative_keywords} onChange={set('negative_keywords')} /></label>
          </div>
        </>)}
      <div className={isGremio ? 'actions form-documents__actions' : 'actions'}><button type="submit" className="primary">Guardar perfil</button></div>
    </form>;
}
const TABS = [['inbox', 'Bandeja'], ['companies', 'Empresas'], ['sources', 'Fuentes'], ['profile', 'Perfil']];
export default function Discovery() {
  const [tab, setTab] = useState('inbox');
  const [profile, setProfile] = useState(null);
  const [sources, setSources] = useState([]);
  const [error, setError] = useState(null);
  const loadSources = useCallback(() => api.get('/api/discovery/sources').then(setSources).catch(err => setError(errorText(err))), []);
  useEffect(() => {
    api.get('/api/discovery/profile').then(setProfile).catch(err => setError(errorText(err)));
    loadSources();
  }, [loadSources]);
  return <section>
      <header className="page-header"><h1>Descubrir oportunidades</h1></header>
      {error && <p className="error" role="alert">{error}</p>}
      <nav className="tabs">
        {TABS.map(([id, label]) => <button key={id} type="button" className={tab === id ? 'active' : ''} onClick={() => {
        setTab(id);
        if (id === 'sources') loadSources();
      }}>{label}</button>)}
      </nav>
      {tab === 'inbox' && <Inbox profile={profile} sources={sources} />}
      {tab === 'companies' && <Companies />}
      {tab === 'sources' && <Sources sources={sources} reload={loadSources} />}
      {tab === 'profile' && <Profile profile={profile} onSaved={setProfile} />}
    </section>;
}
