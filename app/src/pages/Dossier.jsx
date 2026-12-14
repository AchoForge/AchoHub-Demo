import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import DiscoverySync from '../dossier/DiscoverySync.jsx';
import ItemSection from '../dossier/ItemSection.jsx';
import PersonalSection from '../dossier/PersonalSection.jsx';
import PreferencesSection from '../dossier/PreferencesSection.jsx';
import { SECTIONS } from '../dossier/model.js';
import { useIsGremio } from '../useTheme.js';
const TABS = [['personal', 'Datos y contacto'], ['experiences', 'Experiencia'], ['education', 'Formación'], ['credentials', 'Cursos y certificaciones'], ['projects', 'Proyectos'], ['skills', 'Competencias'], ['languages', 'Idiomas'], ['preferences', 'Preferencias laborales'], ['sync', 'Descubrir']];
const TAB_KEY = 'achohub.dossier.tab';
function storedTab() {
  try {
    const t = window.localStorage.getItem(TAB_KEY);
    return TABS.some(([id]) => id === t) ? t : 'personal';
  } catch {
    return 'personal';
  }
}
const INTROS = {
  experiences: 'Registra cada puesto por separado. El tipo de actividad y «¿Fue remunerada?» separan el empleo pagado del trabajo por cuenta propia, el voluntariado y otras actividades.',
  education: 'Estudios realizados y titulación obtenida son cosas distintas: la titulación solo se registra si los estudios están completados.',
  credentials: 'Cursos, certificaciones y formación autodidacta se guardan por separado. Conocer el contenido de una certificación no equivale a tenerla.',
  projects: 'Tus proyectos demuestran competencias sin presentarse como años de empleo. Escribe solo resultados que puedas enseñar.',
  skills: 'Catálogo reutilizable. Vincula cada competencia con experiencias, proyectos, cursos o formación desde sus formularios. Si indicas nivel o años, di si es autoevaluación, estimación o acreditado.',
  languages: 'Un nivel estimado se muestra siempre como estimado.'
};
export default function Dossier() {
  const isGremio = useIsGremio();
  const [tab, setTab] = useState(storedTab);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get('/api/dossier').then(d => {
    setData(d);
    setError(null);
  }).catch(err => setError(err.message)), []);
  useEffect(() => {
    load();
  }, [load]);
  const choose = id => {
    setTab(id);
    try {
      window.localStorage.setItem(TAB_KEY, id);
    } catch {}
  };
  const title = Object.fromEntries(TABS)[tab];
  const doc = (heading, children) => isGremio ? <section className="form-doc dossier-doc" key={heading}><h2>{heading}</h2>{children}</section> : <section className="card dossier-card" key={heading}><h2>{heading}</h2>{children}</section>;
  let body = null;
  if (data) {
    if (tab === 'personal') body = <PersonalSection personal={data.personal} links={data.links} skills={data.skills} onChanged={load} doc={doc} />;else if (tab === 'preferences') body = doc(title, <PreferencesSection />);else if (tab === 'sync') body = doc('Sincronizar con Descubrir', <DiscoverySync />);else {
      body = doc(SECTIONS[tab].title, <ItemSection key={tab} sectionId={tab} items={data[tab]} skills={data.skills} onChanged={load} onMoved={choose} linked={data.linked_records} intro={INTROS[tab] ? <p className="empty">{INTROS[tab]}</p> : null} />);
    }
  }
  const counts = data ? Object.fromEntries(Object.keys(SECTIONS).map(k => [k, data[k]?.filter(i => !i.archived).length ?? 0])) : {};
  return <section className={isGremio ? 'dossier dossier--archive' : 'dossier'}>
      <header className="page-header">
        <h1>Expediente Profesional</h1>
      </header>
      {isGremio && <p className="dossier-archive-note">Archivado en la Administración del Gremio · cada pergamino es una parte de tu expediente.</p>}
      {error && <p className="error" role="alert">No se ha podido cargar el expediente: {error}</p>}
      <nav className="tabs dossier-tabs" aria-label="Secciones del expediente">
        {TABS.map(([id, label]) => <button key={id} type="button" className={tab === id ? 'active' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => choose(id)}>
            {label}{counts[id] ? <span className="dossier-count"> {counts[id]}</span> : null}
          </button>)}
      </nav>
      {!data && !error && <p>Cargando…</p>}
      <div className={isGremio ? 'form-documents' : undefined}>{body}</div>
    </section>;
}
