export const STAGE_OPTIONS = [['saved', 'Guardada (por presentar)'], ['applied', 'Candidatura enviada'], ['screening', 'En revisión'], ['assessment', 'Prueba / test'], ['interview', 'Entrevista'], ['offer', 'Oferta'], ['onboarding', 'Onboarding'], ['accepted', 'Aceptada'], ['rejected', 'Rechazada'], ['withdrawn', 'Retirada'], ['archived', 'Archivada']];
export const EVENT_OPTIONS = [['note', 'Nota'], ['applied', 'Candidatura'], ['message', 'Mensaje'], ['assessment', 'Prueba'], ['interview', 'Entrevista'], ['offer', 'Oferta'], ['onboarding', 'Onboarding'], ['accepted', 'Aceptación'], ['rejected', 'Rechazo'], ['withdrawn', 'Retirada'], ['follow_up', 'Seguimiento'], ['document', 'Documento'], ['other', 'Otro']];
const STAGE_STATUS = {
  saved: 'new',
  applied: 'applied',
  screening: 'applied',
  assessment: 'interview',
  interview: 'interview',
  offer: 'offer',
  onboarding: 'offer',
  accepted: 'won',
  rejected: 'rejected',
  withdrawn: 'archived',
  archived: 'archived'
};
const STATUS_STAGE = {
  new: 'saved',
  applied: 'applied',
  interview: 'interview',
  offer: 'offer',
  won: 'accepted',
  rejected: 'rejected',
  archived: 'archived'
};
export function effectiveStage(row) {
  if (row?.stage && STAGE_STATUS[row.stage] === row.status) return row.stage;
  return STATUS_STAGE[row?.status] ?? 'saved';
}
const label = (options, value) => options.find(([v]) => v === value)?.[1] ?? value;
export const stageLabel = value => label(STAGE_OPTIONS, value);
export const eventLabel = value => value === 'stage_change' ? 'Cambio de etapa' : label(EVENT_OPTIONS, value);
export const ENTITY_LABELS = {
  opportunity: 'Oportunidad',
  opportunity_event: 'Entrada del historial',
  client: 'Cliente',
  platform: 'Plataforma',
  project: 'Proyecto',
  dossier_experience: 'Experiencia',
  dossier_education: 'Formación',
  dossier_credential: 'Curso o certificación',
  dossier_project: 'Proyecto del expediente',
  dossier_skill: 'Competencia',
  dossier_language: 'Idioma',
  dossier_profile: 'Expediente',
  dossier_preferences: 'Expediente'
};
export const DOSSIER_SECTION_OF = {
  dossier_experience: 'experiences',
  dossier_education: 'education',
  dossier_credential: 'credentials',
  dossier_project: 'projects',
  dossier_skill: 'skills',
  dossier_language: 'languages'
};
export const DOSSIER_FIELD_LABELS = {
  skill_ids: 'Competencias (ids)',
  skill_links: 'Competencias y alcance',
  terms: 'Denominaciones y equivalencias',
  archived: 'Archivado',
  headline: 'Titular',
  summary: 'Descripción profesional',
  work_modes: 'Modalidad de trabajo',
  availability: 'Disponibilidad',
  preferred_employment: 'Tipos de contrato preferidos',
  client_id: 'Cliente (id)',
  platform_id: 'Plataforma (id)',
  project_id: 'Proyecto (id)',
  notes: 'Notas',
  used_by: 'Usada en otros elementos',
  languages: 'Idiomas que acredita'
};
export const SOURCE_LABELS = {
  alina: 'Alina',
  chatgpt: 'ChatGPT',
  achohub: 'AchoHub'
};
export function changeRows(change) {
  const before = change.before ?? {};
  const after = change.after ?? {};
  const keys = [...new Set([...Object.keys(after), ...Object.keys(before)])];
  return keys.map(field => ({
    field,
    before: before[field] ?? null,
    after: after[field] ?? null
  }));
}
