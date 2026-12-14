import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { EMPLOYMENT_LABELS } from '../discovery/labels.js';
import { WORK_MODES } from './model.js';
const EMPLOYMENT = ['freelance', 'contract', 'part_time', 'temporary', 'full_time'];
const lines = list => (list ?? []).join('\n');
const fromLines = text => String(text).split(/[\n,]/).map(s => s.trim()).filter(Boolean);
export default function PreferencesSection() {
  const [prefs, setPrefs] = useState(null);
  const [v, setV] = useState(null);
  const [status, setStatus] = useState(null);
  const load = () => api.get('/api/dossier/preferences').then(setPrefs).catch(err => setStatus({
    ok: false,
    text: err.message
  }));
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (!prefs) return;
    setV({
      work_modes: prefs.work_modes ?? [],
      availability: prefs.availability ?? '',
      preferred_employment: prefs.preferred_employment ?? [],
      country: prefs.residence?.country ?? '',
      permits: (prefs.residence?.work_authorization ?? []).join(', '),
      min_hourly_rate: prefs.min_hourly_rate ?? '',
      currency: prefs.currency ?? 'EUR',
      dealbreakers: lines(prefs.dealbreakers)
    });
  }, [prefs]);
  if (!v) return status ? <p className="error" role="alert">{status.text}</p> : <p>Cargando…</p>;
  const set = k => e => {
    setStatus(null);
    setV(p => ({
      ...p,
      [k]: e.target.value
    }));
  };
  const toggle = (k, value) => {
    setStatus(null);
    setV(p => ({
      ...p,
      [k]: p[k].includes(value) ? p[k].filter(x => x !== value) : [...p[k], value]
    }));
  };
  const save = async e => {
    e.preventDefault();
    try {
      const saved = await api.patch('/api/dossier/preferences', {
        work_modes: v.work_modes,
        availability: v.availability.trim() || null,
        preferred_employment: v.preferred_employment,
        residence: {
          country: v.country.trim().toUpperCase() || null,
          work_authorization: fromLines(v.permits).map(c => c.toUpperCase())
        },
        min_hourly_rate: v.min_hourly_rate === '' ? null : Number(String(v.min_hourly_rate).replace(',', '.')),
        currency: v.currency.trim().toUpperCase(),
        dealbreakers: fromLines(v.dealbreakers)
      });
      setPrefs(saved);
      setStatus({
        ok: true,
        text: 'Preferencias guardadas en el perfil de Descubrir; puntuaciones recalculadas (tus correcciones manuales se conservan).'
      });
    } catch (err) {
      const details = err.details ? Object.values(err.details).join(' · ') : '';
      setStatus({
        ok: false,
        text: `No se ha guardado: ${err.message}${details ? ` (${details})` : ''}`
      });
    }
  };
  return <form onSubmit={save} noValidate>
      <p className="empty">Estas preferencias son las mismas que usa Descubrir para puntuar ofertas: se guardan una sola vez, en su perfil.</p>
      <div className="form-grid">
        <fieldset className="wide checks">
          <legend>Modalidad</legend>
          {Object.entries(WORK_MODES).map(([id, label]) => <label key={id} className="inline"><input type="checkbox" checked={v.work_modes.includes(id)} onChange={() => toggle('work_modes', id)} /> {label}</label>)}
        </fieldset>
        <fieldset className="wide checks">
          <legend>Tipos de contrato preferidos (suman puntos en Descubrir)</legend>
          {EMPLOYMENT.map(t => <label key={t} className="inline"><input type="checkbox" checked={v.preferred_employment.includes(t)} onChange={() => toggle('preferred_employment', t)} /> {EMPLOYMENT_LABELS[t]}</label>)}
        </fieldset>
        <label className="dossier-field wide" htmlFor="pref-availability"><span>Jornada y disponibilidad</span>
          <input id="pref-availability" type="text" maxLength={300} placeholder="p. ej. 20–30 h por semana, desde noviembre" value={v.availability} onChange={set('availability')} /></label>
        <label className="dossier-field" htmlFor="pref-country"><span>País de residencia (código: DE, ES…)</span>
          <input id="pref-country" type="text" maxLength={2} value={v.country} onChange={set('country')} /></label>
        <label className="dossier-field" htmlFor="pref-permits"><span>Autorizaciones de trabajo (DE, EU, US…)</span>
          <input id="pref-permits" type="text" value={v.permits} onChange={set('permits')} /></label>
        <label className="dossier-field" htmlFor="pref-rate"><span>Remuneración mínima por hora</span>
          <input id="pref-rate" type="text" inputMode="decimal" placeholder="Sin mínimo" value={v.min_hourly_rate} onChange={set('min_hourly_rate')} /></label>
        <label className="dossier-field" htmlFor="pref-currency"><span>Moneda</span>
          <input id="pref-currency" type="text" maxLength={3} value={v.currency} onChange={set('currency')} /></label>
        <label className="dossier-field wide" htmlFor="pref-dealbreakers"><span>Condiciones excluyentes (una por línea; la oferta queda «por verificar»)</span>
          <textarea id="pref-dealbreakers" rows={4} value={v.dealbreakers} onChange={set('dealbreakers')} /></label>
        <div className="dossier-field wide">
          <span>Especialidades deseadas</span>
          <p className="empty">{prefs.specialties.map(s => s.label).join(' · ')}. Sus palabras clave y pesos se editan en <a href="#/discovery">Descubrir → Perfil</a>.</p>
        </div>
      </div>
      {status && <p className={status.ok ? 'status-ok' : 'error'} role={status.ok ? 'status' : 'alert'}>{status.text}</p>}
      <div className="actions"><button type="submit" className="primary">Guardar preferencias</button></div>
    </form>;
}
