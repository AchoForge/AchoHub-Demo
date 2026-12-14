/**
 * Simulated Descubrir (job discovery). The jobs, sources and analysis come from a fictional seed; nothing is fetched from
 * any job board. «Buscar ahora» records a simulated run that reveals pre-written fictional offers, and a manually added
 * offer gets a deliberately simple score so the page behaves like the real one without its analysis engine.
 */
import { HttpError, byId, contains, db, insert, invalid, notFound, nowIso, parseId, route, sqlNow, table, today } from './core.js';
import { setProfileHooks } from './dossier.js';

const STATUSES = ['new', 'seen', 'saved', 'discarded', 'promoted', 'closed'];
const USER_STATUSES = ['new', 'seen', 'saved', 'discarded'];
const ACTIVE = ['new', 'seen', 'saved'];
const AVAILABLE_SCOPES = ['germany', 'europe', 'worldwide', 'unknown'];
const ELIGIBILITY = ['compatible', 'to_verify', 'incompatible'];
const REMOTE_TYPES = ['remote', 'hybrid', 'onsite', 'unknown'];
const EMPLOYMENT = ['full_time', 'part_time', 'contract', 'freelance', 'internship', 'temporary', 'unknown'];
const SEARCH_KEYS = ['status', 'scope', 'q', 'specialty', 'employment', 'remote', 'min_score', 'company', 'source_id', 'sort', 'eligibility', 'hide_incompatible', 'seniority', 'duplicates', 'posting_kind', 'availability'];

const profile = () => db().discovery_profile;
const effective = (j) => j.eligibility_override ?? j.eligibility;

function duplicatesOf(jobId) {
  return table('discovery_duplicates').filter((d) => d.decision !== 'dismissed' && (d.job_a === jobId || d.job_b === jobId))
    .map((d) => {
      const other = byId('discovery_jobs', d.job_a === jobId ? d.job_b : d.job_a);
      return { id: d.id, other_id: other?.id ?? null, other_title: other?.title ?? null, other_status: other?.status ?? null, similarity: d.similarity,
        reasons: d.reasons, decision: d.decision, primary_id: d.primary_id,
        role: d.decision === 'confirmed' ? (d.primary_id === jobId ? 'primary' : 'secondary') : null };
    });
}
const isSecondary = (j) => table('discovery_duplicates').some((d) => d.decision === 'confirmed' && (d.job_a === j.id || d.job_b === j.id) && d.primary_id !== j.id);
const jobView = (j) => ({ ...j, duplicates: duplicatesOf(j.id) });

function getJob(id) {
  const j = byId('discovery_jobs', id);
  if (!j) throw notFound('Job');
  return j;
}

function listJobs(q) {
  const str = (k) => (typeof q[k] === 'string' && q[k].trim() !== '' ? q[k].trim() : null);
  const listOf = (v, allowed, name) => {
    const items = v.split(',').map((s) => s.trim()).filter(Boolean);
    for (const i of items) if (!allowed.includes(i)) throw new HttpError(400, `Invalid ${name}: ${i}`);
    return items;
  };
  let rows = [...table('discovery_jobs')];
  const status = str('status');
  if (status === 'active') rows = rows.filter((j) => ACTIVE.includes(j.status));
  else if (status) { const s = listOf(status, STATUSES, 'status'); rows = rows.filter((j) => s.includes(j.status)); }
  const scope = str('scope');
  if (scope === 'available') rows = rows.filter((j) => AVAILABLE_SCOPES.includes(j.location_scope));
  else if (scope) { const s = scope.split(','); rows = rows.filter((j) => s.includes(j.location_scope)); }
  if (str('remote')) { const s = listOf(str('remote'), REMOTE_TYPES, 'remote'); rows = rows.filter((j) => s.includes(j.remote_type)); }
  if (str('employment')) { const s = listOf(str('employment'), EMPLOYMENT, 'employment'); rows = rows.filter((j) => s.includes(j.employment_effective ?? j.employment_type)); }
  if (str('seniority')) { const s = str('seniority').split(','); rows = rows.filter((j) => s.includes(j.seniority)); }
  if (str('posting_kind')) { const s = str('posting_kind').split(','); if (s.length === 1) rows = rows.filter((j) => j.posting_kind === s[0]); }
  const dup = str('duplicates') ?? 'hide_secondary';
  if (!['hide_secondary', 'all', 'possible', 'secondary'].includes(dup)) throw new HttpError(400, 'duplicates must be hide_secondary, all, possible or secondary');
  if (dup === 'hide_secondary') rows = rows.filter((j) => !isSecondary(j));
  else if (dup === 'secondary') rows = rows.filter(isSecondary);
  else if (dup === 'possible') rows = rows.filter((j) => table('discovery_duplicates').some((d) => d.decision === 'suggested' && (d.job_a === j.id || d.job_b === j.id)));
  if (str('availability')) { const s = str('availability').split(','); rows = rows.filter((j) => s.includes(j.availability)); }
  if (str('eligibility')) { const s = listOf(str('eligibility'), ELIGIBILITY, 'eligibility'); rows = rows.filter((j) => s.includes(effective(j))); }
  if (['1', 'true'].includes(str('hide_incompatible'))) rows = rows.filter((j) => effective(j) !== 'incompatible');
  if (str('min_score')) {
    const n = Number(str('min_score'));
    if (!Number.isInteger(n) || n < 0 || n > 100) throw new HttpError(400, 'min_score must be an integer 0–100');
    rows = rows.filter((j) => j.score >= n);
  }
  if (str('specialty')) rows = rows.filter((j) => j.specialties.includes(str('specialty')));
  if (str('company')) rows = rows.filter((j) => contains(j.company, str('company')));
  if (str('source_id')) rows = rows.filter((j) => j.sources.some((s) => String(s.source_id) === str('source_id')));
  if (str('q')) rows = rows.filter((j) => [j.title, j.company, j.description, j.tags.join(' ')].some((t) => contains(t, str('q'))));
  const sort = str('sort') ?? 'score';
  if (!['score', 'recent'].includes(sort)) throw new HttpError(400, 'sort must be score or recent');
  const when = (j) => j.published_at ?? j.first_seen_at;
  const group = (j) => (effective(j) === 'compatible' ? (j.eligibility_override == null && j.eligibility_basis === 'requirements_checked' ? 0 : 1) : effective(j) === 'to_verify' ? 2 : 3);
  rows.sort(sort === 'recent'
    ? (a, b) => (when(a) < when(b) ? 1 : when(a) > when(b) ? -1 : b.id - a.id)
    : (a, b) => group(a) - group(b) || b.score - a.score || (a.status === 'new' ? 0 : 1) - (b.status === 'new' ? 0 : 1) || (when(a) < when(b) ? 1 : when(a) > when(b) ? -1 : a.id - b.id));
  const limit = Math.min(Number(q.limit) || 100, 500);
  const offset = Math.max(Number(q.offset) || 0, 0);
  return rows.slice(offset, offset + limit).map(jobView);
}

function stats() {
  const byStatus = Object.fromEntries(['new', 'seen', 'saved', 'discarded', 'promoted'].map((s) => [s, 0]));
  const byEligibility = Object.fromEntries(ELIGIBILITY.map((e) => [e, 0]));
  for (const j of table('discovery_jobs')) {
    byStatus[j.status] = (byStatus[j.status] ?? 0) + 1;
    if (ACTIVE.includes(j.status)) byEligibility[effective(j)] += 1;
  }
  const d = table('discovery_duplicates');
  const last = table('discovery_runs').filter((r) => r.status === 'ok').map((r) => r.finished_at).sort().pop() ?? null;
  return { byStatus, byEligibility, duplicates: { possible: d.filter((x) => x.decision === 'suggested').length, confirmed: d.filter((x) => x.decision === 'confirmed').length }, lastSuccessfulRunAt: last };
}

function updateJob(id, body) {
  const unknown = Object.keys(body).filter((k) => !['status', 'notes', 'eligibility_override', 'eligibility_note'].includes(k));
  if (unknown.length) invalid(Object.fromEntries(unknown.map((k) => [k, 'Unknown field'])));
  const job = getJob(id);
  const errors = {};
  if (body.status !== undefined) {
    if (!USER_STATUSES.includes(body.status)) errors.status = `status must be one of: ${USER_STATUSES.join(', ')}`;
    else if (job.status === 'promoted') errors.status = 'The job is already an opportunity; change it there';
  }
  if (body.eligibility_override !== undefined && body.eligibility_override !== null && !ELIGIBILITY.includes(body.eligibility_override)) {
    errors.eligibility_override = `eligibility_override must be null or one of: ${ELIGIBILITY.join(', ')}`;
  }
  if (Object.keys(errors).length) invalid(errors);
  if (body.status !== undefined) job.status = body.status;
  if (body.notes !== undefined) job.notes = body.notes || null;
  if (body.eligibility_override !== undefined) {
    job.eligibility_override = body.eligibility_override;
    job.eligibility_override_at = body.eligibility_override === null ? null : nowIso();
    if (body.eligibility_override === null && body.eligibility_note === undefined) job.eligibility_override_note = null;
  }
  if (body.eligibility_note !== undefined) job.eligibility_override_note = body.eligibility_note || null;
  job.updated_at = sqlNow();
  return jobView(job);
}

// ---- a simple, transparent score for offers added by hand in the demo ----------------------------------------------

function simpleAnalysis(job) {
  const p = profile();
  const text = `${job.title} ${job.description ?? ''}`.toLowerCase();
  const breakdown = [];
  const specialties = [];
  for (const s of p.specialties) {
    const hit = s.keywords.find((k) => text.includes(k));
    if (hit) {
      specialties.push(s.id);
      if (specialties.length === 1) breakdown.push({ key: 'specialty', label: `${s.label} (texto: ${hit})`, points: Math.round(50 * s.weight) });
    }
  }
  if (job.remote_type === 'remote') breakdown.push({ key: 'remote', label: 'Trabajo remoto', points: 15 });
  if (p.preferred_employment.includes(job.employment_type)) breakdown.push({ key: 'employment', label: `Contrato preferido (${job.employment_type})`, points: 10 });
  const flex = p.flexibility_keywords.find((k) => text.includes(k));
  if (flex) breakdown.push({ key: 'flexibility', label: `Flexibilidad horaria (${flex})`, points: 10 });
  const breaker = p.dealbreakers.find((k) => text.includes(k));
  if (breaker) breakdown.push({ key: 'dealbreaker', label: `Condición excluyente: ${breaker}`, points: -60 });
  const score = Math.max(0, Math.min(100, breakdown.reduce((a, b) => a + b.points, 0)));
  return {
    score, score_breakdown: breakdown, specialties,
    unknowns: ['análisis simplificado de la demo'],
    eligibility: breaker ? 'incompatible' : 'to_verify', eligibility_basis: 'no_requirements_found',
    eligibility_reasons: [{ kind: 'note', value: null, field: null, evidence: null, evidence_partial: false, strength: 'unclear', status: 'unknown',
      label: 'Demo: la oferta añadida a mano recibe una puntuación simplificada; revisa los requisitos tú mismo' }],
  };
}

function addManual(body) {
  const allowed = ['url', 'title', 'company', 'description', 'location', 'remote', 'employment_type', 'salary_min', 'salary_max', 'salary_currency', 'salary_period', 'published_at', 'notes'];
  const unknown = Object.keys(body).filter((k) => !allowed.includes(k));
  if (unknown.length) invalid(Object.fromEntries(unknown.map((k) => [k, 'Unknown field'])));
  const errors = {};
  let url = String(body.url ?? '').trim();
  try { if (!/^https?:$/.test(new URL(url).protocol)) throw new Error(); } catch { errors.url = 'url must be an http(s) address'; }
  if (!String(body.title ?? '').trim()) errors.title = 'title is required';
  if (body.remote && !REMOTE_TYPES.includes(body.remote)) errors.remote = `remote must be one of: ${REMOTE_TYPES.join(', ')}`;
  if (body.employment_type && !EMPLOYMENT.includes(body.employment_type)) errors.employment_type = `employment_type must be one of: ${EMPLOYMENT.join(', ')}`;
  if (Object.keys(errors).length) invalid(errors);
  url = url.replace(/#.*$/, '');
  const existing = table('discovery_jobs').find((j) => j.url === url);
  if (existing) return { __status: 200, body: { duplicate: true, job: jobView(existing) } };
  const now = nowIso();
  const lower = String(body.location ?? '').toLowerCase();
  const scope = /germany|deutschland|berlin|leipzig|hamburg|munich|münchen/.test(lower) ? 'germany' : /eu\b|europe|emea/.test(lower) ? 'europe'
    : /worldwide|anywhere|global/.test(lower) ? 'worldwide' : /united states|usa|\bus\b/.test(lower) ? 'us_only' : 'unknown';
  const job = {
    fingerprint: `${String(body.company ?? '').toLowerCase()}|${String(body.title).toLowerCase()}`, title: body.title.trim(), company: body.company || null,
    description: body.description || null, url, apply_url: null, location_text: body.location || null, location_scope: scope, countries: [],
    remote_type: body.remote || 'unknown', employment_type: body.employment_type || 'unknown',
    salary_min: body.salary_min ? Number(body.salary_min) : null, salary_max: body.salary_max ? Number(body.salary_max) : null,
    salary_currency: body.salary_min || body.salary_max ? String(body.salary_currency || 'EUR').toUpperCase() : null,
    salary_period: body.salary_min || body.salary_max ? body.salary_period || 'hour' : null,
    required_languages: [], posting_language: null, tags: [], published_at: body.published_at ? `${body.published_at}T00:00:00.000Z` : null, expires_at: null,
    status: 'new', availability: 'open', opportunity_id: null, manual: 1, notes: body.notes || null,
    first_seen_at: now, last_checked_at: now, created_at: sqlNow(), updated_at: sqlNow(),
    eligibility_override: null, eligibility_override_note: null, eligibility_override_at: null, salary_source: 'manual',
    salary_confidence: body.salary_min || body.salary_max ? 'reliable' : null, salary_text: null, analysis_version: 5, seniority: null,
    employment_effective: body.employment_type || null, employment_evidence: null, pay_kind: null, pay_conditional: 0, pay_evidence: null,
    posting_kind: 'vacancy', posting_evidence: null,
    sources: [{ source_id: null, label: 'Captura manual', url, first_seen_at: now, last_checked_at: now }],
  };
  Object.assign(job, simpleAnalysis(job));
  const row = insert('discovery_jobs', job);
  return { __status: 201, body: { duplicate: false, job: jobView(row) } };
}

const EMPLOYMENT_ES = { full_time: 'jornada completa', part_time: 'media jornada', contract: 'contrato', freelance: 'freelance', internship: 'prácticas', temporary: 'temporal', unknown: 'sin indicar' };

function promote(id) {
  const job = getJob(id);
  if (job.opportunity_id && byId('opportunities', job.opportunity_id)) throw new HttpError(409, 'This job is already an opportunity', { opportunity_id: String(job.opportunity_id) });
  const rateType = { hour: 'hourly', day: 'daily' }[job.salary_period] ?? null;
  const rate = rateType ? (job.salary_max ?? job.salary_min) : null;
  const notes = [
    `Descubierta por AchoHub el ${job.first_seen_at.slice(0, 10)}; última comprobación ${job.last_checked_at.slice(0, 10)}.`,
    `Fuentes:\n${job.sources.map((s) => `- ${s.label}: ${s.url}`).join('\n')}`,
    `Puntuación de compatibilidad: ${job.score}/100\n${job.score_breakdown.map((b) => `- ${b.points > 0 ? '+' : ''}${b.points} ${b.label}`).join('\n')}`,
    `Contrato: ${EMPLOYMENT_ES[job.employment_effective ?? job.employment_type] ?? job.employment_type}.`,
    job.notes ? `Notas: ${job.notes}` : null,
  ].filter(Boolean).join('\n\n');
  const at = sqlNow();
  const opp = insert('opportunities', {
    title: job.title, company: job.company, client_id: null, source: job.sources.map((s) => s.label).join(', ').slice(0, 100), url: job.url,
    status: 'new', stage: 'saved', platform_id: null, project_id: null, rate_type: rateType, rate, currency: rate ? (job.salary_currency ?? 'EUR') : 'EUR',
    location: job.location_text, remote: job.remote_type === 'remote' ? 1 : 0, applied_at: null,
    next_action: 'Revisar la oferta y decidir si enviar la candidatura', next_action_date: today(), notes, created_at: at, updated_at: at,
  });
  Object.assign(job, { status: 'promoted', opportunity_id: opp.id, updated_at: at });
  return { job: jobView(job), opportunity: opp };
}

function decideDuplicate(id, body) {
  const pair = byId('discovery_duplicates', id);
  if (!pair) throw notFound('Duplicate pair');
  if (!['suggested', 'confirmed', 'dismissed'].includes(body.decision)) invalid({ decision: 'decision must be one of: suggested, confirmed, dismissed' });
  let primary = null;
  if (body.decision === 'confirmed') {
    primary = Number(body.primary_id);
    if (primary !== pair.job_a && primary !== pair.job_b) invalid({ primary_id: 'primary_id must be one of the two jobs of the pair' });
  }
  Object.assign(pair, { decision: body.decision, primary_id: primary, decided_at: body.decision === 'suggested' ? null : nowIso() });
  return { id, decision: body.decision, primary_id: primary, jobs: [jobView(getJob(pair.job_a)), jobView(getJob(pair.job_b))] };
}

// ---- sources, runs, searches, companies ---------------------------------------------------------------------------------

function sourceView(s) {
  const jobs = table('discovery_jobs').filter((j) => j.sources.some((x) => x.source_id === s.id));
  return { ...s, jobs: jobs.length, new_jobs: jobs.filter((j) => j.status === 'new').length };
}

function run(body) {
  const unknown = Object.keys(body).filter((k) => k !== 'source_ids');
  if (unknown.length) invalid(Object.fromEntries(unknown.map((k) => [k, 'Unknown field'])));
  let sources = table('discovery_sources').filter((s) => s.enabled);
  if (body.source_ids) sources = table('discovery_sources').filter((s) => body.source_ids.map(Number).includes(s.id));
  const staged = db().discovery_staged ?? [];
  const now = nowIso();
  const results = sources.map((s) => {
    const mine = staged.filter((j) => j.sources.some((x) => x.source_id === s.id));
    for (const j of mine) {
      const job = { ...j, status: 'new', first_seen_at: now, last_checked_at: now, sources: j.sources.map((x) => ({ ...x, first_seen_at: now, last_checked_at: now })) };
      delete job.id;
      insert('discovery_jobs', job);
    }
    db().discovery_staged = (db().discovery_staged ?? []).filter((j) => !mine.includes(j));
    const seen = table('discovery_jobs').filter((j) => j.sources.some((x) => x.source_id === s.id));
    for (const j of seen) { j.last_checked_at = now; for (const x of j.sources) if (x.source_id === s.id) x.last_checked_at = now; }
    const r = insert('discovery_runs', { source_id: s.id, started_at: now, finished_at: now, status: 'ok', fetched: seen.length + 6, relevant: seen.length,
      new_count: mine.length, updated_count: 0, closed_count: 0, message: 'Demo: simulated run, no request was sent to any job board.' });
    Object.assign(s, { last_run_at: now, last_success_at: now, last_error: null, next_run_at: new Date(Date.now() + s.min_interval_minutes * 60000).toISOString() });
    return { source_id: s.id, source_name: s.name, ...r };
  });
  const totals = { ok: 0, error: 0, skipped: 0, fetched: 0, relevant: 0, new_count: 0, updated_count: 0, closed_count: 0 };
  for (const r of results) { totals[r.status] += 1; for (const k of ['fetched', 'relevant', 'new_count', 'updated_count', 'closed_count']) totals[k] += r[k]; }
  return { sources: results, totals };
}

function companies() {
  const t = today();
  return [...table('discovery_companies')].sort((a, b) => b.active - a.active || a.name.localeCompare(b.name)).map((c) => {
    const next = c.last_reviewed_at ? new Date(Date.parse(`${c.last_reviewed_at}T00:00:00Z`) + c.review_every_days * 86400000).toISOString().slice(0, 10) : null;
    const src = c.source_id ? byId('discovery_sources', c.source_id) : null;
    return { ...c, source_name: src?.name ?? null, source_last_success_at: src?.last_success_at ?? null, new_jobs: 0, next_review_date: next, review_due: Boolean(c.active) && (!next || next <= t) };
  });
}

function exportJobs(body) {
  const mode = body.mode ?? 'filtered';
  let items;
  let missing = [];
  if (mode === 'selected') {
    const ids = (body.ids ?? []).map(Number);
    items = ids.map((id) => byId('discovery_jobs', id)).filter(Boolean).map(jobView);
    missing = ids.filter((id) => !byId('discovery_jobs', id));
  } else if (mode === 'all') items = listJobs({ status: STATUSES.join(','), duplicates: 'all', limit: '500' });
  else items = listJobs({ ...(body.filters ?? {}), limit: '500' });
  const data = {
    schema: 'achohub.export', schema_version: 1, kind: 'discovery_jobs', generated_at: nowIso(), demo: true,
    note: 'AchoHub demo edition: every offer in this file is fictional.',
    selection: { mode, ...(mode === 'filtered' ? { filters: body.filters ?? {} } : {}), ...(mode === 'selected' ? { ids: body.ids, missing_ids: missing } : {}) },
    completeness: { exported: items.length, total_matching: items.length, limit: 500, complete: true }, warnings: [],
    ...(body.include_profile ? { profile: profile() } : {}), items,
  };
  return { __file: { name: `achohub-demo-discovery-${today()}.json`, type: 'application/json', content: JSON.stringify(data, null, 2) }, ...data };
}

function crudRoutes(base, tableName, label, { onCreate = (b) => b, view = (r) => r } = {}) {
  route('POST', base, (req) => view(insert(tableName, { ...onCreate(req.body ?? {}), created_at: sqlNow(), updated_at: sqlNow() })), { status: 201 });
  route('PATCH', `${base}/:id`, (req) => {
    const r = byId(tableName, parseId(req.params.id));
    if (!r) throw notFound(label);
    Object.assign(r, req.body ?? {}, { updated_at: sqlNow() });
    return view(r);
  });
  route('DELETE', `${base}/:id`, (req) => {
    const t = table(tableName);
    const i = t.findIndex((r) => r.id === parseId(req.params.id));
    if (i === -1) throw notFound(label);
    t.splice(i, 1);
  });
}

export function registerDiscovery() {
  setProfileHooks({ get: () => profile(), set: (p) => { db().discovery_profile = p; } });
  route('GET', '/api/discovery/connectors', () => db().discovery_connectors ?? []);
  route('GET', '/api/discovery/sources', () => table('discovery_sources').map(sourceView));
  route('POST', '/api/discovery/sources', (req) => {
    const c = (db().discovery_connectors ?? []).find((x) => x.id === req.body?.connector);
    if (!c) invalid({ connector: 'Unknown connector' });
    if (!String(req.body?.name ?? '').trim()) invalid({ name: 'name is required' });
    return sourceView(insert('discovery_sources', { connector: c.id, name: req.body.name.trim(), config: req.body.config ?? {}, enabled: 1, last_run_at: null, next_run_at: null,
      last_success_at: null, last_error: null, created_at: sqlNow(), updated_at: sqlNow(), connector_label: c.label, kind: c.kind, terms_url: c.termsUrl,
      attribution: c.attribution, min_interval_minutes: c.minIntervalMinutes, api_key_env: null, api_key_configured: null, access_mode: null, test_mode_env: null }));
  }, { status: 201 });
  route('PATCH', '/api/discovery/sources/:id', (req) => {
    const s = byId('discovery_sources', parseId(req.params.id));
    if (!s) throw notFound('Source');
    for (const k of ['name', 'config']) if (req.body?.[k] !== undefined) s[k] = req.body[k];
    if (req.body?.enabled !== undefined) s.enabled = req.body.enabled ? 1 : 0;
    s.updated_at = sqlNow();
    return sourceView(s);
  });
  route('DELETE', '/api/discovery/sources/:id', (req) => {
    const id = parseId(req.params.id);
    if (!byId('discovery_sources', id)) throw notFound('Source');
    const t = table('discovery_sources');
    t.splice(t.findIndex((s) => s.id === id), 1);
  });
  route('POST', '/api/discovery/run', (req) => run(req.body ?? {}));
  route('GET', '/api/discovery/runs', (req) => [...table('discovery_runs')].sort((a, b) => b.id - a.id).slice(0, Math.min(Number(req.query.limit) || 50, 200))
    .map((r) => ({ ...r, source_name: byId('discovery_sources', r.source_id)?.name ?? null })));
  route('GET', '/api/discovery/profile', () => profile());
  route('PUT', '/api/discovery/profile', (req) => {
    const body = req.body ?? {};
    const unknown = Object.keys(body).filter((k) => !(k in profile()));
    if (unknown.length) invalid(Object.fromEntries(unknown.map((k) => [k, 'Unknown field'])));
    db().discovery_profile = { ...profile(), ...body };
    return profile();
  });
  route('GET', '/api/discovery/jobs', (req) => listJobs(req.query));
  route('GET', '/api/discovery/jobs/stats', () => stats());
  route('POST', '/api/discovery/jobs/manual', (req) => addManual(req.body ?? {}));
  route('POST', '/api/discovery/jobs/mark-all-seen', () => {
    let n = 0;
    for (const j of table('discovery_jobs')) if (j.status === 'new') { j.status = 'seen'; n += 1; }
    return { updated: n };
  });
  route('GET', '/api/discovery/jobs/:id', (req) => jobView(getJob(parseId(req.params.id))));
  route('PATCH', '/api/discovery/jobs/:id', (req) => updateJob(parseId(req.params.id), req.body ?? {}));
  route('DELETE', '/api/discovery/jobs/:id', (req) => {
    const job = getJob(parseId(req.params.id));
    if (job.status === 'promoted') throw new HttpError(409, 'The job is linked to an opportunity; discard it instead');
    const t = table('discovery_jobs');
    t.splice(t.indexOf(job), 1);
  });
  route('POST', '/api/discovery/jobs/:id/promote', (req) => promote(parseId(req.params.id)), { status: 201 });
  route('PATCH', '/api/discovery/duplicates/:id', (req) => decideDuplicate(parseId(req.params.id), req.body ?? {}));
  route('GET', '/api/discovery/searches', () => [...table('discovery_searches')].sort((a, b) => a.name.localeCompare(b.name)));
  crudRoutes('/api/discovery/searches', 'discovery_searches', 'Saved search', {
    onCreate: (b) => {
      if (!String(b.name ?? '').trim()) invalid({ name: 'name is required' });
      if (table('discovery_searches').some((s) => s.name === b.name.trim())) throw new HttpError(409, 'A record with this value already exists');
      const params = Object.fromEntries(Object.entries(b.params ?? {}).filter(([k]) => SEARCH_KEYS.includes(k)));
      return { name: b.name.trim(), params };
    },
  });
  route('GET', '/api/discovery/companies', () => companies());
  route('POST', '/api/discovery/companies/:id/reviewed', (req) => {
    const c = byId('discovery_companies', parseId(req.params.id));
    if (!c) throw notFound('Company');
    c.last_reviewed_at = today();
    return companies().find((x) => x.id === c.id);
  });
  crudRoutes('/api/discovery/companies', 'discovery_companies', 'Company', {
    onCreate: (b) => {
      if (!String(b.name ?? '').trim()) invalid({ name: 'Required' });
      return { name: b.name.trim(), website: b.website ?? null, access: b.access ?? 'manual', source_id: b.source_id ?? null,
        review_every_days: Number(b.review_every_days) || 7, last_reviewed_at: null, active: b.active === 0 ? 0 : 1, notes: b.notes ?? null };
    },
    view: (r) => companies().find((x) => x.id === r.id) ?? r,
  });
  route('POST', '/api/exports/discovery', (req) => exportJobs(req.body ?? {}));
}
