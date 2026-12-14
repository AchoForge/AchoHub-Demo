import { useEffect, useState } from 'react';
import { api } from '../api.js';
import ItemSection from './ItemSection.jsx';
import { serverFieldErrors } from './model.js';
const FIELDS = [{
  name: 'professional_name',
  label: 'Nombre profesional',
  type: 'text',
  max: 200
}, {
  name: 'headline',
  label: 'Titular profesional',
  type: 'text',
  max: 200,
  placeholder: 'p. ej. QA Tester y evaluador de IA'
}, {
  name: 'city',
  label: 'Localidad',
  type: 'text',
  max: 120
}, {
  name: 'country',
  label: 'País',
  type: 'text',
  max: 80
}, {
  name: 'email',
  label: 'Correo electrónico',
  type: 'email',
  max: 254
}, {
  name: 'phone',
  label: 'Teléfono',
  type: 'tel',
  max: 40
}, {
  name: 'summary',
  label: 'Presentación o resumen personal',
  type: 'textarea',
  max: 4000,
  wide: true
}];
export default function PersonalSection({
  personal,
  links,
  skills,
  onChanged,
  doc
}) {
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(null);
  useEffect(() => {
    setValues(Object.fromEntries(FIELDS.map(f => [f.name, personal?.[f.name] ?? ''])));
  }, [personal]);
  if (!values) return null;
  const set = name => e => {
    setStatus(null);
    setValues(v => ({
      ...v,
      [name]: e.target.value
    }));
  };
  const save = async e => {
    e.preventDefault();
    try {
      await api.put('/api/dossier/personal', Object.fromEntries(FIELDS.map(f => [f.name, values[f.name].trim() || null])));
      setErrors({});
      setStatus({
        ok: true,
        text: 'Datos guardados.'
      });
      onChanged();
    } catch (err) {
      setErrors(serverFieldErrors(err));
      setStatus({
        ok: false,
        text: err.details ? 'Revisa los campos marcados.' : `No se ha guardado: ${err.message}`
      });
    }
  };
  return <>
      {doc('Datos personales y contacto', <form onSubmit={save} noValidate>
          <p className="empty">Todo es opcional. Cada CV podrá incluir solo los datos de contacto que elijas. No hace falta (ni se guarda) DNI, número de la seguridad social, fecha de nacimiento ni dirección completa.</p>
          <div className="form-grid">
            {FIELDS.map(f => <label key={f.name} className={`dossier-field${f.wide ? ' wide' : ''}`} htmlFor={`personal-${f.name}`}>
                <span>{f.label}</span>
                {f.type === 'textarea' ? <textarea id={`personal-${f.name}`} rows={5} maxLength={f.max} value={values[f.name]} onChange={set(f.name)} aria-invalid={errors[f.name] ? true : undefined} /> : <input id={`personal-${f.name}`} type={f.type} maxLength={f.max} placeholder={f.placeholder} value={values[f.name]} onChange={set(f.name)} aria-invalid={errors[f.name] ? true : undefined} />}
                {errors[f.name] && <small className="error">{errors[f.name]}</small>}
              </label>)}
          </div>
          {status && <p className={status.ok ? 'status-ok' : 'error'} role={status.ok ? 'status' : 'alert'}>{status.text}</p>}
          <div className="actions"><button type="submit" className="primary">Guardar datos</button></div>
        </form>)}
      {doc('Enlaces profesionales', <ItemSection sectionId="links" items={links} skills={skills} onChanged={onChanged} />)}
    </>;
}
