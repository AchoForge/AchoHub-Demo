const opts = map => Object.entries(map);
export const PROVENANCE = {
  declared: 'Declarado por mí',
  documented: 'Respaldado por documento',
  estimated: 'Estimado',
  to_verify: 'Pendiente de comprobar'
};
export const BASIS = {
  self_assessed: 'Autoevaluación',
  estimated: 'Estimación',
  certified: 'Acreditado'
};
export const LINK_KINDS = {
  linkedin: 'LinkedIn',
  github: 'GitHub',
  website: 'Página web',
  portfolio: 'Portfolio',
  other: 'Otro'
};
export const ACTIVITY_KINDS = {
  employment: 'Empleo por cuenta ajena',
  self_employed: 'Trabajo por cuenta propia',
  freelance: 'Freelance / encargos',
  internship: 'Prácticas',
  volunteer: 'Voluntariado',
  other: 'Otra actividad'
};
export const ENGAGEMENTS = {
  full_time: 'Jornada completa',
  part_time: 'Media jornada / parcial',
  minijob: 'Minijob',
  working_student: 'Werkstudent',
  temporary: 'Temporal',
  contract: 'Contrato por obra o servicio',
  other: 'Otro'
};
export const WORK_MODES = {
  remote: 'Remoto',
  hybrid: 'Híbrido',
  onsite: 'Presencial'
};
export const EDUCATION_LEVELS = {
  secondary: 'Educación secundaria',
  vocational: 'Formación profesional (Ausbildung)',
  higher_vocational: 'FP superior / Meister / Techniker',
  bachelor: 'Grado / Bachelor',
  master: 'Máster',
  doctorate: 'Doctorado',
  other: 'Otro'
};
export const EDUCATION_STATUSES = {
  completed: 'Completado',
  in_progress: 'En curso',
  incomplete: 'Incompleto'
};
export const CREDENTIAL_KINDS = {
  course: 'Curso realizado',
  certification: 'Certificación obtenida',
  self_study: 'Formación autodidacta'
};
export const DOCUMENT_STATUSES = {
  available: 'Tengo el documento',
  not_available: 'Sin documento disponible',
  unknown: 'Sin indicar'
};
export const EXPIRY_STATES = {
  none: null,
  valid: 'Vigente',
  expired: 'Caducada',
  uncertain: 'Caduca este periodo'
};
export const PROJECT_KINDS = {
  personal: 'Personal',
  professional: 'Profesional (remunerado)',
  collaborative: 'Colaborativo',
  open_source: 'Código abierto',
  academic: 'Académico',
  other: 'Otro'
};
export const PROJECT_STATUSES = {
  idea: 'Idea',
  active: 'Activo',
  paused: 'En pausa',
  completed: 'Terminado',
  archived: 'Archivado'
};
export const SKILL_LEVELS = {
  basic: 'Básico',
  intermediate: 'Intermedio',
  advanced: 'Avanzado',
  expert: 'Experto'
};
export const SKILL_CATEGORIES = {
  programming: 'Programación',
  web_development: 'Desarrollo web',
  automation: 'Automatización',
  manual_testing: 'Testing manual',
  qa: 'QA',
  ai_evaluation: 'Evaluación de IA',
  system_administration: 'Administración de sistemas',
  hardware: 'Hardware',
  networking: 'Redes',
  customer_service: 'Atención al cliente',
  logistics: 'Logística',
  team_management: 'Gestión de equipos',
  product_management: 'Gestión de producto',
  business_analysis: 'Análisis de negocio',
  project_management: 'Gestión de proyectos',
  ai_operations: 'Operaciones de IA',
  game_design: 'Diseño de juegos',
  data_quality: 'Calidad de datos',
  language_services: 'Servicios lingüísticos',
  security_compliance: 'Seguridad y cumplimiento',
  soft_skills: 'Habilidades transversales',
  other: 'Otras competencias'
};
export const CONTRIBUTIONS = {
  unknown: 'Sin determinar',
  independent: 'Ejecución personal autónoma',
  assisted: 'Ejecución asistida (técnica o IA)',
  directed: 'Dirección y validación',
  technology_exposure: 'Tecnología presente en el proyecto'
};
export const TERM_KINDS = {
  label: 'Nombre en el idioma',
  abbreviation: 'Abreviatura',
  synonym: 'Sinónimo exacto',
  related: 'Término relacionado'
};
export const TERM_LANGS = {
  es: 'ES',
  en: 'EN',
  de: 'DE',
  '': 'Neutro'
};
export const TERM_STATUSES = {
  confirmed: 'Confirmado',
  proposed: 'Propuesta pendiente'
};
export const LANGUAGE_LEVELS = {
  A1: 'A1',
  A2: 'A2',
  B1: 'B1',
  B2: 'B2',
  C1: 'C1',
  C2: 'C2',
  native: 'Nativo'
};
export const LANGUAGE_NAMES = {
  es: 'Español',
  en: 'Inglés',
  de: 'Alemán',
  fr: 'Francés',
  it: 'Italiano',
  pt: 'Portugués',
  nl: 'Neerlandés',
  pl: 'Polaco',
  ru: 'Ruso',
  uk: 'Ucraniano',
  tr: 'Turco',
  ar: 'Árabe',
  zh: 'Chino',
  ja: 'Japonés',
  ko: 'Coreano',
  ca: 'Catalán',
  gl: 'Gallego',
  eu: 'Euskera',
  ro: 'Rumano',
  sv: 'Sueco',
  da: 'Danés',
  no: 'Noruego',
  fi: 'Finés',
  cs: 'Checo',
  el: 'Griego',
  hu: 'Húngaro',
  hi: 'Hindi'
};
export const languageName = code => LANGUAGE_NAMES[code] ?? code?.toUpperCase() ?? '';
const MONTHS = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'];
const PARTIAL_DATE_RE = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
export function formatPartialDate(value) {
  const m = PARTIAL_DATE_RE.exec(value ?? '');
  if (!m) return value ?? '';
  const [, y, mo, d] = m;
  if (d) return `${d}.${mo}.${y}`;
  if (mo) return `${MONTHS[Number(mo) - 1] ?? mo} ${y}`;
  return y;
}
export function formatPeriod(start, end, current = false) {
  const a = formatPartialDate(start);
  const b = current ? 'actualidad' : formatPartialDate(end);
  if (a && b) return `${a} – ${b}`;
  if (a) return `desde ${a}`;
  if (b) return current ? 'actualidad' : `hasta ${b}`;
  return '';
}
export function partialDateError(value) {
  const v = String(value ?? '').trim();
  if (!v) return null;
  const m = PARTIAL_DATE_RE.exec(v);
  if (!m) return 'Escribe el año (2019), el mes (2019-04) o la fecha completa (2019-04-12).';
  const [, y, mo, d] = m.map(Number);
  if (y < 1900 || y > 2100) return 'El año debe estar entre 1900 y 2100.';
  if (mo !== undefined && !Number.isNaN(mo) && (mo < 1 || mo > 12)) return 'El mes va de 01 a 12.';
  if (d !== undefined && !Number.isNaN(d)) {
    const date = new Date(Date.UTC(y, mo - 1, d));
    if (date.getUTCDate() !== d || date.getUTCMonth() !== mo - 1) return 'Esa fecha no existe.';
  }
  return null;
}
const provenanceField = {
  name: 'provenance',
  label: 'Fiabilidad',
  type: 'select',
  options: opts(PROVENANCE),
  default: 'declared',
  hint: 'Distingue lo que declaras de lo que puedes acreditar con un documento, lo estimado o lo que aún debes comprobar.'
};
const datesHint = 'Año (2019), mes (2019-04) o fecha completa (2019-04-12). Deja vacío lo que no sepas.';
export const SECTIONS = {
  links: {
    title: 'Enlaces profesionales',
    endpoint: '/api/dossier/links',
    empty: 'Sin enlaces. Añade LinkedIn, GitHub, tu web o tu portfolio.',
    fields: [{
      name: 'kind',
      label: 'Tipo',
      type: 'select',
      options: opts(LINK_KINDS),
      default: 'other'
    }, {
      name: 'label',
      label: 'Texto que se mostrará (opcional)',
      type: 'text',
      max: 120
    }, {
      name: 'url',
      label: 'Dirección',
      type: 'url',
      required: true,
      wide: true,
      hint: 'Solo direcciones web (https://…). Sin dirección se añade https://.'
    }],
    summary: i => ({
      title: i.label || LINK_KINDS[i.kind],
      subtitle: i.url,
      link: i.url
    })
  },
  experiences: {
    title: 'Experiencia laboral',
    endpoint: '/api/dossier/experiences',
    empty: 'Sin experiencias registradas. Cada puesto o actividad se registra por separado.',
    fields: [{
      name: 'role',
      label: 'Cargo',
      type: 'text',
      required: true,
      max: 200
    }, {
      name: 'organization',
      label: 'Empresa u organización',
      type: 'text',
      required: true,
      max: 200
    }, {
      name: 'activity_kind',
      label: 'Tipo de actividad',
      type: 'select',
      options: opts(ACTIVITY_KINDS),
      required: true,
      default: 'employment'
    }, {
      name: 'paid',
      label: '¿Fue remunerada?',
      type: 'tristate',
      hint: 'Solo lo marcado como remunerado cuenta como experiencia laboral pagada.'
    }, {
      name: 'engagement',
      label: 'Tipo de relación laboral',
      type: 'select',
      options: opts(ENGAGEMENTS)
    }, {
      name: 'work_mode',
      label: 'Modalidad',
      type: 'select',
      options: opts(WORK_MODES)
    }, {
      name: 'start_date',
      label: 'Inicio',
      type: 'partial_date',
      hint: datesHint
    }, {
      name: 'end_date',
      label: 'Fin',
      type: 'partial_date',
      hideWhen: 'is_current'
    }, {
      name: 'is_current',
      label: 'Puesto actual',
      type: 'checkbox'
    }, {
      name: 'city',
      label: 'Ciudad',
      type: 'text',
      max: 120
    }, {
      name: 'country',
      label: 'País',
      type: 'text',
      max: 80
    }, {
      name: 'duties',
      label: 'Funciones realizadas',
      type: 'textarea',
      wide: true
    }, {
      name: 'responsibilities',
      label: 'Responsabilidades',
      type: 'textarea',
      wide: true
    }, {
      name: 'tools',
      label: 'Herramientas y tecnologías (separadas por comas)',
      type: 'list',
      wide: true
    }, {
      name: 'achievements',
      label: 'Logros verificables',
      type: 'textarea',
      wide: true,
      hint: 'Solo hechos que puedas sostener; AchoHub no añade cifras ni resultados.'
    }, {
      name: 'skill_links',
      label: 'Competencias adquiridas o usadas',
      type: 'skills',
      wide: true
    }, {
      name: 'notes',
      label: 'Notas',
      type: 'textarea',
      wide: true
    }, provenanceField],
    summary: i => ({
      title: `${i.role} · ${i.organization}`,
      subtitle: [formatPeriod(i.start_date, i.end_date, i.is_current), [i.city, i.country].filter(Boolean).join(', '), WORK_MODES[i.work_mode]].filter(Boolean).join(' · '),
      badges: [ACTIVITY_KINDS[i.activity_kind], i.paid === true ? 'Remunerada' : i.paid === false ? 'No remunerada' : 'Remuneración sin indicar']
    })
  },
  education: {
    title: 'Formación académica',
    endpoint: '/api/dossier/education',
    empty: 'Sin formación registrada.',
    fields: [{
      name: 'programme',
      label: 'Estudios realizados',
      type: 'text',
      required: true,
      max: 200
    }, {
      name: 'institution',
      label: 'Institución',
      type: 'text',
      required: true,
      max: 200
    }, {
      name: 'level',
      label: 'Nivel educativo',
      type: 'select',
      options: opts(EDUCATION_LEVELS)
    }, {
      name: 'status',
      label: 'Estado',
      type: 'select',
      options: opts(EDUCATION_STATUSES),
      required: true,
      default: 'completed'
    }, {
      name: 'qualification',
      label: 'Titulación obtenida',
      type: 'text',
      max: 200,
      showWhen: ['status', 'completed'],
      hint: 'Solo si terminaste y obtuviste el título.'
    }, {
      name: 'start_date',
      label: 'Inicio',
      type: 'partial_date',
      hint: datesHint
    }, {
      name: 'end_date',
      label: 'Fin',
      type: 'partial_date'
    }, {
      name: 'city',
      label: 'Ciudad',
      type: 'text',
      max: 120
    }, {
      name: 'country',
      label: 'País',
      type: 'text',
      max: 80
    }, {
      name: 'description',
      label: 'Descripción',
      type: 'textarea',
      wide: true
    }, {
      name: 'skill_links',
      label: 'Competencias relacionadas',
      type: 'skills',
      wide: true
    }, provenanceField],
    summary: i => ({
      title: `${i.programme} · ${i.institution}`,
      subtitle: [formatPeriod(i.start_date, i.end_date), EDUCATION_LEVELS[i.level]].filter(Boolean).join(' · '),
      badges: [EDUCATION_STATUSES[i.status], i.qualification ? `Título: ${i.qualification}` : 'Sin titulación registrada']
    })
  },
  credentials: {
    title: 'Cursos y certificaciones',
    endpoint: '/api/dossier/credentials',
    empty: 'Sin cursos ni certificaciones. Una certificación solo figura si la registras aquí como tal.',
    fields: [{
      name: 'kind',
      label: 'Tipo',
      type: 'select',
      options: opts(CREDENTIAL_KINDS),
      required: true,
      default: 'course'
    }, {
      name: 'title',
      label: 'Nombre',
      type: 'text',
      required: true,
      max: 200
    }, {
      name: 'issuer',
      label: 'Entidad emisora',
      type: 'text',
      max: 200
    }, {
      name: 'issued_date',
      label: 'Fecha',
      type: 'partial_date',
      hint: datesHint
    }, {
      name: 'expires_date',
      label: 'Caduca',
      type: 'partial_date'
    }, {
      name: 'hours',
      label: 'Horas',
      type: 'number'
    }, {
      name: 'credential_id',
      label: 'Identificador de verificación',
      type: 'text',
      max: 200
    }, {
      name: 'verification_url',
      label: 'Enlace de verificación',
      type: 'url'
    }, {
      name: 'document_status',
      label: 'Documento',
      type: 'select',
      options: opts(DOCUMENT_STATUSES),
      default: 'unknown'
    }, {
      name: 'description',
      label: 'Descripción',
      type: 'textarea',
      wide: true
    }, {
      name: 'skill_links',
      label: 'Competencias relacionadas',
      type: 'skills',
      wide: true
    }, provenanceField],
    summary: i => ({
      title: i.title,
      subtitle: [i.issuer, formatPartialDate(i.issued_date), i.expires_date ? `caduca ${formatPartialDate(i.expires_date)}` : null].filter(Boolean).join(' · '),
      badges: [CREDENTIAL_KINDS[i.kind], EXPIRY_STATES[i.expiry_state], i.document_status === 'not_available' ? 'Sin documento' : null].filter(Boolean)
    })
  },
  projects: {
    title: 'Proyectos',
    endpoint: '/api/dossier/projects',
    empty: 'Sin proyectos. Los proyectos personales demuestran competencias sin contarse como empleo.',
    fields: [{
      name: 'name',
      label: 'Nombre',
      type: 'text',
      required: true,
      max: 200
    }, {
      name: 'kind',
      label: 'Tipo',
      type: 'select',
      options: opts(PROJECT_KINDS),
      required: true,
      default: 'personal'
    }, {
      name: 'status',
      label: 'Estado actual',
      type: 'select',
      options: opts(PROJECT_STATUSES)
    }, {
      name: 'role',
      label: 'Mi papel',
      type: 'text',
      max: 200
    }, {
      name: 'start_date',
      label: 'Inicio',
      type: 'partial_date',
      hint: datesHint
    }, {
      name: 'end_date',
      label: 'Fin',
      type: 'partial_date'
    }, {
      name: 'description',
      label: 'Descripción',
      type: 'textarea',
      wide: true
    }, {
      name: 'goal',
      label: 'Objetivo',
      type: 'textarea',
      wide: true
    }, {
      name: 'technologies',
      label: 'Tecnologías (separadas por comas)',
      type: 'list',
      wide: true
    }, {
      name: 'features',
      label: 'Funcionalidades desarrolladas',
      type: 'textarea',
      wide: true
    }, {
      name: 'problems_solved',
      label: 'Problemas resueltos',
      type: 'textarea',
      wide: true
    }, {
      name: 'results',
      label: 'Resultados demostrables',
      type: 'textarea',
      wide: true,
      hint: 'Solo lo que puedas enseñar o comprobar; sin cifras inventadas.'
    }, {
      name: 'links',
      label: 'Repositorios y demos, uno por línea: «Texto | https://…»',
      type: 'links',
      wide: true
    }, {
      name: 'skill_links',
      label: 'Competencias que demuestra',
      type: 'skills',
      wide: true
    }, provenanceField],
    summary: i => ({
      title: i.name,
      subtitle: [i.role, formatPeriod(i.start_date, i.end_date), (i.technologies ?? []).join(', ')].filter(Boolean).join(' · '),
      badges: [PROJECT_KINDS[i.kind], PROJECT_STATUSES[i.status]].filter(Boolean)
    })
  },
  skills: {
    title: 'Competencias',
    endpoint: '/api/dossier/skills',
    empty: 'El catálogo está vacío. Crea aquí cada competencia una vez y relaciónala con experiencias, proyectos y cursos.',
    fields: [{
      name: 'name',
      label: 'Competencia',
      type: 'text',
      required: true,
      max: 80
    }, {
      name: 'category',
      label: 'Área',
      type: 'select',
      options: opts(SKILL_CATEGORIES),
      default: 'other'
    }, {
      name: 'level',
      label: 'Nivel',
      type: 'select',
      options: opts(SKILL_LEVELS)
    }, {
      name: 'level_basis',
      label: 'Origen del nivel',
      type: 'select',
      options: opts(BASIS),
      showWhen: ['level']
    }, {
      name: 'years',
      label: 'Años (opcional)',
      type: 'number',
      hint: 'Nunca se calculan: escribe solo lo que quieras declarar.'
    }, {
      name: 'years_basis',
      label: 'Origen de los años',
      type: 'select',
      options: opts(BASIS),
      showWhen: ['years']
    }, {
      name: 'terms',
      label: 'Denominaciones y equivalencias',
      type: 'terms',
      wide: true,
      hint: 'Traducciones, abreviaturas y sinónimos exactos de esta misma competencia; lo ambiguo, como término relacionado o propuesta.'
    }, {
      name: 'notes',
      label: 'Notas',
      type: 'textarea',
      wide: true
    }, provenanceField],
    summary: i => ({
      title: i.name,
      subtitle: [termLabels(i.terms), i.level ? `${SKILL_LEVELS[i.level]} (${BASIS[i.level_basis]?.toLowerCase()})` : null, i.years != null ? `${i.years} años (${BASIS[i.years_basis]?.toLowerCase()})` : null, i.evidence?.length ? `Demostrada en: ${i.evidence.map(e => `${e.name}: ${CONTRIBUTIONS[e.contribution] ?? CONTRIBUTIONS.unknown}`).join('; ')}` : 'Sin experiencias, proyectos ni cursos vinculados'].filter(Boolean).join(' · '),
      badges: [SKILL_CATEGORIES[i.category] ?? i.category, proposedBadge(i.terms)]
    })
  },
  languages: {
    title: 'Idiomas',
    endpoint: '/api/dossier/languages',
    empty: 'Sin idiomas registrados.',
    fields: [{
      name: 'code',
      label: 'Idioma',
      type: 'select',
      options: opts(LANGUAGE_NAMES),
      required: true
    }, {
      name: 'level',
      label: 'Nivel (MCER)',
      type: 'select',
      options: opts(LANGUAGE_LEVELS)
    }, {
      name: 'level_basis',
      label: 'Origen del nivel',
      type: 'select',
      options: opts(BASIS),
      showWhen: ['level'],
      hint: 'Un nivel estimado se indica como tal en los CV y en Descubrir.'
    }, {
      name: 'certificate',
      label: 'Certificación (p. ej. Goethe-Zertifikat B2)',
      type: 'text',
      max: 200
    }, {
      name: 'notes',
      label: 'Observaciones',
      type: 'textarea',
      wide: true
    }, provenanceField],
    summary: i => ({
      title: languageName(i.code),
      subtitle: [i.level ? `${LANGUAGE_LEVELS[i.level]} (${BASIS[i.level_basis]?.toLowerCase()})` : 'Nivel sin indicar', i.certificate].filter(Boolean).join(' · '),
      badges: []
    })
  }
};
export function termLabels(terms) {
  const labels = (terms ?? []).filter(t => t.kind === 'label' && t.status === 'confirmed');
  return labels.length ? labels.map(t => `${t.lang.toUpperCase()}: ${t.term}`).join(' · ') : null;
}
const proposedBadge = terms => {
  const n = (terms ?? []).filter(t => t.status === 'proposed').length;
  return n ? `${n} ${n === 1 ? 'propuesta' : 'propuestas'} de término` : null;
};
export function fieldVisible(field, values) {
  if (field.hideWhen && values[field.hideWhen]) return false;
  if (field.showWhen) {
    const [name, equals] = field.showWhen;
    const v = values[name];
    return equals === undefined ? v !== '' && v !== null && v !== undefined : v === equals;
  }
  return true;
}
const linksToText = links => (links ?? []).map(l => l.label ? `${l.label} | ${l.url}` : l.url).join('\n');
export function textToLinks(text) {
  return String(text ?? '').split('\n').map(line => line.trim()).filter(Boolean).map(line => {
    const i = line.lastIndexOf('|');
    return i >= 0 ? {
      label: line.slice(0, i).trim() || null,
      url: line.slice(i + 1).trim()
    } : {
      label: null,
      url: line
    };
  });
}
export const textToList = text => String(text ?? '').split(/[,\n]/).map(s => s.trim()).filter(Boolean);
export function toForm(fields, item = null) {
  const values = {};
  for (const f of fields) {
    const v = item ? item[f.name] : f.default;
    if (f.type === 'checkbox') values[f.name] = Boolean(v);else if (f.type === 'tristate') values[f.name] = v === true ? 'yes' : v === false ? 'no' : '';else if (f.type === 'list') values[f.name] = (v ?? []).join(', ');else if (f.type === 'links') values[f.name] = linksToText(v);else if (f.type === 'skills') values[f.name] = skillLinksOf(item);else if (f.type === 'terms') values[f.name] = (v ?? []).map(t => ({
      term: t.term,
      lang: t.lang ?? '',
      kind: t.kind,
      status: t.status ?? 'confirmed'
    }));else values[f.name] = v == null ? '' : String(v);
  }
  return values;
}
export function skillLinksOf(item) {
  if (item?.skill_links) return item.skill_links.map(l => ({
    skill_id: l.skill_id,
    contribution: l.contribution ?? 'unknown'
  }));
  return (item?.skill_ids ?? []).map(id => ({
    skill_id: id,
    contribution: 'unknown'
  }));
}
export function termsPayload(rows) {
  return (rows ?? []).filter(t => String(t.term ?? '').trim()).map(t => ({
    term: t.term.trim(),
    lang: t.lang || null,
    kind: t.kind,
    status: t.status || 'confirmed'
  }));
}
export function toPayload(fields, values) {
  const body = {};
  for (const f of fields) {
    const visible = fieldVisible(f, values);
    const v = values[f.name];
    if (f.type === 'checkbox') body[f.name] = Boolean(v);else if (f.type === 'tristate') body[f.name] = v === 'yes' ? true : v === 'no' ? false : null;else if (f.type === 'list') body[f.name] = textToList(v);else if (f.type === 'links') body[f.name] = textToLinks(v);else if (f.type === 'skills') body[f.name] = v.map(l => ({
      skill_id: l.skill_id,
      contribution: l.contribution || 'unknown'
    }));else if (f.type === 'terms') body[f.name] = termsPayload(v);else if (!visible || v === '' || v == null) body[f.name] = f.default !== undefined && visible ? f.default : null;else if (f.type === 'number') body[f.name] = Number(String(v).replace(',', '.'));else body[f.name] = typeof v === 'string' ? v.trim() : v;
  }
  return body;
}
export function formErrors(section, fields, values) {
  const errors = {};
  for (const f of fields) {
    if (!fieldVisible(f, values)) continue;
    const v = values[f.name];
    if (f.required && (v === '' || v == null)) errors[f.name] = 'Obligatorio.';
    if (f.type === 'partial_date') {
      const e = partialDateError(v);
      if (e) errors[f.name] = e;
    }
    if (f.type === 'number' && v !== '' && v != null && !Number.isFinite(Number(String(v).replace(',', '.')))) errors[f.name] = 'Escribe un número.';
  }
  const pairs = [['start_date', 'end_date'], ['issued_date', 'expires_date']];
  for (const [a, b] of pairs) {
    const x = values[a];
    const y = values[b];
    if (x && y && !errors[a] && !errors[b] && fieldVisible(fields.find(f => f.name === b) ?? {}, values)) {
      const n = Math.min(x.length, y.length);
      if (y.slice(0, n) < x.slice(0, n)) errors[b] = 'No puede ser anterior al inicio.';
    }
  }
  if (section === 'experiences' && values.activity_kind === 'volunteer' && values.paid === 'yes') errors.paid = 'El voluntariado no se marca como remunerado.';
  for (const [level, basis] of [['level', 'level_basis'], ['years', 'years_basis']]) {
    if (fields.some(f => f.name === basis) && values[level] !== '' && values[level] != null && !values[basis]) {
      errors[basis] = 'Indica si es autoevaluación, estimación o acreditado.';
    }
  }
  return errors;
}
export function suggestedPaid(kind) {
  if (['employment', 'self_employed', 'freelance'].includes(kind)) return 'yes';
  if (kind === 'volunteer') return 'no';
  return '';
}
export function serverFieldErrors(err) {
  const details = err?.details && typeof err.details === 'object' ? err.details : {};
  return Object.fromEntries(Object.entries(details).map(([k, v]) => [k, String(v)]));
}
export const SYNC_GROUPS = {
  languages: {
    label: 'Idiomas',
    target: 'Descubrir → Perfil → Idiomas'
  },
  professional_skills: {
    label: 'Competencias de trabajos remunerados',
    target: 'Competencias usadas en trabajos remunerados'
  },
  personal_project_skills: {
    label: 'Competencias de proyectos personales',
    target: 'Competencias de proyectos personales'
  },
  community_contributions: {
    label: 'Contribuciones de código abierto',
    target: 'Contribuciones a la comunidad'
  }
};
export const languageEntry = l => `${languageName(l.code)} ${l.level ? LANGUAGE_LEVELS[l.level] : 'sin nivel'}${l.approximate ? ' (aprox.)' : ''}`;
export const MOVES = {
  education: {
    button: 'Mover a cursos',
    title: 'Mover a «Cursos y certificaciones»',
    fields: [{
      name: 'kind',
      label: '¿Qué es en «Cursos y certificaciones»?',
      options: Object.entries(CREDENTIAL_KINDS),
      required: true
    }],
    note: 'La titulación, el periodo, el lugar y el estado se conservan en la descripción; las competencias y la fiabilidad se mantienen. Elige «Certificación obtenida» solo si la tienes.'
  },
  credentials: {
    button: 'Mover a formación',
    title: 'Mover a «Formación académica»',
    fields: [{
      name: 'status',
      label: 'Estado',
      options: Object.entries(EDUCATION_STATUSES),
      required: true
    }, {
      name: 'level',
      label: 'Nivel educativo',
      options: Object.entries(EDUCATION_LEVELS)
    }],
    note: 'La entidad emisora pasa a ser la institución (es obligatoria). La caducidad, el identificador, el enlace y las horas se conservan en la descripción; no se añade ninguna titulación.'
  }
};
