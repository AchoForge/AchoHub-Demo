export const MONEY_STATUS_LABELS = {
  forecast: 'Pendiente',
  earned: 'Confirmado / Ganado',
  in_transit: 'En proceso',
  partially_transferred: 'Parcialmente traspasado',
  transferred: 'Traspasado a bolsa',
  partially_received: 'Parcialmente cobrado',
  received: 'Cobrado',
  cancelled: 'Cancelado'
};
export const WALLET_KIND_LABELS = {
  platform: 'Plataforma',
  intermediary: 'Intermediario',
  wallet: 'Monedero',
  bank: 'Banco'
};
export const TRANSFER_STATUS_LABELS = {
  pending: 'En tránsito',
  completed: 'Completada',
  failed: 'Fallida',
  cancelled: 'Cancelada',
  reversed: 'Revertida'
};
export const ADJUSTMENT_KIND_LABELS = {
  opening: 'Saldo inicial',
  fee: 'Comisión',
  correction: 'Corrección',
  other: 'Otro'
};
export const LEDGER_SOURCE_LABELS = {
  income: 'Ingreso ganado',
  direct_payment: 'Cobro directo',
  transfer_out: 'Transferencia enviada',
  transfer_in: 'Transferencia recibida',
  reversal_out: 'Reversión (vuelve)',
  reversal_in: 'Reversión (sale)',
  adjustment: 'Ajuste'
};
export function parseCents(text) {
  const m = /^\s*(\d{1,9})(?:[.,](\d{1,2}))?\s*$/.exec(String(text ?? ''));
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null;
}
export function centsToInput(cents) {
  if (cents == null) return '';
  return `${Math.trunc(cents / 100)},${String(Math.abs(cents) % 100).padStart(2, '0')}`;
}
export function fillOldestFirst(holdings, amountCents) {
  const items = [];
  let left = amountCents ?? Infinity;
  for (const h of holdings) {
    if (left <= 0) break;
    if (h.money_cents <= 0) continue;
    const cents = Math.min(h.money_cents, left);
    items.push({
      income_id: h.income_id,
      cents
    });
    left -= cents;
  }
  const allocated = items.reduce((s, it) => s + it.cents, 0);
  return {
    items,
    allocated,
    rest: amountCents == null ? 0 : amountCents - allocated
  };
}
export function suggestedDestination(wallet) {
  return wallet?.usual_destinations?.find(d => d.id !== wallet.id)?.id ?? null;
}
export function transferPayload(v, picked) {
  const body = {
    from_wallet_id: Number(v.from_wallet_id),
    to_wallet_id: Number(v.to_wallet_id),
    status: v.status,
    request_key: v.request_key
  };
  if (v.from_currency) body.from_currency = v.from_currency.toUpperCase();
  if (v.to_currency) body.to_currency = v.to_currency.toUpperCase();
  for (const k of ['amount', 'received', 'fee', 'fee_currency', 'exchange_rate', 'reference', 'notes', 'initiated_date', 'received_date']) {
    if (v[k] !== '' && v[k] != null) body[k] = k === 'fee_currency' ? v[k].toUpperCase() : v[k];
  }
  if (v.status === 'pending') {
    delete body.received;
    delete body.received_date;
    delete body.fee;
    delete body.fee_currency;
  }
  if (v.status === 'completed' && !body.initiated_date) delete body.initiated_date;
  if (picked.length) body.items = picked.map(p => ({
    income_id: p.income_id,
    amount: centsToInput(p.cents)
  }));
  return body;
}
