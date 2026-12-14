import ExternalLink, { webHref } from './ExternalLink.jsx';
import GuildBoard from './GuildBoard.jsx';
import { formatDate, formatMoney, todayYmd } from '../format.js';
import { missionNumber } from '../discovery/missions.js';
import { effectiveStage, stageLabel } from '../applications/labels.js';
const STATE_SEALS = {
  new: 'gray',
  applied: 'gold',
  interview: 'violet',
  offer: 'green',
  won: 'green',
  rejected: 'red',
  archived: 'gray'
};
const optionLabel = (fields, name, value) => fields.find(f => f.name === name)?.options?.find(([v]) => v === value)?.[1] ?? value;
function OpportunityCard({
  row,
  index,
  fields,
  onEdit,
  onDelete
}) {
  const href = webHref(row.url);
  const stop = fn => e => {
    e.stopPropagation();
    fn();
  };
  const rate = row.rate != null ? `${formatMoney(row.rate, row.currency || 'EUR')}${row.rate_type ? ` · ${optionLabel(fields, 'rate_type', row.rate_type).toLowerCase()}` : ''}` : 'Sin indicar';
  const overdue = row.next_action_date && row.next_action_date < todayYmd() && !['won', 'rejected', 'archived'].includes(row.status);
  const place = [row.location, row.remote ? 'Remoto' : null].filter(Boolean).join(' · ');
  return <article className={`mission-card opportunity-card state-${row.status}`} onClick={() => onEdit(row)}>
      <div className="mission-card__head">
        <p className="mission-card__number">{missionNumber(index)}</p>
        <h3 className="mission-card__title">
          <button type="button" className="link-button" title={row.title} onClick={stop(() => onEdit(row))}>{row.title}</button>
        </h3>
      </div>
      <div className="mission-card__body">
        <p className="mission-card__requester"><strong>Empresa:</strong> {row.company || 'No indicada'}</p>
        <dl className="mission-card__lines">
          <div><dt>Tarifa</dt><dd>{rate}</dd></div>
          <div>
            <dt>Próxima</dt>
            <dd>
              {row.next_action || 'Sin próxima acción'}
              {row.next_action_date && <> · {formatDate(row.next_action_date)}</>}
              {overdue && <strong className="mission-card__overdue"> (vencida)</strong>}
            </dd>
          </div>
          {place && <div><dt>Lugar</dt><dd>{place}</dd></div>}
        </dl>
      </div>
      <footer className="mission-card__foot">
        <p className="mission-card__verdict">
          <span className={`mission-card__seal seal-${STATE_SEALS[row.status] ?? 'gray'}`} aria-hidden="true" />
          <strong>{stageLabel(effectiveStage(row))}</strong>
        </p>
        <div className="mission-card__actions">
          <button type="button" onClick={stop(() => onEdit(row))}>Editar</button>
          {href && <span onClick={e => e.stopPropagation()}>
              <ExternalLink href={href}><span className="button-link">Abrir</span></ExternalLink>
            </span>}
          <button type="button" className="danger" onClick={stop(() => onDelete(row))}>Eliminar</button>
        </div>
      </footer>
    </article>;
}
export default function OpportunityBoard({
  rows,
  fields,
  resetKey,
  onEdit,
  onDelete
}) {
  return <GuildBoard title="Encargos aceptados" carved={false} noun="Oportunidades" items={rows} resetKey={resetKey} renderItem={(row, index) => <OpportunityCard key={row.id} row={row} index={index} fields={fields} onEdit={onEdit} onDelete={onDelete} />} />;
}
