import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const APP = here('./app/src/');

/**
 * Files of the original frontend that the demo replaces. The originals are not exported (see tools/export-frontend.mjs);
 * imports of them from the original pages resolve to the demo versions.
 */
const OVERRIDES = {
  'api.js': here('./src/demo/api.js'),
  'App.jsx': here('./src/App.jsx'),
  'components/AlinaButton.jsx': here('./src/overrides/AlinaButton.jsx'),
  'pages/Preferences.jsx': here('./src/overrides/Preferences.jsx'),
  'agendaCloud/model.js': here('./src/overrides/agendaCloud/model.js'),
  'agendaCloud/CloudBanner.jsx': here('./src/overrides/agendaCloud/CloudBanner.jsx'),
};

function demoOverrides() {
  return {
    name: 'achohub-demo-overrides',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer || !source.startsWith('.')) return null;
      const target = fileURLToPath(new URL(source, `file://${importer}`));
      if (!target.startsWith(APP)) return null;
      return OVERRIDES[target.slice(APP.length)] ?? null;
    },
  };
}

/** Strict Content Security Policy in the built page: the browser itself refuses any request to another origin. */
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data: blob:", "font-src 'self'",
  "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'none'", "frame-src 'none'",
].join('; ');

function csp() {
  return {
    name: 'achohub-demo-csp',
    apply: 'build',
    transformIndexHtml: (html) => html.replace('<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n    <meta name="referrer" content="no-referrer" />`),
  };
}

/** The earlier standalone sandbox stays available as a secondary walkthrough at ./sandbox/ (copied as is). */
function sandbox() {
  return {
    name: 'achohub-demo-sandbox',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sandbox/index.html', source: readFileSync(here('./sandbox/index.html'), 'utf8') });
    },
  };
}

export default defineConfig({
  // Relative base: works at https://<user>.github.io/AchoHub-Demo/ and from any other static folder.
  base: './',
  plugins: [demoOverrides(), react(), csp(), sandbox()],
  resolve: { alias: { '@app': here('./app/src'), '@demo': here('./src') } },
  publicDir: 'app/public',
  build: { assetsInlineLimit: 0, sourcemap: false, outDir: 'dist', chunkSizeWarningLimit: 1500 },
  server: { host: '127.0.0.1', port: 5174 },
  preview: { host: '127.0.0.1', port: 4174 },
});
