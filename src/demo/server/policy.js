/**
 * Simulated AchoBridge consent (Preferencias → AchoBridge) and autonomy policy (ADR 0054). Same contract as the real
 * owner routes; the checks run in the visitor's browser and only guard simulated data: they are not a security boundary.
 */
import { HttpError, db, invalid, nowIso, route } from './core.js';

export const AREAS = ['opportunities', 'clients', 'platforms', 'projects', 'dossier', 'agenda', 'wallet_creation'];
const NOT_COVERED = ['income_imports', 'transfers', 'transfer_status', 'income_links', 'discovery', 'gmail', 'drive', 'document_preparation',
  'cloud_agenda_clients', 'owner_ui'];
const AVAILABLE = {
  available_fields: ['specialties', 'languages', 'residence', 'experience', 'enrollment', 'skill_catalog', 'preferred_employment'],
  available_opportunity_fields: ['opportunities', 'next_action', 'manage'],
  available_dossier_fields: ['profile', 'location', 'contact_email', 'contact_phone', 'links', 'experiences', 'education', 'credentials',
    'credential_verification', 'projects', 'skills', 'languages', 'preferences'],
  available_dossier_manage: 'manage',
  available_agenda_fields: ['read', 'write'],
  available_income_fields: ['read', 'write', 'transfer_write', 'wallet_manage'],
  available_inbox_fields: ['read', 'report', 'record_decisions'],
};
const GROUPS = {
  profile_fields: AVAILABLE.available_fields,
  opportunity_fields: AVAILABLE.available_opportunity_fields,
  dossier_fields: [...AVAILABLE.available_dossier_fields, 'manage'],
  agenda_fields: AVAILABLE.available_agenda_fields,
  income_fields: AVAILABLE.available_income_fields,
  inbox_fields: AVAILABLE.available_inbox_fields,
};

export const consentState = () => db().consent;
export const policyState = () => db().autonomy;

export function consentView() {
  const c = consentState();
  const has = (k, v) => c[k].includes(v);
  return {
    granted: c.profile_fields.length > 0,
    profile_fields: c.profile_fields,
    opportunities_granted: has('opportunity_fields', 'opportunities'),
    opportunity_fields: c.opportunity_fields,
    opportunities_manage_granted: has('opportunity_fields', 'manage'),
    dossier_granted: c.dossier_fields.some((f) => f !== 'manage'),
    dossier_fields: c.dossier_fields,
    dossier_manage_granted: has('dossier_fields', 'manage'),
    agenda_fields: c.agenda_fields,
    agenda_read_granted: has('agenda_fields', 'read'),
    agenda_write_granted: has('agenda_fields', 'write'),
    income_fields: c.income_fields,
    income_read_granted: has('income_fields', 'read'),
    income_write_granted: has('income_fields', 'write'),
    income_transfer_write_granted: has('income_fields', 'transfer_write'),
    income_wallet_manage_granted: has('income_fields', 'wallet_manage'),
    inbox_fields: c.inbox_fields,
    inbox_read_granted: has('inbox_fields', 'read'),
    inbox_report_granted: has('inbox_fields', 'report'),
    inbox_decisions_granted: has('inbox_fields', 'record_decisions'),
    updated_at: c.updated_at,
    ...AVAILABLE,
    history: c.history.slice(-20).reverse(),
  };
}

/** Consent needed to write in each area of the autonomy policy. */
function permissionGranted(area) {
  const c = consentState();
  switch (area) {
    case 'opportunities': case 'clients': case 'platforms': case 'projects': return c.opportunity_fields.includes('manage');
    case 'dossier': return c.dossier_fields.includes('manage');
    case 'agenda': return c.agenda_fields.includes('write');
    case 'wallet_creation': return c.income_fields.includes('wallet_manage');
    default: return false;
  }
}

export function effectivePolicy() {
  const p = policyState();
  const areas = {};
  for (const a of AREAS) {
    const configured = p.levels[a];
    const effective = p.paused ? 0 : configured;
    const granted = permissionGranted(a);
    let denial = null;
    if (!granted) denial = 'consent_required';
    else if (p.paused) denial = 'policy_paused';
    else if (configured < 2) denial = 'policy_blocked';
    areas[a] = { configured_level: configured, effective_level: effective, permission_granted: granted, can_write: !denial, denial_reason: denial,
      ...(a === 'dossier' ? { also_needs_read_group: true } : {}) };
  }
  return { policy_version: 1, available: true, revision: p.revision, paused: p.paused, pause_scope: 'bridge_administrative_writes', write_level: 2,
    levels: [0, 1, 2, 3], areas, not_covered: NOT_COVERED, granted_scopes_sufficient: false };
}

/**
 * The check in front of every covered bridge write: its consent first (own 403), then the policy (level, pause).
 * consent: { group, value, name } as the real 403 details name it.
 */
export function authorizeWrite(area, consent) {
  const c = consentState();
  if (consent && !c[consent.group].includes(consent.value)) {
    throw new HttpError(403, 'AchoBridge: the owner has not granted this permission in Preferencias', { consent: consent.name });
  }
  const p = policyState();
  if (!area) return;
  const configured = p.levels[area];
  const effective = p.paused ? 0 : configured;
  if (p.paused) throw new HttpError(403, 'Autonomy policy: Alina\'s administrative writes are paused', { policy: 'policy_paused', area, configured_level: configured, effective_level: 0 });
  if (configured < 2) throw new HttpError(403, `Autonomy policy: level ${configured} does not allow writes in ${area}`, { policy: 'policy_blocked', area, configured_level: configured, effective_level: effective });
}

/** Read checks of the bridge (consent only). */
export function authorizeRead(group, value, name) {
  if (!consentState()[group].includes(value)) throw new HttpError(403, 'AchoBridge: the owner has not granted this permission in Preferencias', { consent: name });
}

function autonomyView() {
  const p = policyState();
  return {
    policy: { ok: true, revision: p.revision, paused: p.paused, levels: { ...p.levels }, source: p.source, updated_at: p.updated_at },
    effective: effectivePolicy(),
    areas: AREAS, levels: [0, 1, 2, 3], write_level: 2, pause_scope: 'bridge_administrative_writes', not_covered: NOT_COVERED,
    history: [...p.history].reverse().slice(0, 20),
  };
}

export function registerPolicy() {
  route('GET', '/api/bridge/consent', () => consentView());
  route('PUT', '/api/bridge/consent', (req) => {
    const body = req.body;
    const keys = Object.keys(body);
    if (!keys.length) invalid({ body: 'Give at least one list' });
    const c = consentState();
    const next = {};
    for (const k of keys) {
      if (!GROUPS[k]) invalid({ [k]: 'Unknown field' });
      if (!Array.isArray(body[k]) || body[k].some((v) => !GROUPS[k].includes(v))) invalid({ [k]: `Must be a list of ${GROUPS[k].join(', ')}` });
      next[k] = [...new Set(body[k])];
    }
    const merged = { ...c, ...next };
    const requires = [['opportunity_fields', 'next_action', 'opportunities'], ['opportunity_fields', 'manage', 'opportunities'],
      ['dossier_fields', 'credential_verification', 'credentials'], ['agenda_fields', 'write', 'read'],
      ['income_fields', 'write', 'read'], ['income_fields', 'transfer_write', 'read'], ['income_fields', 'wallet_manage', 'read'],
      ['inbox_fields', 'report', 'read'], ['inbox_fields', 'record_decisions', 'read']];
    for (const [g, v, needs] of requires) if (merged[g].includes(v) && !merged[g].includes(needs)) invalid({ [g]: `${v} needs ${needs}` });
    const at = nowIso();
    Object.assign(c, next, { updated_at: at });
    c.history.push({ at, ...Object.fromEntries(Object.keys(GROUPS).map((g) => [g, [...c[g]]])) });
    return consentView();
  });

  route('GET', '/api/bridge/autonomy', () => autonomyView());
  route('PUT', '/api/bridge/autonomy', (req) => {
    const { revision, paused, levels } = req.body;
    const extra = Object.keys(req.body).filter((k) => !['revision', 'paused', 'levels'].includes(k));
    if (extra.length) invalid(Object.fromEntries(extra.map((k) => [k, 'Unknown field'])));
    if (typeof paused !== 'boolean') invalid({ paused: 'paused must be true or false' });
    if (!levels || typeof levels !== 'object' || Object.keys(levels).sort().join() !== [...AREAS].sort().join()
      || AREAS.some((a) => ![0, 1, 2, 3].includes(levels[a]))) invalid({ levels: 'Exactly the seven areas, each 0–3' });
    const p = policyState();
    if (revision !== p.revision) throw new HttpError(409, 'The policy changed meanwhile', { conflict: 'revision', current_revision: p.revision });
    const same = p.paused === paused && AREAS.every((a) => p.levels[a] === levels[a]);
    if (same) return { changed: false, policy: autonomyView().policy, effective: effectivePolicy() };
    const at = nowIso();
    const previous = { paused: p.paused, levels: { ...p.levels } };
    Object.assign(p, { revision: p.revision + 1, paused, levels: { ...levels }, source: 'owner_ui', updated_at: at });
    p.history.push({ revision: p.revision, paused, levels: { ...levels }, previous, source: 'owner_ui', at });
    return { changed: true, policy: autonomyView().policy, effective: effectivePolicy() };
  });
}

export function initialPolicyState(levels, paused = false) {
  const at = nowIso();
  return {
    consent: null,
    autonomy: { revision: 1, paused, levels: { ...levels }, source: 'migration', updated_at: at,
      history: [{ revision: 1, paused, levels: { ...levels }, previous: null, source: 'migration', at }] },
  };
}
