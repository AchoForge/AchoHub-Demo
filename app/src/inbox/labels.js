export const AREAS = {
  opportunities: 'Candidaturas',
  clients: 'Clientes',
  platforms: 'Plataformas',
  projects: 'Proyectos',
  dossier: 'Expediente Profesional',
  agenda: 'Agenda',
  incomes: 'Ingresos',
  wallets: 'Bolsas',
  discovery: 'Descubrir',
  mail: 'Correo',
  documents: 'Documentos',
  system: 'Sistema',
  general: 'General'
};
export const CATEGORIES = {
  missing_information: 'Falta información',
  contradictory_information: 'Información contradictoria',
  possible_duplicate: 'Posible duplicado',
  uncertain_identity: 'Identidad dudosa',
  required_confirmation: 'Necesita tu confirmación',
  professional_decision: 'Decisión profesional',
  improvement_proposal: 'Propuesta de mejora administrativa',
  technical_issue: 'Problema técnico persistente',
  other: 'Otro'
};
export const PRIORITIES = {
  urgent: 'Urgente',
  high: 'Alta',
  normal: 'Normal',
  low: 'Baja'
};
export const STATUSES = {
  open: 'Pendiente',
  deferred: 'Aplazada',
  decided: 'Decidida, pendiente de ejecutar',
  resolved: 'Resuelta',
  dismissed: 'Descartada'
};
export const EXECUTION = {
  none: '—',
  pending: 'Pendiente de ejecutar',
  failed: 'La ejecución falló',
  succeeded: 'Ejecutada'
};
export const PROVENANCE = {
  owner_ui: 'Decidido por ti en AchoHub',
  owner_conversation: 'Comunicado por ti en conversación y registrado por Alina'
};
export const ACTIONS = {
  answer: 'Responder',
  delegate: 'Delegar en Alina',
  defer: 'Aplazar',
  dismiss: 'Descartar'
};
export const EVENT_LABELS = {
  reported: 'Alina la registró',
  evidence_added: 'Nueva evidencia',
  updated: 'Alina la actualizó',
  decision_recorded: 'Decisión registrada',
  outcome_recorded: 'Resultado de la ejecución',
  resolved_by_evidence: 'Resuelta por nueva evidencia',
  reopened: 'Reabierta por ti'
};
export const SOURCES = {
  gmail: 'Gmail',
  drive: 'Drive',
  calendar: 'Calendario',
  web: 'Web',
  document: 'Documento',
  conversation: 'Conversación',
  other: 'Otra fuente'
};
export const VIEWS = [{
  id: 'attention',
  label: 'Pendientes',
  status: 'attention'
}, {
  id: 'decided',
  label: 'Pendientes de ejecutar',
  status: 'decided'
}, {
  id: 'deferred',
  label: 'Aplazadas',
  status: 'deferred'
}, {
  id: 'closed',
  label: 'Historial',
  status: 'closed'
}, {
  id: 'all',
  label: 'Todas',
  status: ''
}];
export const PAGE_SIZE = 50;
export function listParams(view, filters = {}, offset = 0) {
  const status = VIEWS.find(v => v.id === view)?.status ?? '';
  return new URLSearchParams({
    limit: String(PAGE_SIZE),
    offset: String(offset),
    ...(status ? {
      status
    } : {}),
    ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v))
  }).toString();
}
export function rangeText(page) {
  if (!page || page.total === 0) return '';
  return `Mostrando ${page.offset + 1}–${page.offset + page.returned} de ${page.total}`;
}
const REF_PAGES = [[/^achohub:opportunity\/(\d+)$/, 'opportunities', 'Oportunidad'], [/^achohub:client\/(\d+)$/, 'clients', 'Cliente'], [/^achohub:platform\/(\d+)$/, 'platforms', 'Plataforma'], [/^achohub:project\/(\d+)$/, 'projects', 'Proyecto'], [/^achohub:dossier\/(?:experiences|education|credentials|projects|skills|languages)\/(\d+)$/, 'dossier', 'Expediente'], [/^achohub:dossier\/(profile|preferences)$/, 'dossier', 'Expediente'], [/^achohub:agenda\/task\/(\d+)$/, 'agenda', 'Tarea'], [/^achohub:income\/(\d+)$/, 'incomes', 'Ingreso'], [/^achohub:wallet\/(\d+)$/, 'wallets', 'Bolsa'], [/^achohub:transfer\/(\d+)$/, 'wallets', 'Transferencia'], [/^achohub:discovery\/job\/(\d+)$/, 'discovery', 'Oferta de Descubrir'], [/^achohub:ai_change\/(\d+)$/, 'ai-changes', 'Cambio de Alina'], [/^achohub:inbox\/exception\/(\d+)$/, 'decisions', 'Decisión']];
export function refLink(ref) {
  for (const [re, page, label] of REF_PAGES) {
    const m = re.exec(ref);
    if (m) return {
      label: /^\d+$/.test(m[1]) ? `${label} #${m[1]}` : `${label} (${m[1] === 'profile' ? 'perfil' : 'preferencias'})`,
      href: `#/${page}`
    };
  }
  return {
    label: String(ref),
    href: null
  };
}
export function ownerActions(status) {
  if (status === 'open') return ['answer', 'delegate', 'defer', 'dismiss'];
  if (status === 'deferred') return ['answer', 'delegate', 'dismiss', 'reopen'];
  if (status === 'decided') return ['outcome', 'answer', 'delegate', 'dismiss'];
  if (status === 'resolved' || status === 'dismissed') return ['reopen'];
  return [];
}
export function actionBody(exception, action, form = {}) {
  const base = {
    action,
    revision: exception.revision
  };
  const text = v => typeof v === 'string' && v.trim() ? v.trim() : undefined;
  if (action === 'answer') return {
    ...base,
    decision: text(form.decision),
    execution: form.noExecution ? 'none' : 'required'
  };
  if (action === 'delegate') return {
    ...base,
    ...(text(form.decision) ? {
      decision: text(form.decision)
    } : {})
  };
  if (action === 'defer') return {
    ...base,
    deferred_until: form.deferredUntil,
    ...(text(form.note) ? {
      note: text(form.note)
    } : {})
  };
  if (action === 'dismiss' || action === 'reopen') return {
    ...base,
    ...(text(form.note) ? {
      note: text(form.note)
    } : {})
  };
  if (action === 'outcome') return {
    ...base,
    result: form.result,
    detail: text(form.detail)
  };
  throw new Error(`Unknown action ${action}`);
}
export function eventText(e) {
  const d = e.data ?? {};
  const who = e.provenance === 'owner_ui' ? 'tú, en AchoHub' : e.provenance === 'owner_conversation' ? 'tú, en conversación (registrado por Alina)' : 'Alina';
  let what = EVENT_LABELS[e.type] ?? e.type;
  if (e.type === 'evidence_added') what += ` (${d.count ?? 0}${d.after_close ? ', después del cierre' : ''})`;
  if (e.type === 'decision_recorded' && d.decision) what += `: ${ACTIONS[d.decision.action] ?? d.decision.action}${d.superseded ? ' (sustituye a la anterior)' : ''}`;
  if (e.type === 'outcome_recorded') what += `: ${d.result === 'succeeded' ? 'correcta' : 'fallida'}${d.detail ? ` · ${d.detail}` : ''}`;
  if (e.type === 'updated' && Array.isArray(d.fields)) what += ` (${d.fields.join(', ')})`;
  return `${what} · ${who}`;
}
export const countsText = c => c ? `${c.needs_attention} pendiente${c.needs_attention === 1 ? '' : 's'} · ${c.pending_execution} pendiente${c.pending_execution === 1 ? '' : 's'} de ejecutar` + `${c.execution_failed ? ` (${c.execution_failed} con fallo)` : ''} · ${c.by_status.deferred} aplazada${c.by_status.deferred === 1 ? '' : 's'}` : '';
