import { STATUS_LABELS } from '../agenda/model.js';
export function blockedMessage(details) {
  const list = (details?.blockers ?? []).map(b => `${b.label}: ${b.count} ${b.count === 1 ? 'registro' : 'registros'}`).join(', ');
  const tasks = details?.tasks ? ` Sus ${details.tasks} ${details.tasks === 1 ? 'tarea se conserva' : 'tareas se conservan'} sin cambios.` : '';
  return `No se puede eliminar este proyecto porque otros módulos lo usan (${list}). No se ha cambiado nada.${tasks}` + ' Para eliminarlo, primero reasigna o elimina esos registros.';
}
export function deletionState(err) {
  const d = err?.details;
  if (err?.status !== 409 || !d) return null;
  if (d.reason === 'project_has_tasks') return {
    kind: 'confirm',
    tasks: d.tasks ?? []
  };
  if (d.reason === 'project_tasks_changed') return {
    kind: 'changed',
    tasks: d.tasks ?? []
  };
  if (d.reason === 'project_in_use') return {
    kind: 'blocked',
    message: blockedMessage(d)
  };
  return null;
}
export const taskLine = t => [t.title, STATUS_LABELS[t.status] ?? t.status, t.due_date].filter(Boolean).join(' · ');
export function confirmText(count) {
  return count === 1 ? 'Esta tarea se conservará con su historial y sus datos de Agenda; solo dejará de estar vinculada a este proyecto.' : `Estas ${count} tareas se conservarán con su historial y sus datos de Agenda; solo dejarán de estar vinculadas a este proyecto.`;
}
export const confirmButton = count => count === 1 ? 'Desvincular la tarea y eliminar el proyecto' : `Desvincular ${count} tareas y eliminar el proyecto`;
