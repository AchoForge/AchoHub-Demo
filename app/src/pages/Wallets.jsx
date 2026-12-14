import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { newRequestKey } from '../agendaCloud/model.js';
import { formatCents, formatDate, todayYmd } from '../format.js';
import { ADJUSTMENT_KIND_LABELS, LEDGER_SOURCE_LABELS, TRANSFER_STATUS_LABELS, WALLET_KIND_LABELS, centsToInput, fillOldestFirst, parseCents, suggestedDestination, transferPayload } from '../wallets/model.js';
const errorText = err => `No se pudo completar la operación: ${err.message}${err.details ? ` (${Object.values(err.details).join('; ')})` : ''}`;
function Balances({
  balances
}) {
  if (!balances.length) return <p className="empty">Sin movimientos.</p>;
  return <ul className="balances">
      {balances.map(b => <li key={b.currency}>
          <strong>{formatCents(b.balance_cents, b.currency)}</strong>
          {b.in_transit_out_cents > 0 && <small className="sub">En tránsito hacia otra bolsa: {formatCents(b.in_transit_out_cents, b.currency)}</small>}
          {b.in_transit_in_cents > 0 && <small className="sub">En camino hacia aquí: {formatCents(b.in_transit_in_cents, b.currency)}</small>}
          {b.unallocated_cents !== 0 && <small className="sub">Sin ingreso asociado (saldo inicial…): {formatCents(b.unallocated_cents, b.currency)}</small>}
        </li>)}
    </ul>;
}
export function WalletForm({
  wallet,
  onSaved,
  onCancel,
  compact = false
}) {
  const [v, setV] = useState({
    name: wallet?.name ?? '',
    kind: wallet?.kind ?? 'platform',
    currency: wallet?.currency ?? 'USD',
    active: wallet ? Boolean(wallet.active) : true,
    notes: wallet?.notes ?? ''
  });
  const [error, setError] = useState(null);
  const set = k => e => setV(p => ({
    ...p,
    [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value
  }));
  const save = async e => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const body = {
        name: v.name,
        kind: v.kind,
        currency: v.currency,
        active: v.active,
        notes: v.notes || null
      };
      onSaved(wallet ? await api.patch(`/api/wallets/${wallet.id}`, body) : await api.post('/api/wallets', body));
    } catch (err) {
      setError(errorText(err));
    }
  };
  return <form className={compact ? 'form subform' : 'card form'} onSubmit={save}>
      <h3>{wallet ? 'Editar bolsa' : 'Nueva bolsa'}</h3>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-grid">
        <label><span>Nombre *</span><input type="text" required placeholder="Plataforma, intermediario, banco…" value={v.name} onChange={set('name')} /></label>
        <label><span>Tipo *</span>
          <select value={v.kind} onChange={set('kind')}>{Object.entries(WALLET_KIND_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label><span>Moneda principal</span><input type="text" maxLength={3} value={v.currency} onChange={set('currency')} /></label>
        {!compact && <label className="check"><input type="checkbox" checked={v.active} onChange={set('active')} /> <span>Activa</span></label>}
        {!compact && <label className="wide"><span>Notas</span><textarea rows={2} value={v.notes} onChange={set('notes')} /></label>}
      </div>
      <p className="empty">Una bolsa puede tener saldo en varias monedas; la principal solo se propone por defecto. Un banco es el destino final: lo que llega a él cuenta como cobrado.</p>
      <div className="actions">
        <button type="submit" className="primary">Guardar bolsa</button>
        <button type="button" onClick={onCancel}>Cancelar</button>
      </div>
    </form>;
}
function TransferForm({
  wallets,
  from,
  onSaved,
  onCancel
}) {
  const origin = wallets.find(w => w.id === from) ?? null;
  const [v, setV] = useState(() => ({
    from_wallet_id: String(from ?? ''),
    from_currency: origin?.currency ?? '',
    to_wallet_id: String(suggestedDestination(origin) ?? ''),
    to_currency: '',
    status: 'completed',
    amount: '',
    received: '',
    fee: '',
    fee_currency: '',
    exchange_rate: '',
    reference: '',
    notes: '',
    initiated_date: todayYmd(),
    received_date: todayYmd(),
    request_key: newRequestKey(),
    allow_duplicate_reference: false
  }));
  const [holdings, setHoldings] = useState(null);
  const [picked, setPicked] = useState({});
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const set = k => e => {
    setPreview(null);
    setV(p => ({
      ...p,
      [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value
    }));
  };
  useEffect(() => {
    if (!v.from_wallet_id) {
      setHoldings(null);
      return;
    }
    const cur = v.from_currency || wallets.find(w => String(w.id) === v.from_wallet_id)?.currency || '';
    api.get(`/api/wallets/${v.from_wallet_id}/holdings?currency=${encodeURIComponent(cur)}`).then(h => {
      setHoldings(h);
      setPicked({});
    }).catch(err => setError(errorText(err)));
  }, [v.from_wallet_id, v.from_currency, wallets]);
  const fromWallet = wallets.find(w => String(w.id) === v.from_wallet_id);
  const toWallet = wallets.find(w => String(w.id) === v.to_wallet_id);
  const fromCurrency = (v.from_currency || fromWallet?.currency || '').toUpperCase();
  const toCurrency = (v.to_currency || (toWallet && toWallet.id === fromWallet?.id ? toWallet.currency : fromCurrency)).toUpperCase();
  const pickedList = Object.entries(picked).map(([id, text]) => ({
    income_id: Number(id),
    cents: parseCents(text)
  })).filter(p => p.cents != null && p.cents > 0);
  const allocated = pickedList.reduce((s, p) => s + p.cents, 0);
  const autofill = () => {
    if (!holdings) return;
    const {
      items
    } = fillOldestFirst(holdings.items, parseCents(v.amount) ?? undefined);
    setPicked(Object.fromEntries(items.map(it => [it.income_id, centsToInput(it.cents)])));
    setPreview(null);
  };
  const toggle = h => {
    setPreview(null);
    setPicked(p => {
      const next = {
        ...p
      };
      if (next[h.income_id] !== undefined) delete next[h.income_id];else next[h.income_id] = centsToInput(h.money_cents);
      return next;
    });
  };
  const body = () => {
    const b = transferPayload({
      ...v,
      from_currency: fromCurrency,
      to_currency: toCurrency
    }, pickedList);
    if (v.allow_duplicate_reference) b.allow_duplicate_reference = true;
    return b;
  };
  const doPreview = async e => {
    e.preventDefault();
    try {
      const {
        request_key: _k,
        ...b
      } = body();
      setPreview(await api.post('/api/wallets/transfers/preview', b));
      setError(null);
    } catch (err) {
      setPreview(null);
      setError(errorText(err));
    }
  };
  const confirm = async () => {
    try {
      onSaved(await api.post('/api/wallets/transfers', {
        ...body(),
        preview_hash: preview?.plan_hash
      }));
    } catch (err) {
      setError(errorText(err));
    }
  };
  const sameCurrency = fromCurrency === toCurrency;
  return <form className="card form" onSubmit={doPreview}>
      <h2>Registrar transferencia</h2>
      <p className="empty">El dinero sale de la bolsa de origen al iniciarse. Mientras está «en tránsito» no cuenta en ninguna de las dos bolsas.
        Solo lo que llega a un banco cuenta como cobrado; la comisión no deja nada pendiente.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-grid">
        <label><span>Origen *</span>
          <select required value={v.from_wallet_id} onChange={e => {
          const w = wallets.find(x => String(x.id) === e.target.value);
          setPreview(null);
          setV(p => ({
            ...p,
            from_wallet_id: e.target.value,
            from_currency: w?.currency ?? '',
            to_wallet_id: String(suggestedDestination(w) ?? p.to_wallet_id)
          }));
        }}>
            <option value="">Elige…</option>
            {wallets.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select></label>
        <label><span>Moneda de origen</span><input type="text" maxLength={3} value={v.from_currency} onChange={set('from_currency')} /></label>
        <label><span>Destino *</span>
          <select required value={v.to_wallet_id} onChange={set('to_wallet_id')}>
            <option value="">Elige…</option>
            {wallets.map(w => <option key={w.id} value={w.id}>{w.name} ({WALLET_KIND_LABELS[w.kind]})</option>)}
          </select></label>
        <label><span>Moneda de destino (vacío = {toCurrency || 'la de origen'})</span><input type="text" maxLength={3} value={v.to_currency} onChange={set('to_currency')} /></label>
        <label><span>Estado</span>
          <select value={v.status} onChange={set('status')}>
            <option value="completed">Completada (ya ha llegado)</option>
            <option value="pending">En tránsito (iniciada)</option>
          </select></label>
        <label><span>Fecha de inicio</span><input type="date" value={v.initiated_date} onChange={set('initiated_date')} /></label>
        {v.status === 'completed' && <label><span>Fecha de recepción *</span><input type="date" required value={v.received_date} onChange={set('received_date')} /></label>}
        <label><span>Importe enviado ({fromCurrency || '—'}) {pickedList.length ? '(vacío = suma de ingresos)' : '*'}</span>
          <input type="text" inputMode="decimal" value={v.amount} onChange={set('amount')} placeholder={allocated ? centsToInput(allocated) : ''} /></label>
        {v.status === 'completed' && <>
            <label><span>Importe recibido ({toCurrency || '—'}){sameCurrency ? ' (vacío = enviado − comisión)' : ' *'}</span>
              <input type="text" inputMode="decimal" required={!sameCurrency} value={v.received} onChange={set('received')} /></label>
            <label><span>Comisión</span><input type="text" inputMode="decimal" value={v.fee} onChange={set('fee')} /></label>
            {!sameCurrency && <label><span>Moneda de la comisión</span>
                <select value={v.fee_currency || fromCurrency} onChange={set('fee_currency')}>
                  <option value={fromCurrency}>{fromCurrency}</option><option value={toCurrency}>{toCurrency}</option>
                </select></label>}
            {!sameCurrency && <label><span>Tipo de cambio indicado por el proveedor</span>
              <input type="text" inputMode="decimal" placeholder="0,9213" value={v.exchange_rate} onChange={set('exchange_rate')} /></label>}
          </>}
        <label><span>Referencia</span><input type="text" value={v.reference} onChange={set('reference')} /></label>
        <label className="wide"><span>Notas</span><input type="text" value={v.notes} onChange={set('notes')} /></label>
      </div>

      {holdings && <>
          <h3>Ingresos que incluye ({fromWallet?.name} · {holdings.currency}: {formatCents(holdings.balance_cents, holdings.currency)})</h3>
          {holdings.unallocated_cents > 0 && <p className="empty">Sin ingreso asociado (saldo inicial…): {formatCents(holdings.unallocated_cents, holdings.currency)}. Puede enviarse
              sin elegir ingresos: deja la lista vacía o pon un importe mayor que la suma.</p>}
          {holdings.items.length === 0 ? <p className="empty">Ningún ingreso tiene dinero aquí.</p> : <>
              <div className="actions"><button type="button" onClick={autofill}>Rellenar del más antiguo al más nuevo{v.amount ? ` hasta ${v.amount}` : ''}</button></div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th /><th>Fecha</th><th>Ingreso</th><th>Aquí</th><th>Enviar</th></tr></thead>
                  <tbody>
                    {holdings.items.map(h => <tr key={h.income_id}>
                        <td><input type="checkbox" checked={picked[h.income_id] !== undefined} onChange={() => toggle(h)} aria-label={`Incluir ${h.concept}`} /></td>
                        <td>{formatDate(h.activity_date ?? h.recognized_date)}</td>
                        <td>{h.concept}{h.external_ref ? <small className="sub">{h.external_ref}</small> : null}</td>
                        <td>{formatCents(h.money_cents, holdings.currency)}</td>
                        <td>{picked[h.income_id] !== undefined && <input type="text" inputMode="decimal" className="narrow" value={picked[h.income_id]} aria-label="Importe a enviar" onChange={e => {
                    setPreview(null);
                    setPicked(p => ({
                      ...p,
                      [h.income_id]: e.target.value
                    }));
                  }} />}</td>
                      </tr>)}
                  </tbody>
                </table>
              </div>
              <p>Seleccionado: <strong>{formatCents(allocated, holdings.currency)}</strong> en {pickedList.length} ingresos.</p>
            </>}
        </>}

      {preview && <div className="subform">
          <h3>Vista previa</h3>
          <p>{preview.from_wallet_name} → {preview.to_wallet_name}: sale <strong>{formatCents(preview.sent_cents, preview.from_currency)}</strong>
            {preview.status === 'completed' ? <>, llega <strong>{formatCents(preview.received_cents, preview.to_currency)}</strong>{preview.fee_cents ? <>, comisión {formatCents(preview.fee_cents, preview.fee_currency)}</> : null}</> : ' (en tránsito)'}
            {preview.unallocated_sent_cents > 0 && <>; sin ingreso asociado: {formatCents(preview.unallocated_sent_cents, preview.from_currency)}</>}.
            {preview.to_kind === 'bank' && ' Los ingresos incluidos quedarán como cobrados.'}</p>
          {preview.warnings.map(w => <p key={w} className="error">{w}</p>)}
          <div className="actions">
            <button type="button" className="primary" onClick={confirm}>Confirmar transferencia</button>
            <button type="button" onClick={() => setPreview(null)}>Volver a editar</button>
          </div>
        </div>}
      {error?.includes('duplicate') && <label className="check"><input type="checkbox" checked={v.allow_duplicate_reference} onChange={set('allow_duplicate_reference')} />
          <span> Es otra transferencia distinta con la misma referencia</span></label>}
      {!preview && <div className="actions">
          <button type="submit" className="primary">Vista previa</button>
          <button type="button" onClick={onCancel}>Cancelar</button>
        </div>}
    </form>;
}
function StatusActions({
  transfer,
  onDone,
  setError
}) {
  const run = async status => {
    const today = todayYmd();
    let body = {
      status,
      date: today
    };
    if (status === 'completed') {
      const date = window.prompt('Fecha de recepción (AAAA-MM-DD):', today);
      if (!date) return;
      body = {
        status,
        date
      };
      if (transfer.from_currency !== transfer.to_currency) {
        const received = window.prompt(`Importe recibido en ${transfer.to_currency}:`, '');
        if (!received) return;
        body.received = received;
        const fee = window.prompt(`Comisión en ${transfer.from_currency} (vacío = ninguna):`, '');
        if (fee) body.fee = fee;
        const rate = window.prompt('Tipo de cambio indicado por el proveedor (opcional):', '');
        if (rate) body.exchange_rate = rate;
      } else {
        const received = window.prompt(`Importe recibido en ${transfer.to_currency} (vacío = ${centsToInput(transfer.sent_cents)}; la diferencia es comisión):`, '');
        if (received) body.received = received;
      }
    } else {
      const labels = {
        failed: 'fallida',
        cancelled: 'cancelada',
        reversed: 'revertida'
      };
      const reason = window.prompt(`¿Marcar la transferencia como ${labels[status]}? Se conserva en el historial.\n\nMotivo:`, '');
      if (reason === null) return;
      body.reason = reason || undefined;
    }
    try {
      await api.post(`/api/wallets/transfers/${transfer.id}/status`, body);
      onDone();
    } catch (err) {
      setError(errorText(err));
    }
  };
  if (transfer.status === 'pending') {
    return <span className="row-actions">
        <button type="button" onClick={() => run('completed')}>Completar</button>
        <button type="button" onClick={() => run('failed')}>Fallida</button>
        <button type="button" onClick={() => run('cancelled')}>Cancelar</button>
      </span>;
  }
  if (transfer.status === 'completed') return <button type="button" onClick={() => run('reversed')}>Revertir</button>;
  return null;
}
function TransferDetail({
  id,
  onClose
}) {
  const [t, setT] = useState(null);
  useEffect(() => {
    api.get(`/api/wallets/transfers/${id}`).then(setT).catch(() => {});
  }, [id]);
  if (!t) return null;
  return <div className="subform">
      <h3>Transferencia #{t.id}: {t.from_wallet_name} → {t.to_wallet_name} <button type="button" onClick={onClose}>Cerrar</button></h3>
      <table>
        <thead><tr><th>Ingreso</th><th>Parte del ingreso</th><th>Enviado</th><th>Recibido</th><th>Comisión</th></tr></thead>
        <tbody>
          {t.items.map(it => <tr key={it.income_id}>
              <td>{it.concept}{it.external_ref ? <small className="sub">{it.external_ref}</small> : null}</td>
              <td>{formatCents(it.share_cents, it.income_currency)}</td>
              <td>{formatCents(it.sent_cents, t.from_currency)}</td>
              <td>{it.received_cents == null ? '—' : formatCents(it.received_cents, t.to_currency)}</td>
              <td>{it.fee_cents ? formatCents(it.fee_cents, t.fee_currency) : '—'}</td>
            </tr>)}
          {t.unallocated_sent_cents > 0 && <tr><td>Sin ingreso asociado</td><td>—</td><td>{formatCents(t.unallocated_sent_cents, t.from_currency)}</td><td /><td /></tr>}
        </tbody>
      </table>
      {t.status_reason && <p className="notes">Motivo: {t.status_reason}</p>}
    </div>;
}
export function TransferTable({
  transfers,
  onChanged,
  setError
}) {
  const [open, setOpen] = useState(null);
  if (!transfers.length) return <p className="empty">Sin transferencias.</p>;
  return <div className="table-wrap">
      <table>
        <thead><tr><th>Fecha</th><th>De → a</th><th>Enviado</th><th>Recibido</th><th>Comisión</th><th>Estado</th><th>Referencia</th><th /></tr></thead>
        <tbody>
          {transfers.map(t => <tr key={t.id}>
              <td>{formatDate(t.received_date ?? t.initiated_date)}</td>
              <td>{t.from_wallet_name} → {t.to_wallet_name}<small className="sub">{t.item_count} ingresos</small></td>
              <td>{formatCents(t.sent_cents, t.from_currency)}</td>
              <td>{t.received_cents == null ? '—' : formatCents(t.received_cents, t.to_currency)}</td>
              <td>{t.fee_cents ? formatCents(t.fee_cents, t.fee_currency) : '—'}</td>
              <td><span className={`badge transfer-${t.status}`}>{TRANSFER_STATUS_LABELS[t.status]}</span></td>
              <td>{t.reference ?? ''}</td>
              <td className="row-actions">
                <button type="button" onClick={() => setOpen(open === t.id ? null : t.id)}>Detalle</button>
                {onChanged && <StatusActions transfer={t} onDone={onChanged} setError={setError} />}
              </td>
            </tr>)}
        </tbody>
      </table>
      {open && <TransferDetail id={open} onClose={() => setOpen(null)} />}
    </div>;
}
function AdjustmentForm({
  wallet,
  onSaved,
  onCancel
}) {
  const [v, setV] = useState({
    kind: 'opening',
    direction: 'in',
    currency: wallet.currency,
    amount: '',
    date: todayYmd(),
    reason: ''
  });
  const [error, setError] = useState(null);
  const set = k => e => setV(p => ({
    ...p,
    [k]: e.target.value
  }));
  const save = async e => {
    e.preventDefault();
    try {
      onSaved(await api.post(`/api/wallets/${wallet.id}/adjustments`, {
        ...v,
        reason: v.reason || null
      }));
    } catch (err) {
      setError(errorText(err));
    }
  };
  return <form className="form subform" onSubmit={save}>
      <h3>Saldo inicial o ajuste</h3>
      <p className="empty">Para dinero que ya estaba en la bolsa antes de usar AchoHub, o una comisión o corrección suelta. No crea ingresos.
        Nunca se borra: se anula con un contraajuste.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-grid">
        <label><span>Tipo</span><select value={v.kind} onChange={set('kind')}>{Object.entries(ADJUSTMENT_KIND_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label><span>Sentido</span><select value={v.direction} onChange={set('direction')}><option value="in">Entra</option><option value="out">Sale</option></select></label>
        <label><span>Moneda</span><input type="text" maxLength={3} value={v.currency} onChange={set('currency')} /></label>
        <label><span>Importe *</span><input type="text" inputMode="decimal" required value={v.amount} onChange={set('amount')} /></label>
        <label><span>Fecha *</span><input type="date" required value={v.date} onChange={set('date')} /></label>
        <label className="wide"><span>Motivo</span><input type="text" value={v.reason} onChange={set('reason')} /></label>
      </div>
      <div className="actions"><button type="submit" className="primary">Guardar</button><button type="button" onClick={onCancel}>Cancelar</button></div>
    </form>;
}
function WalletDetail({
  id,
  wallets,
  onChanged,
  onClose
}) {
  const [w, setW] = useState(null);
  const [mode, setMode] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get(`/api/wallets/${id}`).then(setW).catch(err => setError(errorText(err))), [id]);
  useEffect(() => {
    load();
  }, [load]);
  const changed = () => {
    setMode(null);
    setError(null);
    load();
    onChanged();
  };
  if (!w) return error ? <p className="error" role="alert">{error}</p> : <p>Cargando…</p>;
  if (mode === 'transfer') return <TransferForm wallets={wallets} from={w.id} onSaved={changed} onCancel={() => setMode(null)} />;
  const reverse = async a => {
    const reason = window.prompt('¿Anular este ajuste con un contraajuste? Motivo:', '');
    if (reason === null) return;
    try {
      await api.post(`/api/wallets/${w.id}/adjustments/${a.id}/reverse`, {
        date: todayYmd(),
        reason: reason || null
      });
      changed();
    } catch (err) {
      setError(errorText(err));
    }
  };
  const reversed = new Set(w.adjustments.map(a => a.reverses_id).filter(Boolean));
  return <div className="card">
      <header className="page-header">
        <h2>{w.name} <small className="sub">{WALLET_KIND_LABELS[w.kind]}{w.active ? '' : ' · inactiva'}</small></h2>
        <div className="row-actions">
          {w.kind !== 'bank' || w.balances.some(b => b.balance_cents > 0) ? <button type="button" className="primary" onClick={() => setMode('transfer')}>Registrar transferencia</button> : null}
          <button type="button" onClick={() => setMode('adjust')}>Saldo inicial o ajuste</button>
          <button type="button" onClick={() => setMode('edit')}>Editar</button>
          <button type="button" onClick={onClose}>Cerrar</button>
        </div>
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      {mode === 'edit' && <WalletForm wallet={w} compact onSaved={changed} onCancel={() => setMode(null)} />}
      {mode === 'adjust' && <AdjustmentForm wallet={w} onSaved={changed} onCancel={() => setMode(null)} />}
      <Balances balances={w.balances} />
      {w.platforms.length > 0 && <p>Plataformas: {w.platforms.map(p => p.name).join(', ')}</p>}
      {w.usual_destinations.length > 0 && <p>Destino habitual: {w.usual_destinations.map(d => d.name).join(', ')}</p>}

      <h3>Transferencias</h3>
      <TransferTable transfers={w.transfers} onChanged={changed} setError={setError} />

      <h3>Movimientos</h3>
      {w.ledger.length === 0 ? <p className="empty">Sin movimientos.</p> : <div className="table-wrap">
          <table>
            <thead><tr><th>Fecha</th><th>Movimiento</th><th>Detalle</th><th>Importe</th><th>Saldo</th></tr></thead>
            <tbody>
              {[...w.ledger].reverse().map(l => <tr key={`${l.source}-${l.ref_id}-${l.cents}`}>
                  <td>{formatDate(l.date)}</td>
                  <td>{LEDGER_SOURCE_LABELS[l.source]}</td>
                  <td>{l.source === 'adjustment' ? ADJUSTMENT_KIND_LABELS[l.label] : l.label}</td>
                  <td>{formatCents(l.cents, l.currency)}</td>
                  <td>{formatCents(l.balance_cents, l.currency)}</td>
                </tr>)}
            </tbody>
          </table>
        </div>}

      {w.adjustments.length > 0 && <>
          <h3>Ajustes</h3>
          <table>
            <thead><tr><th>Fecha</th><th>Tipo</th><th>Importe</th><th>Motivo</th><th /></tr></thead>
            <tbody>
              {w.adjustments.map(a => <tr key={a.id}>
                  <td>{formatDate(a.date)}</td>
                  <td>{ADJUSTMENT_KIND_LABELS[a.kind]}{a.reverses_id ? ' (anulación)' : ''}</td>
                  <td>{formatCents(a.amount_cents, a.currency)}</td>
                  <td>{a.reason ?? ''}</td>
                  <td>{!a.reverses_id && !reversed.has(a.id) && <button type="button" onClick={() => reverse(a)}>Anular</button>}</td>
                </tr>)}
            </tbody>
          </table>
        </>}
    </div>;
}
export default function Wallets() {
  const [wallets, setWallets] = useState([]);
  const [panel, setPanel] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get('/api/wallets').then(r => {
    setWallets(r);
    setError(null);
  }).catch(err => setError(errorText(err))), []);
  useEffect(() => {
    load();
  }, [load]);
  const active = useMemo(() => wallets.filter(w => w.active), [wallets]);
  return <section>
      <header className="page-header">
        <h1>Bolsas</h1>
        <div className="row-actions">
          <button type="button" onClick={() => setPanel('transfer')} disabled={wallets.length < 1}>Registrar transferencia</button>
          <button type="button" className="primary" onClick={() => setPanel('new')}>+ Nueva bolsa</button>
        </div>
      </header>
      <p className="empty">Dónde está el dinero ganado: saldos de plataformas, intermediarios, monederos y bancos, por moneda. Un saldo en una
        plataforma no es dinero cobrado; solo cuenta como cobrado lo que llega a un banco. Asocia cada plataforma a su bolsa en «Plataformas».</p>
      {error && <p className="error" role="alert">{error}</p>}
      {panel === 'new' && <WalletForm onSaved={w => {
      load();
      setPanel({
        id: w.id
      });
    }} onCancel={() => setPanel(null)} />}
      {panel === 'transfer' && <TransferForm wallets={active} from={null} onSaved={() => {
      load();
      setPanel(null);
    }} onCancel={() => setPanel(null)} />}
      {panel?.id && <WalletDetail key={panel.id} id={panel.id} wallets={active} onChanged={load} onClose={() => setPanel(null)} />}
      {wallets.length === 0 && !panel && <div className="card"><p className="empty">Todavía no hay bolsas. Crea, por ejemplo, «Plataforma de pruebas» (plataforma, USD), «Intermediario de pagos» (intermediario) y tu banco.</p></div>}
      <div className="wallet-grid">
        {wallets.map(w => <button type="button" key={w.id} className={`card wallet-card${w.active ? '' : ' inactive'}`} onClick={() => setPanel({
        id: w.id
      })}>
            <span className="wallet-head"><strong>{w.name}</strong> <small className="sub">{WALLET_KIND_LABELS[w.kind]} · {w.currency}</small></span>
            <Balances balances={w.balances} />
            {w.usual_destinations.length > 0 && <small className="sub">Destino habitual: {w.usual_destinations.map(d => d.name).join(', ')}</small>}
            {w.platforms.length > 0 && <small className="sub">Plataformas: {w.platforms.map(p => p.name).join(', ')}</small>}
            {w.recent?.length > 0 && <ul className="recent">
                {w.recent.map(l => <li key={`${l.source}-${l.ref_id}-${l.cents}`}><small>{formatDate(l.date)} · {LEDGER_SOURCE_LABELS[l.source]} · {formatCents(l.cents, l.currency)}</small></li>)}
              </ul>}
          </button>)}
      </div>
    </section>;
}
