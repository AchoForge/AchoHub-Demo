export function initialValues(fields, row) {
  const values = {};
  for (const f of fields) {
    if (row) {
      const v = f.read ? f.read(row) : row[f.name];
      if (f.type === 'checkbox') values[f.name] = v === 1 || v === true;else if (f.type === 'duration') values[f.name] = v != null ? String(v / 60) : '';else values[f.name] = v ?? '';
    } else {
      const d = typeof f.default === 'function' ? f.default() : f.default;
      values[f.name] = f.type === 'checkbox' ? Boolean(d) : d ?? '';
    }
  }
  return values;
}
export function toPayload(fields, values) {
  const payload = {};
  for (const f of fields) {
    const v = values[f.name];
    if (f.type === 'checkbox') payload[f.name] = Boolean(v);else if (v === '' || v == null) payload[f.name] = null;else if (f.type === 'number' || f.type === 'ref') payload[f.name] = Number(v);else if (f.type === 'duration') payload[f.name] = Math.round(Number(String(v).replace(',', '.')) * 60);else payload[f.name] = v;
  }
  return payload;
}
export function changedPayload(fields, values, row) {
  const before = toPayload(fields, initialValues(fields, row));
  const after = toPayload(fields, values);
  const out = {};
  for (const f of fields) if (after[f.name] !== before[f.name]) out[f.name] = after[f.name];
  return out;
}
export function resourceErrorText(err) {
  const details = err?.details && typeof err.details === 'object' ? err.details : {};
  if (details.code === 'stale') return `${err.message}. Vuelve a guardar: solo se enviarán los campos que has cambiado, sobre la versión actual.`;
  if (details.code === 'not_confirmed') return `${err.message}. Vuelve a guardar sin cambiar nada: se repite la misma petición.`;
  const texts = Object.entries(details).filter(([k, v]) => k !== 'code' && typeof v === 'string').map(([, v]) => v);
  return `${err?.message ?? 'Error'}${texts.length ? ` (${texts.join('; ')})` : ''}`;
}
