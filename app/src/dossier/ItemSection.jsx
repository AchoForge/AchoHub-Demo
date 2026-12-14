import { useState } from 'react';
import { api } from '../api.js';
import ExternalLink, { webHref } from '../components/ExternalLink.jsx';
import ItemForm from './ItemForm.jsx';
import { MOVES, PROVENANCE, SECTIONS, SKILL_CATEGORIES } from './model.js';
function MoveForm({
  sectionId,
  item,
  onMoved,
  onCancel
}) {
  const move = MOVES[sectionId];
  const [values, setValues] = useState(() => Object.fromEntries(move.fields.map(f => [f.name, ''])));
  const [error, setError] = useState(null);
  const submit = async e => {
    e.preventDefault();
    const missing = move.fields.find(f => f.required && !values[f.name]);
    if (missing) {
      setError(`Elige: ${missing.label}`);
      return;
    }
    try {
      const body = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== ''));
      const res = await api.post(`${SECTIONS[sectionId].endpoint}/${item.id}/move`, body);
      onMoved(res.section);
    } catch (err) {
      const details = err.details ? Object.values(err.details).join(' · ') : '';
      setError(err.details?.issuer ? 'Añade antes la entidad emisora: en formación académica la institución es obligatoria.' : `No se ha movido: ${err.message}${details ? ` (${details})` : ''}`);
    }
  };
  return <form className="dossier-form" onSubmit={submit} noValidate>
      <strong>{move.title}: {SECTIONS[sectionId].summary(item).title}</strong>
      <p className="empty">{move.note}</p>
      <div className="form-grid">
        {move.fields.map(f => <label key={f.name} className="dossier-field" htmlFor={`move-${item.id}-${f.name}`}>
            <span>{f.label}{f.required ? ' *' : ''}</span>
            <select id={`move-${item.id}-${f.name}`} value={values[f.name]} onChange={e => setValues(v => ({
          ...v,
          [f.name]: e.target.value
        }))}>
              <option value="">{f.required ? 'Elige…' : 'Sin indicar'}</option>
              {f.options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </label>)}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" className="primary">Mover</button>
        <button type="button" onClick={onCancel}>Cancelar</button>
      </div>
    </form>;
}
function linkedText(item, linked) {
  if (!linked) return '';
  return [['client_id', 'clients', 'Cliente'], ['platform_id', 'platforms', 'Plataforma'], ['project_id', 'projects', 'Proyecto']].filter(([key]) => item[key] != null).map(([key, table, label]) => `${label}: ${linked[table]?.[item[key]] ?? `#${item[key]}`}`).join(' · ');
}
export default function ItemSection({
  sectionId,
  items,
  skills,
  onChanged,
  onMoved,
  intro = null,
  linked = null
}) {
  const section = SECTIONS[sectionId];
  const [editing, setEditing] = useState(null);
  const [moving, setMoving] = useState(null);
  const [error, setError] = useState(null);
  const [category, setCategory] = useState('');
  const counts = sectionId === 'skills' ? items.reduce((acc, i) => ({
    ...acc,
    [i.category]: (acc[i.category] ?? 0) + 1
  }), {}) : null;
  const shown = counts && category ? items.filter(i => i.category === category) : items;
  const saved = () => {
    setEditing(null);
    onChanged();
  };
  const remove = async item => {
    if (!window.confirm(`¿Eliminar «${section.summary(item).title}» del expediente?`)) return;
    try {
      await api.del(`${section.endpoint}/${item.id}`);
      setError(null);
      onChanged();
    } catch (err) {
      setError(err.message);
    }
  };
  const setArchived = async (item, archived) => {
    try {
      await api.post(`${section.endpoint}/${item.id}/${archived ? 'archive' : 'restore'}`, {});
      setError(null);
      onChanged();
    } catch (err) {
      setError(err.message);
    }
  };
  const form = item => <ItemForm sectionId={sectionId} section={section} item={item} skills={skills} onSaved={saved} onCancel={() => setEditing(null)} onSkillCreated={onChanged} />;
  return <div className="dossier-section">
      {intro}
      {error && <p className="error" role="alert">{error}</p>}
      {items.length === 0 && editing !== 'new' && <p className="empty">{section.empty}</p>}
      {counts && items.length > 0 && <label className="inline">
          Área{' '}
          <select value={category} onChange={e => setCategory(e.target.value)}>
            <option value="">Todas ({items.length})</option>
            {Object.entries(SKILL_CATEGORIES).filter(([v]) => counts[v]).map(([v, label]) => <option key={v} value={v}>{label} ({counts[v]})</option>)}
          </select>
        </label>}
      <ul className="dossier-items">
        {shown.map(item => {
        if (editing === item.id) return <li key={item.id} className="dossier-item editing">{form(item)}</li>;
        if (moving === item.id) {
          return <li key={item.id} className="dossier-item editing">
                <MoveForm sectionId={sectionId} item={item} onCancel={() => setMoving(null)} onMoved={target => {
              setMoving(null);
              onChanged();
              onMoved?.(target);
            }} />
              </li>;
        }
        const s = section.summary(item);
        const href = s.link ? webHref(s.link) : null;
        const links = linkedText(item, linked);
        return <li key={item.id} className={item.archived ? 'dossier-item archived' : 'dossier-item'}>
              <div className="dossier-item__text">
                <strong>{s.title}</strong>
                {s.subtitle && <small className="sub">{href ? <ExternalLink href={href}>{s.subtitle}</ExternalLink> : s.subtitle}</small>}
                {Array.isArray(item.links) && item.links.length > 0 && <small className="dossier-item__links">
                    {item.links.map(l => <ExternalLink key={l.url} href={webHref(l.url)}>{l.label || l.url}</ExternalLink>)}
                  </small>}
                {links && <small className="sub">{links}</small>}
                <div className="dossier-item__badges">
                  {item.archived && <span className="badge">Archivado (fuera de CV y Descubrir)</span>}
                  {(s.badges ?? []).filter(Boolean).map(b => <span key={b} className="badge">{b}</span>)}
                  {item.provenance && item.provenance !== 'declared' && <span className={`badge provenance-${item.provenance}`}>{PROVENANCE[item.provenance]}</span>}
                </div>
              </div>
              <div className="row-actions">
                <button type="button" onClick={() => setEditing(item.id)} disabled={editing !== null || moving !== null}>Editar</button>
                {'archived' in item && <button type="button" onClick={() => setArchived(item, !item.archived)} disabled={editing !== null || moving !== null}>
                    {item.archived ? 'Restaurar' : 'Archivar'}
                  </button>}
                {MOVES[sectionId] && <button type="button" onClick={() => setMoving(item.id)} disabled={editing !== null || moving !== null}>{MOVES[sectionId].button}</button>}
                <button type="button" className="danger" onClick={() => remove(item)} disabled={editing !== null}>Eliminar</button>
              </div>
            </li>;
      })}
      </ul>
      {editing === 'new' ? <div className="dossier-item editing">{form(null)}</div> : <div className="actions"><button type="button" onClick={() => setEditing('new')} disabled={editing !== null}>+ Añadir</button></div>}
    </div>;
}
