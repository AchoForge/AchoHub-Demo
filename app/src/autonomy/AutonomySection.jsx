import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { AUTONOMY_AREAS, AUTONOMY_LEVELS, PAUSE_LABEL, PAUSE_SCOPE_TEXT, draftFrom, effectiveText, historyText, isDirty, policyBody, storedDiffers } from './labels.js';
export default function AutonomySection() {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const d = await api.get('/api/bridge/autonomy');
    setData(d);
    setDraft(draftFrom(d.policy) ?? Object.fromEntries(AUTONOMY_AREAS.map(a => [a.id, 0])));
    return d;
  }, []);
  useEffect(() => {
    load().catch(e => setError(e.message));
  }, [load]);
  const put = async (body, okText) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await api.put('/api/bridge/autonomy', body);
      await load();
      setNotice(r.changed ? okText : 'No había cambios que guardar.');
    } catch (e) {
      if (e.status === 409) {
        await load().catch(() => {});
        setError('La política cambió desde que abriste esta página (quizá en otra pestaña). Se ha recargado; revisa los niveles y vuelve a guardar.');
      } else {
        setError(e.message);
      }
    } finally {
      setBusy(false);
    }
  };
  const policy = data?.policy;
  const dirty = isDirty(policy, draft);
  const paused = Boolean(policy?.ok && policy.paused);
  const areas = data?.effective?.areas ?? {};
  return <section className="card" aria-labelledby="pref-autonomy">
      <h2 id="pref-autonomy">Autonomía de Alina</h2>
      <p className="empty">
        Decide, por área, cuánto puede hacer Alina por sí misma mediante AchoBridge. El nivel solo restringe: nunca concede un
        permiso. Para escribir, Alina necesita el permiso de la sección AchoBridge <strong>y</strong> un nivel 2 o 3 aquí.
      </p>
      {data && policy && !policy.ok && <p className="error" role="alert">
          La política de autonomía no está disponible o está dañada, así que AchoHub bloquea todas las escrituras administrativas de Alina.
          Revisa los niveles y guárdalos para restablecerla.
        </p>}
      {data && draft && <>
          <ul className="plain">
            {AUTONOMY_LEVELS.map(l => <li key={l.value}><strong>{l.label}</strong>: {l.hint}</li>)}
          </ul>
          <div className="form-grid">
            {AUTONOMY_AREAS.map(a => {
          const state = areas[a.id];
          return <label key={a.id} className="field">
                  <span><strong>{a.label}</strong>{policy?.ok && draft[a.id] !== policy.levels[a.id] ? ' (sin guardar)' : ''}</span>
                  <select value={draft[a.id]} onChange={e => setDraft({
              ...draft,
              [a.id]: Number(e.target.value)
            })} disabled={busy} aria-describedby={`autonomy-${a.id}-state`}>
                    {AUTONOMY_LEVELS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
                  </select>
                  <small className="sub">{a.hint}</small>
                  <small className="sub" id={`autonomy-${a.id}-state`}>
                    Permiso en AchoBridge: {state?.permission_granted ? 'concedido' : 'no concedido'}. {effectiveText(state)}
                    {storedDiffers(state) ? ` Nivel guardado: ${state.configured_level}; se aplica cuando haya permiso y no haya pausa.` : ''}
                  </small>
                </label>;
        })}
          </div>
          <div className="actions">
            <button type="button" className="primary" disabled={busy || !dirty} onClick={() => put(policyBody(policy, draft, paused), 'Niveles de autonomía guardados.')}>
              Guardar niveles
            </button>
            <button type="button" disabled={busy || !dirty} onClick={() => setDraft(draftFrom(policy) ?? draft)}>Descartar cambios</button>
            <button type="button" disabled={busy} onClick={() => {
          setNotice('');
          setError('');
          load().catch(e => setError(e.message));
        }}>Recargar</button>
          </div>
          {dirty && <p className="empty" aria-live="polite">Hay cambios sin guardar.</p>}

          <fieldset className="choice-group">
            <legend>{PAUSE_LABEL}</legend>
            <p className="empty">{PAUSE_SCOPE_TEXT}</p>
            <p className="empty" aria-live="polite">
              <strong>{paused ? 'Pausa activada: AchoHub rechaza las escrituras administrativas de Alina en estas siete áreas.' : 'Sin pausa.'}</strong>
            </p>
            <div className="actions">
              {policy?.ok && (paused ? <button type="button" className="primary" disabled={busy} onClick={() => put(policyBody(policy, policy.levels, false), 'Pausa desactivada: vuelven a aplicarse los niveles guardados.')}>Reanudar</button> : <button type="button" className="danger" disabled={busy} onClick={() => put(policyBody(policy, policy.levels, true), 'Pausa activada.')}>Pausar</button>)}
            </div>
            {dirty && <small className="sub">Pausar o reanudar no guarda los niveles que has cambiado y aún no has guardado.</small>}
          </fieldset>

          <p className="empty" aria-live="polite">{notice}</p>
          {data.history?.length > 0 && <details>
              <summary>Historial reciente de la política</summary>
              <ul className="plain">
                {data.history.map(h => <li key={h.revision}>
                    {new Date(h.at).toLocaleString('es-ES')} · revisión {h.revision}
                    {h.source === 'migration' ? ' · automática' : ' · desde AchoHub'}: {historyText(h)}
                  </li>)}
              </ul>
            </details>}
        </>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>;
}
