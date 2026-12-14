#!/usr/bin/env node
/**
 * Copies the reviewed frontend files of the private AchoHub repository into app/.
 *
 * Usage: node tools/export-frontend.mjs <path-to-private-checkout> --replacements <local-replacements.json>
 *
 * Only the files listed in ALLOWLIST are copied. JavaScript and CSS comments are removed on the way, because the
 * original comments are internal development notes. Nothing else (server, integrations, configuration, history,
 * docs) is ever read. Run `npm run check:privacy` afterwards and review the diff before committing.
 */
import { fileURLToPath } from 'node:url';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as babel from '@babel/core';
import { transformSync as esbuildTransform } from 'esbuild';

const ALLOWLIST = [
  // Shell, styles and themes
  'client/src/styles.css',
  'client/src/themes/gremio.css',
  'client/src/theme.js',
  'client/src/useTheme.js',
  'client/src/viewPreference.js',
  'client/src/format.js',
  'client/src/resources.js',
  'client/src/alinaLauncher.js',
  'client/public/theme-boot.js',
  // Pages
  'client/src/pages/Agenda.jsx',
  'client/src/pages/AiChanges.jsx',
  'client/src/pages/Backups.jsx',
  'client/src/pages/Dashboard.jsx',
  'client/src/pages/Decisions.jsx',
  'client/src/pages/Discovery.jsx',
  'client/src/pages/Dossier.jsx',
  'client/src/pages/Finance.jsx',
  'client/src/pages/Incomes.jsx',
  'client/src/pages/Wallets.jsx',
  // Components and page models
  'client/src/components/ExternalLink.jsx',
  'client/src/components/GuildBoard.jsx',
  'client/src/components/MissionBoard.jsx',
  'client/src/components/OpportunityBoard.jsx',
  'client/src/components/ProjectDeletion.jsx',
  'client/src/components/ResourcePage.jsx',
  'client/src/agenda/model.js',
  'client/src/applications/OpportunityTimeline.jsx',
  'client/src/applications/labels.js',
  'client/src/autonomy/AutonomySection.jsx',
  'client/src/autonomy/labels.js',
  'client/src/discovery/labels.js',
  'client/src/discovery/missions.js',
  'client/src/dossier/DiscoverySync.jsx',
  'client/src/dossier/ItemForm.jsx',
  'client/src/dossier/ItemSection.jsx',
  'client/src/dossier/PersonalSection.jsx',
  'client/src/dossier/PreferencesSection.jsx',
  'client/src/dossier/model.js',
  'client/src/inbox/labels.js',
  'client/src/projects/deletion.js',
  'client/src/resource/form.js',
  'client/src/wallets/model.js',
  // Assets (publication approved by the owner on 2026-12-14)
  'client/src/assets/fonts/Cinzel-OFL.txt',
  'client/src/assets/fonts/cinzel-latin-wght.woff2',
  ...['alina-reception', 'board-foot-fill', 'board-foot-left', 'board-foot-right', 'board-head-center', 'board-head-left-fill',
    'board-head-left', 'board-head-right-fill', 'board-head-right', 'board-planks', 'board-side-left-fill', 'board-side-left',
    'board-side-right-fill', 'board-side-right', 'parchment-body', 'parchment-foot', 'parchment-head', 'seal-and-quill',
    'seal-gold', 'seal-gray', 'seal-green', 'seal-red', 'seal-violet', 'stone-wall', 'title-plaque', 'wood-plank', 'wood']
    .map((n) => `client/src/assets/gremio/${n}.webp`),
];

/**
 * Text changes applied while exporting. Each entry must match exactly once, so a change in the source is noticed.
 * Example texts of the original interface that name real services are replaced too, but those rules are not kept in
 * this public repository: they live in a local JSON file outside it, with the same shape
 * ({ "client/src/<file>": [["before", "after"], …] }), given with --replacements <file> (required).
 */
const REPLACEMENTS = {
  // One text node, so the demo translator sees «2 pendientes» instead of «pendiente» + «s» (would read «pendings»).
  'client/src/pages/Decisions.jsx': [
    ["{page.counts.needs_attention} pendiente{page.counts.needs_attention === 1 ? '' : 's'}", "{`${page.counts.needs_attention} pendiente${page.counts.needs_attention === 1 ? '' : 's'}`}"],
  ],
};

const dropEmptyJsxComments = () => ({
  visitor: {
    JSXExpressionContainer(path) {
      if (path.node.expression.type === 'JSXEmptyExpression') path.remove();
    },
  },
});

function stripJs(code, file) {
  return babel.transformSync(code, {
    filename: file, babelrc: false, configFile: false, comments: false, compact: false, retainLines: false,
    plugins: ['@babel/plugin-syntax-jsx', dropEmptyJsxComments],
  }).code + '\n';
}

const stripCss = (code) => esbuildTransform(code, { loader: 'css', legalComments: 'none' }).code;

const args = process.argv.slice(2);
const flag = args.indexOf('--replacements');
const replacementsFile = flag >= 0 ? args.splice(flag, 2)[1] : null;
const source = args[0];
if (!source || !existsSync(join(source, 'client/src/main.jsx')) || !replacementsFile || !existsSync(replacementsFile)) {
  console.error('Usage: node tools/export-frontend.mjs <path-to-private-checkout> --replacements <local-replacements.json>');
  process.exit(1);
}
for (const [rel, list] of Object.entries(JSON.parse(readFileSync(replacementsFile, 'utf8')))) {
  REPLACEMENTS[rel] = [...(REPLACEMENTS[rel] ?? []), ...list];
}
const root = fileURLToPath(new URL('..', import.meta.url));
rmSync(join(root, 'app'), { recursive: true, force: true });
for (const rel of ALLOWLIST) {
  const from = join(source, rel);
  const to = join(root, 'app', rel.replace(/^client\//, ''));
  mkdirSync(dirname(to), { recursive: true });
  if (/\.(jsx?|mjs)$/.test(rel)) {
    let code = stripJs(readFileSync(from, 'utf8'), rel);
    for (const [before, after] of REPLACEMENTS[rel] ?? []) {
      if (code.split(before).length !== 2) throw new Error(`${rel}: expected exactly one «${before}»`);
      code = code.replace(before, after);
    }
    writeFileSync(to, code);
  }
  else if (rel.endsWith('.css')) writeFileSync(to, stripCss(readFileSync(from, 'utf8')));
  else copyFileSync(from, to);
}
console.log(`Exported ${ALLOWLIST.length} allow-listed files into app/.`);
