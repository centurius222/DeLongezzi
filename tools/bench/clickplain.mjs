// Plain page (Old style ON) in Manual: press each control by its label/text; print what was sent and
// what changed on the bench.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const B = process.argv[2] || 'delongezzi-bench.local';
const wait = ms => new Promise(r => setTimeout(r, ms));
let st = null;
const statusNow = () => new Promise(res => { const c = new WebSocket(`ws://${B}/ws`); const t = setTimeout(() => { try { c.close(); } catch {} res(st); }, 5000); c.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.tp === 'evt:status') { clearTimeout(t); st = m; c.close(); res(m); } }); });
const IGNORE = new Set(['ct', 'pr', 'fl', 'pw', 'hp', 'rssi', 'lat', 'cw', 'bw', 'wl', 'tof', 'process', 'cd', 'cp', 'led', 'tp', 'sw', 'pf', 'tf', 'pkr', 'nw']);
const diff = (a, b) => Object.keys({ ...a, ...b }).filter(k => !IGNORE.has(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => `${k}: ${JSON.stringify(a[k])} -> ${JSON.stringify(b[k])}`).join(', ');
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { window.__sent = []; const s = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { try { const m = JSON.parse(d); if (m.tp && !/hello|debug|ping/.test(m.tp)) window.__sent.push(m.tp + (m.mode !== undefined ? ' mode=' + m.mode : '') + (m.weight !== undefined ? ' weight=' + m.weight : '')); } catch {} return s.call(this, d); }; });
const pg = await ctx.newPage();
await pg.goto(`http://${B}/`, { waitUntil: 'domcontentloaded' });
const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 20 && !(await sp.count()); k++) await pg.waitForTimeout(250);
if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
await pg.waitForLoadState('networkidle', { timeout: 25000 }).catch(() => {}); await wait(2000);
const press = async (name, loc, after = 1800) => {
  const a = { ...(await statusNow()) }; await pg.evaluate(() => (window.__sent = []));
  const n = await loc.count(); if (!n) { console.log(`NOT FOUND ${name}`); return; }
  await loc.first().click({ timeout: 5000 }).catch(e => console.log('  click failed', String(e).slice(0, 80)));
  await wait(after); const z = await statusNow();
  console.log(`${name}: sent [${(await pg.evaluate(() => window.__sent)).join('; ') || 'nothing'}] | changed: ${diff(a, z) || 'nothing'}${z?.process?.a ? ' | RUNNING ' + (z.process.l || '') : ''}`);
};
await press('Increase Temperature', pg.locator('[aria-label="Increase Temperature"]'));
await press('Decrease Temperature', pg.locator('[aria-label="Decrease Temperature"]'));
await press('Increase Stop at', pg.locator('[aria-label="Increase Stop at"]'));
await press('Decrease Stop at', pg.locator('[aria-label="Decrease Stop at"]'));
await press('Stop at toggle (off)', pg.locator('[data-part="stepper-toggle"]'));
await press('Stop at toggle (on)', pg.locator('[data-part="stepper-toggle"]'));
await press('Tare button', pg.locator('button', { hasText: /^Tare$/ }));
await press('Weight: tap to tare', pg.locator('[aria-label="Weight: tap to tare"]'));
for (const t of ['Brew', 'Steam', 'Water', 'Grind', 'Standby', 'Manual']) await press(`mode "${t}"`, pg.locator('button', { hasText: new RegExp(`^${t}$`) }));
await press('Start', pg.locator('[aria-label="Start"]'), 4000);
await press('Stop', pg.locator('[aria-label="Stop"]'), 3000);
await b.close(); process.exit(0);
