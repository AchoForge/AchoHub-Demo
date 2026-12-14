/**
 * Incomes, payments, wallets, transfers and adjustments (ADR 0007 / 0047 contracts), simulated. Balances are derived
 * from incomes, legacy payments, transfers and adjustments like in the real application; nothing stores a balance.
 * All amounts are fictional and no money is ever moved.
 */
import { HttpError, byId, decimal, insert, invalid, isDate, notFound, parseAmount, parseId, removeWhere, route, sqlNow, table, today, contains } from './core.js';

const MODES = ['hourly', 'per_task', 'per_project', 'fixed', 'other'];
const INCOME_STATUSES = ['forecast', 'confirmed', 'cancelled'];
const WALLET_KINDS = ['platform', 'intermediary', 'wallet', 'bank'];
const INCOME_FIELDS = ['concept', 'amount', 'currency', 'status', 'payment_mode', 'client_id', 'platform_id', 'project_id', 'service_from', 'service_to',
  'recognized_date', 'expected_payment_date', 'external_ref', 'external_url', 'activity_date', 'wallet_id', 'notes'];

const withDecimals = (o, keys) => {
  for (const k of keys) o[k.replace(/_cents$/, '')] = decimal(o[k]);
  return o;
};
const byDateId = (da, db_, a, b) => (da < db_ ? -1 : da > db_ ? 1 : a - b);

// ---- money engine ---------------------------------------------------------------------------------------------------

const activeTransfers = () => table('transfers').filter((t) => ['pending', 'completed'].includes(t.status))
  .sort((a, b) => byDateId(a.initiated_date, b.initiated_date, a.id, b.id));

/** Where each part of an income is: positions per wallet/currency (share in income currency, money in wallet currency). */
function moneyOf(inc) {
  const legacy = table('income_payments').filter((p) => p.income_id === inc.id).reduce((s, p) => s + p.amount_cents, 0);
  const positions = new Map();
  const key = (w, c) => `${w}|${c}`;
  const pos = (w, c) => {
    if (!positions.has(key(w, c))) positions.set(key(w, c), { wallet_id: w, currency: c, share_cents: 0, money_cents: 0 });
    return positions.get(key(w, c));
  };
  let transit = 0;
  const transit_list = [];
  const fees = {};
  const bankReceived = {};
  const transfers = [];
  const counts = inc.status === 'confirmed';
  if (counts && inc.wallet_id) {
    const p = pos(inc.wallet_id, inc.currency);
    p.share_cents += inc.amount_cents - legacy;
    p.money_cents += inc.amount_cents - legacy;
  }
  let itemCount = 0;
  for (const t of activeTransfers()) {
    for (const it of t.items) {
      if (it.income_id !== inc.id) continue;
      itemCount += 1;
      if (!counts) continue;
      const from = pos(t.from_wallet_id, t.from_currency);
      from.share_cents -= it.share_cents;
      from.money_cents -= it.sent_cents;
      if (t.status === 'pending') {
        transit += it.share_cents;
        transit_list.push({ transfer_id: t.id, share_cents: it.share_cents, sent_cents: it.sent_cents, currency: t.from_currency });
      } else {
        const to = pos(t.to_wallet_id, t.to_currency);
        to.share_cents += it.share_cents;
        to.money_cents += it.received_cents;
        if (it.fee_cents) fees[t.fee_currency] = (fees[t.fee_currency] ?? 0) + it.fee_cents;
        if (byId('wallets', t.to_wallet_id)?.kind === 'bank') bankReceived[t.to_currency] = (bankReceived[t.to_currency] ?? 0) + it.received_cents;
      }
      const fw = byId('wallets', t.from_wallet_id);
      const tw = byId('wallets', t.to_wallet_id);
      transfers.push({ transfer_id: t.id, status: t.status, reference: t.reference, from_wallet_id: t.from_wallet_id, from_wallet_name: fw?.name ?? null,
        from_currency: t.from_currency, to_wallet_id: t.to_wallet_id, to_wallet_name: tw?.name ?? null, to_currency: t.to_currency,
        initiated_date: t.initiated_date, received_date: t.received_date, status_date: t.status_date, share_cents: it.share_cents, sent_cents: it.sent_cents,
        received_cents: t.status === 'completed' ? it.received_cents : null, fee_cents: it.fee_cents ?? 0, fee_currency: t.fee_currency });
    }
  }
  let atOrigin = 0;
  let inWallets = 0;
  let bank = 0;
  const list = [];
  for (const p of positions.values()) {
    const w = byId('wallets', p.wallet_id);
    if (p.share_cents === 0 && p.money_cents === 0) continue;
    if (w?.kind === 'bank') bank += p.share_cents;
    else if (p.wallet_id === inc.wallet_id) atOrigin += p.share_cents;
    else inWallets += p.share_cents;
    list.push(withDecimals({ ...p, wallet_name: w?.name ?? null, wallet_kind: w?.kind ?? null }, ['share_cents', 'money_cents']));
  }
  if (counts && !inc.wallet_id) atOrigin = inc.amount_cents - legacy;
  return { legacy, atOrigin, transit, inWallets, bank, positions: list, transit_list, fees, bankReceived, transfers, itemCount };
}

function moneyStatus(inc, m) {
  if (inc.status === 'cancelled') return 'cancelled';
  if (inc.status === 'forecast') return 'forecast';
  const settled = m.legacy + m.bank;
  if (settled >= inc.amount_cents) return 'received';
  if (settled > 0) return 'partially_received';
  if (m.transit > 0) return 'in_transit';
  if (m.inWallets > 0) return m.atOrigin > 0 ? 'partially_transferred' : 'transferred';
  return 'earned';
}

export function incomeRow(inc) {
  const m = moneyOf(inc);
  const client = inc.client_id ? byId('clients', inc.client_id) : null;
  const platform = inc.platform_id ? byId('platforms', inc.platform_id) : null;
  const project = inc.project_id ? byId('projects', inc.project_id) : null;
  const wallet = inc.wallet_id ? byId('wallets', inc.wallet_id) : null;
  const paid = m.legacy + m.bank;
  const paymentStatus = inc.status === 'forecast' ? 'forecast' : inc.status === 'cancelled' ? 'cancelled' : paid === 0 ? 'pending' : paid < inc.amount_cents ? 'partial' : 'paid';
  const row = {
    id: inc.id, concept: inc.concept, amount_cents: inc.amount_cents, currency: inc.currency, status: inc.status, payment_mode: inc.payment_mode,
    client_id: inc.client_id, platform_id: inc.platform_id, project_id: inc.project_id, service_from: inc.service_from, service_to: inc.service_to,
    recognized_date: inc.recognized_date, expected_payment_date: inc.expected_payment_date, external_ref: inc.external_ref, notes: inc.notes,
    created_at: inc.created_at, updated_at: inc.updated_at, wallet_id: inc.wallet_id, external_url: inc.external_url, activity_date: inc.activity_date,
    legacy_paid_cents: m.legacy, bank_cents: m.bank, paid_cents: paid, transit_cents: m.transit, in_wallets_cents: m.inWallets,
    at_origin_cents: inc.status === 'confirmed' ? m.atOrigin : 0, transfer_item_count: m.itemCount, client_name: client?.name ?? null,
    platform_name: platform?.name ?? null, project_name: project?.name ?? null, wallet_name: wallet?.name ?? null, wallet_kind: wallet?.kind ?? null,
    payment_status: paymentStatus, money_status: moneyStatus(inc, m), inconsistent: 0,
    outstanding_cents: inc.status === 'cancelled' ? 0 : inc.amount_cents - paid,
  };
  row.amount = decimal(row.amount_cents);
  row.paid = decimal(row.paid_cents);
  row.legacy_paid = decimal(row.legacy_paid_cents);
  row.bank = decimal(row.bank_cents);
  row.outstanding = decimal(row.outstanding_cents);
  row.at_origin = decimal(row.at_origin_cents);
  row.in_transit = decimal(row.transit_cents);
  row.in_wallets = decimal(row.in_wallets_cents);
  return row;
}

export function incomeDetail(inc) {
  const m = moneyOf(inc);
  const row = incomeRow(inc);
  const strMap = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, decimal(v)]));
  return {
    ...row,
    payments: table('income_payments').filter((p) => p.income_id === inc.id).sort((a, b) => byDateId(a.date, b.date, a.id, b.id))
      .map((p) => ({ ...p, amount: decimal(p.amount_cents) })),
    time_entries: table('income_time_entries').filter((l) => l.income_id === inc.id).map((l) => {
      const e = byId('time_entries', l.time_entry_id);
      return { time_entry_id: l.time_entry_id, date: e?.date ?? null, minutes: e?.minutes ?? l.linked_minutes, linked_minutes: l.linked_minutes, description: e?.description ?? null };
    }),
    money: {
      legacy_paid_cents: m.legacy, at_origin_cents: row.at_origin_cents, in_transit_cents: m.transit, in_wallets_cents: m.inWallets, bank_cents: m.bank,
      settled_cents: m.legacy + m.bank, positions: m.positions, transit: m.transit_list, fees_by_currency: m.fees, bank_received_by_currency: m.bankReceived,
      transfers: m.transfers, fees: strMap(m.fees), bank_received: strMap(m.bankReceived),
    },
  };
}

function history(incomeId, entity, entityId, action, changes, reason) {
  insert('income_history', { income_id: incomeId, entity, entity_id: entityId, action, changes, reason: reason ?? null, created_at: sqlNow() });
}

function validateIncome(body, current = null) {
  const errors = {};
  const out = {};
  const { reason, ...data } = body ?? {};
  for (const k of Object.keys(data)) if (!INCOME_FIELDS.includes(k)) errors[k] = 'Unknown field';
  const text = (k, max) => {
    if (data[k] === undefined) return;
    if (data[k] === null || data[k] === '') { out[k] = null; return; }
    if (typeof data[k] !== 'string' || data[k].length > max) errors[k] = `At most ${max} characters`;
    else out[k] = data[k].trim();
  };
  text('concept', 300); text('external_ref', 200); text('external_url', 1000); text('notes', 5000);
  if (data.amount !== undefined) {
    try { out.amount_cents = parseAmount(data.amount); if (out.amount_cents <= 0) errors.amount = 'Must be greater than 0'; } catch (e) { errors.amount = e.details?.amount ?? 'Invalid amount'; }
  }
  if (data.currency !== undefined) {
    if (!/^[A-Za-z]{3}$/.test(String(data.currency ?? ''))) errors.currency = 'ISO code like EUR';
    else out.currency = data.currency.toUpperCase();
  }
  for (const [k, values] of [['status', INCOME_STATUSES], ['payment_mode', MODES]]) {
    if (data[k] === undefined) continue;
    if (!values.includes(data[k])) errors[k] = `Must be one of ${values.join(', ')}`;
    else out[k] = data[k];
  }
  for (const k of ['service_from', 'service_to', 'recognized_date', 'expected_payment_date', 'activity_date']) {
    if (data[k] === undefined) continue;
    if (data[k] === null || data[k] === '') out[k] = null;
    else if (!isDate(data[k])) errors[k] = 'Must be a date YYYY-MM-DD';
    else out[k] = data[k];
  }
  for (const [k, t] of [['client_id', 'clients'], ['platform_id', 'platforms'], ['project_id', 'projects'], ['wallet_id', 'wallets']]) {
    if (data[k] === undefined) continue;
    if (data[k] === null || data[k] === '') { out[k] = null; continue; }
    if (!byId(t, Number(data[k]))) errors[k] = `Unknown ${t} id`;
    else out[k] = Number(data[k]);
  }
  const merged = { ...(current ?? {}), ...out };
  if (!current) {
    if (!merged.concept) errors.concept = 'Required';
    if (merged.amount_cents == null) errors.amount = 'Required';
    if (!merged.recognized_date) errors.recognized_date = 'Required';
  }
  if (merged.client_id && merged.platform_id) errors.platform_id = 'An income has a client or a platform, not both';
  if (merged.wallet_id && byId('wallets', merged.wallet_id)?.kind === 'bank') errors.wallet_id = 'An income cannot start in a bank wallet';
  if (Object.keys(errors).length) invalid(errors);
  return { out, reason };
}

export function createIncome(body) {
  const { out, reason } = validateIncome(body);
  const platform = out.platform_id ? byId('platforms', out.platform_id) : null;
  const at = sqlNow();
  const inc = insert('incomes', {
    concept: out.concept, amount_cents: out.amount_cents, currency: out.currency ?? 'EUR', status: out.status ?? 'confirmed', payment_mode: out.payment_mode ?? 'other',
    client_id: out.client_id ?? null, platform_id: out.platform_id ?? null, project_id: out.project_id ?? null, service_from: out.service_from ?? null,
    service_to: out.service_to ?? null, recognized_date: out.recognized_date, expected_payment_date: out.expected_payment_date ?? null,
    external_ref: out.external_ref ?? null, notes: out.notes ?? null, created_at: at, updated_at: at,
    wallet_id: out.wallet_id !== undefined ? out.wallet_id : (platform?.wallet_id ?? null), external_url: out.external_url ?? null, activity_date: out.activity_date ?? null,
  });
  const { id, ...snapshot } = inc;
  history(inc.id, 'income', inc.id, 'create', { id, ...snapshot }, reason);
  return inc;
}

function updateIncome(id, body) {
  const inc = byId('incomes', id);
  if (!inc) throw notFound('Income');
  const { out, reason } = validateIncome(body, inc);
  const paid = table('income_payments').filter((p) => p.income_id === id).reduce((s, p) => s + p.amount_cents, 0);
  if (paid > 0 && out.status && out.status !== 'confirmed') throw new HttpError(409, 'An income with payments must stay confirmed');
  if (out.amount_cents != null && out.amount_cents < paid) throw new HttpError(409, 'The amount cannot drop below what was paid');
  const changes = {};
  for (const [k, v] of Object.entries(out)) if ((inc[k] ?? null) !== v) changes[k] = [inc[k] ?? null, v];
  if (Object.keys(changes).length) {
    for (const [k, [, v]] of Object.entries(changes)) inc[k] = v;
    inc.updated_at = sqlNow();
    history(id, 'income', id, 'update', changes, reason);
  }
  return inc;
}

function paymentBody(body, inc, current = null) {
  const errors = {};
  const out = {};
  if (body.date !== undefined) { if (!isDate(body.date)) errors.date = 'Must be a date YYYY-MM-DD'; else out.date = body.date; }
  if (body.amount !== undefined) { try { out.amount_cents = parseAmount(body.amount); } catch (e) { errors.amount = e.details?.amount; } }
  for (const k of ['method', 'reference', 'notes']) if (body[k] !== undefined) out[k] = body[k] || null;
  if (!current && !out.date) errors.date = 'Required';
  if (!current && out.amount_cents == null) errors.amount = 'Required';
  if (Object.keys(errors).length) invalid(errors);
  if (inc.status !== 'confirmed') throw new HttpError(409, 'Only a confirmed income can receive payments');
  const atOrigin = incomeRow(inc).at_origin_cents + (current?.amount_cents ?? 0);
  if ((out.amount_cents ?? current?.amount_cents) > atOrigin) throw new HttpError(409, 'The payment does not fit in what is still outstanding at origin');
  return out;
}

// ---- wallets --------------------------------------------------------------------------------------------------------

function ledgerOf(walletId) {
  const out = [];
  for (const inc of table('incomes')) {
    if (inc.wallet_id !== walletId || inc.status !== 'confirmed') continue;
    out.push({ source: 'income', ref_id: inc.id, income_id: inc.id, date: inc.activity_date ?? inc.recognized_date, currency: inc.currency, cents: inc.amount_cents, label: inc.concept });
    for (const p of table('income_payments').filter((x) => x.income_id === inc.id)) {
      out.push({ source: 'direct_payment', ref_id: p.id, income_id: inc.id, date: p.date, currency: inc.currency, cents: -p.amount_cents, label: inc.concept });
    }
  }
  for (const t of table('transfers')) {
    if (!['pending', 'completed', 'reversed'].includes(t.status)) continue;
    if (t.from_wallet_id === walletId) {
      out.push({ source: 'transfer_out', ref_id: t.id, income_id: null, date: t.initiated_date, currency: t.from_currency, cents: -t.sent_cents, label: byId('wallets', t.to_wallet_id)?.name ?? '' });
      if (t.status === 'reversed') out.push({ source: 'reversal_out', ref_id: t.id, income_id: null, date: t.status_date, currency: t.from_currency, cents: t.sent_cents, label: byId('wallets', t.to_wallet_id)?.name ?? '' });
    }
    if (t.to_wallet_id === walletId && t.status !== 'pending') {
      out.push({ source: 'transfer_in', ref_id: t.id, income_id: null, date: t.received_date, currency: t.to_currency, cents: t.received_cents, label: byId('wallets', t.from_wallet_id)?.name ?? '' });
      if (t.status === 'reversed') out.push({ source: 'reversal_in', ref_id: t.id, income_id: null, date: t.status_date, currency: t.to_currency, cents: -t.received_cents, label: byId('wallets', t.from_wallet_id)?.name ?? '' });
    }
  }
  for (const a of table('wallet_adjustments').filter((x) => x.wallet_id === walletId)) {
    out.push({ source: 'adjustment', ref_id: a.id, income_id: null, date: a.date, currency: a.currency, cents: a.amount_cents, label: a.kind });
  }
  out.sort((a, b) => byDateId(a.date ?? '', b.date ?? '', 0, 0));
  const running = {};
  return out.map((l) => {
    running[l.currency] = (running[l.currency] ?? 0) + l.cents;
    return { ...l, amount: decimal(l.cents), balance_cents: running[l.currency], balance: decimal(running[l.currency]) };
  });
}

function holdingsOf(walletId, currency) {
  const items = [];
  for (const inc of table('incomes')) {
    if (inc.status !== 'confirmed') continue;
    const p = moneyOf(inc).positions.find((x) => x.wallet_id === walletId && x.currency === currency);
    if (!p || p.money_cents <= 0) continue;
    const platform = inc.platform_id ? byId('platforms', inc.platform_id) : null;
    items.push({ income_id: inc.id, concept: inc.concept, recognized_date: inc.recognized_date, activity_date: inc.activity_date, income_currency: inc.currency,
      amount_cents: inc.amount_cents, external_ref: inc.external_ref, platform_id: inc.platform_id, platform_name: platform?.name ?? null,
      share_cents: p.share_cents, money_cents: p.money_cents, share: decimal(p.share_cents), money: decimal(p.money_cents) });
  }
  return items.sort((a, b) => byDateId(a.activity_date ?? a.recognized_date, b.activity_date ?? b.recognized_date, a.income_id, b.income_id));
}

function balancesOf(w) {
  const ledger = ledgerOf(w.id);
  const currencies = [...new Set([w.currency, ...ledger.map((l) => l.currency)])];
  return currencies.map((c) => {
    const balance = ledger.filter((l) => l.currency === c).reduce((s, l) => s + l.cents, 0);
    const held = holdingsOf(w.id, c).reduce((s, h) => s + h.money_cents, 0);
    const out = table('transfers').filter((t) => t.status === 'pending' && t.from_wallet_id === w.id && t.from_currency === c).reduce((s, t) => s + t.sent_cents, 0);
    const inn = table('transfers').filter((t) => t.status === 'pending' && t.to_wallet_id === w.id && t.to_currency === c).reduce((s, t) => s + (t.received_cents ?? t.sent_cents), 0);
    return withDecimals({ currency: c, balance_cents: balance, unallocated_cents: balance - held, in_transit_out_cents: out, in_transit_in_cents: inn },
      ['balance_cents', 'unallocated_cents', 'in_transit_out_cents', 'in_transit_in_cents']);
  });
}

function platformsOf(w) {
  return table('platforms').filter((p) => [p.wallet_id, p.transfer_wallet_id, p.final_wallet_id].includes(w.id)).map((p) => ({ id: p.id, name: p.name }));
}
function destinationsOf(w) {
  const ids = new Set();
  for (const p of table('platforms')) {
    if (p.wallet_id === w.id && p.transfer_wallet_id) ids.add(p.transfer_wallet_id);
    if (p.transfer_wallet_id === w.id && p.final_wallet_id) ids.add(p.final_wallet_id);
  }
  return [...ids].map((id) => byId('wallets', id)).filter(Boolean).map((d) => ({ id: d.id, name: d.name, kind: d.kind }));
}

function transferRow(t) {
  const fw = byId('wallets', t.from_wallet_id);
  const tw = byId('wallets', t.to_wallet_id);
  const { items, ...rest } = t;
  return { ...rest, from_wallet_name: fw?.name ?? null, from_kind: fw?.kind ?? null, to_wallet_name: tw?.name ?? null, to_kind: tw?.kind ?? null,
    item_count: items.length, sent: decimal(t.sent_cents), received: decimal(t.received_cents), fee: decimal(t.fee_cents) };
}

function transferDetail(t) {
  const { item_count: _c, ...row } = transferRow(t);
  return {
    ...row,
    items: t.items.map((it) => {
      const inc = byId('incomes', it.income_id);
      const platform = inc?.platform_id ? byId('platforms', inc.platform_id) : null;
      return withDecimals({ transfer_id: t.id, income_id: it.income_id, share_cents: it.share_cents, sent_cents: it.sent_cents, received_cents: it.received_cents,
        fee_cents: it.fee_cents, concept: inc?.concept ?? null, income_currency: inc?.currency ?? null, income_amount_cents: inc?.amount_cents ?? null,
        recognized_date: inc?.recognized_date ?? null, activity_date: inc?.activity_date ?? null, external_ref: inc?.external_ref ?? null,
        platform_name: platform?.name ?? null }, ['share_cents', 'sent_cents', 'received_cents', 'fee_cents']);
    }),
    unallocated_sent_cents: t.sent_cents - t.items.reduce((s, it) => s + it.sent_cents, 0),
    unallocated_sent: decimal(t.sent_cents - t.items.reduce((s, it) => s + it.sent_cents, 0)),
    history: table('wallet_history').filter((h) => h.entity === 'transfer' && h.entity_id === t.id).sort((a, b) => a.id - b.id),
  };
}

export function walletSummary(w, { detail = false } = {}) {
  const base = { id: w.id, name: w.name, kind: w.kind, currency: w.currency, active: w.active, notes: w.notes, created_at: w.created_at, updated_at: w.updated_at,
    balances: balancesOf(w), platforms: platformsOf(w), usual_destinations: destinationsOf(w) };
  const ledger = ledgerOf(w.id);
  if (!detail) return { ...base, recent: ledger.slice(-3).reverse() };
  return {
    ...base, ledger,
    transfers: table('transfers').filter((t) => t.from_wallet_id === w.id || t.to_wallet_id === w.id).sort((a, b) => b.id - a.id).map(transferRow),
    adjustments: table('wallet_adjustments').filter((a) => a.wallet_id === w.id).sort((a, b) => b.id - a.id).map((a) => ({ ...a, amount: decimal(a.amount_cents) })),
  };
}

function walletHistory(walletId, entity, entityId, action, changes, reason = null, incomeId = null) {
  insert('wallet_history', { entity, entity_id: entityId, wallet_id: walletId, income_id: incomeId, action, changes, reason, created_at: sqlNow() });
}

/** Largest-remainder split of `total` proportionally to `weights`. */
function split(total, weights) {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (!sum) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((s, v) => s + v, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; k < order.length && left > 0; k += 1, left -= 1) out[order[k][1]] += 1;
  return out;
}

function planTransfer(body) {
  const errors = {};
  const from = byId('wallets', Number(body.from_wallet_id));
  const to = byId('wallets', Number(body.to_wallet_id));
  if (!from) errors.from_wallet_id = 'Unknown wallet';
  if (!to) errors.to_wallet_id = 'Unknown wallet';
  if (from && to && from.id === to.id) errors.to_wallet_id = 'Origin and destination must differ';
  const status = body.status ?? 'completed';
  if (!['pending', 'completed'].includes(status)) errors.status = 'status must be pending or completed';
  const initiated = body.initiated_date ?? today();
  if (!isDate(initiated)) errors.initiated_date = 'Must be a date';
  if (status === 'completed' && !isDate(body.received_date ?? '')) errors.received_date = 'Required for a completed transfer';
  if (Object.keys(errors).length) invalid(errors);
  const fromCurrency = (body.from_currency ?? from.currency).toUpperCase();
  const toCurrency = (body.to_currency ?? (to.kind === 'bank' ? to.currency : fromCurrency)).toUpperCase();
  const holdings = holdingsOf(from.id, fromCurrency);
  const items = (body.items ?? []).map((it) => {
    const h = holdings.find((x) => x.income_id === Number(it.income_id));
    if (!h) invalid({ items: `Income ${it.income_id} has no money in ${from.name}` });
    const sent = it.amount != null && it.amount !== '' ? parseAmount(it.amount, 'items') : h.money_cents;
    if (sent > h.money_cents) invalid({ items: `Income ${it.income_id}: more than its ${decimal(h.money_cents)} ${fromCurrency} in ${from.name}` });
    const share = sent === h.money_cents ? h.share_cents : Math.round((sent * h.share_cents) / h.money_cents);
    return { income_id: h.income_id, share_cents: share, sent_cents: sent, concept: h.concept, income_currency: h.income_currency };
  });
  const allocated = items.reduce((s, it) => s + it.sent_cents, 0);
  const sent = body.amount != null && body.amount !== '' ? parseAmount(body.amount) : allocated;
  if (sent <= 0) invalid({ amount: 'Give an amount or choose incomes' });
  if (sent < allocated) invalid({ amount: 'The amount is smaller than the incomes chosen' });
  const balance = balancesOf(from).find((b) => b.currency === fromCurrency)?.balance_cents ?? 0;
  const warnings = [];
  if (sent > balance) warnings.push(`El importe supera el saldo de ${from.name} (${decimal(balance)} ${fromCurrency}).`);
  let fee = body.fee != null && body.fee !== '' ? parseAmount(body.fee, 'fee') : 0;
  const feeCurrency = fee ? (body.fee_currency ?? fromCurrency).toUpperCase() : null;
  let received = null;
  if (status === 'completed') {
    if (body.received != null && body.received !== '') received = parseAmount(body.received, 'received');
    else if (fromCurrency === toCurrency) received = sent - fee;
    else invalid({ received: 'A currency change needs the amount received (no automatic rates)' });
    if (fromCurrency === toCurrency && !body.fee && received < sent) fee = sent - received;
  }
  const receivedSplit = received != null ? split(received, [...items.map((it) => it.sent_cents), sent - allocated]) : [];
  const feeSplit = split(fee, [...items.map((it) => it.sent_cents), sent - allocated]);
  items.forEach((it, i) => {
    it.received_cents = received != null ? receivedSplit[i] : null;
    it.fee_cents = feeSplit[i];
  });
  return {
    from, to, status, plan: {
      from_wallet_id: from.id, from_wallet_name: from.name, from_currency: fromCurrency, sent_cents: sent, to_wallet_id: to.id, to_wallet_name: to.name, to_kind: to.kind,
      to_currency: toCurrency, received_cents: received, fee_cents: fee, fee_currency: fee ? (feeCurrency ?? fromCurrency) : null,
      exchange_rate: body.exchange_rate ?? null, initiated_date: initiated, received_date: status === 'completed' ? body.received_date : null, status,
      reference: body.reference ?? null, notes: body.notes ?? null, request_key: body.request_key ?? null, unallocated_sent_cents: sent - allocated,
      items: items.map((it) => withDecimals({ ...it }, ['share_cents', 'sent_cents', 'received_cents', 'fee_cents'])),
      sent: decimal(sent), received: decimal(received), fee: decimal(fee), unallocated_sent: decimal(sent - allocated), warnings,
    },
  };
}

const planHash = (plan) => {
  const s = JSON.stringify({ ...plan, warnings: undefined, request_key: undefined });
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(16).padStart(8, '0');
};

export function createTransfer(body) {
  if (body.request_key) {
    const prev = table('transfers').find((t) => t.request_key === body.request_key);
    if (prev) return { __status: 200, body: { ...transferDetail(prev), replayed: true } };
  }
  const { plan } = planTransfer(body);
  if (body.preview_hash && body.preview_hash !== planHash(plan)) throw new HttpError(409, 'The result of the transfer changed since the preview; preview it again');
  if (plan.reference && !body.allow_duplicate_reference && table('transfers').some((t) => t.reference === plan.reference)) {
    throw new HttpError(409, 'A transfer with this reference exists (duplicate?)', { reference: 'duplicate' });
  }
  const at = sqlNow();
  const t = insert('transfers', {
    from_wallet_id: plan.from_wallet_id, from_currency: plan.from_currency, sent_cents: plan.sent_cents, to_wallet_id: plan.to_wallet_id, to_currency: plan.to_currency,
    received_cents: plan.received_cents, fee_cents: plan.fee_cents, fee_currency: plan.fee_currency, exchange_rate: plan.exchange_rate,
    initiated_date: plan.initiated_date, received_date: plan.received_date, status: plan.status, status_date: plan.received_date ?? plan.initiated_date,
    status_reason: null, reference: plan.reference, notes: plan.notes, request_key: body.request_key ?? null, request_hash: null, created_at: at, updated_at: at,
    items: plan.items.map((it) => ({ income_id: it.income_id, share_cents: it.share_cents, sent_cents: it.sent_cents, received_cents: it.received_cents, fee_cents: it.fee_cents })),
  });
  walletHistory(t.from_wallet_id, 'transfer', t.id, 'create', { ...plan, items: undefined, warnings: undefined, sent: undefined, received: undefined, fee: undefined, unallocated_sent: undefined });
  for (const it of t.items) walletHistory(t.to_wallet_id, 'transfer', t.id, 'link', { share_cents: it.share_cents, sent_cents: it.sent_cents, received_cents: it.received_cents, fee_cents: it.fee_cents }, null, it.income_id);
  return { __status: 201, body: { ...transferDetail(t), replayed: false } };
}

function changeTransferStatus(id, body) {
  const t = byId('transfers', id);
  if (!t) throw notFound('Transfer');
  const { status, date = today(), reason = null } = body;
  const allowed = t.status === 'pending' ? ['completed', 'failed', 'cancelled'] : t.status === 'completed' ? ['reversed'] : [];
  if (!allowed.includes(status)) throw new HttpError(409, `A ${t.status} transfer cannot become ${status}`);
  if (!isDate(date)) invalid({ date: 'Must be a date' });
  const before = t.status;
  if (status === 'completed') {
    let received;
    if (body.received != null && body.received !== '') received = parseAmount(body.received, 'received');
    else if (t.from_currency === t.to_currency) received = t.sent_cents - (body.fee ? parseAmount(body.fee, 'fee') : 0);
    else invalid({ received: 'A currency change needs the amount received' });
    const fee = body.fee ? parseAmount(body.fee, 'fee') : t.from_currency === t.to_currency ? t.sent_cents - received : 0;
    const allocated = t.items.reduce((s, it) => s + it.sent_cents, 0);
    const rs = split(received, [...t.items.map((it) => it.sent_cents), t.sent_cents - allocated]);
    const fs = split(fee, [...t.items.map((it) => it.sent_cents), t.sent_cents - allocated]);
    t.items.forEach((it, i) => { it.received_cents = rs[i]; it.fee_cents = fs[i]; });
    Object.assign(t, { received_cents: received, fee_cents: fee, fee_currency: fee ? (body.fee_currency ?? t.from_currency) : null, received_date: date,
      exchange_rate: body.exchange_rate ?? t.exchange_rate });
  }
  Object.assign(t, { status, status_date: date, status_reason: reason, updated_at: sqlNow() });
  walletHistory(t.from_wallet_id, 'transfer', t.id, 'status', { status: [before, status], date }, reason);
  return transferDetail(t);
}

// ---- summaries ------------------------------------------------------------------------------------------------------

function filterIncomes(q) {
  let rows = table('incomes');
  if (q.year) rows = rows.filter((i) => i.recognized_date.startsWith(q.year));
  if (q.from) rows = rows.filter((i) => i.recognized_date >= q.from);
  if (q.to) rows = rows.filter((i) => i.recognized_date <= q.to);
  for (const k of ['status', 'payment_mode', 'currency']) if (q[k]) rows = rows.filter((i) => i[k] === q[k]);
  for (const k of ['client_id', 'platform_id', 'project_id', 'wallet_id']) {
    if (!q[k]) continue;
    rows = rows.filter((i) => (q[k] === 'none' ? i[k] == null : String(i[k]) === q[k]));
  }
  if (q.q) rows = rows.filter((i) => [i.concept, i.notes, i.external_ref].some((v) => v && contains(v, q.q)));
  let out = rows.map(incomeRow);
  if (q.payment_status) out = out.filter((r) => r.payment_status === q.payment_status);
  if (q.money_status) out = out.filter((r) => r.money_status === q.money_status);
  return out.sort((a, b) => (a.recognized_date < b.recognized_date ? 1 : a.recognized_date > b.recognized_date ? -1 : b.id - a.id));
}

function summary(year) {
  const currencies = new Map();
  const years = new Set();
  const cur = (c) => {
    if (!currencies.has(c)) {
      currencies.set(c, { currency: c, totals: { forecast_cents: 0, confirmed_cents: 0, pending_cents: 0, received_cents: 0 }, outstanding_cents: 0,
        months: Array.from({ length: 12 }, (_, i) => ({ month: String(i + 1).padStart(2, '0'), forecast_cents: 0, confirmed_cents: 0, pending_cents: 0, received_cents: 0 })),
        clients: new Map(), platforms: new Map(), unassigned: null });
    }
    return currencies.get(c);
  };
  const add = (c, inc, field, cents, date) => {
    if (!date || !date.startsWith(year) || !cents) return;
    const s = cur(c);
    s.totals[field] += cents;
    s.months[Number(date.slice(5, 7)) - 1][field] += cents;
    const kind = inc.client_id ? 'client' : inc.platform_id ? 'platform' : null;
    if (!kind) {
      s.unassigned ??= { forecast_cents: 0, confirmed_cents: 0, pending_cents: 0, received_cents: 0 };
      s.unassigned[field] += cents;
      return;
    }
    const map = kind === 'client' ? s.clients : s.platforms;
    const id = inc[`${kind}_id`];
    if (!map.has(id)) map.set(id, { kind, id, name: byId(kind === 'client' ? 'clients' : 'platforms', id)?.name ?? null, forecast_cents: 0, confirmed_cents: 0, pending_cents: 0, received_cents: 0 });
    map.get(id)[field] += cents;
  };
  for (const inc of table('incomes')) {
    years.add(inc.recognized_date.slice(0, 4));
    if (inc.status === 'cancelled') continue;
    const row = incomeRow(inc);
    if (inc.status === 'forecast') { add(inc.currency, inc, 'forecast_cents', inc.amount_cents, inc.recognized_date); continue; }
    add(inc.currency, inc, 'confirmed_cents', inc.amount_cents, inc.recognized_date);
    add(inc.currency, inc, 'pending_cents', row.outstanding_cents, inc.recognized_date);
    if (row.outstanding_cents > 0) cur(inc.currency).outstanding_cents += row.outstanding_cents;
    for (const p of table('income_payments').filter((x) => x.income_id === inc.id)) { years.add(p.date.slice(0, 4)); add(inc.currency, inc, 'received_cents', p.amount_cents, p.date); }
    for (const t of moneyOf(inc).transfers) {
      if (t.status === 'completed' && byId('wallets', t.to_wallet_id)?.kind === 'bank') { years.add(t.received_date.slice(0, 4)); add(inc.currency, inc, 'received_cents', t.share_cents, t.received_date); }
    }
  }
  return {
    year, years: [...years].sort().reverse(),
    currencies: [...currencies.values()].sort((a, b) => a.currency.localeCompare(b.currency))
      .map((c) => ({ ...c, clients: [...c.clients.values()], platforms: [...c.platforms.values()] })),
  };
}

function overview(q) {
  let rows = table('incomes').filter((i) => i.status !== 'cancelled');
  if (q.from) rows = rows.filter((i) => i.recognized_date >= q.from);
  if (q.to) rows = rows.filter((i) => i.recognized_date <= q.to);
  if (q.platform_id) rows = rows.filter((i) => String(i.platform_id) === q.platform_id);
  if (q.wallet_id) rows = rows.filter((i) => String(i.wallet_id) === q.wallet_id);
  if (q.currency) rows = rows.filter((i) => i.currency === q.currency);
  const inc = new Map();
  for (const i of rows) {
    const r = incomeRow(i);
    if (!inc.has(i.currency)) inc.set(i.currency, { currency: i.currency, generated_cents: 0, forecast_cents: 0, confirmed_cents: 0, at_origin_cents: 0, in_transit_cents: 0,
      in_wallets_cents: 0, settled_cents: 0, legacy_paid_cents: 0, outstanding_cents: 0, without_wallet_cents: 0, inconsistent_count: 0 });
    const s = inc.get(i.currency);
    s.generated_cents += i.amount_cents;
    if (i.status === 'forecast') { s.forecast_cents += i.amount_cents; continue; }
    s.confirmed_cents += i.amount_cents;
    s.at_origin_cents += r.at_origin_cents;
    s.in_transit_cents += r.transit_cents;
    s.in_wallets_cents += r.in_wallets_cents;
    s.settled_cents += r.paid_cents;
    s.legacy_paid_cents += r.legacy_paid_cents;
    s.outstanding_cents += r.outstanding_cents;
    if (!i.wallet_id) s.without_wallet_cents += r.outstanding_cents;
  }
  const cash = new Map();
  const c = (k) => {
    if (!cash.has(k)) cash.set(k, { currency: k, received_in_intermediaries_cents: 0, received_in_bank_cents: 0, direct_payments_cents: 0, fees_cents: 0 });
    return cash.get(k);
  };
  for (const t of table('transfers').filter((x) => x.status === 'completed')) {
    const to = byId('wallets', t.to_wallet_id);
    if (to?.kind === 'bank') c(t.to_currency).received_in_bank_cents += t.received_cents;
    else c(t.to_currency).received_in_intermediaries_cents += t.received_cents;
    if (t.fee_cents) c(t.fee_currency ?? t.from_currency).fees_cents += t.fee_cents;
  }
  for (const p of table('income_payments')) c(byId('incomes', p.income_id)?.currency ?? 'EUR').direct_payments_cents += p.amount_cents;
  const sortC = (a, b) => a.currency.localeCompare(b.currency);
  return {
    filters: Object.fromEntries(Object.entries(q).filter(([, v]) => v)),
    incomes: [...inc.values()].sort(sortC).map((s) => withDecimals(s, ['generated_cents', 'forecast_cents', 'confirmed_cents', 'at_origin_cents', 'in_transit_cents',
      'in_wallets_cents', 'settled_cents', 'legacy_paid_cents', 'outstanding_cents', 'without_wallet_cents'])),
    cash: [...cash.values()].sort(sortC).map((s) => withDecimals(s, ['received_in_intermediaries_cents', 'received_in_bank_cents', 'direct_payments_cents', 'fees_cents'])),
    wallets: table('wallets').map((w) => ({ id: w.id, name: w.name, kind: w.kind, currency: w.currency, active: w.active, balances: balancesOf(w),
      usual_destinations: destinationsOf(w), platforms: platformsOf(w) })).sort((a, b) => b.id - a.id),
    transfers: table('transfers').sort((a, b) => b.id - a.id).map(transferRow),
  };
}

// ---- time entries → income ---------------------------------------------------------------------------------------------

function timeCandidates(q) {
  const linked = new Set(table('income_time_entries').map((l) => l.time_entry_id));
  const by = new Map();
  for (const e of table('time_entries')) {
    if (!e.billable || linked.has(e.id)) continue;
    if (q.project_id && String(e.project_id) !== String(q.project_id)) continue;
    if (q.from && e.date < q.from) continue;
    if (q.to && e.date > q.to) continue;
    const p = byId('projects', e.project_id);
    if (!by.has(e.project_id)) by.set(e.project_id, { project_id: e.project_id, project_name: p?.name ?? null, client_id: p?.client_id ?? null,
      billing_type: p?.billing_type ?? null, rate: p?.rate ?? null, currency: p?.currency ?? 'EUR', minutes: 0, entries: [] });
    const g = by.get(e.project_id);
    g.minutes += e.minutes;
    g.entries.push({ id: e.id, date: e.date, minutes: e.minutes, description: e.description, task_id: e.task_id });
  }
  return [...by.values()].map((g) => {
    const cents = g.billing_type === 'hourly' && g.rate != null ? Math.round((g.minutes / 60) * g.rate * 100) : null;
    return { ...g, entries: g.entries.sort((a, b) => (a.date < b.date ? -1 : 1)), suggested_amount_cents: cents, suggested_amount: decimal(cents) };
  });
}

function fromTimeEntries(body) {
  const { time_entry_ids: ids, ...rest } = body;
  if (!Array.isArray(ids) || !ids.length) invalid({ time_entry_ids: 'Choose at least one time entry' });
  const linked = new Set(table('income_time_entries').map((l) => l.time_entry_id));
  const entries = ids.map((id) => byId('time_entries', Number(id)));
  if (entries.some((e) => !e)) invalid({ time_entry_ids: 'Unknown time entry' });
  if (entries.some((e) => !e.billable || linked.has(e.id))) throw new HttpError(409, 'Entries must be billable and not linked to another income');
  const projectIds = [...new Set(entries.map((e) => e.project_id))];
  if (projectIds.length !== 1) throw new HttpError(409, 'Entries must belong to one project');
  const project = byId('projects', projectIds[0]);
  const minutes = entries.reduce((s, e) => s + e.minutes, 0);
  const dates = entries.map((e) => e.date).sort();
  let amount = rest.amount;
  if (amount == null || amount === '') {
    if (project.billing_type !== 'hourly' || project.rate == null) invalid({ amount: 'Required for projects that are not billed hourly' });
    amount = ((Math.round((minutes / 60) * project.rate * 100)) / 100).toFixed(2);
  }
  const inc = createIncome({
    concept: rest.concept || `${project.name}: ${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')} h`, amount, status: rest.status ?? 'confirmed',
    payment_mode: 'hourly', client_id: project.client_id ?? null, project_id: project.id, currency: project.currency ?? 'EUR', service_from: dates[0],
    service_to: dates.at(-1), recognized_date: rest.recognized_date ?? today(), expected_payment_date: rest.expected_payment_date || null,
  });
  for (const e of entries) insert('income_time_entries', { income_id: inc.id, time_entry_id: e.id, linked_minutes: e.minutes });
  return inc;
}

function linkPlan(body) {
  let incomes;
  if (Array.isArray(body.income_ids) && body.income_ids.length) incomes = body.income_ids.map((id) => byId('incomes', Number(id))).filter(Boolean);
  else if (body.platform_id) incomes = table('incomes').filter((i) => String(i.platform_id) === String(body.platform_id));
  else invalid({ income_ids: 'Choose incomes or a platform' });
  const wallet = body.wallet_id ? byId('wallets', Number(body.wallet_id)) : null;
  const plan = [];
  const skipped = [];
  for (const inc of incomes) {
    const target = wallet ?? (inc.platform_id ? byId('wallets', byId('platforms', inc.platform_id)?.wallet_id) : null);
    const row = incomeRow(inc);
    if (!target) { skipped.push({ income_id: inc.id, concept: inc.concept, reason: 'Sin bolsa de destino' }); continue; }
    if (inc.wallet_id) { skipped.push({ income_id: inc.id, concept: inc.concept, reason: 'Ya está en una bolsa' }); continue; }
    if (inc.status !== 'confirmed') { skipped.push({ income_id: inc.id, concept: inc.concept, reason: 'No está confirmado' }); continue; }
    if (row.outstanding_cents <= 0) { skipped.push({ income_id: inc.id, concept: inc.concept, reason: 'Ya está cobrado' }); continue; }
    plan.push({ income_id: inc.id, concept: inc.concept, wallet_id: target.id, wallet_name: target.name, currency: inc.currency, entering_cents: row.outstanding_cents, entering: decimal(row.outstanding_cents) });
  }
  const totals = {};
  for (const p of plan) totals[p.currency] = decimal(Math.round(Number(totals[p.currency] ?? 0) * 100) + p.entering_cents);
  return { items: plan, skipped, totals, count: plan.length, preview_hash: planHash(plan) };
}

// ---- routes -------------------------------------------------------------------------------------------------------

export function registerFinance() {
  route('GET', '/api/incomes', (req) => filterIncomes(req.query));
  route('GET', '/api/incomes/summary', (req) => summary(String(req.query.year ?? today().slice(0, 4))));
  route('GET', '/api/incomes/time-candidates', (req) => timeCandidates(req.query));
  route('POST', '/api/incomes/from-time-entries', (req) => incomeDetail(fromTimeEntries(req.body)), { status: 201 });
  route('POST', '/api/incomes', (req) => incomeDetail(createIncome(req.body)), { status: 201 });
  route('GET', '/api/incomes/:id', (req) => {
    const inc = byId('incomes', parseId(req.params.id));
    if (!inc) throw notFound('Income');
    return incomeDetail(inc);
  });
  route('PATCH', '/api/incomes/:id', (req) => incomeDetail(updateIncome(parseId(req.params.id), req.body)));
  route('DELETE', '/api/incomes/:id', (req) => {
    const id = parseId(req.params.id);
    const inc = byId('incomes', id);
    if (!inc) throw notFound('Income');
    if (table('income_payments').some((p) => p.income_id === id)) throw new HttpError(409, 'An income with payments cannot be deleted');
    if (table('transfers').some((t) => t.items.some((it) => it.income_id === id))) throw new HttpError(409, 'An income in a transfer cannot be deleted');
    removeWhere('income_time_entries', (l) => l.income_id === id);
    history(id, 'income', id, 'delete', { concept: inc.concept, amount_cents: inc.amount_cents }, req.query.reason);
    removeWhere('incomes', (i) => i.id === id);
  });
  route('GET', '/api/incomes/:id/history', (req) => {
    const id = parseId(req.params.id);
    return table('income_history').filter((h) => h.income_id === id).sort((a, b) => b.id - a.id);
  });
  route('POST', '/api/incomes/:id/payments', (req) => {
    const id = parseId(req.params.id);
    const inc = byId('incomes', id);
    if (!inc) throw notFound('Income');
    const data = paymentBody(req.body, inc);
    const p = insert('income_payments', { income_id: id, date: data.date, amount_cents: data.amount_cents, method: data.method ?? null, reference: data.reference ?? null, notes: data.notes ?? null });
    history(id, 'payment', p.id, 'create', { ...p }, null);
    return { __status: 201, body: incomeDetail(inc) };
  });
  route('PATCH', '/api/incomes/:id/payments/:pid', (req) => {
    const inc = byId('incomes', parseId(req.params.id));
    const p = byId('income_payments', parseId(req.params.pid));
    if (!inc || !p || p.income_id !== inc.id) throw notFound('Payment');
    const data = paymentBody(req.body, inc, p);
    const changes = {};
    for (const [k, v] of Object.entries(data)) if ((p[k] ?? null) !== v) changes[k] = [p[k] ?? null, v];
    Object.assign(p, data);
    if (Object.keys(changes).length) history(inc.id, 'payment', p.id, 'update', changes, req.body.reason);
    return incomeDetail(inc);
  });
  route('DELETE', '/api/incomes/:id/payments/:pid', (req) => {
    const inc = byId('incomes', parseId(req.params.id));
    const p = byId('income_payments', parseId(req.params.pid));
    if (!inc || !p || p.income_id !== inc.id) throw notFound('Payment');
    history(inc.id, 'payment', p.id, 'delete', { ...p }, req.query.reason);
    removeWhere('income_payments', (x) => x.id === p.id);
    return incomeDetail(inc);
  });
  route('DELETE', '/api/incomes/:id/time-entries/:eid', (req) => {
    const inc = byId('incomes', parseId(req.params.id));
    if (!inc) throw notFound('Income');
    const eid = parseId(req.params.eid);
    removeWhere('income_time_entries', (l) => l.income_id === inc.id && l.time_entry_id === eid);
    history(inc.id, 'time_entry', eid, 'unlink', { time_entry_id: eid }, req.query.reason);
    return incomeDetail(inc);
  });

  // Wallets
  route('GET', '/api/wallets', () => table('wallets').map((w) => walletSummary(w)).sort((a, b) => b.id - a.id));
  route('GET', '/api/wallets/overview', (req) => overview(req.query));
  route('GET', '/api/wallets/transfers', (req) => {
    let rows = table('transfers');
    if (req.query.wallet_id) rows = rows.filter((t) => [t.from_wallet_id, t.to_wallet_id].map(String).includes(req.query.wallet_id));
    if (req.query.status) rows = rows.filter((t) => t.status === req.query.status);
    if (req.query.income_id) rows = rows.filter((t) => t.items.some((it) => String(it.income_id) === req.query.income_id));
    return [...rows].sort((a, b) => b.id - a.id).map(transferRow);
  });
  route('POST', '/api/wallets/transfers/preview', (req) => {
    const { plan } = planTransfer(req.body);
    return { ...plan, plan_hash: planHash(plan) };
  });
  route('POST', '/api/wallets/transfers', (req) => createTransfer(req.body));
  route('GET', '/api/wallets/transfers/:id', (req) => {
    const t = byId('transfers', parseId(req.params.id));
    if (!t) throw notFound('Transfer');
    return transferDetail(t);
  });
  route('POST', '/api/wallets/transfers/:id/status', (req) => changeTransferStatus(parseId(req.params.id), req.body));
  route('POST', '/api/wallets/link-incomes/preview', (req) => linkPlan(req.body));
  route('POST', '/api/wallets/link-incomes', (req) => {
    const plan = linkPlan(req.body);
    if (req.body.preview_hash && req.body.preview_hash !== plan.preview_hash) throw new HttpError(409, 'The incomes changed since the preview; preview again');
    const linked = [];
    for (const p of plan.items) {
      const inc = byId('incomes', p.income_id);
      history(inc.id, 'income', inc.id, 'update', { wallet_id: [inc.wallet_id, p.wallet_id] }, 'Vinculado a una bolsa');
      inc.wallet_id = p.wallet_id;
      linked.push(incomeRow(inc));
    }
    return { linked, count: linked.length, totals: plan.totals };
  });
  route('POST', '/api/wallets', (req) => {
    const { name, kind = 'platform', currency = 'EUR', notes = null, active = true } = req.body;
    if (typeof name !== 'string' || !name.trim()) invalid({ name: 'Required' });
    if (!WALLET_KINDS.includes(kind)) invalid({ kind: `Must be one of ${WALLET_KINDS.join(', ')}` });
    if (!/^[A-Z]{3}$/.test(String(currency))) invalid({ currency: 'ISO code like EUR' });
    if (table('wallets').some((w) => w.name.toLowerCase() === name.trim().toLowerCase())) throw new HttpError(409, 'A wallet with this name exists', { name: 'duplicate' });
    const at = sqlNow();
    const w = insert('wallets', { name: name.trim(), kind, currency, active: active ? 1 : 0, notes, created_at: at, updated_at: at });
    walletHistory(w.id, 'wallet', w.id, 'create', { name: w.name, kind, currency });
    return { __status: 201, body: walletSummary(w, { detail: true }) };
  });
  route('GET', '/api/wallets/:id', (req) => {
    const w = byId('wallets', parseId(req.params.id));
    if (!w) throw notFound('Wallet');
    return walletSummary(w, { detail: true });
  });
  route('GET', '/api/wallets/:id/history', (req) => table('wallet_history').filter((h) => h.wallet_id === Number(req.params.id)).sort((a, b) => b.id - a.id));
  route('GET', '/api/wallets/:id/holdings', (req) => {
    const w = byId('wallets', parseId(req.params.id));
    if (!w) throw notFound('Wallet');
    const currency = String(req.query.currency ?? w.currency).toUpperCase();
    const b = balancesOf(w).find((x) => x.currency === currency) ?? { balance_cents: 0, unallocated_cents: 0 };
    return { wallet_id: w.id, currency, balance_cents: b.balance_cents, balance: decimal(b.balance_cents), unallocated_cents: b.unallocated_cents,
      unallocated: decimal(b.unallocated_cents), items: holdingsOf(w.id, currency) };
  });
  route('PATCH', '/api/wallets/:id', (req) => {
    const w = byId('wallets', parseId(req.params.id));
    if (!w) throw notFound('Wallet');
    const used = table('incomes').some((i) => i.wallet_id === w.id) || table('transfers').some((t) => [t.from_wallet_id, t.to_wallet_id].includes(w.id));
    if (req.body.kind && req.body.kind !== w.kind && used) throw new HttpError(409, 'The kind cannot change once the wallet has incomes or transfers');
    for (const k of ['name', 'kind', 'currency', 'notes']) if (req.body[k] !== undefined) w[k] = req.body[k];
    if (req.body.active !== undefined) w.active = req.body.active ? 1 : 0;
    w.updated_at = sqlNow();
    return walletSummary(w, { detail: true });
  });
  route('DELETE', '/api/wallets/:id', (req) => {
    const id = parseId(req.params.id);
    const used = table('incomes').some((i) => i.wallet_id === id) || table('transfers').some((t) => [t.from_wallet_id, t.to_wallet_id].includes(id))
      || table('wallet_adjustments').some((a) => a.wallet_id === id);
    if (used) throw new HttpError(409, 'Only an unused wallet can be deleted');
    for (const p of table('platforms')) for (const k of ['wallet_id', 'transfer_wallet_id', 'final_wallet_id']) if (p[k] === id) p[k] = null;
    removeWhere('wallets', (w) => w.id === id);
  });
  route('POST', '/api/wallets/:id/adjustments', (req) => {
    const w = byId('wallets', parseId(req.params.id));
    if (!w) throw notFound('Wallet');
    const { kind, direction, currency = w.currency, amount, date, reason = null } = req.body;
    if (!['opening', 'fee', 'correction', 'other'].includes(kind)) invalid({ kind: 'Unknown kind' });
    if (!['in', 'out'].includes(direction)) invalid({ direction: 'direction is required' });
    if (!isDate(date ?? '')) invalid({ date: 'Must be a date' });
    const cents = parseAmount(amount);
    const a = insert('wallet_adjustments', { wallet_id: w.id, currency: String(currency).toUpperCase(), amount_cents: direction === 'out' ? -Math.abs(cents) : Math.abs(cents),
      kind, date, reverses_id: null, reason, created_at: sqlNow() });
    walletHistory(w.id, 'adjustment', a.id, 'create', { ...a }, reason);
    return { __status: 201, body: walletSummary(w, { detail: true }) };
  });
  route('POST', '/api/wallets/:id/adjustments/:aid/reverse', (req) => {
    const w = byId('wallets', parseId(req.params.id));
    const a = byId('wallet_adjustments', parseId(req.params.aid));
    if (!w || !a || a.wallet_id !== w.id) throw notFound('Adjustment');
    if (table('wallet_adjustments').some((x) => x.reverses_id === a.id)) throw new HttpError(409, 'Already reversed');
    insert('wallet_adjustments', { wallet_id: w.id, currency: a.currency, amount_cents: -a.amount_cents, kind: a.kind, date: req.body.date ?? today(),
      reverses_id: a.id, reason: req.body.reason ?? null, created_at: sqlNow() });
    return walletSummary(w, { detail: true });
  });

  // CSV downloads (German Excel style, like the original): built in the browser from the simulated data.
  route('GET', '/api/incomes/export.csv', (req) => {
    const rows = filterIncomes(req.query);
    const head = ['Konzept', 'Betrag', 'Währung', 'Status', 'Kunde/Plattform', 'Projekt', 'Datum', 'Bezahlt', 'Offen'];
    const fmt = (c) => (c / 100).toFixed(2).replace('.', ',');
    const d = (ymd) => (ymd ? ymd.split('-').reverse().join('.') : '');
    const lines = rows.map((r) => [r.concept, fmt(r.amount_cents), r.currency, r.money_status, r.client_name ?? r.platform_name ?? '', r.project_name ?? '',
      d(r.recognized_date), fmt(r.paid_cents), fmt(r.outstanding_cents)].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'));
    return { __file: { name: 'achohub-demo-ingresos.csv', type: 'text/csv;charset=utf-8', text: `﻿${head.join(';')}\n${lines.join('\n')}\n` } };
  });
  route('GET', '/api/incomes/payments/export.csv', (req) => {
    const rows = table('income_payments').filter((p) => !req.query.year || p.date.startsWith(req.query.year));
    const lines = rows.map((p) => [byId('incomes', p.income_id)?.concept ?? '', p.date.split('-').reverse().join('.'), (p.amount_cents / 100).toFixed(2).replace('.', ','), p.method ?? '', p.reference ?? '']
      .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'));
    return { __file: { name: 'achohub-demo-cobros.csv', type: 'text/csv;charset=utf-8', text: `﻿Konzept;Datum;Betrag;Methode;Referenz\n${lines.join('\n')}\n` } };
  });
}
