/**
 * Opportunities, their timeline and Alina's change log (ADR 0050 contract): owner routes used by the original pages and
 * the AchoBridge routes the simulated Alina uses. Every AI write logs before/after values, source and reason, and the
 * owner can revert it from «Cambios de Alina».
 */
import { HttpError, byId, insert, invalid, isDate, isoOf, notFound, parseId, removeWhere, route, sqlNow, table, today, validate } from './core.js';
import { FIELDS, listRows } from './crud.js';
import { authorizeWrite } from './policy.js';

export const STAGE_STATUS = {
  saved: 'new', applied: 'applied', screening: 'applied', assessment: 'interview', interview: 'interview', offer: 'offer',
  onboarding: 'offer', accepted: 'won', rejected: 'rejected', withdrawn: 'archived', archived: 'archived',
};
const STATUS_STAGE = { new: 'saved', applied: 'applied', interview: 'interview', offer: 'offer', won: 'accepted', rejected: 'rejected', archived: 'archived' };
export const STAGE_NAMES_ES = {
  saved: 'Guardada', applied: 'Candidatura enviada', screening: 'En revisión', assessment: 'Prueba', interview: 'Entrevista', offer: 'Oferta',
  onboarding: 'Onboarding', accepted: 'Aceptada', rejected: 'Rechazada', withdrawn: 'Retirada', archived: 'Archivada',
};
const EVENT_TYPES = ['note', 'applied', 'message', 'assessment', 'interview', 'offer', 'onboarding', 'accepted', 'rejected', 'withdrawn', 'follow_up', 'document', 'other'];

export function effectiveStage(row) {
  if (row?.stage && STAGE_STATUS[row.stage] === row.status) return row.stage;
  return STATUS_STAGE[row?.status] ?? 'saved';
}
function stageAndStatus(input, current) {
  if (input.stage != null) return { stage: input.stage, status: STAGE_STATUS[input.stage] };
  if (input.status != null) {
    const keep = current && STAGE_STATUS[effectiveStage(current)] === input.status;
    return { stage: keep ? effectiveStage(current) : STATUS_STAGE[input.status], status: input.status };
  }
  if (!current) return { stage: 'saved', status: 'new' };
  return null;
}

const KINDS = {
  opportunity: { table: 'opportunities', label: 'title', fields: FIELDS.opportunities },
  client: { table: 'clients', label: 'name', fields: FIELDS.clients },
  platform: { table: 'platforms', label: 'name', fields: (({ wallet_id, transfer_wallet_id, final_wallet_id, ...f }) => f)(FIELDS.platforms) },
  project: { table: 'projects', label: 'name', fields: FIELDS.projects },
};
const AREA_OF = { opportunity: 'opportunities', client: 'clients', platform: 'platforms', project: 'projects' };
const same = (a, b) => (a ?? null) === (b ?? null);
const pick = (row, keys) => Object.fromEntries(keys.map((k) => [k, row[k] ?? null]));

// ---- AI change log --------------------------------------------------------------------------------------------------

/** meta: { actor: 'owner' } or { actor: 'ai', source, reason, request_key }. Returns the change id (null for the owner). */
export function logAiChange(meta, { entity, entityId, action, before, after, parentId = null }) {
  if (meta.actor !== 'ai') return null;
  const row = insert('ai_changes', {
    actor: 'ai', source: meta.source ?? 'alina', reason: meta.reason ?? null, entity, entity_id: entityId, action,
    before: before ?? null, after: after ?? null, request_key: meta.request_key ?? null, parent_id: parentId, created_at: sqlNow(),
    reverted_at: null, revert_note: null,
  });
  return row.id;
}

function replay(meta, entity) {
  if (meta.actor !== 'ai' || !meta.request_key) return null;
  return table('ai_changes').find((c) => c.request_key === meta.request_key && c.entity === entity) ?? null;
}

function checkMeta(meta) {
  if (meta.actor !== 'ai') return meta;
  if (typeof meta.reason !== 'string' || !meta.reason.trim()) invalid({ reason: 'reason is required (≤ 500 characters)' });
  return meta;
}

// ---- management service ------------------------------------------------------------------------------------------

function prepare(kind, input, current) {
  const { fields } = KINDS[kind];
  const data = validate(fields, input ?? {}, { partial: Boolean(current) });
  if (kind === 'opportunity') {
    const sync = stageAndStatus(data, current);
    if (sync) Object.assign(data, sync);
  }
  return data;
}

export function createRecord(kind, input, meta) {
  checkMeta(meta);
  const replayed = replay(meta, kind);
  if (replayed) return { record: byId(KINDS[kind].table, replayed.entity_id), change_id: replayed.id, created: false, replayed: true };
  const data = prepare(kind, input, null);
  const at = sqlNow();
  const record = insert(KINDS[kind].table, { ...data, created_at: at, updated_at: at });
  const changeId = logAiChange(meta, { entity: kind, entityId: record.id, action: 'create', before: null, after: pick(record, Object.keys(data)) });
  return { record, change_id: changeId, created: true, replayed: false };
}

export function updateRecord(kind, id, input, meta, { stageEvent = true, parentId = null } = {}) {
  checkMeta(meta);
  const current = byId(KINDS[kind].table, id);
  if (!current) throw notFound(kind === 'opportunity' ? 'Opportunity' : kind[0].toUpperCase() + kind.slice(1));
  const data = prepare(kind, input, current);
  const keys = Object.keys(data).filter((k) => !same(data[k], current[k]));
  if (!keys.length) return { record: current, changed: {}, change_id: null };
  const before = pick(current, keys);
  const previousStage = effectiveStage(current);
  Object.assign(current, data, { updated_at: sqlNow() });
  const after = pick(current, keys);
  if (kind === 'opportunity' && stageEvent && keys.includes('stage')) {
    insertEvent(id, { type: 'stage_change', occurred_on: today(), stage: current.stage,
      title: `Etapa: ${STAGE_NAMES_ES[previousStage]} → ${STAGE_NAMES_ES[current.stage]}`, details: meta.reason ?? null }, meta);
  }
  const changeId = logAiChange(meta, { entity: kind, entityId: id, action: 'update', before, after, parentId });
  return { record: current, changed: Object.fromEntries(keys.map((k) => [k, { from: before[k], to: after[k] }])), change_id: changeId };
}

// ---- timeline -------------------------------------------------------------------------------------------------------

function insertEvent(opportunityId, e, meta) {
  return insert('opportunity_events', {
    opportunity_id: opportunityId, type: e.type, occurred_on: e.occurred_on, title: e.title, details: e.details ?? null,
    evidence_url: e.evidence_url ?? null, evidence_ref: e.evidence_ref ?? null, stage: e.stage ?? null,
    actor: meta.actor === 'ai' ? 'ai' : 'owner', source: meta.actor === 'ai' ? (meta.source ?? 'alina') : 'achohub', created_at: sqlNow(),
  });
}

export const eventView = (r) => ({
  id: r.id, opportunity_id: r.opportunity_id, type: r.type, occurred_on: r.occurred_on, title: r.title, details: r.details, evidence_url: r.evidence_url,
  evidence_ref: r.evidence_ref, stage: r.stage, actor: r.actor, source: r.source, created_at: isoOf(r.created_at),
});

function validateEvent(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new HttpError(400, 'Body must be a JSON object');
  const allowed = ['type', 'occurred_on', 'title', 'details', 'evidence_url', 'evidence_ref', 'stage'];
  const errors = {};
  for (const k of Object.keys(input)) if (!allowed.includes(k)) errors[k] = 'Unknown field';
  const text = (k, max, required = false) => {
    const v = input[k];
    if (v == null || v === '') { if (required) errors[k] = `${k} is required`; return null; }
    if (typeof v !== 'string' || v.trim().length > max) { errors[k] = `${k} must be text of at most ${max} characters`; return null; }
    return v.trim() || null;
  };
  const out = {
    type: input.type, occurred_on: input.occurred_on ?? today(), title: text('title', 300, true), details: text('details', 5000),
    evidence_ref: text('evidence_ref', 300), evidence_url: null, stage: input.stage ?? null,
  };
  if (!EVENT_TYPES.includes(out.type)) errors.type = `type must be one of ${EVENT_TYPES.join(', ')}`;
  if (!isDate(out.occurred_on)) errors.occurred_on = 'occurred_on must be a date (YYYY-MM-DD)';
  if (out.stage !== null && !STAGE_STATUS[out.stage]) errors.stage = 'Unknown stage';
  if (input.evidence_url) {
    if (!/^https?:\/\/[^\s]+$/i.test(String(input.evidence_url))) errors.evidence_url = 'evidence_url must be an http(s) address';
    else out.evidence_url = String(input.evidence_url);
  }
  if (Object.keys(errors).length) invalid(errors);
  return out;
}

export function addEvent(opportunityId, input, meta) {
  checkMeta(meta);
  const replayed = replay(meta, 'opportunity_event');
  if (replayed) {
    const ev = byId('opportunity_events', replayed.entity_id);
    return { event: ev ? eventView(ev) : null, change_id: replayed.id, created: false, replayed: true, stage_changed: false, stage: effectiveStage(byId('opportunities', opportunityId)) };
  }
  const current = byId('opportunities', opportunityId);
  if (!current) throw notFound('Opportunity');
  const e = validateEvent(input);
  const ev = insertEvent(opportunityId, e, meta);
  const changeId = logAiChange(meta, { entity: 'opportunity_event', entityId: ev.id, action: 'create', before: null,
    after: { opportunity_id: opportunityId, ...pick(ev, ['type', 'occurred_on', 'title', 'details', 'evidence_url', 'evidence_ref', 'stage']) } });
  let stageChanged = false;
  if (e.stage && e.stage !== effectiveStage(current)) {
    updateRecord('opportunity', opportunityId, { stage: e.stage }, meta, { stageEvent: false, parentId: changeId });
    stageChanged = true;
  }
  return { event: eventView(ev), change_id: changeId, created: true, replayed: false, stage_changed: stageChanged, stage: effectiveStage(current) };
}

export const eventsOf = (opportunityId) => table('opportunity_events').filter((e) => e.opportunity_id === opportunityId)
  .sort((a, b) => (a.occurred_on < b.occurred_on ? 1 : a.occurred_on > b.occurred_on ? -1 : b.id - a.id)).map(eventView);

// ---- change log views ------------------------------------------------------------------------------------------------

const DOSSIER_TABLE = {
  dossier_experience: 'dossier_experiences', dossier_education: 'dossier_education', dossier_credential: 'dossier_credentials',
  dossier_project: 'dossier_projects', dossier_skill: 'dossier_skills', dossier_language: 'dossier_languages',
};
let dossierReverter = null;
export const setDossierReverter = (fn) => { dossierReverter = fn; };

export function changeView(c) {
  let label = null;
  let exists = false;
  if (c.entity === 'opportunity_event') {
    const ev = byId('opportunity_events', c.entity_id);
    exists = Boolean(ev);
    const opp = ev ? byId('opportunities', ev.opportunity_id) : null;
    label = ev ? `${opp?.title ?? 'Oportunidad'} · ${ev.title}` : c.after?.title ?? null;
  } else if (KINDS[c.entity]) {
    const r = byId(KINDS[c.entity].table, c.entity_id);
    exists = Boolean(r);
    label = r?.[KINDS[c.entity].label] ?? null;
  } else if (DOSSIER_TABLE[c.entity]) {
    const r = byId(DOSSIER_TABLE[c.entity], c.entity_id);
    exists = Boolean(r);
    label = r ? (r.title ?? r.name ?? r.programme ?? r.language ?? null) : null;
  } else if (c.entity === 'dossier_profile' || c.entity === 'dossier_preferences') {
    exists = true;
    label = c.entity === 'dossier_profile' ? 'Perfil profesional' : 'Preferencias laborales';
  }
  return {
    id: c.id, at: isoOf(c.created_at), actor: c.actor, source: c.source, reason: c.reason, entity: c.entity, entity_id: c.entity_id,
    entity_label: label, entity_exists: exists, action: c.action, before: c.before, after: c.after, parent_id: c.parent_id,
    reverted_at: isoOf(c.reverted_at), revert_note: c.revert_note,
  };
}

export function listChanges(query, scope = null) {
  let rows = table('ai_changes');
  if (scope) rows = rows.filter((c) => scope.includes(c.entity));
  if (query.entity) rows = rows.filter((c) => c.entity === query.entity);
  if (query.entity_id) rows = rows.filter((c) => String(c.entity_id) === String(query.entity_id));
  if (query.state) {
    if (!['active', 'reverted'].includes(query.state)) invalid({ state: 'state must be active or reverted' });
    rows = rows.filter((c) => (query.state === 'reverted' ? c.reverted_at : !c.reverted_at));
  }
  const limit = Math.min(Math.max(Number(query.limit ?? 50) || 50, 1), 200);
  const offset = Math.max(Number(query.offset ?? 0) || 0, 0);
  const sorted = [...rows].sort((a, b) => b.id - a.id);
  return { total: rows.length, offset, limit, items: sorted.slice(offset, offset + limit).map(changeView) };
}

export function revertChange(changeId, { force = false } = {}) {
  const row = byId('ai_changes', changeId);
  if (!row) throw notFound('Change');
  if (row.reverted_at) throw new HttpError(409, 'This change was already reverted', { reason: 'already_reverted' });
  const owner = { actor: 'owner' };
  let result;
  if (DOSSIER_TABLE[row.entity] || row.entity === 'dossier_profile' || row.entity === 'dossier_preferences') {
    result = dossierReverter(row, { force });
  } else if (row.entity === 'opportunity_event') {
    removeWhere('opportunity_events', (e) => e.id === row.entity_id);
    result = { removed_event: row.entity_id };
  } else if (row.action === 'create') {
    const current = byId(KINDS[row.entity].table, row.entity_id);
    if (!current) throw new HttpError(409, 'The record no longer exists', { reason: 'gone' });
    const archive = { opportunity: { stage: 'archived' }, platform: { active: 0 }, project: { status: 'cancelled' } }[row.entity];
    if (!archive) throw new HttpError(409, 'A client created by the AI is not deleted automatically; delete it from Clientes if it is wrong', { reason: 'manual_delete' });
    result = updateRecord(row.entity, row.entity_id, archive, owner);
  } else {
    const current = byId(KINDS[row.entity].table, row.entity_id);
    if (!current) throw new HttpError(409, 'The record no longer exists', { reason: 'gone' });
    const before = row.before ?? {};
    const after = row.after ?? {};
    const conflicts = Object.keys(after).filter((k) => !same(current[k], after[k]));
    if (conflicts.length && !force) {
      throw new HttpError(409, 'These fields changed after the AI change; revert with force to overwrite them', { reason: 'conflict', fields: conflicts.join(', ') });
    }
    const restore = { ...before };
    if (row.entity === 'opportunity' && restore.stage) delete restore.status;
    result = updateRecord(row.entity, row.entity_id, restore, owner);
  }
  row.reverted_at = sqlNow();
  return { change: changeView(row), result };
}

// ---- routes -------------------------------------------------------------------------------------------------------

const RECORD_KINDS = { clients: 'client', platforms: 'platform', projects: 'project' };
const BRIDGE_FIELDS = {
  client: ['name', 'company', 'email', 'phone', 'vat_id', 'address', 'country', 'notes'],
  platform: ['name', 'website', 'active', 'notes'],
  project: ['name', 'client_id', 'status', 'billing_type', 'rate', 'currency', 'start_date', 'end_date', 'notes'],
};

/** Body of a bridge write → { data, meta }. reason/via/request_key are metadata, never record fields. */
function bridgeMeta(body, { needsKey = false } = {}) {
  const { reason, via, request_key: requestKey, ...data } = body ?? {};
  if (needsKey && !(typeof requestKey === 'string' && /^[A-Za-z0-9._:-]{8,100}$/.test(requestKey))) invalid({ request_key: 'request_key is required (8–100 of A-Z a-z 0-9 . _ : -)' });
  return { data, meta: { actor: 'ai', source: via === 'chatgpt' ? 'chatgpt' : 'alina', reason, request_key: requestKey ?? null } };
}
const manageConsent = { group: 'opportunity_fields', value: 'manage', name: 'opportunities_manage' };

export function opportunityRecord(o) {
  return {
    ref: `achohub:opportunity/${o.id}`, id: o.id, title: o.title, company: o.company, status: o.status, stage: effectiveStage(o), url: o.url,
    source: o.source, applied_at: o.applied_at, next_action: { text: o.next_action, date: o.next_action_date },
    rate: { type: o.rate_type, amount: o.rate, currency: o.currency }, location: o.location, remote: o.remote, notes: o.notes,
    created_at: isoOf(o.created_at), updated_at: isoOf(o.updated_at),
  };
}

export function registerApplications() {
  // Owner routes of the Oportunidades page (generic resource contract) — stage and status together.
  route('GET', '/api/opportunities', (req) => listRows('opportunities', req.query));
  route('GET', '/api/opportunities/:id', (req) => {
    const o = byId('opportunities', parseId(req.params.id));
    if (!o) throw notFound('Opportunity');
    return o;
  });
  route('POST', '/api/opportunities', (req) => createRecord('opportunity', req.body, { actor: 'owner' }).record, { status: 201 });
  route('PATCH', '/api/opportunities/:id', (req) => updateRecord('opportunity', parseId(req.params.id), req.body, { actor: 'owner' }).record);
  route('DELETE', '/api/opportunities/:id', (req) => {
    const id = parseId(req.params.id);
    if (!byId('opportunities', id)) throw notFound('Opportunity');
    removeWhere('opportunities', (o) => o.id === id);
    removeWhere('opportunity_events', (e) => e.opportunity_id === id);
    for (const t of table('tasks')) if (t.opportunity_id === id) t.opportunity_id = null;
    for (const j of table('discovery_jobs')) if (j.opportunity_id === id) j.opportunity_id = null;
  });

  route('GET', '/api/applications/opportunities/:id/events', (req) => {
    const id = parseId(req.params.id);
    if (!byId('opportunities', id)) throw notFound('Opportunity');
    return { opportunity_id: id, items: eventsOf(id) };
  });
  route('POST', '/api/applications/opportunities/:id/events', (req) => addEvent(parseId(req.params.id), req.body, { actor: 'owner' }), { status: 201 });
  route('DELETE', '/api/applications/events/:id', (req) => {
    const id = parseId(req.params.id);
    if (!byId('opportunity_events', id)) throw notFound('Event');
    removeWhere('opportunity_events', (e) => e.id === id);
  });
  route('GET', '/api/applications/changes', (req) => listChanges(req.query));
  route('POST', '/api/applications/changes/:id/revert', (req) => revertChange(parseId(req.params.id), { force: req.body.force === true }));

  // AchoBridge (simulated): what Alina calls. Same consent, policy and logging as the real bridge.
  route('POST', '/api/bridge/opportunities', (req) => {
    authorizeWrite('opportunities', manageConsent);
    const { data, meta } = bridgeMeta(req.body, { needsKey: true });
    const r = createRecord('opportunity', data, meta);
    return { __status: r.replayed ? 200 : 201, body: { ...r, record: opportunityRecord(r.record) } };
  });
  route('PATCH', '/api/bridge/opportunities/:id', (req) => {
    authorizeWrite('opportunities', manageConsent);
    const { data, meta } = bridgeMeta(req.body);
    const r = updateRecord('opportunity', parseId(req.params.id), data, meta);
    return { ...r, record: opportunityRecord(r.record) };
  });
  route('POST', '/api/bridge/opportunities/:id/events', (req) => {
    authorizeWrite('opportunities', manageConsent);
    const { data, meta } = bridgeMeta(req.body, { needsKey: true });
    const r = addEvent(parseId(req.params.id), data, meta);
    return { __status: r.replayed ? 200 : 201, body: r };
  });
  route('GET', '/api/bridge/opportunities', (req) => {
    authorizeWrite(null, manageConsent);
    const q = String(req.query.q ?? '').toLowerCase();
    const items = table('opportunities').filter((o) => !q || `${o.title} ${o.company ?? ''} ${o.source ?? ''}`.toLowerCase().includes(q)).map(opportunityRecord);
    return { item_view: 'opportunity.summary', total: items.length, offset: 0, limit: items.length, returned: items.length, has_more: false, next_offset: null, items };
  });
  for (const [plural, kind] of Object.entries(RECORD_KINDS)) {
    route('POST', `/api/bridge/records/${plural}`, (req) => {
      authorizeWrite(AREA_OF[kind], manageConsent);
      const { data, meta } = bridgeMeta(req.body, { needsKey: true });
      const bad = Object.keys(data).filter((k) => !BRIDGE_FIELDS[kind].includes(k));
      if (bad.length) invalid(Object.fromEntries(bad.map((k) => [k, 'Not allowed'])));
      const r = createRecord(kind, data, meta);
      return { __status: r.replayed ? 200 : 201, body: r };
    });
    route('PATCH', `/api/bridge/records/${plural}/:id`, (req) => {
      authorizeWrite(AREA_OF[kind], manageConsent);
      const { data, meta } = bridgeMeta(req.body);
      const bad = Object.keys(data).filter((k) => !BRIDGE_FIELDS[kind].includes(k));
      if (bad.length) invalid(Object.fromEntries(bad.map((k) => [k, 'Not allowed'])));
      return updateRecord(kind, parseId(req.params.id), data, meta);
    });
  }
  route('GET', '/api/bridge/changes', (req) => {
    authorizeWrite(null, manageConsent);
    return listChanges(req.query, ['opportunity', 'client', 'platform', 'project', 'opportunity_event']);
  });
}
