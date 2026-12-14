/**
 * Demo-only English layer. AchoHub's interface is Spanish; instead of changing its components, this translates the
 * rendered text in place: text nodes and the placeholder, title, aria-label and alt attributes. Exact texts come from a
 * dictionary (en.json); texts built from templates («Nivel efectivo: 2») match patterns whose parts are translated too.
 * Anything not in the dictionary (mostly fictional data) stays as it is. Inputs and textareas are never touched.
 */
import dictionary from './en.json';
import extra from './extra.js';

const EXACT = new Map(Object.entries({ ...dictionary, ...extra.exact }));
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PATTERNS = [...Object.entries(dictionary), ...Object.entries(extra.exact)]
  .filter(([k]) => k.includes('{}'))
  .map(([k, v]) => ({ re: new RegExp(`^${k.split('{}').map(escape).join('([\\s\\S]*?)')}$`), out: v }))
  .concat(extra.patterns.map(([re, out]) => ({ re, out })))
  .sort((a, b) => b.re.source.length - a.re.source.length);

const SEPARATORS = /( · |; | → |, |: |\. )/;

function lookup(text, depth = 0) {
  const exact = EXACT.get(text);
  if (exact !== undefined) return exact;
  // «sin permiso…» inside a sentence: the dictionary has «Sin permiso…».
  const capital = EXACT.get(text.charAt(0).toUpperCase() + text.slice(1));
  if (capital !== undefined && text.charAt(0) !== text.charAt(0).toUpperCase()) return capital.charAt(0).toLowerCase() + capital.slice(1);
  if (depth > 3) return null;
  const part = (g) => {
    const t = g.trim();
    const r = t ? lookup(t, depth + 1) : null;
    return r === null ? g : g.replace(t, r);
  };
  for (const p of PATTERNS) {
    const m = p.re.exec(text);
    if (!m) continue;
    const parts = m.slice(1).map((g) => (g === undefined ? '' : part(g)));
    if (typeof p.out === 'function') return p.out(...parts);
    let i = 0;
    return p.out.replace(/\{\}/g, () => parts[i++] ?? '');
  }
  // Composed texts («Candidaturas: 0 · Observar → 2 · Supervisada; …»): translate the pieces between separators.
  const pieces = text.split(SEPARATORS);
  if (pieces.length > 1) {
    let changed = false;
    const out = pieces.map((piece, i) => {
      if (i % 2 === 1 || !piece.trim()) return piece;
      const r = lookup(piece.trim(), depth + 1);
      if (r === null) return piece;
      changed = true;
      return piece.replace(piece.trim(), r);
    });
    if (changed) return out.join('');
  }
  return null;
}

export function translate(text) {
  if (!text) return text;
  const trimmed = text.trim();
  if (!trimmed || !/[A-Za-zÁÉÍÓÚáéíóúñÑ¿¡«]/.test(trimmed)) return text;
  const t = lookup(trimmed.replace(/\s+/g, ' '));
  if (t === null) return text;
  const lead = text.match(/^\s*/)[0];
  const trail = text.match(/\s*$/)[0];
  return lead + t + trail;
}

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE']);
const skipped = (el) => !el || SKIP.has(el.nodeName) || Boolean(el.closest?.('[data-no-translate], [contenteditable="true"]'));

function translateText(node) {
  if (skipped(node.parentElement)) return;
  const next = translate(node.nodeValue);
  if (next !== node.nodeValue) node.nodeValue = next;
}
function translateAttrs(el) {
  if (skipped(el)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v) {
      const next = translate(v);
      if (next !== v) el.setAttribute(a, next);
    }
  }
  if (el.nodeName === 'INPUT' && (el.type === 'button' || el.type === 'submit') && el.value) {
    const next = translate(el.value);
    if (next !== el.value) el.value = next;
  }
}
function translateTree(root) {
  if (root.nodeType === Node.TEXT_NODE) { translateText(root); return; }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  translateAttrs(root);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) translateText(n);
    else translateAttrs(n);
  }
}

/** Translates everything under root now and whenever React changes it. */
export function startTranslation(root) {
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'characterData') translateText(m.target);
      else if (m.type === 'attributes') translateAttrs(m.target);
      else m.addedNodes.forEach(translateTree);
    }
  });
  translateTree(root);
  observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  // Dialogs rendered outside the root (none today) and the document title.
  document.title = translate(document.title);
  return observer;
}
