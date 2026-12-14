export function formatMinutes(minutes) {
  if (minutes == null) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}:${String(m).padStart(2, '0')} h`;
}
export function formatMoney(amount, currency = 'EUR') {
  if (amount == null) return '';
  return new Intl.NumberFormat('de-DE', {
    style: 'currency',
    currency
  }).format(amount);
}
export function formatCents(cents, currency = 'EUR') {
  if (cents == null) return '';
  return formatMoney(cents / 100, currency);
}
export function amountForInput(decimal) {
  return decimal == null ? '' : String(decimal).replace('.', ',');
}
export function formatDate(ymd) {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-');
  return `${d}.${m}.${y}`;
}
export function todayYmd() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
