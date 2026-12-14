// Lists the user-visible Spanish texts of the exported frontend (JSX text, string and template literals), for the
// demo's English dictionary. Usage: node tools/extract-strings.mjs > /tmp/strings.json
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as babel from '@babel/core';

const roots = ['app/src', 'src/overrides'];
const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(jsx?|mjs)$/.test(f)) files.push(p); } };
roots.forEach(walk);
const out = new Map();
const add = (s, file) => {
  const t = s.replace(/\s+/g, ' ').trim();
  if (!t || t.length < 2 || !/[a-záéíóúñü]/i.test(t)) return;
  if (/^[a-z0-9_.:\/-]+$/.test(t) && !/[áéíóúñ]/.test(t)) return; // identifiers, keys, paths
  if (/^(https?:|#\/|\.\/|@|--)/.test(t)) return;
  if (!out.has(t)) out.set(t, file);
};
for (const f of files) {
  const code = readFileSync(f, 'utf8');
  const ast = babel.parseSync(code, { filename: f, parserOpts: { plugins: ['jsx'] }, babelrc: false, configFile: false });
  babel.traverse(ast, {
    JSXText(p) { add(p.node.value, f); },
    StringLiteral(p) {
      const parent = p.parent;
      if (parent.type === 'ImportDeclaration' || parent.type === 'ExportNamedDeclaration' || parent.type === 'ExportAllDeclaration') return;
      if (parent.type === 'JSXAttribute' && ['className', 'id', 'htmlFor', 'type', 'name', 'href', 'rel', 'target', 'role', 'inputMode', 'autoComplete', 'key', 'src'].includes(parent.name.name)) return;
      if (parent.type === 'ObjectProperty' && parent.key === p.node) return;
      if (parent.type === 'CallExpression' && parent.callee.type === 'MemberExpression' && ['get', 'post', 'patch', 'put', 'del', 'getItem', 'setItem', 'querySelector', 'addEventListener', 'removeEventListener', 'matchMedia', 'startsWith', 'includes', 'split', 'join', 'replace', 'toLocaleString'].includes(parent.callee.property.name)) return;
      add(p.node.value, f);
    },
    TemplateLiteral(p) {
      const q = p.node.quasis.map((x) => x.value.cooked);
      if (q.join('').trim().length < 3) return;
      add(q.join('{}'), f);
    },
  });
}
console.log(JSON.stringify([...out.keys()], null, 0));
