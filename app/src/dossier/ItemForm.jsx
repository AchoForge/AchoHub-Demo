import { useId, useState } from 'react';
import { api } from '../api.js';
import { CONTRIBUTIONS, SKILL_CATEGORIES, TERM_KINDS, TERM_LANGS, TERM_STATUSES, fieldVisible, formErrors, serverFieldErrors, suggestedPaid, toForm, toPayload } from './model.js';
function SkillPicker({
  id,
  value,
  skills,
  onChange,
  onSkillCreated
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState(null);
  const linked = skillId => value.find(l => l.skill_id === skillId);
  const toggle = skillId => onChange(linked(skillId) ? value.filter(l => l.skill_id !== skillId) : [...value, {
    skill_id: skillId,
    contribution: 'unknown'
  }]);
  const setContribution = (skillId, contribution) => onChange(value.map(l => l.skill_id === skillId ? {
    ...l,
    contribution
  } : l));
  const add = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      const created = await api.post('/api/dossier/skills', {
        name: trimmed
      });
      onSkillCreated(created);
      onChange([...value, {
        skill_id: created.id,
        contribution: 'unknown'
      }]);
      setName('');
      setError(null);
    } catch (err) {
      setError(err.status === 409 ? `Esa competencia ya existe en el catálogo (o es una denominación de otra): márcala en la lista.${err.details?.matches ? ` ${err.details.matches}` : ''}` : err.message);
    }
  };
  const byCategory = Object.keys(SKILL_CATEGORIES).map(cat => [cat, skills.filter(s => s.category === cat)]).filter(([, list]) => list.length);
  return <div className="skill-picker" id={id}>
      {skills.length === 0 && <p className="empty">El catálogo de competencias está vacío. Añade la primera aquí o en «Competencias».</p>}
      {byCategory.map(([cat, list]) => <fieldset key={cat} className="checks">
          <legend>{SKILL_CATEGORIES[cat]}</legend>
          {list.map(s => {
        const link = linked(s.id);
        return <span key={s.id} className="skill-picker__item">
                <label className="inline">
                  <input type="checkbox" checked={Boolean(link)} onChange={() => toggle(s.id)} /> {s.name}
                </label>
                {link && <select aria-label={`Alcance en ${s.name}`} value={link.contribution} onChange={e => setContribution(s.id, e.target.value)}>
                    {Object.entries(CONTRIBUTIONS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                  </select>}
              </span>;
      })}
        </fieldset>)}
      <div className="skill-picker__add">
        <input type="text" aria-label="Nueva competencia" placeholder="Nueva competencia (p. ej. Playwright)" value={name} maxLength={80} onChange={e => setName(e.target.value)} onKeyDown={e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          add();
        }
      }} />
        <button type="button" onClick={add}>Añadir al catálogo</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </div>;
}
function TermsEditor({
  id,
  value,
  onChange
}) {
  const set = (i, patch) => onChange(value.map((t, j) => j === i ? {
    ...t,
    ...patch
  } : t));
  return <div className="terms-editor" id={id}>
      {value.length === 0 && <p className="empty">Sin denominaciones: añade la traducción o la abreviatura habitual.</p>}
      {value.map((t, i) => <div key={i} className={t.status === 'proposed' ? 'terms-editor__row proposed' : 'terms-editor__row'}>
          <input type="text" aria-label="Término" maxLength={80} value={t.term} onChange={e => set(i, {
        term: e.target.value
      })} />
          <select aria-label="Idioma" value={t.lang} onChange={e => set(i, {
        lang: e.target.value
      })}>
            {Object.entries(TERM_LANGS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
          <select aria-label="Tipo" value={t.kind} onChange={e => set(i, {
        kind: e.target.value
      })}>
            {Object.entries(TERM_KINDS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
          {t.status === 'proposed' ? <button type="button" onClick={() => set(i, {
        status: 'confirmed'
      })}>Confirmar</button> : <span className="badge">{TERM_STATUSES.confirmed}</span>}
          <button type="button" className="danger" onClick={() => onChange(value.filter((_, j) => j !== i))}>Quitar</button>
        </div>)}
      <button type="button" onClick={() => onChange([...value, {
      term: '',
      lang: 'en',
      kind: 'label',
      status: 'confirmed'
    }])}>+ Añadir término</button>
    </div>;
}
function Field({
  field,
  value,
  error,
  onChange,
  skills,
  onSkillCreated,
  idPrefix
}) {
  const id = `${idPrefix}-${field.name}`;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [field.hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  const common = {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy
  };
  let input;
  switch (field.type) {
    case 'textarea':
      input = <textarea {...common} rows={3} value={value} onChange={e => onChange(e.target.value)} />;
      break;
    case 'select':
      {
        const options = value && !field.options.some(([v]) => v === value) ? [...field.options, [value, value]] : field.options;
        input = <select {...common} value={value} required={field.required} onChange={e => onChange(e.target.value)}>
          {(!field.required && field.default === undefined || !value) && <option value="">{field.required ? 'Elige…' : 'Sin indicar'}</option>}
          {options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>;
        break;
      }
    case 'tristate':
      input = <select {...common} value={value} onChange={e => onChange(e.target.value)}>
          <option value="">Sin indicar</option>
          <option value="yes">Sí</option>
          <option value="no">No</option>
        </select>;
      break;
    case 'checkbox':
      return <label className="inline" htmlFor={id}>
          <input {...common} type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} /> {field.label}
        </label>;
    case 'links':
      input = <textarea {...common} rows={3} value={value} onChange={e => onChange(e.target.value)} placeholder="Repositorio | https://github.com/…" />;
      break;
    case 'skills':
      input = <SkillPicker id={id} value={value} skills={skills} onChange={onChange} onSkillCreated={onSkillCreated} />;
      break;
    case 'terms':
      input = <TermsEditor id={id} value={value} onChange={onChange} />;
      break;
    case 'partial_date':
      input = <input {...common} type="text" inputMode="numeric" placeholder="AAAA, AAAA-MM o AAAA-MM-DD" maxLength={10} value={value} onChange={e => onChange(e.target.value)} />;
      break;
    case 'number':
      input = <input {...common} type="text" inputMode="decimal" value={value} onChange={e => onChange(e.target.value)} />;
      break;
    case 'url':
      input = <input {...common} type="url" inputMode="url" placeholder="https://" maxLength={1000} value={value} required={field.required} onChange={e => onChange(e.target.value)} />;
      break;
    default:
      input = <input {...common} type={field.type === 'email' || field.type === 'tel' ? field.type : 'text'} maxLength={field.max} value={value} required={field.required} onChange={e => onChange(e.target.value)} />;
  }
  const Wrapper = field.type === 'skills' || field.type === 'terms' ? 'div' : 'label';
  return <Wrapper className={`dossier-field${field.wide ? ' wide' : ''}`} {...Wrapper === 'label' ? {
    htmlFor: id
  } : {
    role: 'group',
    'aria-labelledby': `${id}-label`
  }}>
      <span id={`${id}-label`}>{field.label}{field.required ? ' *' : ''}</span>
      {input}
      {field.hint && <small id={hintId} className="sub">{field.hint}</small>}
      {error && <small id={errorId} className="error">{error}</small>}
    </Wrapper>;
}
export default function ItemForm({
  sectionId,
  section,
  item,
  skills,
  onSaved,
  onCancel,
  onSkillCreated
}) {
  const idPrefix = useId().replace(/:/g, '');
  const [values, setValues] = useState(() => {
    const v = toForm(section.fields, item);
    if (!item && sectionId === 'experiences') v.paid = suggestedPaid(v.activity_kind);
    return v;
  });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = name => value => setValues(prev => {
    const next = {
      ...prev,
      [name]: value
    };
    if (sectionId === 'experiences' && name === 'activity_kind' && (prev.paid === '' || prev.paid === suggestedPaid(prev.activity_kind))) {
      next.paid = suggestedPaid(value);
    }
    if (name === 'is_current' && value) next.end_date = '';
    return next;
  });
  const submit = async e => {
    e.preventDefault();
    const found = formErrors(sectionId, section.fields, values);
    setErrors(found);
    if (Object.keys(found).length) {
      setMessage('Revisa los campos marcados.');
      return;
    }
    setSaving(true);
    try {
      const body = toPayload(section.fields, values);
      const saved = item ? await api.patch(`${section.endpoint}/${item.id}`, body) : await api.post(section.endpoint, body);
      onSaved(saved);
    } catch (err) {
      setErrors(serverFieldErrors(err));
      setMessage(err.status === 409 ? `Ya existe un registro con ese nombre o denominación.${err.details?.matches ? ` Coincide con: ${err.details.matches}` : ''}` : `No se ha guardado: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };
  return <form className="dossier-form" onSubmit={submit} noValidate>
      <div className="form-grid">
        {section.fields.filter(f => fieldVisible(f, values)).map(f => <Field key={f.name} field={f} value={values[f.name]} error={errors[f.name]} onChange={set(f.name)} skills={skills} onSkillCreated={onSkillCreated} idPrefix={idPrefix} />)}
      </div>
      {message && <p className="error" role="alert">{message}</p>}
      <div className="actions">
        <button type="submit" className="primary" disabled={saving}>{item ? 'Guardar cambios' : 'Añadir'}</button>
        <button type="button" onClick={onCancel}>Cancelar</button>
      </div>
    </form>;
}
