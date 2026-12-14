// End-to-end check of the built demo (dist/) in Chromium: navigation, themes, persistence, the Alina scenarios,
// pause, reset, language switch, and that the page never requests anything outside its own origin.
// Run `npm run build` first. Usage: npm run test:e2e
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { preview } from 'vite';

const root = resolve(import.meta.dirname, '..');
const server = await preview({ root, logLevel: 'silent', preview: { port: 4175, strictPort: false, open: false } });
const base = server.resolvedUrls.local[0];
const origin = new URL(base).origin;

const ROUTES = ['dashboard', 'agenda', 'discovery', 'dossier', 'opportunities', 'decisions', 'ai-changes', 'clients', 'projects',
  'tasks', 'time-entries', 'incomes', 'finance', 'wallets', 'platforms', 'backups', 'preferences'];

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
const problems = [];
const external = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('pageerror', (e) => problems.push(e.message));
page.on('request', (r) => { if (!r.url().startsWith(origin) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) external.push(r.url()); });
page.on('dialog', (d) => d.accept());

let failures = 0;
async function step(name, fn) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (err) {
    failures += 1;
    console.log(`FAIL ${name}\n     ${err.message.split('\n').join('\n     ')}`);
  }
}
const go = async (route) => { await page.goto(`${base}#/${route}`); await page.waitForTimeout(400); };
const main = () => page.locator('main');
const openPanel = async () => { await page.locator('.alina-button').click(); await page.locator('.demo-drawer').waitFor(); };
const closePanel = async () => { await page.keyboard.press('Escape'); await page.locator('.demo-drawer').waitFor({ state: 'detached' }); };
const processMessage = async (id) => {
  await page.locator('.demo-message', { has: page.locator('.badge', { hasText: new RegExp(`^${id}$`) }) }).getByRole('button').click();
  await page.waitForTimeout(700);
};
const log = () => page.locator('.demo-drawer').innerText();

await step('first visit shows the intro, the badge and English by default', async () => {
  await page.goto(base);
  await page.getByRole('button', { name: 'Explore the demo' }).click();
  assert.match(await page.locator('.demo-badge').innerText(), /DEMO — Synthetic data/);
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');
});

await step('every page renders with data and without errors', async () => {
  for (const route of ROUTES) {
    await go(route);
    assert.equal(await main().locator('.error').count(), 0, `${route} shows an error`);
    assert.ok((await main().innerText()).length > 200, `${route} looks empty`);
  }
  await go('dossier');
  assert.ok(await page.getByRole('heading', { name: 'Professional dossier' }).count(), 'dossier heading is translated');
});

await step('themes: Dark and Gremio apply and persist across reloads', async () => {
  await go('preferences');
  await page.locator('input[name="theme"][value="dark"]').check();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  await page.locator('input[name="theme"][value="gremio"]').check();
  await page.reload();
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'gremio');
  await page.locator('input[name="theme"][value="light"]').check();
});

await step('A: assessment invitation updates the application and creates a task', async () => {
  await openPanel();
  await processMessage('A');
  assert.match(await log(), /Done: Create the Agenda task/);
  await closePanel();
  await go('agenda');
  assert.match(await main().innerText(), /Complete the Helio technical assessment/);
});

await step('B: duplicate notification makes no changes', async () => {
  await openPanel();
  await processMessage('B');
  assert.match(await log(), /Duplicate notification/);
  await closePanel();
});

await step('C: contract offer appears in «Alina’s decisions»', async () => {
  await openPanel();
  await processMessage('C');
  await closePanel();
  await go('decisions');
  assert.match(await main().innerText(), /Brightwave offer: accept, negotiate or decline\?/);
});

await step('D: approved decision fails while paused and succeeds after resuming', async () => {
  await go('decisions');
  const card = main().locator('article.card', { hasText: 'Brightwave offer' });
  await card.getByRole('button', { name: 'View and decide' }).click();
  await card.getByRole('button', { name: 'Answer' }).click();
  await card.locator('textarea').fill('Negotiate: ask for 90 EUR/h.');
  await card.getByRole('button', { name: 'Save' }).click();
  await page.waitForTimeout(500);

  await go('preferences');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.waitForTimeout(400);
  await openPanel();
  assert.match(await log(), /Alina is paused/);
  await processMessage('D');
  assert.match(await log(), /Failed/);
  await closePanel();

  await go('preferences');
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await page.waitForTimeout(400);
  await openPanel();
  await processMessage('D');
  assert.match(await log(), /Reply to Brightwave/);
  await closePanel();
});

await step('E: a change of Alina can be reverted', async () => {
  await go('ai-changes');
  const before = await main().getByRole('button', { name: 'Revert' }).count();
  await main().getByRole('button', { name: 'Revert' }).first().click();
  await page.waitForTimeout(500);
  assert.equal(await main().getByRole('button', { name: 'Revert' }).count(), before - 1);
});

await step('changes persist after a reload; reset returns to the seed', async () => {
  await page.reload();
  await openPanel();
  assert.match(await log(), /Message A/);
  await closePanel();
  await page.getByRole('button', { name: 'Reset demo data' }).click();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await page.waitForLoadState('load');
  await page.waitForTimeout(500);
  await openPanel();
  assert.doesNotMatch(await log(), /Message A/);
  await closePanel();
});

await step('Spanish shows the original interface', async () => {
  await page.locator('.demo-controls select').selectOption('es');
  await page.waitForLoadState('load');
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'es');
  assert.ok(await page.getByRole('link', { name: 'Oportunidades' }).count());
  await page.locator('.demo-controls select').selectOption('en');
  await page.waitForLoadState('load');
});

await step('no console errors and no request outside the demo', async () => {
  assert.deepEqual(problems, []);
  assert.deepEqual(external, []);
});

await browser.close();
await new Promise((done) => server.httpServer.close(done));
console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exitCode = failures ? 1 : 0;
