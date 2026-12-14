import GuildBoard from './GuildBoard.jsx';
import { EMPLOYMENT_LABELS, REMOTE_LABELS, SCOPE_LABELS, STATUS_LABELS, effectiveEmployment, payNotGuaranteed, salaryText } from '../discovery/labels.js';
import { missionEligibility, missionNumber, priorityText, scorePriority } from '../discovery/missions.js';
function MissionCard({
  job,
  index,
  selected,
  onOpen,
  onStatus
}) {
  const priority = scorePriority(job.score);
  const eligibility = missionEligibility(job);
  const employment = job.posting_kind === 'talent_pool' ? 'Comunidad de talento' : EMPLOYMENT_LABELS[effectiveEmployment(job)];
  const salary = salaryText(job);
  const stop = fn => e => {
    e.stopPropagation();
    fn();
  };
  const classes = ['mission-card', `rank-${priority?.tone ?? 'none'}`, `eligibility-${eligibility.id}`, `status-${job.status}`, selected ? 'selected' : ''].filter(Boolean).join(' ');
  return <article className={classes} onClick={() => onOpen(job)}>
      <div className="mission-card__head">
        <p className="mission-card__number">
          {missionNumber(index)}
          <span className="mission-card__priority">{priority ? priority.label : 'Sin puntuar'}</span>
        </p>
        <span className="mission-card__rank" title={priorityText(job.score)}>
          <span aria-hidden="true">{priority ? job.score : '—'}</span>
          <span className="visually-hidden">{priorityText(job.score)}</span>
        </span>
        <h3 className="mission-card__title">
          <button type="button" className="link-button" title={job.title} onClick={stop(() => onOpen(job))}>{job.title}</button>
        </h3>
      </div>

      <div className="mission-card__body">
        <p className="mission-card__requester"><strong>Solicitante:</strong> {job.company ?? 'No indicado'}</p>
        <dl className="mission-card__lines">
          <div>
            <dt>Recompensa</dt>
            <dd>{salary === '—' ? 'Sin indicar' : salary}{salary !== '—' && payNotGuaranteed(job) && <small> (no garantizada)</small>}</dd>
          </div>
          <div><dt>Lugar</dt><dd>{SCOPE_LABELS[job.location_scope]} · {REMOTE_LABELS[job.remote_type]}</dd></div>
          <div><dt>Encargo</dt><dd>{employment}</dd></div>
        </dl>
        {eligibility.reason && <p className="mission-card__reason">{eligibility.label}: {eligibility.reason}</p>}
      </div>

      <footer className="mission-card__foot">
        <p className="mission-card__verdict">
          <span className={`mission-card__seal seal-${eligibility.id}`} aria-hidden="true" />
          <strong>{eligibility.label}</strong>
          <span className="mission-card__state">{STATUS_LABELS[job.status]}</span>
        </p>
        <div className="mission-card__actions">
          <button type="button" onClick={stop(() => onOpen(job))}>Abrir</button>
          {job.status !== 'promoted' && job.status !== 'saved' && job.status !== 'discarded' && <button type="button" onClick={stop(() => onStatus(job, 'saved'))}>Guardar</button>}
          {job.status !== 'promoted' && job.status !== 'discarded' && <button type="button" className="danger" onClick={stop(() => onStatus(job, 'discarded'))}>Descartar</button>}
          {job.status === 'discarded' && <button type="button" onClick={stop(() => onStatus(job, 'seen'))}>Recuperar</button>}
        </div>
      </footer>
    </article>;
}
export default function MissionBoard({
  jobs,
  resetKey,
  selectedId,
  onOpen,
  onStatus
}) {
  return <GuildBoard title="Tablón de encargos" items={jobs} resetKey={resetKey} renderItem={(job, index) => <MissionCard key={job.id} job={job} index={index} selected={job.id === selectedId} onOpen={onOpen} onStatus={onStatus} />} />;
}
