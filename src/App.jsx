/**
 * Demo shell: the same layout, navigation and pages as AchoHub's App.jsx, without the API token prompt (the demo has no
 * server) and with the demo's own controls: «DEMO — Synthetic data» badge, language, intro, reset, and the simulated Alina.
 */
import { useEffect, useState } from 'react';
import AlinaButton, { OPEN_SIMULATION_EVENT } from './overrides/AlinaButton.jsx';
import Agenda from '@app/pages/Agenda.jsx';
import AiChanges from '@app/pages/AiChanges.jsx';
import Decisions from '@app/pages/Decisions.jsx';
import ResourcePage from '@app/components/ResourcePage.jsx';
import Backups from '@app/pages/Backups.jsx';
import Dashboard from '@app/pages/Dashboard.jsx';
import Discovery from '@app/pages/Discovery.jsx';
import Dossier from '@app/pages/Dossier.jsx';
import Finance from '@app/pages/Finance.jsx';
import Incomes from '@app/pages/Incomes.jsx';
import Preferences from './overrides/Preferences.jsx';
import Wallets from '@app/pages/Wallets.jsx';
import { resources } from '@app/resources.js';
import AlinaPanel, { DEMO_REFRESH_EVENT } from './demo/AlinaPanel.jsx';
import Intro, { introSeen } from './demo/Intro.jsx';
import { resetState } from './demo/server/core.js';
import { getLang, setLang, t } from './demo/lang.js';

const NAV = [
  { id: 'dashboard', label: 'Panel' }, { id: 'agenda', label: 'Agenda' }, { id: 'discovery', label: 'Descubrir' },
  { id: 'dossier', label: 'Expediente Profesional' }, { id: 'opportunities', label: resources.opportunities.title },
  { id: 'decisions', label: 'Decisiones de Alina' }, { id: 'ai-changes', label: 'Cambios de Alina' }, { id: 'clients', label: resources.clients.title },
  { id: 'projects', label: resources.projects.title }, { id: 'tasks', label: resources.tasks.title }, { id: 'time-entries', label: resources['time-entries'].title },
  { id: 'incomes', label: 'Ingresos' }, { id: 'finance', label: 'Panel económico' }, { id: 'wallets', label: 'Bolsas' },
  { id: 'platforms', label: resources.platforms.title }, { id: 'backups', label: 'Copias de seguridad' }, { id: 'preferences', label: 'Preferencias' },
];
const PAGES = { dashboard: Dashboard, agenda: Agenda, 'ai-changes': AiChanges, decisions: Decisions, discovery: Discovery, dossier: Dossier, backups: Backups,
  incomes: Incomes, finance: Finance, wallets: Wallets, preferences: Preferences };
const currentRoute = () => {
  const id = window.location.hash.replace(/^#\/?/, '');
  return NAV.some((n) => n.id === id) ? id : 'dashboard';
};

function ResetButton() {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className="demo-link" onClick={() => setAsking(true)}>{t({ en: 'Reset demo data', es: 'Restablecer datos de la demo' })}</button>;
  return <span className="demo-confirm" role="group" aria-label={t({ en: 'Confirm reset', es: 'Confirmar' })}>
      <small>{t({ en: 'Discard your changes and restore the original demo data?', es: '¿Descartar tus cambios y volver a los datos originales?' })}</small>
      <button type="button" className="danger" onClick={() => { resetState(); window.location.reload(); }}>{t({ en: 'Reset', es: 'Restablecer' })}</button>
      <button type="button" onClick={() => setAsking(false)}>{t({ en: 'Cancel', es: 'Cancelar' })}</button>
    </span>;
}

export default function App() {
  const [route, setRoute] = useState(currentRoute);
  const [version, setVersion] = useState(0);
  const [simOpen, setSimOpen] = useState(false);
  const [intro, setIntro] = useState(() => !introSeen());
  useEffect(() => {
    const onHash = () => setRoute(currentRoute());
    const onSim = () => setSimOpen(true);
    const onRefresh = () => setVersion((v) => v + 1);
    window.addEventListener('hashchange', onHash);
    window.addEventListener(OPEN_SIMULATION_EVENT, onSim);
    window.addEventListener(DEMO_REFRESH_EVENT, onRefresh);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener(OPEN_SIMULATION_EVENT, onSim);
      window.removeEventListener(DEMO_REFRESH_EVENT, onRefresh);
    };
  }, []);
  const Page = PAGES[route];
  const lang = getLang();
  return <div className="layout">
      <nav className="sidebar">
        <div className="brand">AchoHub<small>by AchoForge</small>
          <span className="demo-badge" title={t({ en: 'Everything in this demo is fictional and stays in your browser.', es: 'Todo en esta demo es ficticio y se queda en tu navegador.' })}>{t({ en: 'DEMO — Synthetic data', es: 'DEMO — Datos sintéticos' })}</span>
        </div>
        {NAV.map((n) => <a key={n.id} href={`#/${n.id}`} className={route === n.id ? 'active' : ''}>{n.label}</a>)}
        <div className="demo-controls" data-no-translate="">
          <label className="demo-lang"><span className="visually-hidden">Language / Idioma</span>
            <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Language / Idioma">
              <option value="en">English</option>
              <option value="es">Español (original)</option>
            </select>
          </label>
          <button type="button" className="demo-link" onClick={() => setIntro(true)}>{t({ en: 'About this demo', es: 'Sobre esta demo' })}</button>
          <ResetButton />
        </div>
      </nav>
      <main className="content">
        {Page ? <Page key={`${route}-${version}`} /> : <ResourcePage key={`${route}-${version}`} resourceId={route} />}
      </main>
      <AlinaButton />
      {simOpen && <AlinaPanel onClose={() => setSimOpen(false)} />}
      {intro && <Intro onClose={() => setIntro(false)} onSimulate={() => { setIntro(false); setSimOpen(true); }} />}
    </div>;
}
