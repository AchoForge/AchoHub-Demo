import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { formatCents, formatDate } from '../format.js';
import { TransferTable } from './Wallets.jsx';
import { WALLET_KIND_LABELS } from '../wallets/model.js';
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
function FiguresTable({
  title,
  rows,
  currency,
  label
}) {
  if (!rows.length) return null;
  return <div className="card table-wrap">
      <h2 className="table-title">{title}</h2>
      <table>
        <thead><tr><th>{label}</th><th>Previsto</th><th>Confirmado</th><th>Pendiente</th><th>Cobrado</th></tr></thead>
        <tbody>
          {rows.map(r => <tr key={r.key}>
              <td>{r.name}</td>
              <td>{formatCents(r.forecast_cents, currency)}</td>
              <td>{formatCents(r.confirmed_cents, currency)}</td>
              <td>{formatCents(r.pending_cents, currency)}</td>
              <td>{formatCents(r.received_cents, currency)}</td>
            </tr>)}
        </tbody>
      </table>
    </div>;
}
const Stat = ({
  label,
  cents,
  currency,
  hint
}) => <div className="card stat"><span>{label}</span><strong>{formatCents(cents, currency)}</strong>{hint && <small className="sub">{hint}</small>}</div>;
function WalletOverview({
  year
}) {
  const [f, setF] = useState({
    platform_id: '',
    wallet_id: '',
    currency: '',
    from: `${year}-01-01`,
    to: `${year}-12-31`
  });
  const [lookups, setLookups] = useState({
    platforms: [],
    wallets: []
  });
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    setF(p => ({
      ...p,
      from: `${year}-01-01`,
      to: `${year}-12-31`
    }));
  }, [year]);
  useEffect(() => {
    Promise.all([api.get('/api/platforms?limit=500'), api.get('/api/wallets')]).then(([platforms, wallets]) => setLookups({
      platforms,
      wallets
    })).catch(() => {});
  }, []);
  useEffect(() => {
    const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    api.get(`/api/wallets/overview?${p}`).then(d => {
      setData(d);
      setError(null);
    }).catch(err => setError(err.message));
  }, [f]);
  const set = k => e => setF(p => ({
    ...p,
    [k]: e.target.value
  }));
  const currencies = [...new Set([...(data?.incomes ?? []).map(r => r.currency), ...(data?.cash ?? []).map(r => r.currency)])];
  return <section className="wallet-overview">
      <h2>Ganado, dónde está y cobrado</h2>
      <div className="toolbar">
        <select value={f.platform_id} onChange={set('platform_id')} aria-label="Plataforma">
          <option value="">Plataforma: todas</option>
          {lookups.platforms.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={f.wallet_id} onChange={set('wallet_id')} aria-label="Bolsa">
          <option value="">Bolsa: todas</option>
          {lookups.wallets.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
        <input type="text" maxLength={3} placeholder="Moneda" aria-label="Moneda" className="narrow" value={f.currency} onChange={set('currency')} />
        <input type="date" aria-label="Desde" value={f.from} onChange={set('from')} />
        <input type="date" aria-label="Hasta" value={f.to} onChange={set('to')} />
      </div>
      {error && <p className="error" role="alert">No se pudo cargar: {error}</p>}
      {data && currencies.length === 0 && <div className="card"><p className="empty">Sin datos con estos filtros.</p></div>}
      {data && data.incomes.map(r => <div key={`i-${r.currency}`}>
          {currencies.length > 1 && <h3>Ingresos en {r.currency}</h3>}
          <div className="stats">
            <Stat label="Total generado" cents={r.generated_cents} currency={r.currency} hint="Previsto + confirmado" />
            <Stat label="Confirmado / Ganado" cents={r.confirmed_cents} currency={r.currency} />
            <Stat label="Pendiente de transferir" cents={r.at_origin_cents} currency={r.currency} hint="Sigue en la bolsa de origen o sin bolsa" />
            <Stat label="En tránsito" cents={r.in_transit_cents} currency={r.currency} />
            <Stat label="En intermediarios" cents={r.in_wallets_cents} currency={r.currency} />
            <Stat label="Cobrado" cents={r.settled_cents} currency={r.currency} hint="Llegado al banco o cobro directo" />
            <Stat label="Pendiente de cobro" cents={r.outstanding_cents} currency={r.currency} />
          </div>
          {r.inconsistent_count > 0 && <p className="error">{r.inconsistent_count} ingresos con cifras que no cuadran: revísalos en Ingresos.</p>}
        </div>)}
      {data && data.cash.length > 0 && <div className="card table-wrap">
          <h3 className="table-title">Dinero recibido en el período (en la moneda que llegó)</h3>
          <table>
            <thead><tr><th>Moneda</th><th>Recibido en intermediarios</th><th>Recibido en banco</th><th>Cobros directos</th><th>Comisiones</th></tr></thead>
            <tbody>
              {data.cash.map(c => <tr key={c.currency}>
                  <td>{c.currency}</td>
                  <td>{formatCents(c.received_in_intermediaries_cents, c.currency)}</td>
                  <td>{formatCents(c.received_in_bank_cents, c.currency)}</td>
                  <td>{formatCents(c.direct_payments_cents, c.currency)}</td>
                  <td>{formatCents(c.fees_cents, c.currency)}</td>
                </tr>)}
            </tbody>
          </table>
        </div>}
      {data && data.wallets.length > 0 && <div className="card table-wrap">
          <h3 className="table-title">Saldo actual por bolsa</h3>
          <table>
            <thead><tr><th>Bolsa</th><th>Tipo</th><th>Saldo</th><th>En tránsito (sale)</th></tr></thead>
            <tbody>
              {data.wallets.flatMap(w => w.balances.map(b => <tr key={`${w.id}-${b.currency}`}>
                  <td>{w.name}</td>
                  <td>{WALLET_KIND_LABELS[w.kind]}</td>
                  <td>{formatCents(b.balance_cents, b.currency)}</td>
                  <td>{b.in_transit_out_cents ? formatCents(b.in_transit_out_cents, b.currency) : '—'}</td>
                </tr>))}
            </tbody>
          </table>
        </div>}
      {data && data.transfers.length > 0 && <details className="history">
          <summary>Histórico de transferencias ({data.transfers.length}{data.transfers.length === 100 ? '+' : ''}) · {formatDate(f.from)} – {formatDate(f.to)}</summary>
          <TransferTable transfers={data.transfers} />
        </details>}
    </section>;
}
export default function Finance() {
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    api.get(`/api/incomes/summary?year=${year}`).then(setData).catch(err => setError(err.message));
  }, [year]);
  if (error) return <p className="error" role="alert">No se pudo cargar el panel económico: {error}</p>;
  if (!data) return <p>Cargando…</p>;
  return <section>
      <header className="page-header">
        <h1>Panel económico</h1>
        <select value={year} onChange={e => setYear(e.target.value)} aria-label="Año" className="narrow">
          {data.years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </header>
      <p className="empty">
        Ingresos brutos, sin impuestos ni gastos: no es el beneficio neto. <strong>Previsto</strong>: ingresos esperados aún no
        confirmados. <strong>Confirmado</strong>: ingresos reconocidos en el año. <strong>Pendiente</strong>: lo confirmado que aún
        no se ha cobrado. <strong>Cobrado</strong>: dinero recibido, por fecha de cobro (cobros directos y lo que llegó a un banco desde
        una bolsa). Un saldo en una plataforma o intermediario no es dinero cobrado.
      </p>
      <WalletOverview year={year} />
      <h2>Resumen anual</h2>
      {data.currencies.length === 0 && <div className="card"><p className="empty">Sin ingresos en {year}.</p></div>}
      {data.currencies.map(c => <div key={c.currency}>
          {data.currencies.length > 1 && <h2>{c.currency}</h2>}
          <div className="stats">
            <div className="card stat"><span>Previsto</span><strong>{formatCents(c.totals.forecast_cents, c.currency)}</strong></div>
            <div className="card stat"><span>Confirmado (bruto)</span><strong>{formatCents(c.totals.confirmed_cents, c.currency)}</strong></div>
            <div className="card stat"><span>Pendiente de cobro</span><strong>{formatCents(c.totals.pending_cents, c.currency)}</strong></div>
            <div className="card stat"><span>Cobrado</span><strong>{formatCents(c.totals.received_cents, c.currency)}</strong></div>
            <div className="card stat"><span>Pendiente total (todos los años)</span><strong>{formatCents(c.outstanding_cents, c.currency)}</strong></div>
          </div>
          <FiguresTable title={`Por mes (${year})`} label="Mes" currency={c.currency} rows={c.months.map((m, i) => ({
        ...m,
        key: m.month,
        name: MONTHS[i]
      }))} />
          <FiguresTable title="Por cliente" label="Cliente" currency={c.currency} rows={c.clients.map(s => ({
        ...s,
        key: s.id
      }))} />
          <FiguresTable title="Por plataforma" label="Plataforma" currency={c.currency} rows={c.platforms.map(s => ({
        ...s,
        key: s.id
      }))} />
          {c.unassigned && <FiguresTable title="Sin cliente ni plataforma" label="Origen" currency={c.currency} rows={[{
        ...c.unassigned,
        key: 'none',
        name: 'Sin asignar'
      }]} />}
        </div>)}
    </section>;
}
