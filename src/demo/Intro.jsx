/** Short introduction shown on the first visit (and from «About this demo»). Not a tutorial: what it is and what to try. */
import { useEffect, useRef } from 'react';
import { t } from './lang.js';

const KEY = 'achohub-demo.introSeen';
export const introSeen = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const remember = () => { try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ } };

export default function Intro({ onClose, onSimulate }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') { remember(); onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const close = () => { remember(); onClose(); };
  return <div className="demo-drawer-backdrop demo-intro-backdrop">
      <section className="demo-intro card" role="dialog" aria-modal="true" aria-labelledby="demo-intro-title" data-no-translate="">
        <h2 id="demo-intro-title">{t({ en: 'AchoHub — interactive demo', es: 'AchoHub — demo interactiva' })}</h2>
        <p>{t({ en: 'AchoHub is a self-hosted back office for a freelancer: job discovery, applications, clients and projects, agenda, hours, income and payout wallets, and a structured professional dossier. It is the persistent backend of Alina Clover, a personal assistant that works with AchoHub through a permission-checked bridge (AchoBridge) under an autonomy policy the owner controls.', es: 'AchoHub es una oficina de gestión autoalojada para una persona freelance: búsqueda de ofertas, candidaturas, clientes y proyectos, agenda, horas, ingresos y bolsas de cobro, y un expediente profesional estructurado. Es el backend persistente de Alina Clover, una asistente personal que trabaja con AchoHub mediante un puente con permisos (AchoBridge) y una política de autonomía que controla la persona propietaria.' })}</p>
        <p>{t({ en: 'This is the real AchoHub interface running on a simulated backend inside your browser. The person (Mara Lindqvist), companies, offers and amounts are fictional. Nothing is sent anywhere; your changes are kept in this browser until you reset them.', es: 'Es la interfaz real de AchoHub funcionando sobre un backend simulado dentro de tu navegador. La persona (Mara Lindqvist), las empresas, las ofertas y los importes son ficticios. No se envía nada a ningún sitio; tus cambios se guardan en este navegador hasta que los restablezcas.' })}</p>
        <h3>{t({ en: 'Things to try', es: 'Qué probar' })}</h3>
        <ul className="plain">
          <li>{t({ en: 'Discover: scored offers with eligibility reasons, a duplicate pair, «Search now».', es: 'Descubrir: ofertas puntuadas con motivos de elegibilidad, un par duplicado, «Buscar ahora».' })}</li>
          <li>{t({ en: 'Opportunities and Agenda: applications by stage, timeline, tasks.', es: 'Oportunidades y Agenda: candidaturas por etapa, historial y tareas.' })}</li>
          <li>{t({ en: 'Alina Clover button (bottom right): process fictional messages, then answer in «Alina’s decisions», pause Alina in Preferences and watch the execution fail and wait for retry, and revert a change in «Alina’s changes».', es: 'Botón Alina Clover (abajo a la derecha): procesa mensajes ficticios, responde en «Decisiones de Alina», pausa a Alina en Preferencias y comprueba que la ejecución falla y queda para reintentar, y deshaz un cambio en «Cambios de Alina».' })}</li>
          <li>{t({ en: 'Themes in Preferences: Light, Dark and Guild.', es: 'Temas en Preferencias: Claro, Oscuro y Gremio.' })}</li>
        </ul>
        <p className="toolbar-note">{t({ en: 'Simulated: no AI model, e-mail, job board, bank or database server is involved. The original interface is in Spanish; English here is a demo-only translation.', es: 'Simulado: no interviene ningún modelo de IA, correo, portal de empleo, banco ni servidor de base de datos.' })}</p>
        <p className="toolbar-note">{t({ en: 'Prefer a two-minute guided version? The earlier ', es: '¿Prefieres una versión guiada de dos minutos? El ' })}<a href="./sandbox/">{t({ en: 'AI operations sandbox', es: 'sandbox de operaciones de IA' })}</a>{t({ en: ' is still available.', es: ' anterior sigue disponible (en inglés).' })}</p>
        <div className="actions">
          <button type="button" className="primary" ref={ref} onClick={close}>{t({ en: 'Explore the demo', es: 'Explorar la demo' })}</button>
          <button type="button" onClick={() => { remember(); onSimulate(); }}>{t({ en: 'Simulate Alina activity', es: 'Simular la actividad de Alina' })}</button>
        </div>
      </section>
    </div>;
}
