/**
 * Decision inbox of Alina (ADR 0055 contract): exceptions Alina could not resolve, deduplicated, with evidence, the
 * owner's decision and the execution outcome kept apart. Nothing here changes the records an exception refers to.
 */
import { HttpError, addDays, byId, insert, invalid, isDate, notFound, nowIso, parseId, route, table, today } from './core.js';
import { authorizeRead } from './policy.js';

const AREAS = ['opportunities', 'clients', 'platforms', 'projects', 'dossier', 'agenda', 'incomes', 'wallets', 'discovery', 'mail', 'documents', 'system', 'general'];
const CATEGORIES = ['missing_information', 'contradictory_information', 'possible_duplicate', 'uncertain_identity', 'required_confirmation',
  'professional_decision', 'improvement_proposal', 'technical_issue', 'other'];
const EVIDENCE_RESOLVABLE = ['missing_information', 'contradictory_information', 'possible_duplicate', 'uncertain_identity', 'technical_issue'];
const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const STATUSES = ['open', 'deferred', 'decided', 'resolved', 'dismissed'];
const CLOSED = ['resolved', 'dismissed'];

const evidenceOf = (id) => table('inbox_evidence').filter((e) => e.exception_id === id).sort((a, b) => a.id - b.id);
const eventsOf = (id) => table('inbox_events').filter((e) => e.exception_id === id).sort((a, b) => b.revision - a.revision);

function summaryView(x, tday = today()) {
  const deferredDue = x.status === 'deferred' && (!x.deferred_until || x.deferred_until <= tday);
  const d = x.decision;
  return {
    ref: `achohub:inbox/exception/${x.id}`, id: x.id, area: x.area, category: x.category, title: x.title, priority: x.priority, status: x.status,
    needs_attention: x.status === 'open' || deferredDue, deferred_until: x.deferred_until, deferred_due: deferredDue, due_date: x.due_date,
    overdue: Boolean(x.due_date && x.due_date < tday && !CLOSED.includes(x.status)), entity_refs: x.entity_refs, subject_key: x.subject_key,
    execution_state: x.execution_state,
    decision: d ? { action: d.action, provenance: d.provenance, execution: d.execution, recorded_at: d.recorded_at } : null,
    evidence_resolvable: EVIDENCE_RESOLVABLE.includes(x.category), detection_count: x.detection_count, first_detected_at: x.first_detected_at,
    last_detected_at: x.last_detected_at, closed_at: x.closed_at, revision: x.revision, updated_at: x.updated_at,
  };
}

export function compactView(x) {
  return { ...summaryView(x), decision: x.decision, execution_note: x.execution_note, resolution: x.resolution,
    evidence_count: evidenceOf(x.id).length, history_count: eventsOf(x.id).length };
}

function page(all, offset, limit) {
  const items = all.slice(offset, offset + limit);
  const hasMore = offset + items.length < all.length;
  return { total: all.length, offset, limit, returned: items.length, has_more: hasMore, next_offset: hasMore ? offset + items.length : null, items };
}

function fullView(x, q = {}) {
  const n = (k, d) => (q[k] !== undefined ? Number(q[k]) : d);
  const evidence = evidenceOf(x.id).map((e) => ({ id: e.id, kind: e.kind, source: e.source, ref: e.ref, label: e.label, summary: e.summary,
    observed_at: e.observed_at, added_by: e.added_by, added_revision: e.added_revision, added_at: e.added_at }));
  const history = eventsOf(x.id).map((e) => ({ revision: e.revision, type: e.type, actor: e.actor, provenance: e.provenance, from_status: e.from_status,
    to_status: e.to_status, data: e.data, at: e.at }));
  return {
    ...compactView(x), description: x.description, recommendation: x.recommendation, reasoning: x.reasoning, reported_by: x.reported_by,
    evidence: page(evidence, n('evidence_offset', 0), n('evidence_limit', 20)),
    history: { order: 'newest_first', ...page(history, n('history_offset', 0), n('history_limit', 20)) },
  };
}

function counts(tday = today()) {
  const rows = table('inbox_exceptions');
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, rows.filter((r) => r.status === s).length]));
  const deferredDue = rows.filter((r) => r.status === 'deferred' && (!r.deferred_until || r.deferred_until <= tday)).length;
  return { by_status: byStatus, needs_attention: byStatus.open + deferredDue, deferred_due: deferredDue,
    pending_execution: rows.filter((r) => r.status === 'decided').length,
    execution_failed: rows.filter((r) => r.status === 'decided' && r.execution_state === 'failed').length };
}

function list(query) {
  const tday = today();
  let rows = table('inbox_exceptions');
  const filters = {};
  const s = query.status;
  if (s) {
    filters.status = s;
    if (s === 'active') rows = rows.filter((r) => !CLOSED.includes(r.status));
    else if (s === 'closed') rows = rows.filter((r) => CLOSED.includes(r.status));
    else if (s === 'attention') rows = rows.filter((r) => r.status === 'open' || (r.status === 'deferred' && (!r.deferred_until || r.deferred_until <= tday)));
    else if (STATUSES.includes(s)) rows = rows.filter((r) => r.status === s);
    else invalid({ status: 'Unknown status' });
  }
  for (const k of ['area', 'priority', 'category']) if (query[k]) { filters[k] = query[k]; rows = rows.filter((r) => r[k] === query[k]); }
  if (query.ref) { filters.ref = query.ref; rows = rows.filter((r) => r.entity_refs.includes(query.ref)); }
  const rank = { urgent: 0, high: 1, normal: 2, low: 3 };
  rows = [...rows].sort((a, b) => rank[a.priority] - rank[b.priority] || (a.last_detected_at < b.last_detected_at ? 1 : -1));
  const limit = Math.min(Number(query.limit) || 50, 100);
  const offset = Number(query.offset) || 0;
  const p = page(rows.map((r) => summaryView(r, tday)), offset, limit);
  return { filters, today: tday, ...p, counts: counts(tday) };
}

function commit(x, changes, event) {
  const at = nowIso();
  const from = x.status;
  Object.assign(x, changes, { revision: x.revision + 1, updated_at: at });
  insert('inbox_events', { exception_id: x.id, revision: x.revision, type: event.type, actor: event.actor, provenance: event.provenance,
    from_status: from, to_status: x.status, data: event.data ?? {}, at });
}

function expect(x, revision) {
  if (revision !== x.revision) throw new HttpError(409, 'The exception changed meanwhile', { conflict: 'revision', current_revision: x.revision });
}

const evidenceKey = (e) => `${e.kind}|${e.source ?? ''}|${e.ref ?? ''}|${e.label}`;

function addNewEvidence(id, items, { by, revision }) {
  const at = nowIso();
  const existing = new Set(evidenceOf(id).map(evidenceKey));
  const fresh = items.filter((e) => !existing.has(evidenceKey(e)));
  for (const e of fresh) insert('inbox_evidence', { exception_id: id, kind: e.kind, source: e.source ?? null, ref: e.ref ?? null, label: e.label,
    summary: e.summary ?? null, observed_at: e.observed_at ?? null, added_by: by, added_revision: revision, added_at: at });
  return fresh;
}

/** Report with deduplication (identity = category + sorted refs + subject_key). */
export function report(body) {
  const { area, category, title } = body;
  if (!AREAS.includes(area)) invalid({ area: 'Unknown area' });
  if (!CATEGORIES.includes(category)) invalid({ category: 'Unknown category' });
  if (typeof title !== 'string' || !title.trim()) invalid({ title: 'title is required' });
  const refs = [...new Set(body.entity_refs ?? [])].sort();
  if (!refs.length && !body.subject_key) invalid({ entity_refs: 'Give at least one entity ref or a subject_key: the issue needs a stable identity' });
  const replay = table('inbox_requests').find((r) => r.key === body.request_key);
  if (replay) return { outcome: replay.outcome, replayed: true, exception: compactView(byId('inbox_exceptions', replay.exception_id)) };
  const dedup = `${category}|${refs.join(',')}|${body.subject_key ?? ''}`;
  const at = nowIso();
  const existing = table('inbox_exceptions').find((x) => x.dedup_key === dedup);
  let outcome;
  let x = existing;
  if (!existing) {
    x = insert('inbox_exceptions', {
      dedup_key: dedup, area, category, subject_key: body.subject_key ?? null, entity_refs: refs, title: title.trim(), description: body.description ?? null,
      recommendation: body.recommendation ?? null, reasoning: body.reasoning ?? null, priority: body.priority ?? 'normal', status: 'open',
      due_date: body.due_date ?? null, reported_by: 'alina', first_detected_at: at, last_detected_at: at, detection_count: 1, revision: 1,
      decision: null, execution_state: 'none', execution_note: null, resolution: null, deferred_until: null, closed_at: null, created_at: at, updated_at: at,
    });
    const fresh = addNewEvidence(x.id, body.evidence ?? [], { by: 'alina', revision: 1 });
    insert('inbox_events', { exception_id: x.id, revision: 1, type: 'reported', actor: 'alina', provenance: 'alina', from_status: null, to_status: 'open',
      data: { area, category, priority: x.priority, entity_refs: refs, evidence_added: fresh.length }, at });
    outcome = 'created';
  } else {
    x.detection_count += 1;
    x.last_detected_at = at;
    const closed = CLOSED.includes(x.status);
    const fresh = addNewEvidence(x.id, body.evidence ?? [], { by: 'alina', revision: x.revision + 1 });
    if (fresh.length) {
      commit(x, {}, { type: 'evidence_added', actor: 'alina', provenance: 'alina', data: { count: fresh.length, via: 'report', after_close: closed } });
      outcome = closed ? 'closed_enriched' : 'enriched';
    } else outcome = closed ? 'closed_match' : 'detected_again';
  }
  if (body.request_key) insert('inbox_requests', { key: body.request_key, exception_id: x.id, outcome });
  return { outcome, replayed: false, exception: compactView(x) };
}

/** Execution outcome of a decided exception: succeeded → resolved; failed → stays decided, available for retry. */
export function recordOutcome(id, { revision, result, detail, change_refs: refs = [] }) {
  const x = byId('inbox_exceptions', id);
  if (!x) throw notFound('Exception');
  expect(x, revision);
  if (x.status !== 'decided') throw new HttpError(409, 'Only a decided exception has an execution to report', { conflict: 'status', status: x.status });
  if (!['succeeded', 'failed'].includes(result)) invalid({ result: 'result must be succeeded or failed' });
  if (typeof detail !== 'string' || detail.trim().length < 3) invalid({ detail: 'detail is required' });
  const at = nowIso();
  const changes = result === 'succeeded'
    ? { status: 'resolved', execution_state: 'succeeded', execution_note: detail, resolution: detail, closed_at: at }
    : { execution_state: 'failed', execution_note: detail };
  commit(x, changes, { type: 'outcome_recorded', actor: 'alina', provenance: 'alina', data: { result, detail, change_refs: refs } });
  return { outcome: result, replayed: false, exception: compactView(x) };
}

function ownerAction(id, body) {
  const x = byId('inbox_exceptions', id);
  if (!x) throw notFound('Exception');
  const { action, revision } = body;
  if (!['answer', 'delegate', 'defer', 'dismiss', 'outcome', 'reopen'].includes(action)) invalid({ action: 'Unknown action' });
  expect(x, revision);
  const at = nowIso();
  if (action === 'outcome') {
    const r = recordOutcome(id, { revision, result: body.result, detail: body.detail, change_refs: body.change_refs ?? [] });
    const last = eventsOf(id)[0];
    Object.assign(last, { actor: 'owner', provenance: 'owner_ui' });
    return r;
  }
  if (action === 'reopen') {
    if (!['resolved', 'dismissed', 'deferred'].includes(x.status)) throw new HttpError(409, 'Only a closed or deferred exception can be reopened', { conflict: 'status', status: x.status });
    commit(x, { status: 'open', closed_at: null, deferred_until: null, decision: null, execution_state: 'none', execution_note: null, resolution: null },
      { type: 'reopened', actor: 'owner', provenance: 'owner_ui', data: { note: body.note ?? null, previous_decision: x.decision, previous_resolution: x.resolution } });
    return { outcome: 'open', replayed: false, exception: compactView(x) };
  }
  if (CLOSED.includes(x.status)) throw new HttpError(409, `The exception is ${x.status}; reopen it first`, { conflict: 'closed', status: x.status });
  if (action === 'answer' && !(typeof body.decision === 'string' && body.decision.trim())) invalid({ decision: 'decision is required' });
  if (action === 'defer') {
    const tday = today();
    if (x.status === 'decided') throw new HttpError(409, 'A decision is pending execution; it cannot be deferred', { conflict: 'status', status: x.status });
    if (!isDate(body.deferred_until) || body.deferred_until <= tday || body.deferred_until > addDays(tday, 366)) {
      invalid({ deferred_until: `deferred_until must be after today (${tday}, Europe/Berlin) and within a year` });
    }
  }
  const execution = action === 'answer' ? (body.execution === 'none' ? 'none' : 'required') : action === 'delegate' ? 'required' : null;
  const previous = x.decision;
  const decision = { action, text: body.decision ?? null, execution, note: body.note ?? null, deferred_until: body.deferred_until ?? null,
    provenance: 'owner_ui', recorded_by: 'owner', recorded_at: at, revision: x.revision + 1 };
  const changes = { decision };
  if (action === 'defer') Object.assign(changes, { status: 'deferred', deferred_until: body.deferred_until });
  else if (action === 'dismiss') Object.assign(changes, { status: 'dismissed', closed_at: at, resolution: body.note ?? null, deferred_until: null, execution_state: 'none', execution_note: null });
  else if (execution === 'none') Object.assign(changes, { status: 'resolved', closed_at: at, resolution: body.decision, execution_state: 'none', execution_note: null, deferred_until: null });
  else Object.assign(changes, { status: 'decided', execution_state: 'pending', execution_note: null, deferred_until: null });
  commit(x, changes, { type: 'decision_recorded', actor: 'owner', provenance: 'owner_ui',
    data: { decision, ...(previous && x.status === 'decided' ? { superseded: previous } : {}) } });
  return { outcome: x.status, replayed: false, exception: compactView(x) };
}

export const decidedPending = () => table('inbox_exceptions').filter((x) => x.status === 'decided');

export function registerInbox() {
  route('GET', '/api/inbox/exceptions', (req) => list(req.query));
  route('GET', '/api/inbox/summary', () => ({ today: today(), counts: counts() }));
  route('GET', '/api/inbox/exceptions/:id', (req) => {
    const x = byId('inbox_exceptions', parseId(req.params.id));
    if (!x) throw notFound('Exception');
    return fullView(x, req.query);
  });
  route('POST', '/api/inbox/exceptions/:id/actions', (req) => ownerAction(parseId(req.params.id), req.body));
  route('POST', '/api/bridge/inbox/exceptions', (req) => {
    authorizeRead('inbox_fields', 'report', 'inbox_report');
    const r = report(req.body);
    return { __status: r.outcome === 'created' && !r.replayed ? 201 : 200, body: r };
  });
  route('POST', '/api/bridge/inbox/exceptions/:id/outcome', (req) => {
    authorizeRead('inbox_fields', 'report', 'inbox_report');
    return recordOutcome(parseId(req.params.id), req.body);
  });
}
