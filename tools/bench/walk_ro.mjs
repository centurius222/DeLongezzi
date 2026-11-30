// Bench page walk: open every page and Settings tab on the bench (real page, real saves allowed),
// note console errors, page errors, failed or slow requests, load time; screenshot each.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
import fs from 'node:fs';
const [B, out] = [process.argv[2], process.argv[3]];
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); await ctx.addInitScript(() => { const f = window.fetch; window.fetch = (u, o) => String(u).includes("/api/debug-log") && o && o.method === "POST" ? Promise.resolve(new Response(null, { status: 204 })) : f(u, o); const s = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { if (typeof d === "string" && (d.includes("req:theme") || d.includes("req:change-mode"))) return; return s.call(this, d); }; }); await ctx.route("**/*", r => (r.request().method() !== "GET" ? r.abort() : r.continue()));
const pg = await ctx.newPage();
let cur = 'start';
const issues = [];
const note = (kind, text) => { issues.push({ page: cur, kind, text }); console.log(`  [${cur}] ${kind}: ${text}`); };
pg.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') note('console-' + m.type(), m.text().slice(0, 300)); });
pg.on('pageerror', e => note('pageerror', String(e).slice(0, 300)));
const started = new Map();
pg.on('request', r => started.set(r, Date.now()));
pg.on('requestfailed', r => { const u = new URL(r.url()); if (!u.pathname.includes('debug-log')) note('requestfailed', `${r.method()} ${u.pathname}${u.search} ${r.failure()?.errorText}`); });
pg.on('response', r => {
  const u = new URL(r.url()); const ms = Date.now() - (started.get(r.request()) || Date.now());
  if (r.status() >= 400) note('http-' + r.status(), `${r.request().method()} ${u.pathname}${u.search}`);
  if (ms > 3000) note('slow', `${ms} ms ${u.pathname}`);
});
const visit = async (path, name) => {
  cur = name; const t = Date.now();
  await pg.goto(`http://${B}${path}`, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(e => note('goto', String(e).slice(0, 200)));
  const splash = pg.locator('[aria-label="Dismiss splash screen"]');
  if (await splash.count().catch(() => 0)) await splash.first().dispatchEvent('click').catch(() => {});
  await pg.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => note('networkidle', 'not idle after 20 s'));
  const ms = Date.now() - t;
  const blank = await pg.evaluate(() => (document.querySelector('main') || document.body).innerText.trim().length).catch(() => -1);
  console.log(`${name}: ${ms} ms, text ${blank}`);
  if (blank === 0) note('blank', 'page shows no text');
  await pg.screenshot({ path: `${out}/${name.replace(/[^\w-]/g, '_')}.png` }).catch(() => {});
};
await visit('/', 'front');
await visit('/dashboard-settings', 'dashboard-layout');
await visit('/profiles', 'profiles');
const first = await pg.locator('a[href^="/profiles/"]').first().getAttribute('href').catch(() => null);
if (first) await visit(first, 'profile-edit');
for (const tab of ['general', 'themes', 'dashboard', 'machine', 'calibration', 'plugins', 'bluetooth', 'wifi', 'system', 'diagnostics'])
  await visit(`/settings/${tab}`, `settings-${tab}`);
await visit('/history', 'history');
await visit('/analyzer', 'analyzer');
await visit('/statistics', 'statistics');
await visit('/', 'front-again');
fs.writeFileSync(`${out}/issues.json`, JSON.stringify(issues, null, 1));
console.log('issues', issues.length);
await b.close();
