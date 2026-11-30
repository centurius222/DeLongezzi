// Bench front click test (tablet size): press every control on the picture front (and the plain page),
// and for each press print what the page sent and what changed in the machine's status. PC test scale
// connected for TARE. Leaves the bench in Brew mode on its profile.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const B = process.argv[2] || 'delongezzi-bench.local';
const wait = ms => new Promise(r => setTimeout(r, ms));
let st = null;
const statusNow = () => new Promise(res => { const c = new WebSocket(`ws://${B}/ws`); const t = setTimeout(() => { try { c.close(); } catch {} res(st); }, 5000); c.addEventListener('message', e => { try { const m = JSON.parse(e.data); if (m.tp === 'evt:status') { clearTimeout(t); st = m; c.close(); res(m); } } catch {} }); c.addEventListener('error', () => { clearTimeout(t); res(st); }); });
const setPlain = on => new Promise(r => { const c = new WebSocket(`ws://${B}/ws`); c.addEventListener('open', () => { c.send(JSON.stringify({ tp: 'req:theme', plainPage: on, rid: 'pp' + on })); setTimeout(() => { c.close(); r(); }, 2500); }); });
await statusNow();
const IGNORE = new Set(['ct', 'pr', 'fl', 'pw', 'hp', 'rssi', 'lat', 'cw', 'bw', 'wl', 'tof', 'process', 'cd', 'cp', 'led', 'tp']);
const snap = () => JSON.parse(JSON.stringify(st || {}));
const diff = (a, b) => Object.keys({ ...a, ...b }).filter(k => !IGNORE.has(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => `${k}: ${JSON.stringify(a[k])} -> ${JSON.stringify(b[k])}`).join(', ');
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
await ctx.addInitScript(() => { window.__sent = []; const ff = window.fetch; window.fetch = (u, o) => { if (o && o.method && o.method !== 'GET' && !String(u).includes('debug-log')) window.__sent.push('POST ' + String(u).replace(location.origin, '') + ' ' + String(o.body instanceof URLSearchParams ? o.body.toString() : (typeof o.body === 'string' ? o.body : '')).slice(0, 80)); return ff(u, o); }; const s = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { try { const m = JSON.parse(d); if (m.tp && !/hello|debug|ping/.test(m.tp)) window.__sent.push(m.tp + (m.mode !== undefined ? ' mode=' + m.mode : '') + (m.weight !== undefined ? ' weight=' + m.weight : '') + (m.pressure !== undefined ? ' pressure=' + m.pressure : '') + (m.target !== undefined ? ' target=' + m.target : '')); } catch {} return s.call(this, d); }; });
const pg = await ctx.newPage(); const errs = [];
pg.on('pageerror', e => errs.push(String(e).slice(0, 120)));
const open = async () => {
  await pg.goto(`http://${B}/`, { waitUntil: 'domcontentloaded' });
  const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 20 && !(await sp.count()); k++) await pg.waitForTimeout(250);
  if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
  await pg.waitForLoadState('networkidle', { timeout: 25000 }).catch(() => {}); await wait(2000);
};
const unl = async () => pg.evaluate(() => [...document.querySelectorAll('main button, button')].filter(e => !e.getAttribute('aria-label') && !e.innerText.trim()).map(e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; }).filter(r => r.w > 0).sort((a, b) => a.y - b.y || a.x - b.x));
const press = async (name, how, after = 1800) => {
  await statusNow(); const a = snap(); await pg.evaluate(() => (window.__sent = []));
  let found = true;
  try { await how(); } catch (e) { found = false; }
  await wait(after); await statusNow();
  const sent = await pg.evaluate(() => window.__sent);
  const d = diff(a, snap());
  console.log(`${found ? '' : 'NOT FOUND '}${name}: sent [${sent.join('; ') || 'nothing'}] | changed: ${d || 'nothing'}${st?.process?.a ? ' | RUNNING ' + (st.process.l || '') : ''}`);
};
const byAria = l => async () => { const el = pg.locator(`[aria-label="${l}"]`).first(); const bx = await el.boundingBox(); await pg.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2); };
const at = p => async () => { await pg.mouse.click(p.x, p.y); };

const ONLY_PLAIN = process.argv[3] === 'plain';
// ---- picture front
if (!ONLY_PLAIN) {
await setPlain(false); await open();
console.log('== PICTURE FRONT', '| mode', st?.m, 'target', st?.tt);
for (const l of ['STANDBY', 'MANUAL', 'STEAM', 'WATER']) await press(l, byAria(l));
const prof = await pg.evaluate(() => [...document.querySelectorAll('button[aria-label]')].map(e => e.getAttribute('aria-label')).find(l => !['STANDBY', 'MANUAL', 'STEAM', 'WATER', 'FLUSH', 'Start', 'Stop', 'TARE', 'Tare', 'SETTINGS', 'OFF', 'ON'].includes(l) && !/Stop at|Collapse|Dashboard/.test(l)));
await press(`profile button "${prof}"`, byAria(prof));
const u = await unl();
console.log('  unlabelled buttons (top->bottom):', u.map(p => `${Math.round(p.x)},${Math.round(p.y)}`).join(' '));
await press('STOP AT on/off', byAria('Stop at: on or off'));
for (const [i, p] of u.entries()) await press(`unlabelled #${i + 1} at ${Math.round(p.x)},${Math.round(p.y)}`, at(p));
await press('STOP AT on/off again', byAria('Stop at: on or off'));
for (const [i, p] of u.entries()) await press(`unlabelled #${i + 1} again`, at(p));
await press('TARE', byAria('TARE'));
await press('weight display (Tare)', byAria('Tare'));
for (let i = 0; i < 120 && !(st && st.ct >= st.tt - 1.5); i++) await wait(1000);
await press('brew button (Start)', byAria('Start'), 4000);
await press('brew button (Stop)', byAria('Stop'), 3000);
await press('FLUSH', byAria('FLUSH'), 3000);
for (let i = 0; i < 20 && st?.process?.a; i++) await wait(1000);
await press('MANUAL (for the slider)', byAria('MANUAL'));
const sl = await pg.locator('[role="slider"][aria-label="Pressure"]').first().boundingBox().catch(() => null);
if (sl) {
  await press('pressure slider drag right', async () => { await pg.mouse.move(sl.x + sl.width / 2, sl.y + sl.height / 2); await pg.mouse.down(); await pg.mouse.move(sl.x + 400, sl.y + sl.height / 2, { steps: 12 }); await pg.mouse.up(); });
  await press('pressure slider drag left', async () => { const s2 = await pg.locator('[role="slider"][aria-label="Pressure"]').first().boundingBox(); await pg.mouse.move(s2.x + s2.width / 2, s2.y + s2.height / 2); await pg.mouse.down(); await pg.mouse.move(s2.x - 300, s2.y + s2.height / 2, { steps: 12 }); await pg.mouse.up(); });
} else console.log('NOT FOUND pressure slider');
await press('profile button back to Brew', byAria(prof));
await statusNow(); console.log('  before SETTINGS: running', !!st?.process?.a, 'mode', st?.m);
const url0 = pg.url(); await press('SETTINGS', byAria('SETTINGS'), 2500); console.log(`  SETTINGS: page ${url0} -> ${pg.url()}`);
await pg.screenshot({ path: 'click_after_settings.png' });
}

// ---- plain page (from Brew mode)
await new Promise(r => { const c = new WebSocket(`ws://${B}/ws`); c.addEventListener('open', () => { c.send(JSON.stringify({ tp: 'req:change-mode', mode: 1, rid: 'mb' })); setTimeout(() => { c.close(); r(); }, 2000); }); });
await setPlain(true); await open();
console.log('== PLAIN PAGE', '| mode', st?.m);
for (const l of ['Standby', 'Manual', 'Steam', 'Water', 'Grind', 'Brew']) await press(l, byAria(l));
const u2 = await unl();
console.log('  unlabelled buttons:', u2.map(p => `${Math.round(p.x)},${Math.round(p.y)}`).join(' '));
for (const [i, p] of u2.slice(0, 6).entries()) await press(`unlabelled #${i + 1} at ${Math.round(p.x)},${Math.round(p.y)}`, at(p));
await press('Tap to tare the scale', byAria('Tap to tare the scale'));
for (let i = 0; i < 120 && !(st && st.ct >= st.tt - 1.5); i++) await wait(1000);
await press('Start', byAria('Start'), 4000);
await press('Stop', byAria('Stop'), 3000);
await press('Flush water', byAria('Flush water'), 3000);
for (let i = 0; i < 20 && st?.process?.a; i++) await wait(1000);
await setPlain(false);
console.log('page errors:', errs.join(' || ') || 'none');
await b.close(); process.exit(0);
