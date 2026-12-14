import { effectiveEligibility } from './labels.js';
export const SCORE_PRIORITIES = Object.freeze([Object.freeze({
  id: 'critical',
  label: 'Crítica',
  min: 80,
  tone: 'critical'
}), Object.freeze({
  id: 'high',
  label: 'Alta',
  min: 60,
  tone: 'high'
}), Object.freeze({
  id: 'medium',
  label: 'Media',
  min: 40,
  tone: 'medium'
}), Object.freeze({
  id: 'low',
  label: 'Baja',
  min: 0,
  tone: 'low'
})]);
export function scorePriority(score) {
  if (typeof score !== 'number' || !Number.isFinite(score)) return null;
  return SCORE_PRIORITIES.find(p => score >= p.min) ?? SCORE_PRIORITIES[SCORE_PRIORITIES.length - 1];
}
export function priorityText(score) {
  const p = scorePriority(score);
  return p ? `Prioridad ${p.label.toLowerCase()} · ${score}/100` : 'Sin puntuar';
}
export function missionEligibility(job) {
  const id = effectiveEligibility(job);
  const reasons = job.eligibility_reasons ?? [];
  const pick = status => reasons.find(r => r.status === status && r.strength === 'required' && r.kind !== 'note') ?? reasons.find(r => r.status === status && r.kind !== 'note');
  if (id === 'incompatible') return {
    id,
    label: 'Incompatible',
    reason: job.eligibility_override ? job.eligibility_override_note ?? 'Corregida a mano' : pick('unmet')?.label ?? null
  };
  if (id === 'to_verify') return {
    id,
    label: 'Por verificar',
    reason: pick('unknown')?.label ?? null
  };
  const noRequirements = !job.eligibility_override && job.eligibility_basis === 'no_requirements_found';
  return {
    id: 'compatible',
    label: noRequirements ? 'Sin impedimentos detectados' : 'Compatible',
    reason: null
  };
}
export const missionNumber = index => `N.º ${String(index + 1).padStart(2, '0')}`;
export const BOARD_PAGE_SIZE = 24;
export function boardPage(items, page, size = BOARD_PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(0, page), pages - 1);
  return {
    pages,
    current,
    start: current * size,
    items: items.slice(current * size, current * size + size)
  };
}
