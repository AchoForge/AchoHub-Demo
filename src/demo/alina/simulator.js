/**
 * «Simulate Alina activity»: a fixed script, not an AI. Each fictional message is processed the way Alina Clover works
 * with AchoHub: through the (simulated) AchoBridge routes, which apply the owner's permissions and autonomy policy and
 * record every change in «Cambios de Alina». No model, e-mail, network or external service is involved.
 */
import { addDays, byId, db, handle, nowIso, save, table, today } from '../server/core.js';

const STEP = { ok: 'ok', replayed: 'replayed', blocked: 'blocked', proposed: 'proposed', info: 'info', failed: 'failed' };

function state() {
  const s = db();
  s.demo_sim ??= { log: [], ops: {}, processed: {} };
  return s.demo_sim;
}
export const simulationLog = () => [...state().log].reverse();
export const processed = (id) => Boolean(state().processed[id]);

function log(run, kind, text, extra = {}) {
  const entry = { at: nowIso(), run, kind, text, ...extra };
  state().log.push(entry);
  if (state().log.length > 200) state().log.shift();
  return entry;
}

/** One simulated AchoBridge request. Returns { status, body }; never throws. */
function bridge(method, url, body) {
  return handle(method, url, body);
}

const denialText = (body) => {
  const d = body?.details ?? {};
  if (d.consent) return { en: `permission «${d.consent}» is not granted in Preferences`, es: `el permiso «${d.consent}» no está concedido en Preferencias`, code: 'consent_required' };
  if (d.policy === 'policy_paused') return { en: 'Alina\'s administrative writes are paused', es: 'las escrituras administrativas de Alina están en pausa', code: 'policy_paused' };
  if (d.policy === 'policy_blocked') {
    const lvl = d.configured_level;
    return { en: `level ${lvl} (${lvl === 0 ? 'Observe' : 'Propose'}) in «${d.area}» does not allow writes`, es: `el nivel ${lvl} (${lvl === 0 ? 'Observar' : 'Proponer'}) en «${d.area}» no permite escribir`, code: 'policy_blocked', level: lvl };
  }
  return { en: body?.error ?? 'error', es: body?.error ?? 'error', code: 'error' };
};

const findOpportunity = (company) => table('opportunities').find((o) => (o.company ?? '').toLowerCase() === company.toLowerCase() && !['rejected', 'withdrawn', 'archived'].includes(o.stage));

/**
 * Tries a write; on a policy denial at level 1 (Propose) Alina reports a proposal to the decision inbox instead
 * (the inbox is outside the autonomy policy), so the owner can approve it and it runs later («Execute approved decisions»).
 */
function write(run, { method, url, body, label, proposal }) {
  const r = bridge(method, url, body);
  if (r.status < 300) {
    const replayed = r.body?.replayed === true || r.body?.created === false;
    log(run, replayed ? STEP.replayed : STEP.ok, replayed
      ? { en: `Already recorded (same request key), nothing changed: ${label.en}`, es: `Ya registrado (misma clave de petición), no cambia nada: ${label.es}` }
      : { en: `Done: ${label.en}`, es: `Hecho: ${label.es}` }, { route: `${method} ${url.replace(/\?.*$/, '')}`, change_id: r.body?.change_id ?? null });
    return { ok: true, replayed, body: r.body };
  }
  if (r.status === 409 && r.body?.details?.duplicate === 'possible_duplicate') {
    log(run, STEP.replayed, { en: `Not duplicated, an open task with the same title exists: ${label.en}`, es: `No se duplica, ya hay una tarea abierta con ese título: ${label.es}` }, { route: `${method} ${url}` });
    return { ok: true, replayed: true, body: r.body };
  }
  const why = r.status === 403 ? denialText(r.body) : { en: r.body?.error ?? `HTTP ${r.status}`, es: r.body?.error ?? `HTTP ${r.status}`, code: 'error' };
  log(run, STEP.blocked, { en: `Blocked by AchoBridge (${why.en}): ${label.en}`, es: `Bloqueado por AchoBridge (${why.es}): ${label.es}` }, { route: `${method} ${url}`, status: r.status });
  if (why.code === 'policy_blocked' && why.level === 1 && proposal) {
    const rep = bridge('POST', '/api/bridge/inbox/exceptions', proposal.report);
    if (rep.status < 300) {
      state().ops[rep.body.exception.id] ??= proposal.op;
      log(run, STEP.proposed, { en: 'Level 1 (Propose): sent the proposal to «Alina’s decisions» instead', es: 'Nivel 1 (Proponer): envía la propuesta a «Decisiones de Alina»' },
        { route: 'POST /api/bridge/inbox/exceptions', exception_id: rep.body.exception.id });
    }
  } else if (why.code === 'policy_blocked' && why.level === 0) {
    log(run, STEP.info, { en: 'Level 0 (Observe): Alina only notes what she saw', es: 'Nivel 0 (Observar): Alina solo anota lo que ha visto' });
  }
  return { ok: false, denial: why.code, body: r.body };
}

// ---- the fictional messages -----------------------------------------------------------------------------------------

export const MESSAGES = [
  {
    id: 'A', from: 'talent@helio.example.com', subject: { en: 'Helio Energy Systems — invitation to a technical assessment', es: 'Helio Energy Systems — invitación a una prueba técnica' },
    body: { en: 'Thanks for applying as Test Automation Consultant. Please complete our take-home assessment within five days.', es: 'Gracias por tu candidatura como Test Automation Consultant. Completa nuestra prueba técnica en un plazo de cinco días.' },
    expect: { en: 'Updates the application stage, adds a timeline event and creates an Agenda task.', es: 'Actualiza la etapa de la candidatura, añade un evento al historial y crea una tarea en la Agenda.' },
  },
  {
    id: 'B', from: 'talent@helio.example.com', subject: { en: 'Helio Energy Systems — invitation to a technical assessment (sent again)', es: 'Helio Energy Systems — invitación a una prueba técnica (reenviada)' },
    body: { en: 'The same notification arrives a second time.', es: 'La misma notificación llega por segunda vez.' },
    expect: { en: 'Recognised as a duplicate: no new records, no changes.', es: 'Se reconoce como duplicado: ni registros nuevos ni cambios.' },
  },
  {
    id: 'C', from: 'people@brightwave.example.com', subject: { en: 'Brightwave Fintech — contract offer', es: 'Brightwave Fintech — oferta de contrato' },
    body: { en: 'We would like to offer you a 6-month freelance contract at 85 EUR/h, 32 h/week, starting in three weeks.', es: 'Queremos ofrecerte un contrato freelance de 6 meses a 85 EUR/h, 32 h/semana, empezando en tres semanas.' },
    expect: { en: 'Records the offer and asks you to decide in «Alina’s decisions» (evidence, recommendation, reasoning, priority).', es: 'Registra la oferta y te pide que decidas en «Decisiones de Alina» (evidencias, recomendación, razonamiento, prioridad).' },
  },
];

function scenarioA(run, { again = false } = {}) {
  const opp = findOpportunity('Helio Energy Systems') ?? table('opportunities').find((o) => o.company === 'Helio Energy Systems');
  if (!opp) { log(run, STEP.failed, { en: 'No Helio application found', es: 'No se encuentra la candidatura de Helio' }); return; }
  const lookup = bridge('GET', '/api/bridge/opportunities?q=helio');
  if (lookup.status >= 400) { write(run, { method: 'GET', url: '/api/bridge/opportunities?q=helio', label: { en: 'Look up the application', es: 'Buscar la candidatura' } }); return; }
  log(run, STEP.info, { en: `Matched the message to application #${opp.id} «${opp.title}» (${opp.company})`, es: `Relaciona el mensaje con la candidatura n.º ${opp.id} «${opp.title}» (${opp.company})` }, { route: 'GET /api/bridge/opportunities' });
  const event = { type: 'assessment', occurred_on: today(), title: 'Technical assessment invitation', stage: 'assessment',
    details: 'Take-home assessment, to be completed within five days.', evidence_ref: 'demo-mail:helio-assessment-1',
    reason: 'Helio invited Mara to a technical assessment: the application moves to the assessment stage.', request_key: 'sim-a-helio-assessment-event' };
  write(run, { method: 'POST', url: `/api/bridge/opportunities/${opp.id}/events`, body: event,
    label: { en: 'Add «Technical assessment invitation» to the timeline and move the stage to Assessment', es: 'Añadir «Technical assessment invitation» al historial y pasar la etapa a Prueba' },
    proposal: { op: { kind: 'event', opportunity_id: opp.id, body: event }, report: {
      area: 'opportunities', category: 'required_confirmation', title: 'Proposed: record the Helio assessment and move the stage', priority: 'normal',
      entity_refs: [`achohub:opportunity/${opp.id}`], recommendation: 'Record the invitation and move the application to the assessment stage.',
      reasoning: 'The message is an explicit assessment invitation from the company the application was sent to.',
      evidence: [{ kind: 'email', source: 'demo-mail', ref: 'helio-assessment-1', label: 'Assessment invitation (fictional e-mail)' }], request_key: 'sim-a-proposal-event' } } });
  const task = { title: 'Complete the Helio technical assessment', priority: 'high', due_date: addDays(today(), 5), due_time: '18:00', opportunity_id: opp.id,
    company: 'Helio Energy Systems', source: 'alina', source_ref: 'demo-mail:helio-assessment-1', request_key: 'sim-a-helio-task' };
  write(run, { method: 'POST', url: '/api/bridge/agenda/tasks', body: task,
    label: { en: 'Create the Agenda task «Complete the Helio technical assessment» (due in 5 days)', es: 'Crear la tarea «Complete the Helio technical assessment» en la Agenda (vence en 5 días)' },
    proposal: { op: { kind: 'task', body: task }, report: {
      area: 'agenda', category: 'required_confirmation', title: 'Proposed: add the Helio assessment to the Agenda', priority: 'normal', entity_refs: [`achohub:opportunity/${opp.id}`],
      recommendation: 'Add a high-priority task due in five days.', evidence: [{ kind: 'email', source: 'demo-mail', ref: 'helio-assessment-1', label: 'Assessment invitation (fictional e-mail)' }],
      request_key: 'sim-a-proposal-task' } } });
  if (again) log(run, STEP.info, { en: 'Duplicate notification: the request keys match the first one, so AchoHub answered with the existing records.', es: 'Notificación duplicada: las claves de petición coinciden con la primera, así que AchoHub devuelve los registros existentes.' });
}

function scenarioC(run) {
  const opp = findOpportunity('Brightwave Fintech') ?? table('opportunities').find((o) => o.company === 'Brightwave Fintech');
  if (!opp) { log(run, STEP.failed, { en: 'No Brightwave application found', es: 'No se encuentra la candidatura de Brightwave' }); return; }
  log(run, STEP.info, { en: `Matched the offer to application #${opp.id} «${opp.title}»`, es: `Relaciona la oferta con la candidatura n.º ${opp.id} «${opp.title}»` }, { route: 'GET /api/bridge/opportunities' });
  write(run, { method: 'POST', url: `/api/bridge/opportunities/${opp.id}/events`, body: {
    type: 'offer', occurred_on: today(), title: 'Contract offer received: 6 months, 85 EUR/h, 32 h/week', stage: 'offer', evidence_ref: 'demo-mail:brightwave-offer-1',
    reason: 'Brightwave sent a written offer: recorded as a fact; accepting it is the owner\'s decision.', request_key: 'sim-c-brightwave-offer-event' },
    label: { en: 'Record the offer on the timeline (stage: Offer)', es: 'Registrar la oferta en el historial (etapa: Oferta)' } });
  const r = bridge('POST', '/api/bridge/inbox/exceptions', {
    area: 'opportunities', category: 'professional_decision', priority: 'high', due_date: addDays(today(), 4),
    title: 'Brightwave offer: accept, negotiate or decline?', entity_refs: [`achohub:opportunity/${opp.id}`],
    description: 'Freelance contract, 6 months, 85 EUR/h, 32 h/week, start in three weeks. The application asked for 90 EUR/h.',
    recommendation: 'Negotiate: ask for 90 EUR/h (the rate in the application) or a 4-day week; the start date fits after the Kranich audit.',
    reasoning: 'The offer is 5 EUR/h below the rate in the application and above the 65 EUR/h minimum in Preferences. The start date leaves a week after the Kranich audit ends. Accepting or declining is a professional decision, so Alina does not act on it.',
    evidence: [
      { kind: 'email', source: 'demo-mail', ref: 'brightwave-offer-1', label: 'Offer e-mail (fictional)', summary: '6 months, 85 EUR/h, 32 h/week, start in 3 weeks.' },
      { kind: 'record', ref: `achohub:opportunity/${opp.id}`, label: 'Application: Senior QA Automation Engineer (Playwright)' },
      { kind: 'record', ref: 'achohub:dossier/preferences', label: 'Preferences: minimum 65 EUR/h, freelance or contract' },
    ],
    request_key: 'sim-c-brightwave-decision',
  });
  if (r.status < 300) {
    const x = r.body.exception;
    state().ops[x.id] ??= { kind: 'offer', opportunity_id: opp.id };
    log(run, r.body.replayed || r.body.outcome !== 'created' ? STEP.replayed : STEP.proposed, r.body.replayed || r.body.outcome !== 'created'
      ? { en: 'The decision request already exists — not duplicated', es: 'La consulta ya existe: no se duplica' }
      : { en: 'Asked you to decide in «Alina’s decisions» (priority high, due in 4 days)', es: 'Te pide decidir en «Decisiones de Alina» (prioridad alta, vence en 4 días)' },
      { route: 'POST /api/bridge/inbox/exceptions', exception_id: x.id });
  } else {
    log(run, STEP.blocked, { en: `Could not report the decision: ${denialText(r.body).en}`, es: `No puede enviar la consulta: ${denialText(r.body).es}` }, { route: 'POST /api/bridge/inbox/exceptions', status: r.status });
  }
}

// ---- D: executing decisions the owner approved ------------------------------------------------------------------------

function planFor(x) {
  const op = state().ops[x.id];
  const text = (x.decision?.text ?? '').toLowerCase();
  if (op?.kind === 'offer') {
    const opp = byId('opportunities', op.opportunity_id);
    if (/declin|rechaz|no acept|reject/.test(text)) return [{ method: 'PATCH', url: `/api/bridge/opportunities/${op.opportunity_id}`, body: { stage: 'withdrawn', reason: `Owner decision: ${x.decision.text}` }, label: { en: 'Mark the Brightwave application as withdrawn', es: 'Marcar la candidatura de Brightwave como retirada' } }];
    if (/accept|acept/.test(text) && !/negoti|negoci/.test(text)) {
      return [
        { method: 'PATCH', url: `/api/bridge/opportunities/${op.opportunity_id}`, body: { stage: 'accepted', reason: `Owner decision: ${x.decision.text}` }, label: { en: 'Move the Brightwave application to Accepted', es: 'Pasar la candidatura de Brightwave a Aceptada' } },
        { method: 'POST', url: '/api/bridge/agenda/tasks', body: { title: 'Sign and return the Brightwave contract', priority: 'high', due_date: addDays(today(), 3), opportunity_id: op.opportunity_id, company: opp?.company ?? null, request_key: `sim-d-${x.id}-sign`, source: 'alina' }, label: { en: 'Create the task «Sign and return the Brightwave contract»', es: 'Crear la tarea «Sign and return the Brightwave contract»' } },
      ];
    }
    const title = /negoti|negoci|counter|contra/.test(text) || x.decision?.action === 'delegate' ? 'Reply to Brightwave with the counter-proposal' : `Follow up on the Brightwave offer: ${x.decision?.text ?? ''}`.slice(0, 200);
    return [{ method: 'POST', url: '/api/bridge/agenda/tasks', body: { title, priority: 'high', due_date: addDays(today(), 2), opportunity_id: op.opportunity_id, company: opp?.company ?? null, notes: x.decision?.text ?? null, request_key: `sim-d-${x.id}-reply`, source: 'alina' }, label: { en: `Create the task «${title}»`, es: `Crear la tarea «${title}»` } }];
  }
  if (op?.kind === 'event') return [{ method: 'POST', url: `/api/bridge/opportunities/${op.opportunity_id}/events`, body: op.body, label: { en: 'Record the approved timeline event', es: 'Registrar el evento aprobado en el historial' } }];
  if (op?.kind === 'task') return [{ method: 'POST', url: '/api/bridge/agenda/tasks', body: op.body, label: { en: `Create the approved task «${op.body.title}»`, es: `Crear la tarea aprobada «${op.body.title}»` } }];
  const oppRef = x.entity_refs.find((r) => r.startsWith('achohub:opportunity/'));
  if (x.title.startsWith('Archive') && oppRef) {
    const id = Number(oppRef.split('/').pop());
    return [{ method: 'PATCH', url: `/api/bridge/opportunities/${id}`, body: { stage: 'archived', reason: `Owner decision: ${x.decision?.text ?? 'archive'}` }, label: { en: `Archive application #${id}`, es: `Archivar la candidatura n.º ${id}` } }];
  }
  return [{ method: 'POST', url: '/api/bridge/agenda/tasks', body: { title: `Follow up: ${x.title}`.slice(0, 200), notes: x.decision?.text ?? null, priority: 'normal', due_date: addDays(today(), 3), request_key: `sim-d-${x.id}-follow`, source: 'alina' }, label: { en: `Create a follow-up task for «${x.title}»`, es: `Crear una tarea de seguimiento para «${x.title}»` } }];
}

function executeDecisions(run) {
  const decided = table('inbox_exceptions').filter((x) => x.status === 'decided');
  if (!decided.length) { log(run, STEP.info, { en: 'No approved decisions are waiting for execution.', es: 'No hay decisiones aprobadas pendientes de ejecutar.' }); return; }
  for (const x of decided) {
    log(run, STEP.info, { en: `Decision #${x.id} «${x.title}» — your answer: «${x.decision?.text ?? x.decision?.action}»`, es: `Decisión n.º ${x.id} «${x.title}»: tu respuesta es «${x.decision?.text ?? x.decision?.action}»` });
    const steps = planFor(x);
    const done = [];
    let failure = null;
    for (const step of steps) {
      const r = write(run, step);
      if (!r.ok) { failure = r; break; }
      if (r.body?.change_id) done.push(`achohub:ai-change/${r.body.change_id}`);
    }
    const current = byId('inbox_exceptions', x.id);
    const outcome = failure
      ? { result: 'failed', detail: `Not executed: ${failure.denial === 'policy_paused' ? 'Alina is paused' : failure.denial === 'consent_required' ? 'permission not granted' : failure.denial === 'policy_blocked' ? 'autonomy level below 2' : 'error'}. The decision stays approved and can be retried.` }
      : { result: 'succeeded', detail: 'Executed by the simulated Alina through AchoBridge.' };
    const o = bridge('POST', `/api/bridge/inbox/exceptions/${x.id}/outcome`, { revision: current.revision, ...outcome, change_refs: done });
    if (o.status < 300) {
      log(run, failure ? STEP.failed : STEP.ok, failure
        ? { en: `Recorded the outcome «failed»: decision #${x.id} stays pending execution and can be retried`, es: `Registra el resultado «fallido»: la decisión n.º ${x.id} sigue pendiente y se puede reintentar` }
        : { en: `Recorded the outcome «succeeded»: decision #${x.id} is resolved`, es: `Registra el resultado «correcto»: la decisión n.º ${x.id} queda resuelta` },
        { route: `POST /api/bridge/inbox/exceptions/${x.id}/outcome`, exception_id: x.id });
    } else {
      log(run, STEP.blocked, { en: `Could not record the outcome: ${o.body?.error}`, es: `No puede registrar el resultado: ${o.body?.error}` });
    }
  }
}

/** Runs one scenario as a single transaction-like step and returns its log entries. */
export function runScenario(id) {
  // A failed simulated request restores the whole state from its snapshot, so state() is read again where needed.
  const s = { get processed() { return state().processed; }, get log() { return state().log; } };
  const run = `${id}-${Date.now().toString(36)}`;
  const start = s.log.length;
  log(run, 'start', {
    A: { en: 'Message A: Helio assessment invitation', es: 'Mensaje A: invitación a prueba técnica de Helio' },
    B: { en: 'Message B: the same Helio notification again', es: 'Mensaje B: la misma notificación de Helio otra vez' },
    C: { en: 'Message C: Brightwave contract offer', es: 'Mensaje C: oferta de contrato de Brightwave' },
    D: { en: 'Execute approved decisions', es: 'Ejecutar decisiones aprobadas' },
  }[id]);
  if (id === 'A') scenarioA(run);
  else if (id === 'B') {
    if (!s.processed.A) log(run, STEP.info, { en: 'This is the first time this notification arrives, so it is processed normally.', es: 'Es la primera vez que llega esta notificación, así que se procesa con normalidad.' });
    scenarioA(run, { again: Boolean(s.processed.A) });
    s.processed.A = true;
  } else if (id === 'C') scenarioC(run);
  else if (id === 'D') executeDecisions(run);
  s.processed[id] = true;
  save(); // the log itself changes outside a request
  return state().log.slice(start);
}
