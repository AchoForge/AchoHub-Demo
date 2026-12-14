/**
 * «Simulate Alina activity» panel (demo only). It shows fictional incoming messages, runs the scripted processing
 * through the simulated AchoBridge and lists every step. Everything happens in this browser tab.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { handle } from './server/core.js';
import { MESSAGES, processed, runScenario, simulationLog } from './alina/simulator.js';
import { t } from './lang.js';

export const DEMO_REFRESH_EVENT = 'achohub-demo:refresh';

const KIND = {
  ok: { en: 'Done', es: 'Hecho' }, replayed: { en: 'No change', es: 'Sin cambios' }, blocked: { en: 'Blocked', es: 'Bloqueado' },
  proposed: { en: 'Asks you', es: 'Te pregunta' }, info: { en: 'Note', es: 'Nota' }, failed: { en: 'Failed', es: 'Fallido' }, start: { en: 'Run', es: 'Ejecución' },
};
const LEVEL = [{ en: 'Observe', es: 'Observar' }, { en: 'Propose', es: 'Proponer' }, { en: 'Supervised', es: 'Supervisado' }, { en: 'Delegated', es: 'Delegado' }];
const AREA = { opportunities: { en: 'Applications', es: 'Oportunidades' }, agenda: { en: 'Agenda', es: 'Agenda' } };

function PolicyStrip() {
  const policy = handle('GET', '/api/bridge/autonomy').body;
  const consent = handle('GET', '/api/bridge/consent').body;
  const pending = handle('GET', '/api/inbox/summary').body.counts.pending_execution;
  const area = (a) => {
    const e = policy.effective.areas[a];
    return <li key={a}>
        <strong>{t(AREA[a])}</strong>: {t({ en: 'level', es: 'nivel' })} {e.configured_level} · {t(LEVEL[e.configured_level])}
        {e.can_write ? <span className="badge demo-ok"> {t({ en: 'can write', es: 'puede escribir' })}</span> : <span className="badge demo-warn"> {e.denial_reason === 'consent_required' ? t({ en: 'permission off', es: 'permiso desactivado' }) : e.denial_reason === 'policy_paused' ? t({ en: 'paused', es: 'en pausa' }) : t({ en: 'no writes', es: 'sin escrituras' })}</span>}
      </li>;
  };
  return <div className="demo-policy">
      <p className="demo-policy-title">
        {policy.policy.paused ? <span className="badge demo-warn">{t({ en: 'Alina is paused', es: 'Alina está en pausa' })}</span> : <span className="badge demo-ok">{t({ en: 'Alina is active', es: 'Alina está activa' })}</span>}
        {' '}{t({ en: 'Autonomy policy revision', es: 'Revisión de la política' })} {policy.policy.revision}
      </p>
      <ul className="plain">{area('opportunities')}{area('agenda')}</ul>
      <p className="toolbar-note">
        {t({ en: 'Permissions', es: 'Permisos' })}: manage {consent.opportunities_manage_granted ? '✓' : '✗'} · agenda write {consent.agenda_write_granted ? "✓" : "✗"}.{' '}
        {t({ en: 'Change them in', es: 'Cámbialos en' })} <a href="#/preferences">{t({ en: 'Preferences', es: 'Preferencias' })}</a>{t({ en: ' (AchoBridge and «Alina’s autonomy»). These checks only guard simulated data in your browser; they are not a security boundary.', es: ' (AchoBridge y «Autonomía de Alina»). Estas comprobaciones solo protegen datos simulados en tu navegador; no son una barrera de seguridad.' })}
      </p>
      {pending > 0 && <p className="toolbar-note">{t({ en: `${pending} approved decision(s) waiting for execution.`, es: `${pending} decisión(es) aprobada(s) pendiente(s) de ejecutar.` })}</p>}
    </div>;
}

export default function AlinaPanel({ onClose }) {
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState(null);
  const closeRef = useRef(null);
  const refresh = useCallback(() => setTick((n) => n + 1), []);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('focus', refresh);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('focus', refresh); };
  }, [onClose, refresh]);
  const run = (id) => {
    setBusy(id);
    setTimeout(() => { // a short pause so the step is visible; the script itself is synchronous
      runScenario(id);
      setBusy(null);
      refresh();
      window.dispatchEvent(new Event(DEMO_REFRESH_EVENT));
    }, 350);
  };
  const log = simulationLog().slice(0, 60);
  return <div className="demo-drawer-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="demo-drawer card" role="dialog" aria-modal="true" aria-labelledby="demo-sim-title">
        <header className="page-header">
          <h2 id="demo-sim-title">{t({ en: 'Simulate Alina activity', es: 'Simular la actividad de Alina' })}</h2>
          <button type="button" ref={closeRef} onClick={onClose} aria-label={t({ en: 'Close', es: 'Cerrar' })}>×</button>
        </header>
        <p className="demo-disclaimer">{t({ en: 'Scripted simulation. No AI model, e-mail account or external service is used: the messages below are fictional and every step is a call to the simulated AchoBridge in this browser.', es: 'Simulación con guion. No se usa ningún modelo de IA, cuenta de correo ni servicio externo: los mensajes son ficticios y cada paso es una llamada al AchoBridge simulado en este navegador.' })}</p>
        <PolicyStrip />
        <h3>{t({ en: 'Incoming messages (fictional)', es: 'Mensajes entrantes (ficticios)' })}</h3>
        <ul className="demo-messages">
          {MESSAGES.map((m) => <li key={m.id} className="demo-message">
              <div>
                <span className="badge">{m.id}</span> <strong>{t(m.subject)}</strong>
                <small className="sub">{t({ en: 'From', es: 'De' })}: {m.from}</small>
                <p>{t(m.body)}</p>
                <small className="sub">{t({ en: 'Expected', es: 'Resultado esperado' })}: {t(m.expect)}</small>
              </div>
              <button type="button" className={processed(m.id) ? '' : 'primary'} disabled={busy !== null} onClick={() => run(m.id)}>
                {busy === m.id ? t({ en: 'Processing…', es: 'Procesando…' }) : processed(m.id) ? t({ en: 'Process again', es: 'Procesar otra vez' }) : t({ en: 'Let Alina process it', es: 'Que Alina lo procese' })}
              </button>
            </li>)}
          <li className="demo-message">
            <div>
              <span className="badge">D</span> <strong>{t({ en: 'Execute approved decisions', es: 'Ejecutar las decisiones aprobadas' })}</strong>
              <p>{t({ en: 'Answer a decision in «Alina’s decisions» first (for example the Brightwave offer). Alina then executes it; if she is paused or lacks the permission, the outcome is recorded as failed and the decision stays available for retry.', es: 'Responde antes una decisión en «Decisiones de Alina» (por ejemplo la oferta de Brightwave). Alina la ejecuta; si está en pausa o le falta el permiso, el resultado queda como fallido y la decisión sigue disponible para reintentarla.' })}</p>
            </div>
            <button type="button" className="primary" disabled={busy !== null} onClick={() => run('D')}>{busy === 'D' ? t({ en: 'Executing…', es: 'Ejecutando…' }) : t({ en: 'Execute', es: 'Ejecutar' })}</button>
          </li>
          <li className="demo-message">
            <div>
              <span className="badge">E</span> <strong>{t({ en: 'Review and revert Alina\'s changes', es: 'Revisar y deshacer los cambios de Alina' })}</strong>
              <p>{t({ en: 'Every write above appears in «Alina’s changes» with before/after values, the reason and the evidence reference, and can be reverted there.', es: 'Cada escritura aparece en «Cambios de Alina» con los valores anteriores y nuevos, el motivo y la referencia de la evidencia, y se puede deshacer allí.' })}</p>
            </div>
            <a className="button-link" href="#/ai-changes" onClick={onClose}>{t({ en: 'Open «Alina’s changes»', es: 'Abrir «Cambios de Alina»' })}</a>
          </li>
        </ul>
        <h3>{t({ en: 'Activity log', es: 'Registro de actividad' })}</h3>
        {log.length === 0 ? <p className="empty">{t({ en: 'Nothing processed yet.', es: 'Todavía no se ha procesado nada.' })}</p>
          : <ol className="demo-log">
              {log.map((e, i) => <li key={`${e.at}-${i}`} className={`demo-log-${e.kind}`}>
                  <span className="badge">{t(KIND[e.kind] ?? KIND.info)}</span> {t(e.text)}
                  {e.route && <code className="sub">{e.route}</code>}
                  {e.exception_id && <a href="#/decisions" onClick={onClose}> {t({ en: 'Open decision', es: 'Abrir decisión' })}</a>}
                  {e.change_id && <a href="#/ai-changes" onClick={onClose}> {t({ en: 'See change', es: 'Ver cambio' })} #{e.change_id}</a>}
                </li>)}
            </ol>}
      </section>
    </div>;
}
