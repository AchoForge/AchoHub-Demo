import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { SYNC_GROUPS, languageEntry, languageName } from './model.js';
const SECTION_NAMES = {
  experiences: 'experiencia',
  projects: 'proyecto',
  languages: 'idioma'
};
const entries = (group, list) => group.id === 'languages' ? list.map(languageEntry) : list;
function GroupCard({
  group,
  checked,
  onToggle,
  mode
}) {
  const idle = mode === 'replace' ? group.unchanged : group.nothing_to_add;
  const names = list => (group.id === 'languages' ? list.map(languageName) : list).join(', ');
  const meta = SYNC_GROUPS[group.id];
  const sourceText = value => (group.sources[value] ?? []).map(s => `${SECTION_NAMES[s.section] ?? s.section}: ${s.name}`).join('; ');
  return <div className="sync-group">
      <label className="inline">
        <input type="checkbox" checked={checked} disabled={!group.available || idle} onChange={onToggle} />
        <strong>{meta.label}</strong>
      </label>
      <small className="sub">Destino en Descubrir: {meta.target}</small>
      {!group.available && <p className="empty">El expediente aún no tiene datos para este grupo; no se propone nada y Descubrir no cambia.</p>}
      {group.available && idle && <p className="empty">{mode === 'replace' ? 'Descubrir ya coincide con el expediente.' : 'Descubrir ya tiene todo lo del expediente.'}</p>}
      {group.available && !idle && <div className="sync-diff">
          <div>
            <h4>Ahora en Descubrir</h4>
            {group.current.length ? <ul className="plain">{entries(group, group.current).map(v => <li key={v}>{v}</li>)}</ul> : <p className="empty">Vacío</p>}
          </div>
          <div>
            <h4>Propuesto desde el expediente</h4>
            <ul className="plain">
              {group.proposed.map(p => {
            const key = group.id === 'languages' ? p.code : p;
            const label = group.id === 'languages' ? languageEntry(p) : p;
            return <li key={key}>{label} <small className="sub">← {sourceText(key)}</small></li>;
          })}
            </ul>
          </div>
          {mode === 'merge' && group.added.length > 0 && <p>Se añadirán: {names(group.added)}.</p>}
          {mode === 'merge' && group.changed?.length > 0 && <p>Cambiará el nivel de: {names(group.changed)}.</p>}
          {mode === 'replace' && group.removed.length > 0 && <p className="warning-text">Se quitarán de Descubrir: {names(group.removed)}. Si siguen siendo ciertos, añádelos antes al expediente.</p>}
          {group.truncated && <p className="warning-text">Hay más entradas de las que admite Descubrir; solo se envían las primeras.</p>}
        </div>}
    </div>;
}
export default function DiscoverySync({
  onApplied
}) {
  const [preview, setPreview] = useState(null);
  const [chosen, setChosen] = useState([]);
  const [mode, setMode] = useState('merge');
  const [status, setStatus] = useState(null);
  const load = useCallback(() => api.get('/api/dossier/discovery-sync').then(p => {
    setPreview(p);
    setChosen([]);
  }).catch(err => setStatus({
    ok: false,
    text: err.message
  })), []);
  useEffect(() => {
    load();
  }, [load]);
  if (!preview) return status ? <p className="error" role="alert">{status.text}</p> : <p>Cargando…</p>;
  const toggle = id => setChosen(c => c.includes(id) ? c.filter(x => x !== id) : [...c, id]);
  const apply = async () => {
    try {
      const res = await api.post('/api/dossier/discovery-sync', {
        groups: chosen,
        mode
      });
      setPreview(res.preview);
      setChosen([]);
      setStatus({
        ok: true,
        text: 'Perfil de Descubrir actualizado y ofertas re-puntuadas. Tus correcciones manuales de elegibilidad se conservan.'
      });
      onApplied?.();
    } catch (err) {
      setStatus({
        ok: false,
        text: `No se ha aplicado: ${err.message}`
      });
    }
  };
  return <div>
      <p className="empty">Descubrir puntúa ofertas con su propio perfil. Aquí ves qué cambiaría si lo alimentas con el expediente: solo el trabajo marcado como remunerado cuenta como experiencia profesional, y los años de experiencia nunca se calculan (se mantienen los que escribiste en Descubrir).</p>
      <fieldset className="checks sync-mode">
        <legend>Cómo aplicar</legend>
        <label className="inline"><input type="radio" name="sync-mode" checked={mode === 'merge'} onChange={() => {
          setMode('merge');
          setChosen([]);
        }} /> Añadir lo que falta (Descubrir conserva lo que ya tiene)</label>
        <label className="inline"><input type="radio" name="sync-mode" checked={mode === 'replace'} onChange={() => {
          setMode('replace');
          setChosen([]);
        }} /> Sustituir (Descubrir queda igual que el expediente)</label>
      </fieldset>
      {preview.groups.map(g => <GroupCard key={g.id} group={g} mode={mode} checked={chosen.includes(g.id)} onToggle={() => toggle(g.id)} />)}
      {status && <p className={status.ok ? 'status-ok' : 'error'} role={status.ok ? 'status' : 'alert'}>{status.text}</p>}
      <div className="actions">
        <button type="button" className="primary" disabled={!chosen.length} onClick={apply}>Aplicar los grupos marcados</button>
        <button type="button" onClick={() => {
        setStatus(null);
        load();
      }}>Volver a calcular</button>
      </div>
    </div>;
}
