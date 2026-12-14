// Bundles the simulated backend and the Alina simulator (one module graph, like in the browser) for node:test.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');

export async function loadMock() {
  const dir = mkdtempSync(join(tmpdir(), 'achohub-demo-test-'));
  const out = join(dir, 'mock.mjs');
  await build({
    stdin: {
      contents: `export * from './src/demo/server/index.js'; export { runScenario, simulationLog, processed } from './src/demo/alina/simulator.js';`,
      resolveDir: root,
      loader: 'js',
    },
    bundle: true, platform: 'node', format: 'esm', outfile: out, loader: { '.json': 'json' }, logLevel: 'silent',
  });
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  return import(pathToFileURL(out).href);
}
