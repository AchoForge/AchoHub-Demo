import { useEffect, useState } from 'react';
import { api } from '@demo/demo/api.js';
import { useTheme } from '@app/useTheme.js';
import { useAlinaLauncher } from '@app/alinaLauncher.js';
import AutonomySection from '@app/autonomy/AutonomySection.jsx';
const THEME_OPTIONS = [{
  value: 'light',
  label: 'Claro',
  hint: 'Siempre modo claro.'
}, {
  value: 'dark',
  label: 'Oscuro',
  hint: 'Siempre modo oscuro.'
}, {
  value: 'auto',
  label: 'Automático',
  hint: 'Sigue el tema del sistema operativo y cambia con él.'
}, {
  value: 'gremio',
  label: 'Gremio',
  hint: 'Tablón, pergaminos y sellos del Gremio de Aventureros de Alina Clover.'
}];
const LAUNCHER_OPTIONS = [{
  value: 'visual',
  label: 'Alina en su mostrador',
  hint: 'En pantallas anchas, Alina atiende desde la esquina inferior. En móvil se usa el botón compacto.'
}, {
  value: 'compact',
  label: 'Botón compacto',
  hint: 'El botón «Alina Clover» de siempre.'
}];
function AlinaLauncherChoice() {
  const [launcher, setLauncher] = useAlinaLauncher();
  const [notSaved, setNotSaved] = useState(false);
  return <>
      <fieldset className="choice-group">
        <legend>Recepción de Alina Clover</legend>
        {LAUNCHER_OPTIONS.map(option => <label key={option.value} className={`choice${launcher === option.value ? ' selected' : ''}`}>
            <input type="radio" name="alina-launcher" value={option.value} checked={launcher === option.value} onChange={() => setNotSaved(!setLauncher(option.value))} />
            <span>
              <strong>{option.label}</strong>
              <small className="sub">{option.hint}</small>
            </span>
          </label>)}
      </fieldset>
      {notSaved && <p className="error" role="alert">El navegador no permite guardar esta opción; se aplicará hasta que cierres AchoHub.</p>}
    </>;
}
const THEME_NAMES = {
  light: 'modo claro',
  dark: 'modo oscuro',
  gremio: 'tema Gremio'
};
function AppearanceSection() {
  const {
    preference,
    theme,
    setPreference
  } = useTheme();
  const [notSaved, setNotSaved] = useState(false);
  const choose = value => setNotSaved(!setPreference(value));
  return <section className="card" aria-labelledby="pref-appearance">
      <h2 id="pref-appearance">Apariencia</h2>
      <fieldset className="choice-group">
        <legend>Tema</legend>
        {THEME_OPTIONS.map(option => <label key={option.value} className={`choice${preference === option.value ? ' selected' : ''}`}>
            <input type="radio" name="theme" value={option.value} checked={preference === option.value} onChange={() => choose(option.value)} />
            <span>
              <strong>{option.label}</strong>
              <small className="sub">{option.hint}</small>
            </span>
          </label>)}
      </fieldset>
      <p className="empty" aria-live="polite">
        {preference === 'auto' ? `Ahora se usa el ${THEME_NAMES[theme]}, según el sistema operativo.` : `Se usa siempre el ${THEME_NAMES[theme]}.`}
        {' '}Se guarda en este navegador.
      </p>
      {notSaved && <p className="error" role="alert">
          El navegador no permite guardar la preferencia; se aplicará hasta que cierres AchoHub.
        </p>}
      {theme === 'gremio' && <AlinaLauncherChoice />}
    </section>;
}
const BRIDGE_FIELDS = [{
  value: 'specialties',
  label: 'Especialidades',
  hint: 'Áreas de trabajo y sus palabras clave.'
}, {
  value: 'languages',
  label: 'Idiomas',
  hint: 'Idiomas y niveles.'
}, {
  value: 'residence',
  label: 'Residencia y permisos',
  hint: 'Solo el país y los permisos de trabajo declarados.'
}, {
  value: 'experience',
  label: 'Experiencia',
  hint: 'Años remunerados, proyectos personales, habilidades y dominios.'
}, {
  value: 'enrollment',
  label: 'Matriculado',
  hint: 'Si estás matriculado en una universidad (puestos de Werkstudent).'
}, {
  value: 'skill_catalog',
  label: 'Catálogo de habilidades',
  hint: 'Tus habilidades añadidas al catálogo.'
}, {
  value: 'preferred_employment',
  label: 'Tipos de contrato preferidos',
  hint: 'Freelance, contrato, tiempo parcial…'
}];
const BRIDGE_OPPORTUNITY_FIELDS = [{
  value: 'opportunities',
  label: 'Oportunidades',
  hint: 'Título, empresa, estado, enlace original, fuente y fechas, para que Alina no te recomiende ofertas a las que ya te has presentado.'
}, {
  value: 'next_action',
  label: 'Próxima acción',
  hint: 'También la próxima acción y su fecha.'
}, {
  value: 'manage',
  label: 'Gestión autónoma de candidaturas',
  hint: 'Alina puede leer las oportunidades completas (notas, tarifa, vínculos e historial) con Clientes, Plataformas y Proyectos, y ' + 'crearlos, cambiarlos, vincularlos, archivarlos y añadir entradas al historial directamente, sin vista previa ni confirmación. ' + 'Nunca borrar. Cada cambio queda en «Cambios de Alina» con los valores anteriores y el motivo, y puedes revertirlo.'
}];
const BRIDGE_DOSSIER_FIELDS = [{
  value: 'profile',
  label: 'Perfil profesional',
  hint: 'Nombre profesional, titular y resumen.'
}, {
  value: 'location',
  label: 'Ubicación',
  hint: 'Solo la ciudad y el país; nunca la dirección.'
}, {
  value: 'contact_email',
  label: 'Email de contacto',
  hint: 'Tu email profesional.'
}, {
  value: 'contact_phone',
  label: 'Teléfono de contacto',
  hint: 'Tu teléfono.'
}, {
  value: 'links',
  label: 'Enlaces',
  hint: 'LinkedIn, GitHub, web y portafolio.'
}, {
  value: 'experiences',
  label: 'Experiencias',
  hint: 'Puestos con fechas, tipo de actividad, si fue remunerada, tareas y logros. Nunca las notas.'
}, {
  value: 'education',
  label: 'Formación',
  hint: 'Estudios con su estado; la titulación solo si la obtuviste.'
}, {
  value: 'credentials',
  label: 'Cursos y certificaciones',
  hint: 'Título, emisor, fechas y si tienes el documento (nunca el documento).'
}, {
  value: 'credential_verification',
  label: 'Verificación de credenciales',
  hint: 'También el ID de la credencial y su URL de verificación.'
}, {
  value: 'projects',
  label: 'Proyectos',
  hint: 'Proyectos con su tipo, tecnologías, resultados y enlaces.'
}, {
  value: 'skills',
  label: 'Competencias',
  hint: 'Competencias con nivel, años y su base (autoevaluado, estimado, certificado).'
}, {
  value: 'languages',
  label: 'Idiomas',
  hint: 'Idiomas del expediente con su nivel y su base.'
}, {
  value: 'preferences',
  label: 'Preferencias laborales',
  hint: 'Tipos de contrato, modalidad, disponibilidad, especialidades y permisos. Nunca la tarifa ni las líneas rojas.'
}, {
  value: 'manage',
  label: 'Mantenimiento autónomo del Expediente',
  hint: 'Alina puede leer y mantener al día experiencias, formación, cursos y certificaciones, proyectos, competencias, idiomas, ' + 'tu titular y descripción, y modalidad, disponibilidad y tipos de contrato preferidos: crear, cambiar, vincular con Clientes, ' + 'Plataformas y Proyectos y archivar, directamente y sin confirmación, solo en los grupos que marques arriba. ' + 'Nunca tu nombre, ubicación, contacto, enlaces, notas, ' + 'tarifa ni líneas rojas, y nunca borrar. Cada cambio queda en «Cambios de Alina» y puedes revertirlo.'
}];
const BRIDGE_AGENDA_FIELDS = [{
  value: 'read',
  label: 'Consultar la agenda',
  hint: 'Tareas, vencimientos, estado, prioridad y proyecto. Nunca las notas, las horas ni el cliente.'
}, {
  value: 'write',
  label: 'Modificar la agenda',
  hint: 'Crear, cambiar, completar y cancelar tareas desde ChatGPT o Alina. Nunca borrar. Cada cambio queda en el historial de la tarea.'
}];
const BRIDGE_INCOME_FIELDS = [{
  value: 'read',
  label: 'Consultar ingresos',
  hint: 'Permite que Alina consulte ingresos, cobros y nombres de plataformas para evitar duplicados.'
}, {
  value: 'write',
  label: 'Registrar ingresos',
  hint: 'Permite importar listas de ingresos y sus cobros con vista previa, confirmación e historial. Nunca borrar.'
}, {
  value: 'transfer_write',
  label: 'Registrar transferencias',
  hint: 'Permite registrar transferencias entre bolsas (plataforma → intermediario → banco) y completarlas, marcarlas fallidas o cancelarlas, siempre con vista previa y confirmación. Nunca borrar ni revertir. La consulta de bolsas va con «Consultar ingresos».'
}, {
  value: 'wallet_manage',
  label: 'Crear bolsas y vincular ingresos existentes',
  hint: 'Permite que Alina cree bolsas vacías (nombre, tipo y moneda; sin saldo inicial ni datos bancarios) directamente, sin ' + 'pedirte confirmación por cada una (comprueba antes que no existan; una bolsa de tipo banco necesita que hayas confirmado que ' + 'es el destino final). Vincular ingresos ya registrados a una bolsa sí exige siempre vista previa y tu confirmación expresa. ' + 'Nunca mueve dinero, nunca cambia importes, fechas ni cobros, nunca edita, desactiva ni borra bolsas. Ajustes y reversiones ' + 'siguen solo en AchoHub.'
}];
const BRIDGE_INBOX_FIELDS = [{
  value: 'read',
  label: 'Consultar las decisiones pendientes',
  hint: 'Alina puede leer las excepciones de «Decisiones de Alina», sus evidencias, tus decisiones y su historial.'
}, {
  value: 'report',
  label: 'Registrar y mantener excepciones',
  hint: 'Alina puede registrar lo que no pueda resolver sola (sin duplicados), añadir evidencias, actualizar las abiertas, informar del ' + 'resultado de ejecutar tus decisiones y cerrar dudas cuando aparezca evidencia nueva suficiente. Nunca cierra una confirmación o ' + 'decisión que te corresponde, nunca cambia los registros a los que se refiere (eso sigue dependiendo de sus otros permisos y de su ' + 'nivel de autonomía) y nunca borra. Funciona también con la autonomía en pausa.'
}, {
  value: 'record_decisions',
  label: 'Registrar decisiones que le comuniques en conversación',
  hint: 'Alina puede anotar una decisión que le hayas dicho expresamente en el chat, con tus palabras. Queda marcada como «comunicada en ' + 'conversación y registrada por Alina», distinta de las que tomas aquí, y no sustituye ningún permiso, vista previa ni confirmación.'
}];
const sameList = (a, b) => a.length === b.length && a.every(v => b.includes(v));
function BridgeSection() {
  const [consent, setConsent] = useState(null);
  const [selected, setSelected] = useState([]);
  const [selectedOpp, setSelectedOpp] = useState([]);
  const [selectedDossier, setSelectedDossier] = useState([]);
  const [selectedAgenda, setSelectedAgenda] = useState([]);
  const [selectedIncome, setSelectedIncome] = useState([]);
  const [selectedInbox, setSelectedInbox] = useState([]);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get('/api/bridge/consent').then(c => {
      setConsent(c);
      setSelected(c.profile_fields);
      setSelectedOpp(c.opportunity_fields ?? []);
      setSelectedDossier(c.dossier_fields ?? []);
      setSelectedAgenda(c.agenda_fields ?? []);
      setSelectedIncome(c.income_fields ?? []);
      setSelectedInbox(c.inbox_fields ?? []);
    }).catch(e => setError(e.message));
  }, []);
  const save = async (fields, opportunityFields, dossierFields, agendaFields, incomeFields, inboxFields) => {
    setBusy(true);
    setError('');
    setSaved('');
    try {
      const c = await api.put('/api/bridge/consent', {
        profile_fields: fields,
        opportunity_fields: opportunityFields,
        dossier_fields: dossierFields,
        agenda_fields: agendaFields,
        income_fields: incomeFields,
        inbox_fields: inboxFields
      });
      setConsent(prev => ({
        ...prev,
        ...c
      }));
      setSelected(c.profile_fields);
      setSelectedOpp(c.opportunity_fields);
      setSelectedDossier(c.dossier_fields);
      setSelectedAgenda(c.agenda_fields);
      setSelectedIncome(c.income_fields);
      setSelectedInbox(c.inbox_fields);
      setSaved(c.granted || c.opportunities_granted || c.dossier_granted || c.dossier_manage_granted || c.agenda_read_granted || c.income_read_granted || c.inbox_read_granted ? 'Autorización guardada.' : 'Se han revocado las autorizaciones de AchoBridge.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const toggle = value => setSelected(list => list.includes(value) ? list.filter(v => v !== value) : [...list, value]);
  const toggleOpp = value => setSelectedOpp(list => {
    if (list.includes(value)) return value === 'opportunities' ? [] : list.filter(v => v !== value);
    return [...list, value];
  });
  const toggleDossier = value => setSelectedDossier(list => {
    if (!list.includes(value)) return [...list, value];
    return list.filter(v => v !== value && !(value === 'credentials' && v === 'credential_verification'));
  });
  const toggleAgenda = value => setSelectedAgenda(list => {
    if (list.includes(value)) return value === 'read' ? [] : list.filter(v => v !== value);
    return [...list, value];
  });
  const toggleIncome = value => setSelectedIncome(list => {
    if (list.includes(value)) return value === 'read' ? [] : list.filter(v => v !== value);
    return [...list, value];
  });
  const toggleInbox = value => setSelectedInbox(list => {
    if (list.includes(value)) return value === 'read' ? [] : list.filter(v => v !== value);
    return [...list, value];
  });
  const changed = consent && (!sameList(selected, consent.profile_fields) || !sameList(selectedOpp, consent.opportunity_fields ?? []) || !sameList(selectedDossier, consent.dossier_fields ?? []) || !sameList(selectedAgenda, consent.agenda_fields ?? []) || !sameList(selectedIncome, consent.income_fields ?? []) || !sameList(selectedInbox, consent.inbox_fields ?? []));
  const anyGranted = consent && (consent.granted || consent.opportunities_granted || consent.dossier_granted || consent.dossier_manage_granted || consent.agenda_read_granted || consent.income_read_granted || consent.inbox_read_granted);
  return <section className="card" aria-labelledby="pref-bridge">
      <h2 id="pref-bridge">AchoBridge</h2>
      <p className="empty">
        AchoBridge permite que Alina Clover consulte Discovery en modo solo lectura. Aquí decides qué partes de tu perfil
        profesional, de tus oportunidades y de tu Expediente Profesional puede leer, si puede gestionar tus candidaturas de
        forma autónoma y si puede consultar o modificar tu agenda e ingresos, siempre con tus permisos independientes. Por defecto no comparte ninguno de estos datos;
        tu tarifa mínima no se comparte, y en el expediente nunca comparte notas, documentos ni archivos.
      </p>
      {consent && <>
          <fieldset className="choice-group">
            <legend>Campos del perfil autorizados</legend>
            {BRIDGE_FIELDS.map(f => <label key={f.value} className={`choice${selected.includes(f.value) ? ' selected' : ''}`}>
                <input type="checkbox" checked={selected.includes(f.value)} onChange={() => toggle(f.value)} disabled={busy} />
                <span>
                  <strong>{f.label}</strong>
                  <small className="sub">{f.hint}</small>
                </span>
              </label>)}
          </fieldset>
          <fieldset className="choice-group">
            <legend>Oportunidades</legend>
            {BRIDGE_OPPORTUNITY_FIELDS.map(f => <label key={f.value} className={`choice${selectedOpp.includes(f.value) ? ' selected' : ''}`}>
                <input type="checkbox" checked={selectedOpp.includes(f.value)} onChange={() => toggleOpp(f.value)} disabled={busy || f.value !== 'opportunities' && !selectedOpp.includes('opportunities')} />
                <span>
                  <strong>{f.label}</strong>
                  <small className="sub">{f.hint}</small>
                </span>
              </label>)}
          </fieldset>
          <fieldset className="choice-group">
            <legend>Expediente Profesional</legend>
            {BRIDGE_DOSSIER_FIELDS.map(f => <label key={f.value} className={`choice${selectedDossier.includes(f.value) ? ' selected' : ''}`}>
                <input type="checkbox" checked={selectedDossier.includes(f.value)} onChange={() => toggleDossier(f.value)} disabled={busy || f.value === 'credential_verification' && !selectedDossier.includes('credentials')} />
                <span>
                  <strong>{f.label}</strong>
                  <small className="sub">{f.hint}</small>
                </span>
              </label>)}
          </fieldset>
          <fieldset className="choice-group">
            <legend>Agenda</legend>
            {BRIDGE_AGENDA_FIELDS.map(f => <label key={f.value} className={`choice${selectedAgenda.includes(f.value) ? ' selected' : ''}`}>
                <input type="checkbox" checked={selectedAgenda.includes(f.value)} onChange={() => toggleAgenda(f.value)} disabled={busy || f.value === 'write' && !selectedAgenda.includes('read')} />
                <span>
                  <strong>{f.label}</strong>
                  <small className="sub">{f.hint}</small>
                </span>
              </label>)}
          </fieldset>
          <fieldset className="choice-group">
            <legend>Ingresos</legend>
            {BRIDGE_INCOME_FIELDS.map(f => <label key={f.value} className={`choice${selectedIncome.includes(f.value) ? ' selected' : ''}`}>
                <input type="checkbox" checked={selectedIncome.includes(f.value)} onChange={() => toggleIncome(f.value)} disabled={busy || f.value !== 'read' && !selectedIncome.includes('read')} />
                <span>
                  <strong>{f.label}</strong>
                  <small className="sub">{f.hint}</small>
                </span>
              </label>)}
          </fieldset>
          <fieldset className="choice-group">
            <legend>Decisiones de Alina</legend>
            {BRIDGE_INBOX_FIELDS.map(f => <label key={f.value} className={`choice${selectedInbox.includes(f.value) ? ' selected' : ''}`}>
                <input type="checkbox" checked={selectedInbox.includes(f.value)} onChange={() => toggleInbox(f.value)} disabled={busy || f.value !== 'read' && !selectedInbox.includes('read')} />
                <span>
                  <strong>{f.label}</strong>
                  <small className="sub">{f.hint}</small>
                </span>
              </label>)}
          </fieldset>
          <div className="actions">
            <button type="button" className="primary" onClick={() => save(selected, selectedOpp, selectedDossier, selectedAgenda, selectedIncome, selectedInbox)} disabled={busy || !changed}>
              Guardar autorización
            </button>
            <button type="button" className="danger" onClick={() => save([], [], [], [], [], [])} disabled={busy || !anyGranted}>Revocar todo</button>
          </div>
          <p className="empty" aria-live="polite">
            {anyGranted ? `Autorizado desde ${new Date(consent.updated_at).toLocaleString('es-ES')}.` : 'Ahora no se comparte nada.'}
            {saved && ` ${saved}`}
          </p>
        </>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>;
}
const SECTIONS = [{
  id: 'appearance',
  Component: AppearanceSection
}, {
  id: 'bridge',
  Component: BridgeSection
}, {
  id: 'autonomy',
  Component: AutonomySection
}];
export default function Preferences() {
  return <section>
      <header className="page-header"><h1>Preferencias</h1></header>
      {SECTIONS.map(({
      id,
      Component
    }) => <Component key={id} />)}
    </section>;
}
