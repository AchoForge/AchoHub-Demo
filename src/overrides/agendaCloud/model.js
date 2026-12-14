/**
 * Demo stand-in for the Agenda's cloud helpers. The demo has no cloud agenda: tasks live in the simulated backend, so
 * only the request keys, the write headers and the handling of a possible duplicate or a stale edit remain.
 */
export function newRequestKey(random = () => Math.random()) {
  const part = () => Math.floor(random() * 0x100000000).toString(16).padStart(8, '0');
  return `ui:${part()}${part()}${part()}`;
}

export function writeHeaders({ version, requestKey } = {}) {
  const h = {};
  if (Number.isInteger(version) && version > 0) h['x-achohub-expected-version'] = String(version);
  if (requestKey) h['x-achohub-request-key'] = requestKey;
  return h;
}

export function cloudErrorOf(err) {
  const d = err?.details ?? {};
  if (d.duplicate === 'possible_duplicate' || d.code === 'possible_duplicate') return { kind: 'duplicate', candidates: d.candidates ?? '' };
  if (d.code === 'stale') return { kind: 'stale', current: d.current ?? null };
  return { kind: null };
}

const FIELD_LABELS = { title: 'Título', status: 'Estado', priority: 'Prioridad', category: 'Categoría', due_date: 'Fecha', due_time: 'Hora', description: 'Descripción' };

export function staleDiff(mine, current) {
  if (!current) return [];
  const cur = { ...current, due_date: current.due?.date ?? current.due_date ?? null, due_time: current.due?.time ?? current.due_time ?? null };
  return Object.keys(FIELD_LABELS).filter((k) => k in mine && (mine[k] ?? null) !== (cur[k] ?? null))
    .map((k) => ({ field: k, label: FIELD_LABELS[k], mine: mine[k] ?? null, current: cur[k] ?? null }));
}
