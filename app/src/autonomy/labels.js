export const AUTONOMY_AREAS = [{
  id: 'opportunities',
  label: 'Candidaturas',
  hint: 'Oportunidades, su etapa y su cronología (incluye archivar y restaurar).'
}, {
  id: 'clients',
  label: 'Clientes',
  hint: 'Crear y modificar clientes.'
}, {
  id: 'platforms',
  label: 'Plataformas',
  hint: 'Crear y modificar plataformas (incluye desactivarlas).'
}, {
  id: 'projects',
  label: 'Proyectos',
  hint: 'Crear y modificar proyectos.'
}, {
  id: 'dossier',
  label: 'Expediente Profesional',
  hint: 'Registros, perfil y preferencias; además necesita el grupo de lectura de cada parte.'
}, {
  id: 'agenda',
  label: 'Agenda',
  hint: 'Crear, modificar, completar, cancelar y reabrir tareas mediante AchoBridge.'
}, {
  id: 'wallet_creation',
  label: 'Creación de bolsas vacías',
  hint: 'Solo crear o reutilizar bolsas vacías; vincular ingresos sigue pidiendo tu confirmación.'
}];
export const AUTONOMY_LEVELS = [{
  value: 0,
  label: '0 · Observar',
  hint: 'Alina solo consulta lo que tiene autorizado. AchoHub rechaza sus escrituras.'
}, {
  value: 1,
  label: '1 · Proponer',
  hint: 'Alina propone el cambio en la conversación y tú lo haces en AchoHub. AchoHub rechaza sus escrituras.'
}, {
  value: 2,
  label: '2 · Supervisada',
  hint: 'Alina puede hacer los cambios rutinarios que ya permite el permiso, con evidencia, y te informa agrupando los cambios.'
}, {
  value: 3,
  label: '3 · Delegada',
  hint: 'Mismos permisos que Supervisada; solo cambia el modo de informar. Hasta que se actualice el complemento de Alina, su forma de informar no cambia.'
}];
export const PAUSE_LABEL = 'Pausar escrituras administrativas de Alina en AchoHub';
export const PAUSE_SCOPE_TEXT = 'La pausa bloquea solo las escrituras de AchoBridge en las siete áreas de esta lista (incluida la creación de bolsas vacías). ' + 'No afecta a las importaciones de ingresos, las transferencias ni la vinculación de ingresos, que siguen necesitando tu permiso y tu confirmación explícita; ' + 'para detenerlas, retira esos permisos de Ingresos. Tampoco afecta a Gmail, Drive, la preparación de documentos, los clientes directos de la Agenda en la nube ' + 'ni a lo demás que Alina haga en ChatGPT. Tú puedes seguir editando todo en AchoHub.';
export const REASON_LABELS = {
  consent_required: 'Sin permiso en AchoBridge',
  policy_paused: 'En pausa',
  policy_blocked: 'Bloqueada por el nivel',
  policy_unavailable: 'Política no disponible',
  token_required: 'Falta el token de la API'
};
const levelLabel = v => AUTONOMY_LEVELS.find(l => l.value === v)?.label ?? '—';
export function draftFrom(policy) {
  if (!policy?.ok) return null;
  return Object.fromEntries(AUTONOMY_AREAS.map(a => [a.id, policy.levels[a.id]]));
}
export function isDirty(policy, draft) {
  if (!draft) return false;
  if (!policy?.ok) return true;
  return AUTONOMY_AREAS.some(a => policy.levels[a.id] !== draft[a.id]);
}
export function policyBody(policy, levels, paused) {
  return {
    revision: Number.isInteger(policy?.revision) ? policy.revision : 0,
    paused: Boolean(paused),
    levels: Object.fromEntries(AUTONOMY_AREAS.map(a => [a.id, Number(levels[a.id])]))
  };
}
export function effectiveText(state) {
  if (!state) return '';
  const effective = `Nivel efectivo: ${levelLabel(state.effective_level)}`;
  if (state.can_write) return `${effective}. Puede escribir.`;
  const reason = REASON_LABELS[state.denial_reason] ?? 'Bloqueada';
  return `${effective}. No puede escribir: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}.`;
}
export const storedDiffers = state => Boolean(state && state.configured_level !== null && state.configured_level !== state.effective_level);
export function historyText(entry) {
  const parts = [];
  if (!entry.previous || !entry.previous.levels) {
    if (entry.source === 'migration') parts.push('Configuración inicial a partir de los permisos vigentes');else parts.push(entry.revision > 1 || entry.previous ? 'Política restablecida (estaba ausente o dañada)' : 'Configuración creada');
  } else {
    if (entry.previous.paused !== entry.paused) parts.push(entry.paused ? 'Pausa activada' : 'Pausa desactivada');
    for (const a of AUTONOMY_AREAS) {
      const before = entry.previous.levels?.[a.id];
      const after = entry.levels?.[a.id];
      if (before !== after) parts.push(`${a.label}: ${levelLabel(before)} → ${levelLabel(after)}`);
    }
  }
  return parts.join('; ') || 'Sin cambios';
}
