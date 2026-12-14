// Lists texts the interface builds by joining string literals with + (one text node in the page, several literals in
// the source), as arrays of their parts. Used once to add their English to src/demo/i18n/en.json.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as babel from '@babel/core';
const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(jsx?)$/.test(f)) files.push(p); } };
['app/src', 'src/overrides'].forEach(walk);
const flat = (n) => { if (n.type === 'StringLiteral') return [n.value]; if (n.type !== 'BinaryExpression' || n.operator !== '+') return null; const a = flat(n.left); const b = flat(n.right); return a && b ? [...a, ...b] : null; };
const out = [];
for (const f of files) {
  const ast = babel.parseSync(readFileSync(f, 'utf8'), { filename: f, parserOpts: { plugins: ['jsx'] }, babelrc: false, configFile: false });
  babel.traverse(ast, { BinaryExpression(p) {
    if (p.parent.type === 'BinaryExpression') return;
    const parts = flat(p.node);
    if (parts && parts.length > 1) out.push(parts);
  } });
}
console.log(JSON.stringify(out));
