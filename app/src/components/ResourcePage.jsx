import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { formatDate, formatMinutes, formatMoney } from '../format.js';
import ExternalLink, { linkLabel, webHref } from './ExternalLink.jsx';
import { resources } from '../resources.js';
import { changedPayload, initialValues, resourceErrorText, toPayload } from '../resource/form.js';
import { newRequestKey } from '../agendaCloud/model.js';
import OpportunityBoard from './OpportunityBoard.jsx';
import OpportunityTimeline from '../applications/OpportunityTimeline.jsx';
import ProjectDeletion from './ProjectDeletion.jsx';
import { deletionState } from '../projects/deletion.js';
import { useIsGremio } from '../useTheme.js';
import { VIEW_KEYS, useStoredView } from '../viewPreference.js';
const BOARDS = {
  opportunities: OpportunityBoard
};
const DETAILS = {
  opportunities: OpportunityTimeline
};
const LIST_VIEWS = [['board', 'Pergaminos'], ['table', 'Tabla']];
function useRefOptions(fields) {
  const refs = useMemo(() => [...new Set(fields.filter(f => f.type === 'ref').map(f => f.ref))], [fields]);
  const [options, setOptions] = useState({});
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let cancelled = false;
    Promise.all(refs.map(r => api.get(`${resources[r].endpoint}?limit=500`).then(rows => [r, rows]))).then(entries => {
      if (!cancelled) setOptions(Object.fromEntries(entries));
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [refs, version]);
  return useMemo(() => ({
    ...options,
    reload: () => setVersion(n => n + 1)
  }), [options]);
}
const WALLET_KINDS = [['platform', 'Plataforma'], ['intermediary', 'Intermediario'], ['wallet', 'Monedero'], ['bank', 'Banco']];
function QuickWallet({
  onCreated,
  onCancel
}) {
  const [v, setV] = useState({
    name: '',
    kind: 'platform',
    currency: 'USD'
  });
  const [error, setError] = useState(null);
  const create = async () => {
    try {
      onCreated(await api.post('/api/wallets', {
        ...v,
        currency: v.currency.toUpperCase()
      }));
    } catch (err) {
      setError(resourceErrorText(err));
    }
  };
  return <div className="subform">
      {error && <p className="error" role="alert">{error}</p>}
      <input type="text" placeholder="Nombre de la bolsa" aria-label="Nombre de la bolsa" value={v.name} onChange={e => setV({
      ...v,
      name: e.target.value
    })} />
      <select aria-label="Tipo de bolsa" value={v.kind} onChange={e => setV({
      ...v,
      kind: e.target.value
    })}>
        {WALLET_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      <input type="text" maxLength={3} aria-label="Moneda principal" value={v.currency} onChange={e => setV({
      ...v,
      currency: e.target.value
    })} />
      <span className="row-actions">
        <button type="button" className="primary" onClick={create} disabled={!v.name.trim()}>Crear bolsa</button>
        <button type="button" onClick={onCancel}>Cancelar</button>
      </span>
    </div>;
}
function displayValue(field, row, refOptions) {
  const v = field.read ? field.read(row) : row[field.name];
  if (v == null || v === '') return '';
  switch (field.type) {
    case 'select':
      return field.options.find(([value]) => value === v)?.[1] ?? v;
    case 'checkbox':
      return v ? 'Sí' : 'No';
    case 'date':
      return formatDate(v);
    case 'duration':
      return formatMinutes(v);
    case 'url':
      {
        const href = webHref(v);
        return <ExternalLink href={href}>{href ? linkLabel(href) : v}</ExternalLink>;
      }
    case 'number':
      return field.name === 'rate' ? formatMoney(v, row.currency || 'EUR') : v;
    case 'ref':
      {
        const target = resources[field.ref];
        const match = refOptions[field.ref]?.find(r => r.id === v);
        return match ? match[target.labelField] : `#${v}`;
      }
    default:
      return v;
  }
}
function RefSelect({
  field,
  value,
  onChange,
  refOptions,
  common
}) {
  const target = resources[field.ref];
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const [known, setKnown] = useState({});
  useEffect(() => {
    const text = q.trim();
    if (!target.refSearch || !text) {
      setFound(null);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      api.get(`${target.endpoint}?${new URLSearchParams({
        q: text,
        limit: '50'
      })}`).then(rows => {
        if (!cancelled) setFound(rows);
      }).catch(() => {});
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, target]);
  const base = found ?? refOptions[field.ref] ?? [];
  const label = r => r[target.labelField];
  const current = value !== '' && value != null && !base.some(r => String(r.id) === String(value)) ? [{
    id: value,
    [target.labelField]: known[value] ?? refOptions[field.ref]?.find(r => String(r.id) === String(value))?.[target.labelField] ?? `#${value}`
  }] : [];
  const choose = v => {
    const row = base.find(r => String(r.id) === String(v));
    if (row) setKnown(k => ({
      ...k,
      [v]: label(row)
    }));
    onChange(v);
  };
  return <>
      {target.refSearch && <input type="search" placeholder={`Buscar ${target.singular}…`} value={q} onChange={e => setQ(e.target.value)} aria-label={`Buscar ${target.singular}`} />}
      <select {...common} value={value} onChange={e => choose(e.target.value)}>
        <option value="">{found && !found.length ? 'Sin resultados' : '—'}</option>
        {[...current, ...base].map(r => <option key={r.id} value={r.id}>{label(r)}</option>)}
      </select>
    </>;
}
function RefWithCreate({
  field,
  value,
  onChange,
  refOptions,
  common
}) {
  const [creating, setCreating] = useState(false);
  return <>
      <RefSelect field={field} value={value} onChange={onChange} refOptions={refOptions} common={common} />
      {creating ? <QuickWallet onCancel={() => setCreating(false)} onCreated={w => {
      refOptions.reload?.();
      onChange(String(w.id));
      setCreating(false);
    }} /> : <button type="button" className="inline-add" onClick={() => setCreating(true)}>+ Crear bolsa</button>}
    </>;
}
function FieldInput({
  field,
  value,
  onChange,
  refOptions
}) {
  const common = {
    id: `f-${field.name}`,
    name: field.name,
    required: field.required
  };
  switch (field.type) {
    case 'textarea':
      return <textarea {...common} rows={3} value={value} onChange={e => onChange(e.target.value)} />;
    case 'checkbox':
      return <input {...common} type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} />;
    case 'select':
      return <select {...common} value={value} onChange={e => onChange(e.target.value)}>
          {!field.required && !field.default && <option value="">—</option>}
          {field.options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>;
    case 'ref':
      return field.quickCreate ? <RefWithCreate field={field} value={value} onChange={onChange} refOptions={refOptions} common={common} /> : <RefSelect field={field} value={value} onChange={onChange} refOptions={refOptions} common={common} />;
    case 'number':
      return <input {...common} type="number" step="0.01" min="0" value={value} onChange={e => onChange(e.target.value)} />;
    case 'duration':
      return <input {...common} type="number" step="0.25" min="0.25" placeholder="1.5" value={value} onChange={e => onChange(e.target.value)} />;
    case 'url':
      return <input {...common} type="text" inputMode="url" placeholder={field.placeholder ?? 'https://…'} value={value} onChange={e => onChange(e.target.value)} />;
    case 'date':
      return <input {...common} type="date" value={value} onChange={e => onChange(e.target.value)} />;
    default:
      return <input {...common} type="text" placeholder={field.placeholder} value={value} onChange={e => onChange(e.target.value)} />;
  }
}
export default function ResourcePage({
  resourceId
}) {
  const resource = resources[resourceId];
  const {
    fields
  } = resource;
  const refOptions = useRefOptions(fields);
  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState({});
  const [editing, setEditing] = useState(null);
  const [values, setValues] = useState({});
  const [retryKey, setRetryKey] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const [projectDeletion, setProjectDeletion] = useState(null);
  const Board = BOARDS[resourceId];
  const Details = DETAILS[resourceId];
  const isGremio = useIsGremio();
  const [storedView, chooseView] = useStoredView(VIEW_KEYS[resourceId]);
  const view = isGremio && Board ? storedView : 'table';
  const load = useCallback(async () => {
    const params = new URLSearchParams({
      ...(query ? {
        q: query
      } : {}),
      ...filters
    });
    try {
      setRows(await api.get(`${resource.endpoint}?${params}`));
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, [resource.endpoint, query, filters]);
  useEffect(() => {
    load();
  }, [load]);
  const open = row => {
    setEditing(row ?? {});
    setNotice('');
    setValues(initialValues(fields, row));
    setRetryKey(null);
    setError(null);
  };
  useEffect(() => {
    if (editing && view === 'board') document.querySelector('form.resource-form')?.scrollIntoView({
      block: 'start'
    });
  }, [editing, view]);
  const save = async e => {
    e.preventDefault();
    const key = resource.patchChanged ? retryKey ?? newRequestKey() : null;
    const headers = key ? {
      'x-achohub-request-key': key
    } : undefined;
    try {
      if (editing.id) {
        const payload = resource.patchChanged ? changedPayload(fields, values, editing) : toPayload(fields, values);
        if (Object.keys(payload).length) await api.send('PATCH', `${resource.endpoint}/${editing.id}`, payload, headers);
      } else await api.send('POST', resource.endpoint, toPayload(fields, values), headers);
      setRetryKey(null);
      const name = resource.labelField ? String(values[resource.labelField] ?? '').trim() : '';
      setNotice(`Guardado${name ? `: «${name}»` : ''}.`);
      setEditing(null);
      await load();
    } catch (err) {
      setNotice('');
      if (key && err?.details?.code === 'not_confirmed') setRetryKey(err.details.request_key ?? key);
      setError(resourceErrorText(err));
    }
  };
  const remove = async row => {
    if (!window.confirm(`¿Eliminar este registro de ${resource.title.toLowerCase()}?`)) return;
    try {
      await api.del(`${resource.endpoint}/${row.id}`);
      await load();
    } catch (err) {
      const state = resourceId === 'projects' ? deletionState(err) : null;
      if (state?.kind === 'confirm') {
        setError(null);
        setProjectDeletion({
          project: {
            id: row.id,
            name: row[resource.labelField]
          },
          tasks: state.tasks
        });
        return;
      }
      if (state?.kind === 'blocked') setError(state.message);else setError(err.status === 409 ? 'No se puede eliminar: hay registros que dependen de este.' : err.message);
    }
  };
  const columnFields = resource.columns.map(name => fields.find(f => f.name === name));
  return <section>
      <header className="page-header">
        <h1>{resource.title}</h1>
        <button type="button" className="primary" onClick={() => open(null)}>+ {resource.newLabel ?? `Nuevo ${resource.singular}`}</button>
      </header>

      <div className="toolbar">
        <input type="search" placeholder="Buscar…" value={query} onChange={e => setQuery(e.target.value)} />
        {(resource.filters ?? []).map(name => {
        const field = fields.find(f => f.name === name);
        return <select key={name} value={filters[name] ?? ''} onChange={e => setFilters(prev => {
          const next = {
            ...prev
          };
          if (e.target.value) next[name] = e.target.value;else delete next[name];
          return next;
        })}>
              <option value="">{field.label}: todos</option>
              {field.options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>;
      })}
        {isGremio && Board && <div className="view-switch" role="group" aria-label={`Vista de ${resource.title.toLowerCase()}`}>
            {LIST_VIEWS.map(([id, label]) => <button key={id} type="button" aria-pressed={view === id} className={view === id ? 'active' : ''} onClick={() => chooseView(id)}>{label}</button>)}
          </div>}
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {notice && !error && <p className="saved-notice" role="status">{notice}</p>}

      {projectDeletion && <ProjectDeletion key={projectDeletion.project.id} project={projectDeletion.project} tasks={projectDeletion.tasks} onCancel={() => setProjectDeletion(null)} onDone={async () => {
      setProjectDeletion(null);
      await load();
    }} />}

      {editing && <form className="card form resource-form" onSubmit={save}>
          <h2>{editing.id ? `Editar ${resource.singular}` : resource.newLabel ?? `Nuevo ${resource.singular}`}</h2>
          <div className="form-grid">
            {fields.map(f => <label key={f.name} className={f.type === 'textarea' ? 'wide' : f.type === 'checkbox' ? 'inline' : ''}>
                <span>{f.label}{f.required ? ' *' : ''}</span>
                <FieldInput field={f} value={values[f.name]} refOptions={refOptions} onChange={v => {
            setRetryKey(null);
            setValues(prev => ({
              ...prev,
              [f.name]: v
            }));
          }} />
              </label>)}
          </div>
          <div className="actions">
            <button type="submit" className="primary">Guardar</button>
            <button type="button" onClick={() => setEditing(null)}>Cancelar</button>
          </div>
        </form>}
      {editing?.id && Details && <Details key={editing.id} id={editing.id} onChanged={load} />}

      {view === 'board' && rows.length > 0 ? <Board rows={rows} fields={fields} resetKey={`${query}|${JSON.stringify(filters)}`} onEdit={open} onDelete={remove} /> : <div className="card table-wrap">
        <table>
          <thead>
            <tr>{columnFields.map(f => <th key={f.name}>{f.label}</th>)}<th /></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={columnFields.length + 1} className="empty">Sin registros todavía.</td></tr>}
            {rows.map(row => <tr key={row.id}>
                {columnFields.map(f => <td key={f.name}>{displayValue(f, row, refOptions)}</td>)}
                <td className="row-actions">
                  <button type="button" onClick={() => open(row)}>Editar</button>
                  <button type="button" className="danger" onClick={() => remove(row)}>Eliminar</button>
                </td>
              </tr>)}
          </tbody>
        </table>
      </div>}
    </section>;
}
