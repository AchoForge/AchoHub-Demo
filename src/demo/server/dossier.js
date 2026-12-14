/**
 * Simulated Expediente Profesional (professional dossier): the same routes and item shapes as AchoHub, kept in the
 * browser. Sections, skill links with their contribution, skill terms, archive/restore, the education ⇄ credential move,
 * personal data, job-search preferences (shared with Descubrir) and the previewed Discovery sync.
 */
import { HttpError, byId, db, insert, invalid, notFound, parseId, route, sqlNow, table, today, validate } from './core.js';
import { logAiChange, setDossierReverter } from './applications.js';
import { authorizeWrite } from './policy.js';

const PROVENANCE = ['declared', 'documented', 'estimated', 'to_verify'];
const BASIS = ['self_assessed', 'estimated', 'certified'];
const CONTRIBUTIONS = ['independent', 'assisted', 'directed', 'technology_exposure', 'unknown'];
const TERM_KINDS = ['label', 'abbreviation', 'synonym', 'related'];
const LANGUAGE_CODES = ['es', 'en', 'de', 'fr', 'it', 'pt', 'nl', 'pl', 'ru', 'uk', 'tr', 'ar', 'zh', 'ja', 'ko', 'ca', 'gl', 'eu', 'ro', 'sv', 'da', 'no', 'fi', 'cs', 'el', 'hu', 'hi'];
const provenance = { type: 'enum', values: PROVENANCE, default: 'declared' };
const long = { type: 'text', max: 8000 };

export const SECTIONS = {
  links: {
    table: 'dossier_links', entity: 'dossier_link', label: 'Link', archivable: false,
    fields: { kind: { type: 'enum', values: ['linkedin', 'github', 'website', 'portfolio', 'other'], default: 'other' }, label: { type: 'text', max: 120 },
      url: { type: 'url', required: true }, position: { type: 'integer', min: 0, default: 0 } },
    name: (r) => r.label || r.url,
  },
  skills: {
    table: 'dossier_skills', entity: 'dossier_skill', label: 'Skill', archivable: true,
    fields: { name: { type: 'text', required: true, max: 80 },
      category: { type: 'enum', values: ['programming', 'web_development', 'automation', 'manual_testing', 'qa', 'ai_evaluation', 'system_administration', 'hardware', 'networking', 'customer_service', 'logistics', 'team_management', 'product_management', 'business_analysis', 'project_management', 'ai_operations', 'game_design', 'data_quality', 'language_services', 'security_compliance', 'soft_skills', 'other'], default: 'other' },
      level: { type: 'enum', values: ['basic', 'intermediate', 'advanced', 'expert'] }, level_basis: { type: 'enum', values: BASIS },
      years: { type: 'number', min: 0 }, years_basis: { type: 'enum', values: BASIS }, notes: { type: 'text', max: 2000 }, provenance },
    name: (r) => r.name,
  },
  experiences: {
    table: 'dossier_experiences', entity: 'dossier_experience', label: 'Experience', archivable: true, skills: true,
    fields: { organization: { type: 'text', required: true, max: 200 }, role: { type: 'text', required: true, max: 200 },
      activity_kind: { type: 'enum', values: ['employment', 'self_employed', 'freelance', 'internship', 'volunteer', 'other'], required: true },
      paid: { type: 'tristate' }, engagement: { type: 'enum', values: ['full_time', 'part_time', 'minijob', 'working_student', 'temporary', 'contract', 'other'] },
      work_mode: { type: 'enum', values: ['remote', 'hybrid', 'onsite'] }, start_date: { type: 'partial_date' }, end_date: { type: 'partial_date' },
      is_current: { type: 'flag' }, city: { type: 'text', max: 120 }, country: { type: 'text', max: 80 }, duties: long, responsibilities: long,
      tools: { type: 'list' }, achievements: long, notes: { type: 'text', max: 4000 }, provenance,
      client_id: { type: 'ref', ref: 'clients' }, platform_id: { type: 'ref', ref: 'platforms' }, project_id: { type: 'ref', ref: 'projects' } },
    name: (r) => `${r.role} · ${r.organization}`,
  },
  education: {
    table: 'dossier_education', entity: 'dossier_education', label: 'Education', archivable: true, skills: true,
    fields: { institution: { type: 'text', required: true, max: 200 }, programme: { type: 'text', required: true, max: 200 },
      level: { type: 'enum', values: ['secondary', 'vocational', 'higher_vocational', 'bachelor', 'master', 'doctorate', 'other'] },
      status: { type: 'enum', values: ['completed', 'in_progress', 'incomplete'], required: true }, qualification: { type: 'text', max: 200 },
      start_date: { type: 'partial_date' }, end_date: { type: 'partial_date' }, city: { type: 'text', max: 120 }, country: { type: 'text', max: 80 },
      description: long, provenance },
    name: (r) => `${r.programme} · ${r.institution}`,
  },
  credentials: {
    table: 'dossier_credentials', entity: 'dossier_credential', label: 'Credential', archivable: true, skills: true,
    fields: { kind: { type: 'enum', values: ['course', 'certification', 'self_study'], required: true }, title: { type: 'text', required: true, max: 200 },
      issuer: { type: 'text', max: 200 }, issued_date: { type: 'partial_date' }, expires_date: { type: 'partial_date' },
      credential_id: { type: 'text', max: 200 }, verification_url: { type: 'url' },
      document_status: { type: 'enum', values: ['available', 'not_available', 'unknown'], default: 'unknown' }, hours: { type: 'number', min: 0 },
      description: { type: 'text', max: 4000 }, provenance },
    name: (r) => r.title,
  },
  projects: {
    table: 'dossier_projects', entity: 'dossier_project', label: 'Project', archivable: true, skills: true,
    fields: { name: { type: 'text', required: true, max: 200 }, kind: { type: 'enum', values: ['personal', 'professional', 'collaborative', 'open_source', 'academic', 'other'], required: true },
      status: { type: 'enum', values: ['idea', 'active', 'paused', 'completed', 'archived'] }, role: { type: 'text', max: 200 }, description: long,
      goal: { type: 'text', max: 4000 }, start_date: { type: 'partial_date' }, end_date: { type: 'partial_date' }, technologies: { type: 'list' },
      features: long, problems_solved: long, results: long, links: { type: 'links' }, provenance },
    name: (r) => r.name,
  },
  languages: {
    table: 'dossier_languages', entity: 'dossier_language', label: 'Language', archivable: true,
    fields: { code: { type: 'enum', values: LANGUAGE_CODES, required: true }, level: { type: 'enum', values: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'native'] },
      level_basis: { type: 'enum', values: BASIS }, credential_id: { type: 'integer', min: 1 }, certificate: { type: 'text', max: 200 },
      notes: { type: 'text', max: 2000 }, provenance },
    name: (r) => r.code,
  },
};
const ORDER = ['personal', 'links', 'skills', 'experiences', 'education', 'credentials', 'projects', 'languages'];
const LEVEL_ORDER = ['native', 'C2', 'C1', 'B2', 'B1', 'A2', 'A1'];
const PARTIAL = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

// ---- validation ---------------------------------------------------------------------------------------------------

function checkCustom(spec, value, name, errors) {
  if (value === undefined) return undefined;
  if (value === '' || value === null) {
    if (spec.type === 'list' || spec.type === 'links') return [];
    return null;
  }
  switch (spec.type) {
    case 'partial_date': {
      const m = PARTIAL.exec(String(value));
      if (!m || (m[2] && (Number(m[2]) < 1 || Number(m[2]) > 12))) errors[name] = 'Use YYYY, YYYY-MM or YYYY-MM-DD';
      return String(value);
    }
    case 'url': {
      let v = String(value).trim();
      if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
      try { new URL(v); } catch { errors[name] = 'Must be a web address'; }
      return v;
    }
    case 'list':
      if (!Array.isArray(value) || value.some((x) => typeof x !== 'string')) errors[name] = 'Must be a list of text';
      return Array.isArray(value) ? value.map((x) => String(x).trim()).filter(Boolean) : [];
    case 'links':
      if (!Array.isArray(value)) errors[name] = 'Must be a list of { label, url }';
      return Array.isArray(value) ? value.filter((l) => l && l.url).map((l) => ({ label: l.label || null, url: l.url })) : [];
    case 'tristate':
      return value === true || value === 1 || value === 'true' ? true : value === false || value === 0 || value === 'false' ? false : null;
    case 'flag':
      return value === true || value === 1 || value === 'true';
    default:
      return value;
  }
}
const CUSTOM = ['partial_date', 'url', 'list', 'links', 'tristate', 'flag'];

function validateItem(name, body, { partial = false } = {}) {
  const s = SECTIONS[name];
  const errors = {};
  const custom = {};
  const plainFields = {};
  const plainBody = {};
  for (const [k, spec] of Object.entries(s.fields)) {
    if (CUSTOM.includes(spec.type)) {
      const v = checkCustom(spec, body[k], k, errors);
      if (v !== undefined) custom[k] = v;
      else if (!partial) {
        if (spec.required) errors[k] = 'Required';
        custom[k] = spec.type === 'list' || spec.type === 'links' ? [] : spec.type === 'flag' ? false : null;
      }
    } else {
      plainFields[k] = spec;
      if (body[k] !== undefined) plainBody[k] = body[k];
    }
  }
  for (const k of Object.keys(body)) if (!s.fields[k]) errors[k] = 'Unknown field';
  if (Object.keys(errors).length) invalid(errors);
  return { ...validate(plainFields, plainBody, { partial }), ...custom };
}

function crossCheck(name, item) {
  const errors = {};
  const pairs = { experiences: ['start_date', 'end_date'], education: ['start_date', 'end_date'], credentials: ['issued_date', 'expires_date'], projects: ['start_date', 'end_date'] }[name];
  if (pairs && item[pairs[0]] && item[pairs[1]] && item[pairs[1]] < item[pairs[0]]) errors[pairs[1]] = 'Must not be before the start';
  if (name === 'experiences' && item.is_current && item.end_date) errors.end_date = 'A current position has no end date';
  if (name === 'education' && item.qualification && item.status !== 'completed') errors.qualification = 'Only completed studies have a qualification';
  if ((name === 'skills' || name === 'languages') && item.level && !item.level_basis) errors.level_basis = 'Say whether the level is self-assessed, estimated or certified';
  if (name === 'skills' && item.years != null && !item.years_basis) errors.years_basis = 'Say whether the years are self-assessed, estimated or certified';
  if (Object.keys(errors).length) invalid(errors);
}

const fold = (v) => String(v ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').trim();

function parseLinks(body, current = []) {
  if (body.skill_links === undefined && body.skill_ids === undefined) return current;
  const raw = body.skill_links ?? body.skill_ids.map((id) => ({ skill_id: id }));
  if (!Array.isArray(raw)) invalid({ skill_links: 'Must be a list' });
  const out = [];
  for (const l of raw) {
    const id = Number(l?.skill_id ?? l);
    if (!byId('dossier_skills', id)) invalid({ skill_links: `Unknown skill id ${l?.skill_id ?? l}` });
    const contribution = l?.contribution ?? current.find((c) => c.skill_id === id)?.contribution ?? 'unknown';
    if (!CONTRIBUTIONS.includes(contribution)) invalid({ skill_links: `contribution must be one of: ${CONTRIBUTIONS.join(', ')}` });
    if (!out.some((o) => o.skill_id === id)) out.push({ skill_id: id, contribution });
  }
  return out.sort((a, b) => a.skill_id - b.skill_id);
}

function parseTerms(raw, skillId, skillName) {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) invalid({ terms: 'Must be a list' });
  const terms = raw.map((t) => ({ term: String(t?.term ?? '').trim(), lang: t?.lang || null, kind: t?.kind ?? 'synonym', status: t?.status ?? 'confirmed' }));
  for (const t of terms) {
    if (!t.term) invalid({ terms: 'Every term needs text' });
    if (!TERM_KINDS.includes(t.kind)) invalid({ terms: `kind must be one of: ${TERM_KINDS.join(', ')}` });
    if (fold(t.term) === fold(skillName)) invalid({ terms: 'A term must differ from the skill name' });
  }
  for (const other of table('dossier_skills')) {
    if (other.id === skillId) continue;
    const taken = [other.name, ...other.terms.filter((t) => t.kind !== 'related').map((t) => t.term)].map(fold);
    const clash = terms.find((t) => t.kind !== 'related' && taken.includes(fold(t.term)));
    if (clash) throw new HttpError(409, 'A record with this value already exists', { terms: `«${clash.term}» already names «${other.name}»`, matches: other.name });
  }
  return terms;
}

function checkSkillName(id, name) {
  const other = table('dossier_skills').find((s) => s.id !== id && (fold(s.name) === fold(name) || s.terms.some((t) => t.kind !== 'related' && fold(t.term) === fold(name))));
  if (other) throw new HttpError(409, 'A record with this value already exists', { name: 'A skill with this name or term already exists', matches: other.name });
}

// ---- items ----------------------------------------------------------------------------------------------------------

function expiryState(expires) {
  if (!expires) return 'none';
  const t = today();
  const end = expires.length === 4 ? `${expires}-12-31` : expires.length === 7 ? `${expires}-31` : expires;
  if (end < t) return 'expired';
  const soon = new Date(Date.parse(`${t}T00:00:00Z`) + 90 * 86400000).toISOString().slice(0, 10);
  return end <= soon ? 'expiring_soon' : 'valid';
}

export function itemView(name, row) {
  const s = SECTIONS[name];
  const item = { ...row };
  if (s.archivable) { item.archived = Boolean(row.archived_at); item.archived_at = row.archived_at ?? null; }
  if (s.skills) { item.skill_links = row.skill_links ?? []; item.skill_ids = item.skill_links.map((l) => l.skill_id); }
  if (name === 'credentials') item.expiry_state = expiryState(row.expires_date);
  if (name === 'skills') item.terms = row.terms ?? [];
  return item;
}

function sorted(name, rows) {
  const list = [...rows];
  const key = {
    links: (r) => [r.position ?? 0, r.id],
    skills: (r) => [fold(r.name)],
    languages: (r) => [LEVEL_ORDER.indexOf(r.level) === -1 ? 9 : LEVEL_ORDER.indexOf(r.level), r.code],
  }[name] ?? ((r) => [r.is_current ? 0 : 1, `~${r.end_date ?? r.expires_date ?? '9999'}`, `~${r.start_date ?? r.issued_date ?? ''}`]);
  const desc = !['links', 'skills', 'languages'].includes(name);
  list.sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    for (let i = 0; i < ka.length; i += 1) {
      if (ka[i] < kb[i]) return desc && i > 0 ? 1 : -1;
      if (ka[i] > kb[i]) return desc && i > 0 ? -1 : 1;
    }
    return a.id - b.id;
  });
  return list;
}

export const list = (name, { includeArchived = true } = {}) => sorted(name, table(SECTIONS[name].table).filter((r) => includeArchived || !r.archived_at)).map((r) => itemView(name, r));

function getRow(name, id) {
  const row = byId(SECTIONS[name].table, id);
  if (!row) throw notFound(SECTIONS[name].label);
  return row;
}

export function createItem(name, body) {
  const s = SECTIONS[name];
  const { skill_ids: _a, skill_links: _b, terms: rawTerms, ...rest } = body ?? {};
  if (rawTerms !== undefined && name !== 'skills') invalid({ terms: 'Unknown field' });
  if ((_a !== undefined || _b !== undefined) && !s.skills) invalid({ skill_links: 'Unknown field' });
  const data = validateItem(name, rest);
  crossCheck(name, data);
  const links = s.skills ? parseLinks(body) : undefined;
  let terms;
  if (name === 'skills') { checkSkillName(null, data.name); terms = parseTerms(rawTerms ?? [], null, data.name); }
  const at = sqlNow();
  const row = insert(s.table, { ...data, ...(s.skills ? { skill_links: links } : {}), ...(name === 'skills' ? { terms } : {}),
    ...(s.archivable ? { archived_at: null } : {}), created_at: at, updated_at: at });
  return itemView(name, row);
}

export function updateItem(name, id, body) {
  const s = SECTIONS[name];
  const row = getRow(name, id);
  const { skill_ids: _a, skill_links: _b, terms: rawTerms, ...rest } = body ?? {};
  if (rawTerms !== undefined && name !== 'skills') invalid({ terms: 'Unknown field' });
  const data = validateItem(name, rest, { partial: true });
  const merged = { ...row, ...data };
  crossCheck(name, merged);
  const links = s.skills ? parseLinks(body, row.skill_links ?? []) : undefined;
  if (name === 'skills') {
    if (data.name !== undefined) checkSkillName(id, data.name);
    const terms = parseTerms(rawTerms, id, merged.name);
    if (terms !== undefined) row.terms = terms;
  }
  Object.assign(row, data, s.skills ? { skill_links: links } : {}, { updated_at: sqlNow() });
  return itemView(name, row);
}

function setArchived(name, id, archived) {
  const row = getRow(name, id);
  if (Boolean(row.archived_at) !== archived) Object.assign(row, { archived_at: archived ? sqlNow() : null, updated_at: sqlNow() });
  return itemView(name, row);
}

function removeItem(name, id) {
  const t = table(SECTIONS[name].table);
  const i = t.findIndex((r) => r.id === id);
  if (i === -1) throw notFound(SECTIONS[name].label);
  t.splice(i, 1);
  if (name === 'skills') {
    for (const sec of ['experiences', 'education', 'credentials', 'projects']) {
      for (const r of table(SECTIONS[sec].table)) r.skill_links = (r.skill_links ?? []).filter((l) => l.skill_id !== id);
    }
  }
}

/** Education ⇄ credentials: one item becomes the other, keeping skills and provenance; extra fields go to the description. */
function move(name, id, body) {
  const row = getRow(name, id);
  const lines = (...p) => p.filter(Boolean).join('\n') || null;
  let target;
  let data;
  if (name === 'education') {
    if (!['course', 'certification', 'self_study'].includes(body?.kind)) invalid({ kind: 'kind must be one of: course, certification, self_study' });
    target = 'credentials';
    data = { kind: body.kind, title: row.programme, issuer: row.institution, issued_date: row.end_date ?? row.start_date ?? null,
      document_status: row.provenance === 'documented' ? 'available' : 'unknown', provenance: row.provenance,
      description: lines(row.description, row.qualification ? `Titulación indicada: ${row.qualification}` : null,
        row.start_date && row.end_date && row.start_date !== row.end_date ? `Periodo: ${row.start_date} – ${row.end_date}` : null,
        [row.city, row.country].filter(Boolean).join(', ') ? `Lugar: ${[row.city, row.country].filter(Boolean).join(', ')}` : null) };
  } else {
    if (!['completed', 'in_progress', 'incomplete'].includes(body?.status)) invalid({ status: 'status must be one of: completed, in_progress, incomplete' });
    if (!row.issuer) invalid({ issuer: 'An institution is required in education: add the issuer first' });
    target = 'education';
    data = { programme: row.title, institution: row.issuer, status: body.status, level: body.level || null, end_date: row.issued_date ?? null,
      provenance: row.provenance, description: lines(row.description, row.credential_id ? `Identificador: ${row.credential_id}` : null,
        row.verification_url ? `Verificación: ${row.verification_url}` : null, row.hours ? `Horas: ${row.hours}` : null) };
  }
  const item = createItem(target, { ...data, skill_links: row.skill_links ?? [] });
  removeItem(name, id);
  return { section: target, item };
}

// ---- personal, overview ----------------------------------------------------------------------------------------------

const PERSONAL = ['professional_name', 'headline', 'summary', 'city', 'country', 'email', 'phone'];
const personal = () => db().dossier_personal ?? { ...Object.fromEntries(PERSONAL.map((k) => [k, null])), updated_at: null };

function setPersonal(body) {
  const spec = Object.fromEntries(PERSONAL.map((k) => [k, { type: 'text', max: k === 'summary' ? 4000 : 254 }]));
  const data = validate(spec, body ?? {});
  db().dossier_personal = { ...data, updated_at: sqlNow() };
  return db().dossier_personal;
}

export function overview({ includeArchived = true } = {}) {
  const items = Object.fromEntries(Object.keys(SECTIONS).map((n) => [n, list(n, { includeArchived })]));
  const evidence = new Map();
  for (const n of ['experiences', 'education', 'credentials', 'projects']) {
    for (const it of items[n]) {
      for (const l of it.skill_links) {
        if (!evidence.has(l.skill_id)) evidence.set(l.skill_id, []);
        evidence.get(l.skill_id).push({ section: n, id: it.id, name: SECTIONS[n].name(it), contribution: l.contribution });
      }
    }
  }
  items.skills = items.skills.map((s) => ({ ...s, evidence: evidence.get(s.id) ?? [] }));
  const ordered = Object.fromEntries(ORDER.filter((k) => k !== 'personal').map((k) => [k, items[k]]));
  return { personal: personal(), ...ordered };
}

function linkedRecords(experiences) {
  const out = { clients: {}, platforms: {}, projects: {} };
  for (const [key, t] of [['client_id', 'clients'], ['platform_id', 'platforms'], ['project_id', 'projects']]) {
    for (const e of experiences) if (e[key] != null) { const r = byId(t, e[key]); if (r) out[t][r.id] = r.name; }
  }
  return out;
}

// ---- preferences and Discovery sync (the Discovery profile is the single copy) -----------------------------------------

export const PREFERENCE_KEYS = ['work_modes', 'availability', 'preferred_employment', 'residence', 'min_hourly_rate', 'currency', 'dealbreakers'];
let profileHooks = { get: () => ({}), set: () => {} };
export const setProfileHooks = (hooks) => { profileHooks = hooks; };

function preferences() {
  const p = profileHooks.get();
  return { ...Object.fromEntries(PREFERENCE_KEYS.map((k) => [k, p[k]])), specialties: (p.specialties ?? []).map((s) => ({ id: s.id, label: s.label })) };
}

const MAX_TERMS = { professional_skills: 100, personal_project_skills: 100, community_contributions: 40 };
function proposeSync() {
  const d = overview({ includeArchived: false });
  const profile = profileHooks.get();
  const skillName = new Map(d.skills.map((s) => [s.id, s.name]));
  const lists = { professional_skills: new Map(), personal_project_skills: new Map(), community_contributions: new Map() };
  const add = (target, value, src) => {
    const t = String(value ?? '').trim().toLowerCase();
    if (!t) return;
    if (!lists[target].has(t)) lists[target].set(t, []);
    const s = lists[target].get(t);
    if (!s.some((x) => x.section === src.section && x.id === src.id)) s.push(src);
  };
  for (const e of d.experiences) {
    if (e.paid !== true) continue;
    const src = { section: 'experiences', id: e.id, name: `${e.role} · ${e.organization}` };
    for (const id of e.skill_ids) add('professional_skills', skillName.get(id), src);
    for (const tool of e.tools ?? []) add('professional_skills', tool, src);
  }
  for (const p of d.projects) {
    const target = p.kind === 'professional' ? 'professional_skills' : p.kind === 'open_source' ? 'community_contributions' : 'personal_project_skills';
    const src = { section: 'projects', id: p.id, name: p.name };
    for (const id of p.skill_ids) add(target, skillName.get(id), src);
    for (const tech of p.technologies ?? []) add(target, tech, src);
  }
  const groupOf = (id) => {
    const entries = [...lists[id].entries()].slice(0, MAX_TERMS[id]);
    const current = [...(profile.experience?.[id] ?? [])];
    const proposed = entries.map(([v]) => v);
    const cur = new Set(current);
    const next = new Set(proposed);
    return { id, available: entries.length > 0, reason: entries.length ? null : 'no_dossier_data', current, proposed,
      added: proposed.filter((v) => !cur.has(v)), removed: current.filter((v) => !next.has(v)),
      unchanged: [...current].sort().join('|') === [...proposed].sort().join('|'), nothing_to_add: proposed.every((v) => cur.has(v)),
      truncated: lists[id].size > MAX_TERMS[id], sources: Object.fromEntries(entries) };
  };
  const fmt = (l) => ({ code: l.code, level: l.level ?? null, approximate: Boolean(l.approximate) });
  const current = (profile.languages ?? []).map(fmt);
  const proposed = d.languages.map((l) => ({ code: l.code, level: l.level ?? null, approximate: l.level_basis === 'estimated' }));
  const key = (l) => `${l.level}|${l.approximate}`;
  const cur = new Map(current.map((l) => [l.code, l]));
  const next = new Map(proposed.map((l) => [l.code, l]));
  const languages = { id: 'languages', available: proposed.length > 0, reason: proposed.length ? null : 'no_dossier_data', current, proposed,
    added: proposed.filter((l) => !cur.has(l.code)).map((l) => l.code), removed: current.filter((l) => !next.has(l.code)).map((l) => l.code),
    changed: proposed.filter((l) => cur.has(l.code) && key(cur.get(l.code)) !== key(l)).map((l) => l.code),
    unchanged: current.length === proposed.length && proposed.every((l) => cur.has(l.code) && key(cur.get(l.code)) === key(l)),
    nothing_to_add: proposed.every((l) => cur.has(l.code) && key(cur.get(l.code)) === key(l)), truncated: false,
    sources: Object.fromEntries(d.languages.map((l) => [l.code, [{ section: 'languages', id: l.id, name: l.code }]])) };
  return { groups: [languages, ...['professional_skills', 'personal_project_skills', 'community_contributions'].map(groupOf)],
    not_derived: ['experience.professional_years', 'experience.personal_projects_years', 'experience.management_years'] };
}

function applySync(body) {
  const groups = body?.groups;
  const all = ['languages', 'professional_skills', 'personal_project_skills', 'community_contributions'];
  if (!Array.isArray(groups) || !groups.length || groups.some((g) => !all.includes(g))) invalid({ groups: `groups must be a non-empty list of: ${all.join(', ')}` });
  const mode = body.mode ?? 'merge';
  if (!['merge', 'replace'].includes(mode)) invalid({ mode: 'mode must be one of: merge, replace' });
  const preview = proposeSync();
  const profile = structuredClone(profileHooks.get());
  profile.experience = { ...profile.experience };
  for (const id of new Set(groups)) {
    const g = preview.groups.find((x) => x.id === id);
    if (!g.available) throw new HttpError(409, `The dossier has no data for ${id}; nothing to apply`);
    const lang = (l) => ({ code: l.code, level: l.level, ...(l.approximate ? { approximate: true } : {}) });
    if (id === 'languages') {
      const prop = new Map(g.proposed.map((l) => [l.code, l]));
      profile.languages = mode === 'replace' ? g.proposed.map(lang)
        : [...g.current.map((l) => lang(prop.get(l.code) ?? l)), ...g.proposed.filter((l) => !g.current.some((c) => c.code === l.code)).map(lang)];
    } else {
      profile.experience[id] = mode === 'replace' ? g.proposed : [...g.current, ...g.added].slice(0, MAX_TERMS[id]);
    }
  }
  profileHooks.set(profile);
  return { applied: [...new Set(groups)], mode, preview: proposeSync() };
}

// ---- AI changes: revert (create → archive; update → restore the earlier values unless changed since) -----------------

const SECTION_OF_ENTITY = Object.fromEntries(Object.entries(SECTIONS).map(([n, s]) => [s.entity, n]));

function revertDossier(change, { force }) {
  const name = SECTION_OF_ENTITY[change.entity];
  if (!name) throw new HttpError(409, 'This change cannot be reverted automatically', { reason: 'unsupported' });
  const row = byId(SECTIONS[name].table, change.entity_id);
  if (!row) throw new HttpError(409, 'The record no longer exists', { reason: 'gone' });
  if (change.action === 'create') return { item: setArchived(name, row.id, true) };
  const after = change.after ?? {};
  const conflicts = Object.keys(after).filter((k) => JSON.stringify(row[k] ?? null) !== JSON.stringify(after[k] ?? null));
  if (conflicts.length && !force) throw new HttpError(409, 'These fields changed after the AI change; revert with force to overwrite them', { reason: 'conflict', fields: conflicts.join(', ') });
  Object.assign(row, change.before ?? {}, { updated_at: sqlNow() });
  return { item: itemView(name, row) };
}

/** Used by the simulated Alina (bridge): adds an item with provenance and logs it as an AI change. */
export function bridgeCreate(name, body, meta) {
  authorizeWrite('dossier', { group: 'dossier_fields', value: 'manage', name: 'dossier_manage' });
  if (!meta.reason) invalid({ reason: 'reason is required (≤ 500 characters)' });
  if (meta.request_key) {
    const prior = table('ai_changes').find((c) => c.request_key === meta.request_key && c.entity === SECTIONS[name].entity);
    if (prior) return { item: itemView(name, getRow(name, prior.entity_id)), change_id: prior.id, created: false, replayed: true };
  }
  const titleKey = { credentials: 'title', projects: 'name', skills: 'name' }[name];
  if (titleKey) {
    const dup = table(SECTIONS[name].table).find((r) => fold(r[titleKey]) === fold(body[titleKey]));
    if (dup) throw new HttpError(409, 'A record with this value already exists', { reason: 'possible_duplicate', matches: SECTIONS[name].name(dup) });
  }
  const item = createItem(name, body);
  const { created_at: _c, updated_at: _u, id: _i, archived: _a, archived_at: _aa, skill_ids: _s, expiry_state: _e, ...after } = item;
  const changeId = logAiChange(meta, { entity: SECTIONS[name].entity, entityId: item.id, action: 'create', before: null, after });
  return { item, change_id: changeId, created: true, replayed: false };
}

export function registerDossier() {
  setDossierReverter(revertDossier);
  // Simulated AchoBridge write used by «Simulate Alina activity»: same consent, policy and change log as the owner routes.
  route('POST', '/api/bridge/dossier/:section', (req) => {
    const name = req.params.section;
    if (!['credentials', 'projects', 'skills'].includes(name)) throw notFound('Section');
    const { reason, via, request_key: requestKey, ...body } = req.body ?? {};
    const r = bridgeCreate(name, body, { actor: 'ai', source: via === 'chatgpt' ? 'chatgpt' : 'alina', reason, request_key: requestKey ?? null });
    return { __status: r.replayed ? 200 : 201, body: r };
  });
  route('GET', '/api/dossier', () => { const o = overview(); return { ...o, linked_records: linkedRecords(o.experiences) }; });
  route('GET', '/api/dossier/personal', () => personal());
  route('PUT', '/api/dossier/personal', (req) => setPersonal(req.body));
  route('GET', '/api/dossier/preferences', () => preferences());
  route('PATCH', '/api/dossier/preferences', (req) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) invalid({ body: 'Body must be a JSON object' }, 'Body must be a JSON object');
    const unknown = Object.keys(body).filter((k) => !PREFERENCE_KEYS.includes(k));
    if (unknown.length) invalid(Object.fromEntries(unknown.map((k) => [k, 'Unknown field'])));
    profileHooks.set({ ...profileHooks.get(), ...body });
    return preferences();
  });
  route('GET', '/api/dossier/discovery-sync', () => proposeSync());
  route('POST', '/api/dossier/discovery-sync', (req) => applySync(req.body));
  route('POST', '/api/dossier/education/:id/move', (req) => move('education', parseId(req.params.id), req.body));
  route('POST', '/api/dossier/credentials/:id/move', (req) => move('credentials', parseId(req.params.id), req.body));
  for (const name of Object.keys(SECTIONS)) {
    const base = `/api/dossier/${name}`;
    route('GET', base, () => list(name));
    if (SECTIONS[name].archivable) {
      route('POST', `${base}/:id/archive`, (req) => setArchived(name, parseId(req.params.id), true));
      route('POST', `${base}/:id/restore`, (req) => setArchived(name, parseId(req.params.id), false));
    }
    route('POST', base, (req) => createItem(name, req.body), { status: 201 });
    route('GET', `${base}/:id`, (req) => itemView(name, getRow(name, parseId(req.params.id))));
    route('PATCH', `${base}/:id`, (req) => updateItem(name, parseId(req.params.id), req.body));
    route('DELETE', `${base}/:id`, (req) => { removeItem(name, parseId(req.params.id)); });
  }
}
