// Bench Wi-Fi drops with one page open on the front: 10 s idle, 60 s during a shot, 150 s idle.
// Per drop: when the bench answers again, when the page's live connection is back, errors, restarts,
// and for the shot: did it carry on and finish while nobody could see it.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const B = process.argv[2] || 'delongezzi-bench.local';
const wait = ms => new Promise(r => setTimeout(r, ms));
const get = async (p, t = 3000) => { try { const r = await fetch(`http://${B}${p}`, { signal: AbortSignal.timeout(t) }); return r.ok ? await r.json() : null; } catch { return null; } };
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.addInitScript(() => {
  window.__ws = { opens: 0, closes: 0, lastMsg: 0 };
  const O = window.WebSocket;
  window.WebSocket = function (...a) { const s = new O(...a); s.addEventListener('open', () => window.__ws.opens++); s.addEventListener('close', () => window.__ws.closes++); s.addEventListener('message', () => window.__ws.lastMsg = Date.now()); return s; };
  window.WebSocket.prototype = O.prototype; Object.assign(window.WebSocket, O);
});
const pg = await ctx.newPage(); const errors = [];
pg.on('pageerror', e => errors.push('PAGEERROR ' + String(e).slice(0, 150)));
pg.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 150)); });
await pg.goto(`http://${B}/`, { waitUntil: 'domcontentloaded' });
const s = pg.locator('[aria-label="Dismiss splash screen"]'); if (await s.count()) await s.first().dispatchEvent('click').catch(() => {});
await wait(5000);
const ws = new WebSocket(`ws://${B}/ws`); // the test's own control link (reopened after each drop)
let ctl = ws;
const send = async d => { for (let i = 0; i < 30; i++) { if (ctl.readyState === 1) { ctl.send(JSON.stringify({ ...d, rid: 'w' + Math.random() })); return true; } if (ctl.readyState > 1) ctl = new WebSocket(`ws://${B}/ws`); await wait(1000); } return false; };
await new Promise(r => ws.addEventListener('open', r));
const drop = async (secs, label) => {
  const up0 = (await get('/api/bench/state'))?.uptime;
  const w0 = await pg.evaluate(() => ({ ...window.__ws }));
  await get(`/api/bench/set?wifidrop=${secs}`);
  const t0 = Date.now(); await wait(2000);
  let backAt = null;
  while (Date.now() - t0 < (secs + 120) * 1000) { await wait(1000); const st = await get('/api/bench/state', 1500); if (st && st.wifiDropLeft === 0 && Date.now() - t0 > secs * 1000) { backAt = Date.now(); break; } }
  let pageBack = null;
  while (backAt && Date.now() - backAt < 60000) { const w = await pg.evaluate(() => ({ ...window.__ws })); if (w.opens > w0.opens && Date.now() - w.lastMsg < 1500) { pageBack = Date.now(); break; } await wait(500); }
  const up1 = (await get('/api/bench/state'))?.uptime;
  const w1 = await pg.evaluate(() => ({ ...window.__ws }));
  console.log(`${label}: drop ${secs} s; bench answers ${backAt ? ((backAt - t0) / 1000 - secs).toFixed(1) + ' s after the drop ended' : 'NOT BACK'}; page live again ${pageBack ? ((pageBack - backAt) / 1000).toFixed(1) + ' s later' : 'NOT within 60 s'}; page ws opens ${w1.opens - w0.opens} closes ${w1.closes - w0.closes}; uptime ${up0} -> ${up1}${up1 < up0 ? ' RESTARTED' : ''}`);
};
await drop(10, 'A idle');
// B: a 99 s shot (9 bar profile), drop 60 s starting 10 s in
const status = () => new Promise(r => { const c = new WebSocket(`ws://${B}/ws`); const t = setTimeout(() => { c.close(); r(null); }, 4000); c.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.tp === 'evt:status') { clearTimeout(t); c.close(); r(m); } }); });
ctl = new WebSocket(`ws://${B}/ws`); await wait(1500);
await send({ tp: 'req:change-mode', mode: 1 });
for (let i = 0; i < 200; i++) { const st = await status(); if (st && st.ct >= st.tt - 1.5) break; await wait(1000); }
const list = await new Promise(r => { const c = new WebSocket(`ws://${B}/ws`); c.addEventListener('open', () => c.send(JSON.stringify({ tp: 'req:profiles:list', minimal: true, rid: 'L' }))); c.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.rid === 'L') { c.close(); r(m.profiles); } }); });
const nine = list.find(p => p.label.startsWith('9 bar'));
await send({ tp: 'req:profiles:select', id: nine.id }); await wait(1500);
await get('/api/bench/set?cup=0');
await send({ tp: 'req:process:activate' }); await wait(10000);
const before = await status();
console.log(`B shot running before the drop: ${!!before?.process?.a} phase ${before?.process?.l}`);
await drop(60, 'B during a shot');
const after = await status();
const bst = await get('/api/bench/state');
console.log(`B after: running ${!!after?.process?.a} phase ${after?.process?.l}, cup ${bst?.cup} g (a finished 9-bar shot is ~200 g)`);
for (let i = 0; i < 60 && (await status())?.process?.a; i++) await wait(2000);
await send({ tp: 'req:process:clear' }); await send({ tp: 'req:change-mode', mode: 0 });
await drop(150, 'C idle long');
console.log('page errors:', errors.slice(0, 10).join(' || ') || 'none');
await b.close(); process.exit(0);
