/** Demo language: English by default, the original Spanish on request. Kept in localStorage; switching reloads. */
const KEY = 'achohub-demo.lang';
export function getLang() {
  try {
    return localStorage.getItem(KEY) === 'es' ? 'es' : 'en';
  } catch {
    return 'en';
  }
}
export function setLang(lang) {
  try {
    localStorage.setItem(KEY, lang === 'es' ? 'es' : 'en');
  } catch { /* storage blocked: stays in English */ }
  window.location.reload();
}
/** Text for demo-only UI: t({ en: '…', es: '…' }). */
export const t = (pair) => pair[getLang()] ?? pair.en;
