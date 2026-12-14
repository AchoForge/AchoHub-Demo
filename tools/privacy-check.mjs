#!/usr/bin/env node
/**
 * Privacy check of the public demo: scans the sources and the build output (dist/, when present) for things that
 * must never be published: secrets, private addresses, infrastructure names, real e-mail addresses, unknown external
 * URLs, source maps, databases and environment files, and image metadata.
 *
 * It only holds generic rules. Names of real people or organisations are never written into this repository: to check
 * them as well, keep a local list outside the repository (one term per line) and pass its path in PRIVACY_DENYLIST.
 *
 *   node tools/privacy-check.mjs
 *   PRIVACY_DENYLIST=../private-terms.txt node tools/privacy-check.mjs
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const SCAN = ['index.html', 'README.md', 'package.json', 'vite.config.js', 'app', 'src', 'sandbox', 'test', 'tools', '.github', 'docs', 'dist'];
const SKIP_DIRS = new Set(['node_modules', '.git']);
const TEXT = new Set(['.js', '.jsx', '.mjs', '.cjs', '.json', '.css', '.html', '.md', '.txt', '.yml', '.yaml', '.svg']);
const FORBIDDEN_FILES = [/\.env($|\.)/i, /\.(sqlite3?|db|bak|dump|pem|key|p12|pfx|map)$/i, /^wrangler.*\.toml$/i, /secrets?/i];

// Hosts that may appear in the published code: fictional domains, public job-board APIs used as sample source
// definitions (never called by the demo), documentation and licence links.
const ALLOWED_HOSTS = [/(^|\.)example\.(com|org|net)$/, /\.example$/, /\.test$/, /\.invalid$/, /^localhost$/, /^127\.0\.0\.1$/,
  /^(www\.)?(remotive\.com|himalayas\.app|jobicy\.com|arbeitnow\.com|themuse\.com)$/, /(^|\.)(lever\.co|greenhouse\.io)$/, /^(www\.)?w3\.org$/,
  /^(www\.)?github\.com$/, /^achoforge\.github\.io$/, /^(www\.)?(react\.dev|reactjs\.org|vite\.dev|vitejs\.dev|nodejs\.org)$/,
  /^(openfontlicense\.org|scripts\.sil\.org|fonts\.google\.com)$/, /^(claude\.ai|(www\.)?anthropic\.com|code\.claude\.com|claude\.com)$/,
  /^(www\.)?(apache\.org|opensource\.org|mozilla\.org|developer\.mozilla\.org)$/, /^(www\.)?(bundesagentur\.de|arbeitsagentur\.de)$/];

const RULES = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['token-like secret', /\b(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9-_]{20,}|AKIA[0-9A-Z]{16}|xox[abp]-[A-Za-z0-9-]{10,})\b/],
  ['hard-coded credential', /\b(api[_-]?key|secret|password|passwd|token)\b["']?\s*[:=]\s*["'][^"'\s]{12,}["']/i],
  ['private network address', /\b(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/],
  ['public IPv4 address', /\b(?!127\.0\.0\.1\b)(?!0\.0\.0\.0\b)(?:\d{1,3}\.){3}\d{1,3}\b(?![\d.]*\s*(?:kB|KB|ms))/],
  ['infrastructure name', /\b(grymoire|hetzner|cloudflared|trycloudflare|workers\.dev|zero ?trust|warp client|systemd|\/opt\/achohub|\/var\/lib\/achohub|ssh -i)\b/i],
  ['private plugin reference', /\bplugins?_[0-9a-f]{8,}\b|\bg-[0-9a-f]{16,}\b/i],
  ['Windows user path', /[A-Z]:\\(Users|AchoForge)\\/],
  ['source map reference', /sourceMappingURL=/],
];
const EMAIL = /\b[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}\b/g;
const URL_RE = /\bhttps?:\/\/([A-Za-z0-9.-]+)/g;
const IGNORE_LINE = /privacy-check: allow/;
const SELF = 'tools/privacy-check.mjs';

const denylist = process.env.PRIVACY_DENYLIST
  ? readFileSync(resolve(process.env.PRIVACY_DENYLIST), 'utf8').split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#'))
  : [];
// Whole-word match, case-insensitive. PRIVACY_SHOW_TERMS=1 prints the matched term (local runs only).
const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const denyRes = denylist.map((t) => [t, new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(t)}($|[^\\p{L}\\p{N}])`, 'iu')]);

const findings = [];
const report = (file, line, rule, text) => findings.push(`${file}:${line}  ${rule}: ${text.trim().slice(0, 140)}`);

function* walk(path) {
  if (!existsSync(path)) return;
  const st = statSync(path);
  if (st.isFile()) { yield path; return; }
  for (const name of readdirSync(path)) {
    if (SKIP_DIRS.has(name)) continue;
    yield* walk(join(path, name));
  }
}

function webpMetadata(buf) {
  const found = [];
  for (let i = 12; i + 8 <= buf.length;) {
    const id = buf.toString('latin1', i, i + 4);
    const size = buf.readUInt32LE(i + 4);
    if (['EXIF', 'XMP ', 'ICCP'].includes(id)) found.push(id.trim());
    i += 8 + size + (size & 1);
  }
  return found;
}

let files = 0;
for (const top of SCAN) {
  for (const path of walk(join(root, top))) {
    const rel = relative(root, path).split('\\').join('/');
    files += 1;
    const base = rel.split('/').pop();
    if (FORBIDDEN_FILES.some((re) => re.test(base))) report(rel, 0, 'forbidden file type', base);
    const ext = extname(base).toLowerCase();
    if (['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) {
      const buf = readFileSync(path);
      if (ext === '.webp') { const meta = webpMetadata(buf); if (meta.length) report(rel, 0, 'image metadata', meta.join(', ')); }
      else if (/Exif|<x:xmpmeta|GPS/.test(buf.toString('latin1'))) report(rel, 0, 'image metadata', 'EXIF/XMP found');
      continue;
    }
    if (!TEXT.has(ext) || rel === SELF) continue;
    const lines = readFileSync(path, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (IGNORE_LINE.test(line)) return;
      const n = i + 1;
      for (const [name, re] of RULES) if (re.test(line)) report(rel, n, name, line);
      for (const m of line.matchAll(EMAIL)) {
        const host = m[0].split('@')[1].toLowerCase();
        if (!ALLOWED_HOSTS.some((re) => re.test(host)) && !/^(noreply|no-reply)@/.test(m[0])) report(rel, n, 'e-mail address', m[0]);
      }
      for (const m of line.matchAll(URL_RE)) {
        const host = m[1].toLowerCase().replace(/\.$/, '');
        if (!host) continue;
        if (!ALLOWED_HOSTS.some((re) => re.test(host))) report(rel, n, 'external host', host);
      }
      for (const [term, re] of denyRes) if (re.test(line)) report(rel, n, 'local denylist term', process.env.PRIVACY_SHOW_TERMS ? term : '(term hidden)');
    });
  }
}

if (findings.length) {
  console.error(`Privacy check: ${findings.length} finding(s) in ${files} files`);
  for (const f of findings) console.error('  ' + f);
  process.exit(1);
}
console.log(`Privacy check passed: ${files} files${denylist.length ? `, ${denylist.length} local denylist terms` : ''}.`);
