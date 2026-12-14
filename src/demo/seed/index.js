/**
 * Fictional demo data. Every person, company, amount and link here is invented (example.com addresses only). The seed
 * goes through the simulated API itself, so the stored records have exactly the shapes the pages read, and it is built
 * relative to the visitor's today so the dashboard and agenda always look current.
 */
import template from './template.json';
import { addDays, db, handle, instant, table, today } from '../server/core.js';
import { AREAS } from '../server/policy.js';

const call = (method, url, body) => {
  const r = handle(method, url, body);
  if (r.status >= 400) throw new Error(`Demo seed failed: ${method} ${url} → ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
};
const D = (n) => addDays(today(), n);
const sql = (days, hours = 0) => instant(days, hours).replace('T', ' ').replace('Z', '');

/** Moves every full date/instant of the captured template so its "today" becomes the visitor's today. */
function shiftDates(value, days) {
  const re = /^(\d{4}-\d{2}-\d{2})([T ][\d:.]+Z?)?$/;
  if (typeof value === 'string') {
    const m = re.exec(value);
    if (!m) return value;
    const shifted = new Date(Date.parse(`${m[1]}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
    return shifted + (m[2] ?? '');
  }
  if (Array.isArray(value)) return value.map((v) => shiftDates(v, days));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shiftDates(v, days)]));
  return value;
}

function seedPolicy(s) {
  const zero = Object.fromEntries(AREAS.map((a) => [a, 0]));
  const two = Object.fromEntries(AREAS.map((a) => [a, 2]));
  s.autonomy = {
    revision: 2, paused: false, levels: { ...two }, source: 'owner_ui', updated_at: instant(-24),
    history: [
      { revision: 1, paused: false, levels: { ...zero }, previous: null, source: 'migration', at: instant(-31) },
      { revision: 2, paused: false, levels: { ...two }, previous: { paused: false, levels: { ...zero } }, source: 'owner_ui', at: instant(-24) },
    ],
  };
  s.consent = {
    profile_fields: ['specialties', 'languages', 'residence', 'experience', 'skill_catalog', 'preferred_employment'],
    opportunity_fields: ['opportunities', 'next_action', 'manage'],
    dossier_fields: ['profile', 'location', 'links', 'experiences', 'education', 'credentials', 'credential_verification', 'projects', 'skills', 'languages', 'preferences', 'manage'],
    agenda_fields: ['read', 'write'],
    income_fields: ['read', 'write', 'transfer_write'],
    inbox_fields: ['read', 'report', 'record_decisions'],
    updated_at: instant(-24),
    history: [],
  };
}

function seedTemplate(s) {
  const shift = Math.round((Date.parse(`${today()}T00:00:00Z`) - Date.parse(`${template.captured_on}T00:00:00Z`)) / 86400000);
  const t = shiftDates(template, shift);
  s.discovery_profile = t.discovery.profile;
  s.discovery_connectors = t.discovery.connectors;
  s.discovery_staged = t.discovery.staged;
  s.tables.discovery_sources = t.discovery.sources.map((x) => ({ ...x, last_run_at: instant(-1, -3), last_success_at: instant(-1, -3), next_run_at: instant(0, 2) }));
  s.tables.discovery_companies = t.discovery.companies.map((c, i) => ({ ...c, last_reviewed_at: i === 1 ? D(-3) : i === 2 ? D(-40) : null }));
  s.tables.discovery_searches = t.discovery.searches;
  s.tables.discovery_jobs = t.discovery.jobs;
  s.tables.discovery_duplicates = t.discovery.duplicates.map((d) => ({ ...d, detected_at: instant(-7) }));
  s.tables.discovery_runs = t.discovery.sources.filter((x) => x.enabled).flatMap((x, i) => [1, 4, 8].map((days) => ({
    source_id: x.id, started_at: instant(-days, -3), finished_at: instant(-days, -3), status: 'ok', fetched: 30 + i * 7 + days, relevant: 3 + (days % 3),
    new_count: days === 8 ? 2 : days === 4 ? 1 : 0, updated_count: 1, closed_count: 0, message: 'Demo: simulated run, no request was sent to any job board.' })))
    .map((r, i) => ({ id: i + 1, ...r }));
  s.seq.discovery_jobs = Math.max(...t.discovery.jobs.map((j) => j.id), ...t.discovery.staged.map((j) => j.id));
  s.seq.discovery_sources = Math.max(...t.discovery.sources.map((x) => x.id));
  s.seq.discovery_companies = t.discovery.companies.length;
  s.seq.discovery_searches = t.discovery.searches.length;
  s.seq.discovery_duplicates = t.discovery.duplicates.length;
  s.seq.discovery_runs = s.tables.discovery_runs.length;
  // Dossier: items keep their shapes; computed fields are recomputed on read.
  s.dossier_personal = t.dossier.personal;
  for (const [name, tableName] of [['links', 'dossier_links'], ['skills', 'dossier_skills'], ['experiences', 'dossier_experiences'], ['education', 'dossier_education'],
    ['credentials', 'dossier_credentials'], ['projects', 'dossier_projects'], ['languages', 'dossier_languages']]) {
    s.tables[tableName] = t.dossier[name].map(({ archived, skill_ids: _s, expiry_state: _e, evidence: _v, ...row }) => row);
    s.seq[tableName] = Math.max(0, ...t.dossier[name].map((r) => r.id));
  }
}

const ai = (reason, key) => ({ reason, ...(key ? { request_key: key } : {}) });

export function seed(s) {
  seedPolicy(s);
  seedTemplate(s);

  // ---- Clients, wallets, platforms, projects (the owner's records) ----
  const nordlicht = call('POST', '/api/clients', { name: 'Nordlicht Mobility GmbH', company: 'Nordlicht Mobility GmbH', email: 'qa-team@nordlicht.example.com', country: 'DE', notes: 'Ride-sharing app. Main contact: Jonas (QA lead).' });
  const kranich = call('POST', '/api/clients', { name: 'Kranich Health AG', company: 'Kranich Health AG', email: 'projects@kranich.example.com', country: 'DE', notes: 'Patient portal, accessibility audits.' });
  const bergmann = call('POST', '/api/clients', { name: 'Bergmann & Voss Logistics', company: 'Bergmann & Voss Logistics KG', email: 'it@bergmann-voss.example.com', country: 'DE', vat_id: 'DE000000001' });
  const lumen = call('POST', '/api/clients', { name: 'Lumen Learning Studio', email: 'hello@lumen.example.com', country: 'NL', notes: 'LMS regression testing, project paused.' });

  const wPlatform = call('POST', '/api/wallets', { name: 'Testwerk Crowd', kind: 'platform', currency: 'USD', notes: 'Balance held by the fictional crowdtesting platform.' });
  const wPay = call('POST', '/api/wallets', { name: 'Payvia', kind: 'intermediary', currency: 'USD', notes: 'Fictional payment intermediary.' });
  const wBank = call('POST', '/api/wallets', { name: 'Elbe Direktbank', kind: 'bank', currency: 'EUR', notes: 'Fictional business account.' });
  const testwerk = call('POST', '/api/platforms', { name: 'Testwerk Crowd', website: 'https://testwerk.example.com', active: 1, wallet_id: wPlatform.id, transfer_wallet_id: wPay.id, final_wallet_id: wBank.id, notes: 'Paid test cycles and bug bounties.' });
  call('POST', '/api/platforms', { name: 'Freelance Nexus', website: 'https://nexus.example.com', active: 1, notes: 'Freelance marketplace profile; no payouts yet.' });

  const pNordlicht = call('POST', '/api/projects', { name: 'Nordlicht — E2E test suite', client_id: nordlicht.id, status: 'active', billing_type: 'hourly', rate: 78, currency: 'EUR', start_date: D(-75) });
  const pKranich = call('POST', '/api/projects', { name: 'Kranich — Accessibility audit', client_id: kranich.id, status: 'active', billing_type: 'daily', rate: 620, currency: 'EUR', start_date: D(-20), end_date: D(18) });
  const pBergmann = call('POST', '/api/projects', { name: 'Bergmann & Voss — API contract tests', client_id: bergmann.id, status: 'completed', billing_type: 'fixed', rate: 4800, currency: 'EUR', start_date: D(-120), end_date: D(-45) });
  const pLumen = call('POST', '/api/projects', { name: 'Lumen — LMS regression', client_id: lumen.id, status: 'paused', billing_type: 'hourly', rate: 70, currency: 'EUR', start_date: D(-90) });

  // ---- Opportunities (applications) ----
  const opp = (o) => call('POST', '/api/opportunities', o);
  const brightwave = opp({ title: 'Senior QA Automation Engineer (Playwright)', company: 'Brightwave Fintech', source: 'Remotive', url: 'https://brightwave.example.com/jobs/senior-qa-automation',
    stage: 'interview', rate_type: 'hourly', rate: 90, currency: 'EUR', location: 'Remote, EU', remote: 1, applied_at: D(-19), next_action: 'Second interview with the engineering manager', next_action_date: D(2) });
  const helio = opp({ title: 'Test Automation Consultant', company: 'Helio Energy Systems', source: 'Arbeitnow', url: 'https://helio.example.com/careers/test-automation-consultant',
    stage: 'applied', rate_type: 'daily', rate: 680, currency: 'EUR', location: 'Leipzig, Germany (hybrid)', remote: 0, applied_at: D(-6), next_action: 'Wait for reply; follow up if nothing by next week', next_action_date: D(5) });
  const orbit = opp({ title: 'SDET (TypeScript, API testing)', company: 'Orbit Commerce', source: 'Himalayas', url: 'https://orbit.example.com/careers/sdet-typescript', stage: 'applied', rate_type: 'hourly', rate: 70, currency: 'USD', location: 'Worldwide', remote: 1, applied_at: D(-9), next_action: 'Recruiter call', next_action_date: D(1) });
  const civitas = opp({ title: 'QA Engineer, Mobile Apps', company: 'Civitas Digital', source: 'Arbeitnow', url: 'https://civitas.example.com/jobs/qa-mobile', stage: 'saved', location: 'Remote, Germany', remote: 1, next_action: 'Decide whether a permanent role fits', next_action_date: D(3) });
  const meridian = opp({ title: 'Quality Engineer (m/w/d)', company: 'Meridian Insurance', source: 'Arbeitnow', url: 'https://meridian.example.com/jobs/quality-engineer-hamburg', stage: 'rejected', location: 'Hamburg, Germany', remote: 0, applied_at: D(-34) });
  opp({ title: 'Game QA Tester (part-time)', company: 'Quanta Games', source: 'Jobicy', url: 'https://quanta.example.com/jobs/game-qa-part-time', stage: 'withdrawn', location: 'Remote, EU', remote: 1, applied_at: D(-28), notes: 'Withdrawn: hours overlapped with the Kranich audit.' });
  const kestrel = opp({ title: 'Accessibility Test Specialist (freelance)', company: 'Kestrel Public Services', source: 'Company watch list', url: 'https://kestrel.example.com/vacancies/accessibility-tester', stage: 'applied', rate_type: 'hourly', rate: 75, currency: 'EUR', location: 'Remote, Germany', remote: 1, applied_at: D(-14), next_action: 'Submit the sample audit', next_action_date: D(4) });
  const kranichOpp = opp({ title: 'Accessibility audit — patient portal', company: 'Kranich Health AG', client_id: kranich.id, project_id: pKranich.id, source: 'Referral', stage: 'accepted', rate_type: 'daily', rate: 620, currency: 'EUR', remote: 1, applied_at: D(-40) });

  // Owner timeline entries
  const ev = (o, e) => call('POST', `/api/applications/opportunities/${o.id}/events`, e);
  ev(brightwave, { type: 'applied', occurred_on: D(-19), title: 'Application sent through the careers page' });
  ev(brightwave, { type: 'interview', occurred_on: D(-8), title: 'First interview (45 min) with the QA lead', details: 'Talked about their flaky checkout tests.' });
  ev(helio, { type: 'applied', occurred_on: D(-6), title: 'Application with portfolio link' });
  ev(kestrel, { type: 'applied', occurred_on: D(-14), title: 'Applied via the vacancies page' });
  ev(meridian, { type: 'rejected', occurred_on: D(-21), title: 'Rejected: on-site role in Hamburg' });
  ev(kranichOpp, { type: 'accepted', occurred_on: D(-22), title: 'Signed the statement of work' });

  // Alina's earlier work through the simulated bridge (so «Cambios de Alina» has history)
  call('POST', `/api/bridge/opportunities/${orbit.id}/events`, { type: 'message', occurred_on: D(-4), title: 'Recruiter proposed a call', details: 'The recruiter asked for two time slots this week.', evidence_ref: 'demo-mail:orbit-recruiter-1', ...ai('Recorded the recruiter message on the application timeline.', 'seed-orbit-msg-1') });
  call('POST', `/api/bridge/opportunities/${orbit.id}/events`, { type: 'note', occurred_on: D(-3), title: 'Screening call scheduled', stage: 'screening', evidence_ref: 'demo-mail:orbit-recruiter-2', ...ai('The recruiter confirmed the call: stage moves to screening.', 'seed-orbit-msg-2') });
  call('POST', `/api/bridge/opportunities/${kestrel.id}/events`, { type: 'assessment', occurred_on: D(-5), title: 'Sample audit requested', stage: 'assessment', evidence_ref: 'demo-mail:kestrel-assessment', ...ai('Kestrel asked for a sample audit: stage moves to assessment.', 'seed-kestrel-assess') });
  call('POST', '/api/bridge/records/clients', { name: 'Atelier Fjord', email: 'studio@atelierfjord.example.com', country: 'SE', notes: 'Design studio asking about usability testing.', ...ai('A new prospect wrote twice about usability testing; created the client so the request is not lost.', 'seed-client-fjord') });
  call('PATCH', `/api/bridge/records/projects/${pKranich.id}`, { end_date: D(25), ...ai('Kranich confirmed the audit runs until the end of the sprint.') });
  call('POST', '/api/bridge/opportunities', { title: 'Mobile QA for a fitness app', company: 'Pulse Fitness Labs', source: 'Email', url: 'https://pulse.example.com/jobs/mobile-qa', stage: 'saved', remote: 1, next_action: 'Read the brief', next_action_date: D(6), ...ai('Saved an offer forwarded by a former colleague.', 'seed-opp-pulse') });
  const wrong = call('POST', '/api/bridge/opportunities', { title: 'Newsletter: «Top 10 testing tools»', company: 'Testing Weekly', source: 'Email', stage: 'saved', remote: 1, ...ai('Looked like a job offer in the inbox.', 'seed-opp-newsletter') });
  call('POST', `/api/applications/changes/${wrong.change_id}/revert`, {});
  // Dossier: a credential added by Alina from a fictional certificate e-mail
  const sk = table('dossier_skills').find((x) => x.name === 'Accessibility testing');
  call('POST', '/api/bridge/dossier/credentials', { kind: 'course', title: 'Screen reader testing workshop', issuer: 'Open Learning Example', issued_date: D(-10).slice(0, 7),
    hours: 6, document_status: 'available', provenance: 'documented', skill_links: [{ skill_id: sk.id, contribution: 'independent' }], ...ai('The certificate e-mail confirms the completed workshop.', 'seed-dossier-cert') });

  // ---- Agenda ----
  const task = (b) => call('POST', '/api/agenda/tasks', b).task;
  task({ title: 'Prepare questions for the Brightwave interview', priority: 'high', due_date: D(1), due_time: '17:00', opportunity_id: brightwave.id, company: 'Brightwave Fintech' });
  task({ title: 'Send Kranich the weekly audit summary', priority: 'normal', due_date: D(0), due_time: '16:00', project_id: pKranich.id, client_id: kranich.id });
  task({ title: 'Review flaky checkout tests with Jonas', priority: 'normal', due_date: D(2), project_id: pNordlicht.id, client_id: nordlicht.id });
  task({ title: 'Renew professional liability insurance', category: 'administrative', priority: 'high', due_date: D(-1), notes: 'Overdue on purpose: the dashboard shows it.' });
  task({ title: 'Quarterly VAT pre-registration', category: 'administrative', priority: 'urgent', due_date: D(9) });
  task({ title: 'Update portfolio with the flaky-radar case study', category: 'professional', priority: 'low', due_date: D(12) });
  task({ title: 'Book train to Leipzig office day (Helio)', category: 'personal', priority: 'low' });
  const done = task({ title: 'Invoice Nordlicht for last month', priority: 'high', due_date: D(-6), project_id: pNordlicht.id, client_id: nordlicht.id });
  call('POST', `/api/agenda/tasks/${done.id}/complete`, {});
  call('POST', '/api/bridge/agenda/tasks', { title: 'Send two time slots to the Orbit recruiter', priority: 'high', due_date: D(-3), opportunity_id: orbit.id, request_key: 'seed-task-orbit', source: 'alina' });
  const orbitTask = table('tasks').find((x) => x.title.startsWith('Send two time slots'));
  call('POST', `/api/agenda/tasks/${orbitTask.id}/complete`, {});
  call('POST', '/api/bridge/agenda/tasks', { title: 'Submit the Kestrel sample audit', priority: 'high', due_date: D(4), opportunity_id: kestrel.id, request_key: 'seed-task-kestrel', source: 'alina' });

  // ---- Hours ----
  const hours = [[pNordlicht, -1, 180, 'Stabilised the checkout tests'], [pNordlicht, -2, 240, 'Parallel runs in CI'], [pNordlicht, -6, 300, 'Payment flow E2E tests'],
    [pNordlicht, -8, 210, 'Test data factory'], [pNordlicht, -13, 360, 'Login and onboarding suite'], [pKranich, -1, 420, 'Audit: forms and error messages'],
    [pKranich, -3, 480, 'Screen reader pass (NVDA)'], [pKranich, -7, 450, 'Keyboard navigation audit'], [pLumen, -48, 120, 'Regression checklist']];
  for (const [p, d, m, text] of hours) call('POST', '/api/time-entries', { project_id: p.id, date: D(d), minutes: m, description: text, billable: 1, invoiced: d < -7 ? 1 : 0 });

  // ---- Incomes, payments, wallets and transfers ----
  const inc = (b) => call('POST', '/api/incomes', b);
  const n1 = inc({ concept: 'Nordlicht — E2E suite, previous month', amount: '6240.00', currency: 'EUR', status: 'confirmed', payment_mode: 'hourly', client_id: nordlicht.id, project_id: pNordlicht.id, recognized_date: D(-6), expected_payment_date: D(8), external_ref: 'INV-DEMO-0042' });
  const n0 = inc({ concept: 'Nordlicht — E2E suite, two months ago', amount: '5850.00', currency: 'EUR', status: 'confirmed', payment_mode: 'hourly', client_id: nordlicht.id, project_id: pNordlicht.id, recognized_date: D(-37), expected_payment_date: D(-23), external_ref: 'INV-DEMO-0037' });
  call('POST', `/api/incomes/${n0.id}/payments`, { date: D(-25), amount: '5850.00', method: 'bank_transfer', reference: 'INV-DEMO-0037' });
  call('POST', `/api/incomes/${n1.id}/payments`, { date: D(-1), amount: '3000.00', method: 'bank_transfer', reference: 'INV-DEMO-0042 (partial)' });
  const b0 = inc({ concept: 'Bergmann & Voss — API contract tests (fixed price)', amount: '4800.00', currency: 'EUR', status: 'confirmed', payment_mode: 'per_project', client_id: bergmann.id, project_id: pBergmann.id, recognized_date: D(-44), expected_payment_date: D(-30), external_ref: 'INV-DEMO-0035' });
  call('POST', `/api/incomes/${b0.id}/payments`, { date: D(-29), amount: '4800.00', method: 'bank_transfer', reference: 'INV-DEMO-0035' });
  inc({ concept: 'Kranich — accessibility audit (forecast)', amount: '12400.00', currency: 'EUR', status: 'forecast', payment_mode: 'per_project', client_id: kranich.id, project_id: pKranich.id, recognized_date: D(25), expected_payment_date: D(55) });
  const t1 = inc({ concept: 'Testwerk test cycle — banking app', amount: '180.00', currency: 'USD', status: 'confirmed', payment_mode: 'per_task', platform_id: testwerk.id, recognized_date: D(-26), external_ref: 'TW-CYCLE-8812' });
  const t2 = inc({ concept: 'Testwerk bug bounty — 3 accepted bugs', amount: '95.00', currency: 'USD', status: 'confirmed', payment_mode: 'per_task', platform_id: testwerk.id, recognized_date: D(-18), external_ref: 'TW-BUG-4410' });
  inc({ concept: 'Testwerk test cycle — travel booking', amount: '140.00', currency: 'USD', status: 'confirmed', payment_mode: 'per_task', platform_id: testwerk.id, recognized_date: D(-4), external_ref: 'TW-CYCLE-9030' });
  call('POST', `/api/wallets/${wPay.id}/adjustments`, { kind: 'opening', direction: 'in', currency: 'USD', amount: '12.40', date: D(-60), reason: 'Opening balance when the wallet was added' });
  call('POST', '/api/wallets/transfers', { from_wallet_id: wPlatform.id, to_wallet_id: wPay.id, status: 'completed', initiated_date: D(-15), received_date: D(-14), received: '270.50',
    items: [{ income_id: t1.id }, { income_id: t2.id }], reference: 'TW-PAYOUT-0310', notes: 'Platform payout' });
  call('POST', '/api/wallets/transfers', { from_wallet_id: wPay.id, to_wallet_id: wBank.id, from_currency: 'USD', to_currency: 'EUR', status: 'completed', initiated_date: D(-12), received_date: D(-10),
    received: '246.80', exchange_rate: '0.9124', items: [{ income_id: t1.id }, { income_id: t2.id }], reference: 'PV-WD-7781', notes: 'Withdrawal to the bank' });

  // ---- Decision inbox (Alina's exceptions) ----
  const report = (b) => call('POST', '/api/bridge/inbox/exceptions', b).exception;
  const x1 = report({ area: 'incomes', category: 'possible_duplicate', title: 'Two Testwerk cycles with almost the same reference', priority: 'normal', entity_refs: [`achohub:income/${t1.id}`],
    subject_key: 'testwerk-ref-8812', description: 'The platform e-mail mentions cycle TW-CYCLE-8812 twice with different amounts (180.00 and 18.00 USD).',
    recommendation: 'Keep the 180.00 USD income; the second mention looks like a typo in the e-mail.', reasoning: 'The platform dashboard export lists only one cycle with that reference.',
    evidence: [{ kind: 'email', source: 'demo-mail', ref: 'testwerk-payout-notice', label: 'Payout notice (fictional)', summary: 'Mentions TW-CYCLE-8812 twice.' }, { kind: 'record', ref: `achohub:income/${t1.id}`, label: 'Income in AchoHub' }],
    request_key: 'seed-inbox-dup' });
  report({ area: 'projects', category: 'professional_decision', title: 'Lumen project paused for seven weeks: close it or keep it?', priority: 'low', entity_refs: [`achohub:project/${pLumen.id}`],
    description: 'No hours or messages for seven weeks.', recommendation: 'Ask Lumen once more; if there is no answer in two weeks, mark the project as completed.',
    reasoning: 'Closing it keeps the active project list honest; nothing is lost because the records stay.', evidence: [{ kind: 'record', ref: `achohub:project/${pLumen.id}`, label: 'Project record' }], request_key: 'seed-inbox-lumen' });
  const x3 = report({ area: 'opportunities', category: 'required_confirmation', title: 'Archive the rejected Meridian application?', priority: 'low', entity_refs: [`achohub:opportunity/${meridian.id}`],
    recommendation: 'Archive it: the rejection is final and the role was on-site only.', reasoning: 'Archived applications leave the active board but keep their timeline.',
    evidence: [{ kind: 'record', ref: `achohub:opportunity/${meridian.id}`, label: 'Application timeline' }], request_key: 'seed-inbox-meridian' });
  call('POST', `/api/inbox/exceptions/${x3.id}/actions`, { action: 'answer', revision: x3.revision, decision: 'Yes, archive it.', execution: 'required' });
  const x4 = report({ area: 'clients', category: 'missing_information', title: 'Bergmann & Voss VAT ID missing', priority: 'normal', entity_refs: [`achohub:client/${bergmann.id}`],
    recommendation: 'Add the VAT ID from the signed contract.', evidence: [{ kind: 'document', source: 'demo-docs', ref: 'contract-bv', label: 'Signed contract (fictional)' }], request_key: 'seed-inbox-vat' });
  call('POST', `/api/inbox/exceptions/${x4.id}/actions`, { action: 'answer', revision: x4.revision, decision: 'I added it myself.', execution: 'none' });
  const x5 = report({ area: 'discovery', category: 'improvement_proposal', title: 'Add «accessibility» as a Discovery specialty weight 1.0?', priority: 'low', subject_key: 'discovery-a11y-weight',
    recommendation: 'Raise the weight: three of the last five good matches were accessibility roles.', request_key: 'seed-inbox-a11y' });
  call('POST', `/api/inbox/exceptions/${x5.id}/actions`, { action: 'defer', revision: x5.revision, deferred_until: D(10), note: 'Decide after the Kestrel assessment.' });
  const x6 = report({ area: 'mail', category: 'uncertain_identity', title: 'Is «J. Brandt» from Nordlicht the same person as Jonas?', priority: 'low', subject_key: 'nordlicht-contact-brandt', request_key: 'seed-inbox-contact' });
  call('POST', `/api/inbox/exceptions/${x6.id}/actions`, { action: 'dismiss', revision: x6.revision, note: 'Same person; nothing to change.' });
  void x1;

  // ---- Discovery ↔ applications links, backups ----
  for (const j of table('discovery_jobs')) {
    if (j.url === brightwave.url) Object.assign(j, { status: 'promoted', opportunity_id: brightwave.id });
    if (j.url === helio.url) Object.assign(j, { status: 'promoted', opportunity_id: helio.id });
  }
  s.tables.backups = [1, 2, 3, 8].map((d, i) => ({ id: i + 1, name: `achohub-${D(-d).replace(/-/g, '')}-0300-auto.sqlite`, kind: 'auto', createdAt: instant(-d, -2), size: 1802240 + i * 8192 }));
  s.seq.backups = 4;

  // Spread the creation times of the AI changes over the last weeks (they were all created just now).
  const changes = table('ai_changes');
  changes.forEach((c, i) => { c.created_at = sql(-(changes.length - i) * 2 - 1, 3); if (c.reverted_at) c.reverted_at = sql(-(changes.length - i) * 2, 5); });
  return db();
}
