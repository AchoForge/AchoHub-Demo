import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { amountForInput, formatCents, formatDate, formatMinutes, todayYmd } from '../format.js';
import ExternalLink, { linkLabel, webHref } from '../components/ExternalLink.jsx';
import { MONEY_STATUS_LABELS, TRANSFER_STATUS_LABELS, WALLET_KIND_LABELS } from '../wallets/model.js';
const STATUS_OPTIONS = [['confirmed', 'Confirmado / Ganado'], ['forecast', 'Pendiente (previsto)'], ['cancelled', 'Cancelado']];
const MODE_OPTIONS = [['hourly', 'Por hora'], ['per_task', 'Por tarea'], ['per_project', 'Por proyecto'], ['fixed', 'Precio fijo'], ['other', 'Otro']];
const ACTION_LABELS = {
  create: 'Creado',
  update: 'Corregido',
  delete: 'Eliminado',
  link: 'Horas vinculadas',
  unlink: 'Horas desvinculadas'
};
const ENTITY_LABELS = {
  income: 'Ingreso',
  payment: 'Cobro',
  time_entry: 'Registro de horas'
};
const errorText = err => `No se pudo completar la operación: ${err.message}${err.details ? ` (${Object.values(err.details).join('; ')})` : ''}`;
const sourceName = i => i.client_name ?? i.platform_name ?? 'Sin asignar';
const askReason = question => window.prompt(`${question}\n\nMotivo de la corrección (opcional):`, '');
function useLookups() {
  const [lookups, setLookups] = useState({
    clients: [],
    platforms: [],
    projects: [],
    wallets: []
  });
  useEffect(() => {
    Promise.all(['clients', 'platforms', 'projects', 'wallets'].map(r => api.get(`/api/${r}?limit=500`))).then(([clients, platforms, projects, wallets]) => setLookups({
      clients,
      platforms,
      projects,
      wallets
    })).catch(() => {});
  }, []);
  return lookups;
}
function emptyIncome() {
  return {
    concept: '',
    amount: '',
    currency: 'EUR',
    status: 'confirmed',
    payment_mode: 'other',
    source: '',
    project_id: '',
    service_from: '',
    service_to: '',
    recognized_date: todayYmd(),
    expected_payment_date: '',
    external_ref: '',
    external_url: '',
    activity_date: '',
    wallet: 'platform',
    notes: '',
    reason: ''
  };
}
function fromIncome(i) {
  const source = i.client_id ? `client:${i.client_id}` : i.platform_id ? `platform:${i.platform_id}` : '';
  const v = {
    ...emptyIncome(),
    reason: '',
    source
  };
  for (const k of Object.keys(v)) if (k !== 'source' && k !== 'reason' && k !== 'wallet') v[k] = i[k] ?? '';
  v.amount = amountForInput(i.amount);
  v.wallet = i.wallet_id ? String(i.wallet_id) : 'none';
  return v;
}
function IncomeForm({
  income,
  lookups,
  onSaved,
  onCancel
}) {
  const [v, setV] = useState(() => income ? fromIncome(income) : emptyIncome());
  const [error, setError] = useState(null);
  const set = k => e => setV(prev => ({
    ...prev,
    [k]: e.target.value
  }));
  const save = async e => {
    e.preventDefault();
    const [kind, id] = v.source.split(':');
    const payload = {
      concept: v.concept,
      amount: v.amount,
      currency: v.currency,
      status: v.status,
      payment_mode: v.payment_mode,
      client_id: kind === 'client' ? Number(id) : null,
      platform_id: kind === 'platform' ? Number(id) : null,
      project_id: v.project_id ? Number(v.project_id) : null,
      service_from: v.service_from || null,
      service_to: v.service_to || null,
      recognized_date: v.recognized_date,
      expected_payment_date: v.expected_payment_date || null,
      external_ref: v.external_ref || null,
      external_url: v.external_url || null,
      activity_date: v.activity_date || null,
      notes: v.notes || null
    };
    if (v.wallet === 'none') payload.wallet_id = null;else if (v.wallet !== 'platform') payload.wallet_id = Number(v.wallet);
    try {
      const saved = income ? await api.patch(`/api/incomes/${income.id}`, {
        ...payload,
        reason: v.reason || null
      }) : await api.post('/api/incomes', payload);
      onSaved(saved);
    } catch (err) {
      setError(errorText(err));
    }
  };
  return <form className="card form" onSubmit={save}>
      <h2>{income ? 'Corregir ingreso' : 'Nuevo ingreso'}</h2>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-grid">
        <label className="wide"><span>Concepto *</span><input type="text" required value={v.concept} onChange={set('concept')} /></label>
        <label><span>Importe bruto *</span>
          <input type="text" inputMode="decimal" required placeholder="1234,56" value={v.amount} onChange={set('amount')} /></label>
        <label><span>Moneda</span><input type="text" maxLength={3} value={v.currency} onChange={set('currency')} /></label>
        <label><span>Estado</span>
          <select value={v.status} onChange={set('status')}>{STATUS_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label><span>Modalidad</span>
          <select value={v.payment_mode} onChange={set('payment_mode')}>{MODE_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label><span>Cliente o plataforma</span>
          <select value={v.source} onChange={set('source')}>
            <option value="">Sin asignar</option>
            <optgroup label="Clientes">{lookups.clients.map(c => <option key={c.id} value={`client:${c.id}`}>{c.name}</option>)}</optgroup>
            <optgroup label="Plataformas">{lookups.platforms.map(p => <option key={p.id} value={`platform:${p.id}`}>{p.name}</option>)}</optgroup>
          </select></label>
        <label><span>Proyecto</span>
          <select value={v.project_id} onChange={set('project_id')}>
            <option value="">—</option>
            {lookups.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
        <label><span>Servicio desde</span><input type="date" value={v.service_from} onChange={set('service_from')} /></label>
        <label><span>Servicio hasta</span><input type="date" value={v.service_to} onChange={set('service_to')} /></label>
        <label><span>Fecha de reconocimiento *</span><input type="date" required value={v.recognized_date} onChange={set('recognized_date')} /></label>
        <label><span>Cobro previsto</span><input type="date" value={v.expected_payment_date} onChange={set('expected_payment_date')} /></label>
        <label><span>Referencia</span><input type="text" placeholder="ID de pago, prueba, pedido…" value={v.external_ref} onChange={set('external_ref')} /></label>
        <label><span>Fecha de actividad (según la fuente)</span><input type="date" value={v.activity_date} onChange={set('activity_date')} /></label>
        <label><span>Enlace de origen</span><input type="text" inputMode="url" placeholder="https://…" value={v.external_url} onChange={set('external_url')} /></label>
        <label><span>Bolsa donde está el dinero</span>
          <select value={v.wallet} onChange={set('wallet')} disabled={Boolean(income?.transfer_item_count)}>
            {!income && <option value="platform">La de la plataforma</option>}
            <option value="none">Sin bolsa</option>
            {lookups.wallets.filter(w => w.kind !== 'bank').map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select></label>
        <label className="wide"><span>Notas</span><textarea rows={2} value={v.notes} onChange={set('notes')} /></label>
        {income && <label className="wide"><span>Motivo de la corrección (queda en el historial)</span>
            <input type="text" value={v.reason} onChange={set('reason')} /></label>}
      </div>
      <div className="actions">
        <button type="submit" className="primary">Guardar</button>
        <button type="button" onClick={onCancel}>Cancelar</button>
      </div>
    </form>;
}
function PaymentForm({
  income,
  payment,
  onSaved,
  onCancel
}) {
  const [v, setV] = useState(() => ({
    date: payment?.date ?? todayYmd(),
    amount: amountForInput(payment ? payment.amount : income.at_origin),
    method: payment?.method ?? '',
    reference: payment?.reference ?? '',
    notes: payment?.notes ?? '',
    reason: ''
  }));
  const [error, setError] = useState(null);
  const set = k => e => setV(prev => ({
    ...prev,
    [k]: e.target.value
  }));
  const save = async e => {
    e.preventDefault();
    const payload = {
      date: v.date,
      amount: v.amount,
      method: v.method || null,
      reference: v.reference || null,
      notes: v.notes || null
    };
    try {
      onSaved(payment ? await api.patch(`/api/incomes/${income.id}/payments/${payment.id}`, {
        ...payload,
        reason: v.reason || null
      }) : await api.post(`/api/incomes/${income.id}/payments`, payload));
    } catch (err) {
      setError(errorText(err));
    }
  };
  return <form className="form subform" onSubmit={save}>
      <h3>{payment ? 'Corregir cobro' : 'Registrar cobro directo'}</h3>
      {!payment && income.wallet_id && <p className="empty">Para dinero que la plataforma pagó directamente. Si pasó por otra bolsa, regístralo como transferencia en «Bolsas».</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-grid">
        <label><span>Fecha de cobro *</span><input type="date" required value={v.date} onChange={set('date')} /></label>
        <label><span>Importe recibido ({income.currency}) *</span>
          <input type="text" inputMode="decimal" required value={v.amount} onChange={set('amount')} /></label>
        <label><span>Método</span><input type="text" placeholder="Transferencia, PayPal, Payoneer…" value={v.method} onChange={set('method')} /></label>
        <label><span>Referencia</span><input type="text" value={v.reference} onChange={set('reference')} /></label>
        <label className="wide"><span>Notas</span><input type="text" value={v.notes} onChange={set('notes')} /></label>
        {payment && <label className="wide"><span>Motivo de la corrección</span><input type="text" value={v.reason} onChange={set('reason')} /></label>}
      </div>
      <div className="actions">
        <button type="submit" className="primary">Guardar cobro</button>
        <button type="button" onClick={onCancel}>Cancelar</button>
      </div>
    </form>;
}
function History({
  incomeId,
  version
}) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    api.get(`/api/incomes/${incomeId}/history`).then(setRows).catch(() => setRows([]));
  }, [incomeId, version]);
  if (!rows) return null;
  const describe = h => {
    if (h.action === 'update') {
      return Object.entries(h.changes).map(([k, [a, b]]) => `${k}: ${a ?? '—'} → ${b ?? '—'}`).join(' · ');
    }
    if (h.entity === 'payment') return `${h.changes.date ?? ''} · ${formatCents(h.changes.amount_cents)}`;
    if (h.entity === 'time_entry') return `#${h.entity_id}${h.changes.minutes ? ` · ${formatMinutes(h.changes.minutes)}` : ''}`;
    if (h.entity === 'income') return `${formatCents(h.changes.amount_cents, h.changes.currency)} · ${h.changes.concept ?? ''}`;
    return '';
  };
  return <details className="history">
      <summary>Historial de cambios ({rows.length})</summary>
      <table>
        <thead><tr><th>Fecha (UTC)</th><th>Qué</th><th>Cambio</th><th>Motivo</th></tr></thead>
        <tbody>
          {rows.map(h => <tr key={h.id}>
              <td>{h.created_at}</td>
              <td>{ENTITY_LABELS[h.entity]}: {ACTION_LABELS[h.action]}</td>
              <td>{describe(h)}</td>
              <td>{h.reason ?? ''}</td>
            </tr>)}
        </tbody>
      </table>
    </details>;
}
function MoneyTrace({
  income
}) {
  const m = income.money;
  if (!m || income.status !== 'confirmed') return null;
  const cur = income.currency;
  const list = obj => Object.entries(obj ?? {}).map(([c, v]) => formatCents(Math.round(Number(v) * 100), c)).join(' · ');
  return <>
      <h3>Dónde está el dinero</h3>
      <dl className="facts">
        <div><dt>En origen{income.wallet_name ? ` (${income.wallet_name})` : ''}</dt><dd>{formatCents(Math.max(income.at_origin_cents, 0), cur)}</dd></div>
        <div><dt>En tránsito</dt><dd>{formatCents(income.transit_cents, cur)}</dd></div>
        <div><dt>En intermediarios</dt><dd>{formatCents(income.in_wallets_cents, cur)}</dd></div>
        <div><dt>Llegado al banco</dt><dd>{formatCents(income.bank_cents, cur)}{Object.keys(m.bank_received).length ? <small className="sub">Recibido: {list(m.bank_received)}</small> : null}</dd></div>
        <div><dt>Cobros directos</dt><dd>{formatCents(income.legacy_paid_cents, cur)}</dd></div>
        <div><dt>Comisiones</dt><dd>{Object.keys(m.fees).length ? list(m.fees) : '—'}</dd></div>
      </dl>
      {m.positions.length > 0 && <table>
          <thead><tr><th>Bolsa</th><th>Parte del ingreso</th><th>Dinero allí</th></tr></thead>
          <tbody>
            {m.positions.map(p => <tr key={`${p.wallet_id}-${p.currency}`}>
                <td>{p.wallet_name} <small className="sub">{WALLET_KIND_LABELS[p.wallet_kind]}</small></td>
                <td>{formatCents(p.share_cents, cur)}</td>
                <td>{formatCents(p.money_cents, p.currency)}</td>
              </tr>)}
          </tbody>
        </table>}
      {m.transfers.length > 0 && <>
          <h3>Transferencias</h3>
          <table>
            <thead><tr><th>Fecha</th><th>De → a</th><th>Parte</th><th>Enviado</th><th>Recibido</th><th>Comisión</th><th>Estado</th></tr></thead>
            <tbody>
              {m.transfers.map(t => <tr key={t.transfer_id}>
                  <td>{formatDate(t.received_date ?? t.initiated_date)}</td>
                  <td>{t.from_wallet_name} → {t.to_wallet_name}</td>
                  <td>{formatCents(t.share_cents, cur)}</td>
                  <td>{formatCents(t.sent_cents, t.from_currency)}</td>
                  <td>{t.received_cents == null ? '—' : formatCents(t.received_cents, t.to_currency)}</td>
                  <td>{t.fee_cents ? formatCents(t.fee_cents, t.fee_currency) : '—'}</td>
                  <td><span className={`badge transfer-${t.status}`}>{TRANSFER_STATUS_LABELS[t.status]}</span></td>
                </tr>)}
            </tbody>
          </table>
        </>}
    </>;
}
function LinkPanel({
  selected,
  lookups,
  onDone,
  onCancel
}) {
  const [mode, setMode] = useState(selected.length ? 'selected' : 'platform');
  const [platformId, setPlatformId] = useState('');
  const [walletId, setWalletId] = useState('');
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const body = () => {
    const b = {};
    if (walletId) b.wallet_id = Number(walletId);
    if (mode === 'selected') b.income_ids = selected;else if (platformId) b.platform_id = Number(platformId);
    return b;
  };
  const doPreview = async () => {
    try {
      setPreview(await api.post('/api/wallets/link-incomes/preview', body()));
      setError(null);
    } catch (err) {
      setPreview(null);
      setError(errorText(err));
    }
  };
  const confirm = async () => {
    try {
      const r = await api.post('/api/wallets/link-incomes', {
        ...body(),
        preview_hash: preview.preview_hash
      });
      onDone(r);
    } catch (err) {
      setError(errorText(err));
    }
  };
  const reset = fn => e => {
    setPreview(null);
    fn(e.target.value);
  };
  return <div className="card form">
      <h2>Vincular ingresos a una bolsa</h2>
      <p className="empty">Para ingresos registrados antes de usar bolsas. Solo entra en la bolsa lo que todavía no está cobrado; los cobros
        existentes no cambian y no se inventan movimientos. Los ingresos ya cobrados, cancelados o con bolsa se omiten.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-grid">
        <label><span>Ingresos</span>
          <select value={mode} onChange={reset(setMode)}>
            {selected.length > 0 && <option value="selected">Los {selected.length} seleccionados</option>}
            <option value="platform">Todos los de una plataforma</option>
          </select></label>
        {mode === 'platform' && <label><span>Plataforma</span>
            <select value={platformId} onChange={reset(setPlatformId)}>
              <option value="">Elige…</option>
              {lookups.platforms.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>}
        <label><span>Bolsa{mode === 'platform' ? ' (vacío = la de la plataforma)' : ' *'}</span>
          <select value={walletId} onChange={reset(setWalletId)}>
            <option value="">—</option>
            {lookups.wallets.filter(w => w.kind !== 'bank').map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select></label>
      </div>
      {preview && <>
          <table>
            <thead><tr><th>Ingreso</th><th>Importe</th><th>Ya cobrado</th><th>Entra en {preview.wallet_name}</th><th /></tr></thead>
            <tbody>
              {preview.items.map(it => <tr key={it.income_id}>
                  <td>{it.concept}<small className="sub">{formatDate(it.recognized_date)}{it.platform_name ? ` · ${it.platform_name}` : ''}</small></td>
                  <td>{formatCents(it.amount_cents, it.currency)}</td>
                  <td>{formatCents(it.legacy_paid_cents, it.currency)}</td>
                  <td>{it.action === 'link' ? formatCents(it.entering_cents, it.currency) : '—'}</td>
                  <td>{it.action === 'link' ? it.note ?? 'Se vincula' : `Se omite: ${it.note}`}</td>
                </tr>)}
            </tbody>
          </table>
          <p>Se vinculan <strong>{preview.linkable_count}</strong> ingresos.
            {Object.entries(preview.totals).map(([c, v]) => <> Entran {formatCents(Math.round(Number(v) * 100), c)}.</>)}</p>
        </>}
      <div className="actions">
        {preview ? <button type="button" className="primary" onClick={confirm} disabled={!preview.linkable_count}>Confirmar vinculación</button> : <button type="button" className="primary" onClick={doPreview}>Vista previa</button>}
        <button type="button" onClick={onCancel}>Cancelar</button>
      </div>
    </div>;
}
function IncomeDetail({
  id,
  lookups,
  onChanged,
  onClose
}) {
  const [income, setIncome] = useState(null);
  const [mode, setMode] = useState(null);
  const [error, setError] = useState(null);
  const [version, setVersion] = useState(0);
  const load = useCallback(() => api.get(`/api/incomes/${id}`).then(setIncome).catch(err => setError(err.message)), [id]);
  useEffect(() => {
    load();
  }, [load]);
  const changed = updated => {
    if (updated) setIncome(updated);
    setMode(null);
    setError(null);
    setVersion(n => n + 1);
    onChanged();
  };
  const run = async fn => {
    try {
      changed(await fn());
    } catch (err) {
      setError(errorText(err));
    }
  };
  if (!income) return error ? <p className="error" role="alert">{error}</p> : <p>Cargando…</p>;
  if (mode === 'edit') return <IncomeForm income={income} lookups={lookups} onSaved={changed} onCancel={() => setMode(null)} />;
  const removePayment = p => {
    const reason = askReason(`¿Eliminar el cobro de ${formatCents(p.amount_cents, income.currency)} del ${formatDate(p.date)}?`);
    if (reason === null) return;
    run(() => api.del(`/api/incomes/${id}/payments/${p.id}?reason=${encodeURIComponent(reason)}`));
  };
  const unlink = e => {
    const reason = askReason(`¿Desvincular el registro de horas del ${formatDate(e.date)}? Volverá a estar disponible.`);
    if (reason === null) return;
    run(() => api.del(`/api/incomes/${id}/time-entries/${e.time_entry_id}?reason=${encodeURIComponent(reason)}`));
  };
  const removeIncome = async () => {
    const reason = askReason('¿Eliminar este ingreso? El historial se conserva.');
    if (reason === null) return;
    try {
      await api.del(`/api/incomes/${id}?reason=${encodeURIComponent(reason)}`);
      onChanged();
      onClose();
    } catch (err) {
      setError(errorText(err));
    }
  };
  return <div className="card">
      <header className="page-header">
        <h2>{income.concept}</h2>
        <div className="row-actions">
          <button type="button" onClick={() => setMode('edit')}>Corregir</button>
          <button type="button" className="danger" onClick={removeIncome}>Eliminar</button>
          <button type="button" onClick={onClose}>Cerrar</button>
        </div>
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      <dl className="facts">
        <div><dt>Estado</dt><dd><span className={`badge ${income.money_status}`}>{MONEY_STATUS_LABELS[income.money_status]}</span></dd></div>
        <div><dt>Importe bruto</dt><dd>{formatCents(income.amount_cents, income.currency)}</dd></div>
        <div><dt>Cobrado</dt><dd>{formatCents(income.paid_cents, income.currency)}</dd></div>
        <div><dt>Pendiente de cobro</dt><dd>{formatCents(income.outstanding_cents, income.currency)}</dd></div>
        <div><dt>Bolsa</dt><dd>{income.wallet_name ?? 'Sin bolsa'}</dd></div>
        <div><dt>Origen</dt><dd>{sourceName(income)}</dd></div>
        <div><dt>Proyecto</dt><dd>{income.project_name ?? '—'}</dd></div>
        <div><dt>Modalidad</dt><dd>{MODE_OPTIONS.find(([k]) => k === income.payment_mode)?.[1]}</dd></div>
        <div><dt>Servicio</dt><dd>{income.service_from ? `${formatDate(income.service_from)}${income.service_to ? ` – ${formatDate(income.service_to)}` : ''}` : '—'}</dd></div>
        <div><dt>Reconocido</dt><dd>{formatDate(income.recognized_date)}</dd></div>
        <div><dt>Cobro previsto</dt><dd>{income.expected_payment_date ? formatDate(income.expected_payment_date) : '—'}</dd></div>
        {income.activity_date && <div><dt>Fecha de actividad</dt><dd>{formatDate(income.activity_date)}</dd></div>}
        {income.external_ref && <div><dt>Referencia</dt><dd>{income.external_ref}</dd></div>}
        {income.external_url && <div><dt>Enlace</dt><dd>{webHref(income.external_url) ? <ExternalLink href={webHref(income.external_url)}>{linkLabel(webHref(income.external_url))}</ExternalLink> : income.external_url}</dd></div>}
      </dl>
      {income.inconsistent ? <p className="error" role="alert">Las cifras de este ingreso no cuadran (cobros registrados por una versión anterior). Revisa sus cobros y transferencias.</p> : null}
      {income.notes && <p className="notes">{income.notes}</p>}
      <MoneyTrace income={income} />

      <h3>Cobros registrados directamente</h3>
      {income.payments.length === 0 ? <p className="empty">Sin cobros directos.</p> : <table>
          <thead><tr><th>Fecha</th><th>Importe</th><th>Método</th><th>Referencia</th><th /></tr></thead>
          <tbody>
            {income.payments.map(p => <tr key={p.id}>
                <td>{formatDate(p.date)}</td>
                <td>{formatCents(p.amount_cents, income.currency)}</td>
                <td>{p.method ?? ''}</td>
                <td>{p.reference ?? ''}</td>
                <td className="row-actions">
                  <button type="button" onClick={() => setMode(p)}>Corregir</button>
                  <button type="button" className="danger" onClick={() => removePayment(p)}>Eliminar</button>
                </td>
              </tr>)}
          </tbody>
        </table>}
      {mode && mode !== 'edit' ? <PaymentForm income={income} payment={mode === 'pay' ? null : mode} onSaved={changed} onCancel={() => setMode(null)} /> : income.status === 'confirmed' && income.at_origin_cents > 0 ? <div className="actions"><button type="button" className="primary" onClick={() => setMode('pay')}>+ Registrar cobro{income.wallet_id ? ' directo' : ''}</button></div> : income.status === 'forecast' ? <p className="empty">Los ingresos previstos no admiten cobros: corrígelo a «Confirmado» cuando se confirme.</p> : null}

      {income.time_entries.length > 0 && <>
          <h3>Horas vinculadas</h3>
          <table>
            <thead><tr><th>Fecha</th><th>Horas</th><th>Descripción</th><th /></tr></thead>
            <tbody>
              {income.time_entries.map(e => <tr key={e.time_entry_id}>
                  <td>{formatDate(e.date)}</td>
                  <td>{formatMinutes(e.linked_minutes)}{e.minutes !== e.linked_minutes ? ` (ahora ${formatMinutes(e.minutes)})` : ''}</td>
                  <td>{e.description ?? ''}</td>
                  <td className="row-actions"><button type="button" onClick={() => unlink(e)}>Desvincular</button></td>
                </tr>)}
            </tbody>
          </table>
        </>}
      <History incomeId={id} version={version} />
    </div>;
}
function FromHours({
  lookups,
  onCreated,
  onCancel
}) {
  const [projectId, setProjectId] = useState('');
  const [candidate, setCandidate] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [v, setV] = useState({
    amount: '',
    status: 'confirmed',
    recognized_date: todayYmd(),
    expected_payment_date: '',
    concept: ''
  });
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!projectId) {
      setCandidate(null);
      return;
    }
    api.get(`/api/incomes/time-candidates?project_id=${projectId}`).then(([c]) => {
      setCandidate(c ?? {
        entries: []
      });
      setSelected(new Set((c?.entries ?? []).map(e => e.id)));
    }).catch(err => setError(err.message));
  }, [projectId]);
  const chosen = candidate?.entries.filter(e => selected.has(e.id)) ?? [];
  const minutes = chosen.reduce((s, e) => s + e.minutes, 0);
  const rateCents = candidate?.billing_type === 'hourly' && candidate.rate != null ? Math.round(candidate.rate * 100) : null;
  const suggested = rateCents != null ? Math.round(minutes * rateCents / 60) : null;
  const toggle = id => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);else next.add(id);
    return next;
  });
  const set = k => e => setV(prev => ({
    ...prev,
    [k]: e.target.value
  }));
  const create = async e => {
    e.preventDefault();
    try {
      const body = {
        time_entry_ids: [...selected],
        status: v.status,
        recognized_date: v.recognized_date
      };
      if (v.amount) body.amount = v.amount;
      if (v.concept) body.concept = v.concept;
      if (v.expected_payment_date) body.expected_payment_date = v.expected_payment_date;
      onCreated(await api.post('/api/incomes/from-time-entries', body));
    } catch (err) {
      setError(errorText(err));
    }
  };
  return <form className="card form" onSubmit={create}>
      <h2>Crear ingreso desde horas</h2>
      <p className="empty">Solo aparecen horas facturables que todavía no forman parte de ningún ingreso. Cada registro de horas puede vincularse a un único ingreso.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <label className="field"><span>Proyecto</span>
        <select value={projectId} onChange={e => setProjectId(e.target.value)}>
          <option value="">Elige un proyecto…</option>
          {lookups.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>
      {candidate && (candidate.entries.length === 0 ? <p className="empty">No hay horas disponibles en este proyecto.</p> : <>
          <table>
            <thead><tr><th /><th>Fecha</th><th>Horas</th><th>Descripción</th></tr></thead>
            <tbody>
              {candidate.entries.map(e => <tr key={e.id}>
                  <td><input type="checkbox" checked={selected.has(e.id)} onChange={() => toggle(e.id)} aria-label={`Incluir ${e.date}`} /></td>
                  <td>{formatDate(e.date)}</td>
                  <td>{formatMinutes(e.minutes)}</td>
                  <td>{e.description ?? ''}</td>
                </tr>)}
            </tbody>
          </table>
          <p>
            Seleccionado: <strong>{formatMinutes(minutes)}</strong>
            {suggested != null && <> · Importe sugerido: <strong>{formatCents(suggested, candidate.currency)}</strong></>}
          </p>
          <div className="form-grid">
            <label><span>Importe bruto{suggested == null ? ' *' : ' (vacío = sugerido)'}</span>
              <input type="text" inputMode="decimal" required={suggested == null} value={v.amount} onChange={set('amount')} /></label>
            <label><span>Estado</span>
              <select value={v.status} onChange={set('status')}><option value="confirmed">Confirmado</option><option value="forecast">Previsto</option></select></label>
            <label><span>Fecha de reconocimiento</span><input type="date" required value={v.recognized_date} onChange={set('recognized_date')} /></label>
            <label><span>Cobro previsto</span><input type="date" value={v.expected_payment_date} onChange={set('expected_payment_date')} /></label>
            <label className="wide"><span>Concepto (vacío = automático)</span><input type="text" value={v.concept} onChange={set('concept')} /></label>
          </div>
        </>)}
      <div className="actions">
        <button type="submit" className="primary" disabled={chosen.length === 0}>Crear ingreso</button>
        <button type="button" onClick={onCancel}>Cancelar</button>
      </div>
    </form>;
}
export default function Incomes() {
  const lookups = useLookups();
  const [rows, setRows] = useState([]);
  const [filters, setFilters] = useState({
    year: String(new Date().getFullYear()),
    money_status: '',
    source: '',
    wallet: '',
    q: ''
  });
  const [panel, setPanel] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(null);
  const params = useCallback(() => {
    const p = new URLSearchParams();
    if (filters.year) p.set('year', filters.year);
    if (filters.money_status) p.set('money_status', filters.money_status);
    if (filters.wallet) p.set('wallet_id', filters.wallet);
    if (filters.q) p.set('q', filters.q);
    if (filters.source === 'none') {
      p.set('client_id', 'none');
      p.set('platform_id', 'none');
    } else if (filters.source) {
      const [kind, id] = filters.source.split(':');
      p.set(kind === 'client' ? 'client_id' : 'platform_id', id);
    }
    return p;
  }, [filters]);
  const load = useCallback(() => {
    api.get(`/api/incomes?${params()}`).then(r => {
      setRows(r);
      setError(null);
    }).catch(err => setError(err.message));
  }, [params]);
  useEffect(() => {
    load();
  }, [load]);
  const exportCsv = url => api.download(url).catch(err => setError(`No se pudo exportar: ${err.message}`));
  const setFilter = k => e => setFilters(prev => ({
    ...prev,
    [k]: e.target.value
  }));
  const thisYear = new Date().getFullYear();
  return <section>
      <header className="page-header">
        <h1>Ingresos</h1>
        <div className="row-actions">
          <button type="button" onClick={() => setPanel('link')}>Vincular a una bolsa{selected.size ? ` (${selected.size})` : ''}</button>
          <button type="button" onClick={() => setPanel('hours')}>Desde horas</button>
          <button type="button" className="primary" onClick={() => setPanel('new')}>+ Nuevo ingreso</button>
        </div>
      </header>
      <p className="empty">Importes brutos: no incluyen impuestos ni gastos. «Pendiente»: previsto, sin confirmar. «Confirmado / Ganado»:
        reconocido pero aún no cobrado. «Cobrado»: llegó a un banco (o se registró un cobro directo).</p>
      {notice && <p className="saved-notice" role="status">{notice}</p>}

      <div className="toolbar">
        <input type="search" placeholder="Buscar concepto, notas, referencia…" value={filters.q} onChange={setFilter('q')} />
        <select value={filters.year} onChange={setFilter('year')} aria-label="Año">
          <option value="">Todos los años</option>
          {Array.from({
          length: 6
        }, (_, i) => String(thisYear + 1 - i)).map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <select value={filters.money_status} onChange={setFilter('money_status')} aria-label="Estado">
          <option value="">Estado: todos</option>
          {Object.entries(MONEY_STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <select value={filters.wallet} onChange={setFilter('wallet')} aria-label="Bolsa">
          <option value="">Bolsa: todas</option>
          <option value="none">Sin bolsa</option>
          {lookups.wallets.filter(w => w.kind !== 'bank').map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
        <select value={filters.source} onChange={setFilter('source')} aria-label="Origen">
          <option value="">Origen: todos</option>
          <option value="none">Sin asignar</option>
          <optgroup label="Clientes">{lookups.clients.map(c => <option key={c.id} value={`client:${c.id}`}>{c.name}</option>)}</optgroup>
          <optgroup label="Plataformas">{lookups.platforms.map(p => <option key={p.id} value={`platform:${p.id}`}>{p.name}</option>)}</optgroup>
        </select>
        <button type="button" onClick={() => exportCsv(`/api/incomes/export.csv?${params()}`)}>Exportar ingresos (CSV)</button>
        <button type="button" onClick={() => exportCsv(`/api/incomes/payments/export.csv${filters.year ? `?year=${filters.year}` : ''}`)}>
          Exportar cobros (CSV)
        </button>
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      {panel === 'new' && <IncomeForm lookups={lookups} onCancel={() => setPanel(null)} onSaved={i => {
      load();
      setPanel({
        id: i.id
      });
    }} />}
      {panel === 'hours' && <FromHours lookups={lookups} onCancel={() => setPanel(null)} onCreated={i => {
      load();
      setPanel({
        id: i.id
      });
    }} />}
      {panel === 'link' && <LinkPanel selected={[...selected]} lookups={lookups} onCancel={() => setPanel(null)} onDone={r => {
      setNotice(`Vinculados ${r.count} ingresos a la bolsa.`);
      setSelected(new Set());
      setPanel(null);
      load();
    }} />}
      {panel?.id && <IncomeDetail key={panel.id} id={panel.id} lookups={lookups} onChanged={load} onClose={() => setPanel(null)} />}

      <div className="card table-wrap">
        <table>
          <thead>
            <tr><th /><th>Reconocido</th><th>Concepto</th><th>Origen</th><th>Bolsa</th><th>Importe</th><th>Cobrado</th><th>Pendiente de cobro</th><th>Estado</th></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={9} className="empty">Sin ingresos con estos filtros.</td></tr>}
            {rows.map(i => <tr key={i.id} className="clickable" onClick={() => setPanel({
            id: i.id
          })}>
                <td onClick={e => e.stopPropagation()}>
                  <input type="checkbox" aria-label={`Seleccionar ${i.concept}`} checked={selected.has(i.id)} onChange={() => setSelected(prev => {
                const n = new Set(prev);
                if (n.has(i.id)) n.delete(i.id);else n.add(i.id);
                return n;
              })} />
                </td>
                <td>{formatDate(i.recognized_date)}</td>
                <td>{i.concept}{i.project_name ? <small className="sub">{i.project_name}</small> : null}</td>
                <td>{sourceName(i)}</td>
                <td>{i.wallet_name ?? '—'}</td>
                <td>{formatCents(i.amount_cents, i.currency)}</td>
                <td>{formatCents(i.paid_cents, i.currency)}</td>
                <td>{formatCents(i.outstanding_cents, i.currency)}</td>
                <td><span className={`badge ${i.money_status}`}>{MONEY_STATUS_LABELS[i.money_status]}</span></td>
              </tr>)}
          </tbody>
        </table>
      </div>
    </section>;
}
