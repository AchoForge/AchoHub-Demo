// Unit tests of the simulated backend and the scripted Alina scenarios (no browser needed).
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { loadMock } from './load-mock.mjs';

const m = await loadMock();
m.boot();

const get = (url) => {
  const r = m.handle('GET', url);
  assert.ok(r.status < 400, `GET ${url} → ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
};
const send = (method, url, body) => {
  const r = m.handle(method, url, body);
  assert.ok(r.status < 400, `${method} ${url} → ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
};
const opp = (company) => m.db().tables.opportunities.find((o) => o.company.startsWith(company));
const kinds = (entries) => entries.map((e) => e.kind);
const setPolicy = (patch) => {
  const { policy } = get('/api/bridge/autonomy');
  send('PUT', '/api/bridge/autonomy', { revision: policy.revision, paused: policy.paused, levels: policy.levels, ...patch });
};
const brightwaveDecision = () => {
  m.runScenario('C');
  const x = get('/api/inbox/exceptions?status=open').items.find((i) => i.title.startsWith('Brightwave'));
  send('POST', `/api/inbox/exceptions/${x.id}/actions`, { action: 'answer', revision: x.revision, decision: 'Negotiate: ask for 90 EUR/h.', execution: 'required' });
  return x.id;
};

beforeEach(() => m.resetState());

describe('seed data', () => {
  it('fills every module that the pages read', () => {
    const lists = ['/api/clients', '/api/opportunities', '/api/projects', '/api/platforms', '/api/time-entries', '/api/tasks', '/api/incomes', '/api/wallets', '/api/backups'];
    for (const url of lists) assert.ok(get(url).length > 0, `${url} is empty`);
    assert.ok(get('/api/discovery/jobs?status=active&scope=available&sort=score&limit=300').length > 0);
    assert.ok(get('/api/applications/changes').total > 0);
    assert.ok(get('/api/inbox/exceptions?status=active').items.length > 0);
    assert.ok(get('/api/dashboard'));
    assert.ok(get('/api/dossier'));
  });

  it('keeps the autonomy model of ADR 0054: four levels, pause off, all areas supervised', () => {
    const { policy, effective } = get('/api/bridge/autonomy');
    assert.equal(policy.paused, false);
    for (const level of Object.values(policy.levels)) assert.ok([0, 1, 2, 3].includes(level));
    assert.equal(effective.areas.opportunities.can_write, true);
  });

  it('survives a reload from storage and a reset returns to the seed', () => {
    m.runScenario('A');
    assert.equal(opp('Helio').stage, 'assessment');
    m.resetState();
    assert.equal(opp('Helio').stage, 'applied');
    assert.equal(m.processed('A'), false);
  });
});

describe('Simulate Alina activity', () => {
  it('A: the assessment invitation moves the stage, adds a timeline event and an Agenda task', () => {
    const changes = get('/api/applications/changes').total;
    const tasks = m.db().tables.tasks.length;
    assert.deepEqual(kinds(m.runScenario('A')).filter((k) => k === 'ok').length, 2);
    assert.equal(opp('Helio').stage, 'assessment');
    assert.ok(get('/api/applications/changes').total > changes);
    assert.equal(m.db().tables.tasks.length, tasks + 1);
    assert.ok(m.db().tables.tasks.some((t) => t.title.includes('Helio technical assessment')));
    assert.ok(m.db().tables.opportunity_events.some((e) => e.opportunity_id === opp('Helio').id && e.title === 'Technical assessment invitation'));
  });

  it('B: the duplicate notification changes nothing', () => {
    m.runScenario('A');
    const before = JSON.stringify(m.db().tables);
    const entries = m.runScenario('B');
    assert.ok(entries.some((e) => e.kind === 'replayed'));
    assert.ok(!entries.some((e) => e.kind === 'ok'));
    assert.equal(JSON.stringify(m.db().tables), before);
  });

  it('C: the contract offer becomes a decision with evidence, recommendation, reasoning, priority and the application', () => {
    m.runScenario('C');
    const x = get('/api/inbox/exceptions?status=open').items.find((i) => i.title.startsWith('Brightwave'));
    const detail = get(`/api/inbox/exceptions/${x.id}`);
    assert.equal(detail.priority, 'high');
    assert.ok(detail.evidence_count > 0 && detail.evidence.items.length > 0);
    assert.ok(detail.recommendation && detail.reasoning);
    assert.deepEqual(detail.entity_refs, [`achohub:opportunity/${opp('Brightwave').id}`]);
  });

  it('D: an approved decision waits while Alina is paused or lacks the permission, then succeeds on retry', () => {
    const id = brightwaveDecision();
    const pending = () => get(`/api/inbox/exceptions/${id}`);
    assert.equal(pending().status, 'decided');

    setPolicy({ paused: true });
    assert.ok(m.runScenario('D').some((e) => e.kind === 'failed'));
    assert.equal(pending().status, 'decided');
    assert.equal(pending().execution_state, 'failed');
    setPolicy({ paused: false });

    const consent = get('/api/bridge/consent');
    send('PUT', '/api/bridge/consent', { agenda_fields: consent.agenda_fields.filter((f) => f !== 'write') });
    assert.ok(m.runScenario('D').some((e) => e.kind === 'failed'));
    assert.equal(pending().status, 'decided');
    send('PUT', '/api/bridge/consent', { agenda_fields: consent.agenda_fields });

    assert.ok(m.runScenario('D').some((e) => e.kind === 'ok'));
    assert.equal(pending().status, 'resolved');
    assert.equal(get('/api/inbox/summary').counts.pending_execution, 0);
  });

  it('level 1 (Propose) sends a proposal to the inbox instead of writing', () => {
    setPolicy({ levels: { ...get('/api/bridge/autonomy').policy.levels, opportunities: 1 } });
    const entries = m.runScenario('A');
    assert.ok(entries.some((e) => e.kind === 'proposed'));
    assert.equal(opp('Helio').stage, 'applied');
  });

  it('E: every write is in «Cambios de Alina» with before/after and reason, and can be reverted', () => {
    m.runScenario('A');
    const change = get('/api/applications/changes').items.find((c) => c.entity === 'opportunity' && c.after?.stage === 'assessment');
    assert.ok(change, 'stage change is listed');
    assert.equal(change.before.stage, 'applied');
    assert.ok(change.reason);
    send('POST', `/api/applications/changes/${change.id}/revert`, {});
    assert.equal(opp('Helio').stage, 'applied');
  });
});
