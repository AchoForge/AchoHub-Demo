export const SCOPE_LABELS = {
  germany: 'Alemania',
  europe: 'Remoto Europa',
  worldwide: 'Remoto mundial',
  us_only: 'Solo EE. UU.',
  other_country: 'Otros países',
  unknown: 'País desconocido'
};
export const REMOTE_LABELS = {
  remote: 'Remoto',
  hybrid: 'Híbrido',
  onsite: 'Presencial',
  unknown: 'Modalidad desconocida'
};
export const EMPLOYMENT_LABELS = {
  freelance: 'Freelance',
  contract: 'Contrato / proyecto',
  part_time: 'Tiempo parcial',
  full_time: 'Tiempo completo',
  temporary: 'Temporal',
  internship: 'Prácticas',
  unknown: 'Desconocido'
};
export const STATUS_LABELS = {
  new: 'Nueva',
  seen: 'Vista',
  saved: 'Guardada',
  discarded: 'Descartada',
  promoted: 'En Oportunidades'
};
export const PERIOD_LABELS = {
  hour: 'h',
  day: 'día',
  week: 'semana',
  month: 'mes',
  year: 'año',
  unknown: ''
};
export const ELIGIBILITY_LABELS = {
  compatible: 'Compatible',
  to_verify: 'Por verificar',
  incompatible: 'Incompatible'
};
export const PAY_KIND_LABELS = {
  hourly: 'Por hora trabajada',
  hourly_advertised: 'Tarifa por hora anunciada o equivalente',
  per_task: 'Por tarea o entregable',
  daily: 'Por día',
  weekly: 'Por semana',
  monthly: 'Mensual',
  yearly: 'Anual',
  unknown: 'Sin indicar'
};
export const effectiveEmployment = j => j.employment_effective ?? j.employment_type;
export const effectiveEligibility = j => j.eligibility_override ?? j.eligibility ?? 'to_verify';
export function salaryText(j) {
  if (!j.salary_min && !j.salary_max) return '—';
  const range = j.salary_min && j.salary_max && j.salary_min !== j.salary_max ? `${j.salary_min}–${j.salary_max}` : j.salary_max ?? j.salary_min;
  const period = PERIOD_LABELS[j.salary_period];
  return `${j.salary_confidence === 'estimate' ? '≈ ' : ''}${range} ${j.salary_currency ?? ''}${period ? ` / ${period}` : ''}`.trim();
}
export const payNotGuaranteed = j => j.pay_conditional === 1 || j.pay_kind === 'hourly_advertised' || j.pay_kind === 'per_task';
