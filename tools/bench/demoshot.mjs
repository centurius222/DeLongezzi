// Neo front of the local demo: press the brew button (Manual), sample the readouts, check Shot History.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const [U, OUT] = [process.argv[2], process.argv[3]];
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 140)));
const wait = ms => new Promise(r => setTimeout(r, ms));
// the demo's live status, read from the page's own WebSocket messages
await pg.addInitScript(() => { const O = window.WebSocket; window.__st = null; window.WebSocket = function (...a) { const s = new O(...a); s.addEventListener('message', e => { try { const m = JSON.parse(e.data); if (m.tp === 'evt:status') window.__st = m; } catch {} }); return s; }; window.WebSocket.prototype = O.prototype; Object.assign(window.WebSocket, O); });
const histCount = async () => { await pg.goto(U.replace(/\/$/, '') + '/history', { waitUntil: 'domcontentloaded' }); await wait(4000); return pg.evaluate(() => (document.body.innerText.match(/(\d+) of (\d+) shots/) || [])[2] || '?'); };
const before = await histCount();
await pg.goto(U, { waitUntil: 'domcontentloaded' });
const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 40 && !(await sp.count()); k++) await wait(250);
if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
await wait(3000);
const st0 = await pg.evaluate(() => window.__st);
console.log(`before: mode ${st0?.m}, temp ${st0?.ct} / target ${st0?.tt}, Manual pressure ${st0?.mp} bar, stop at ${st0?.mw} g, shots in history ${before}`);
await pg.locator(".panel-stage button[aria-label='Start']").first().click({ timeout: 10000 });
let maxP = 0, maxW = 0, minT = 999, maxT = 0, ran = false, endAt = null;
const t0 = Date.now();
for (let i = 0; i < 120; i++) {
  await wait(500);
  const s = await pg.evaluate(() => window.__st);
  if (s?.process?.a) ran = true;
  maxP = Math.max(maxP, s?.pr || 0); maxW = Math.max(maxW, s?.cw || 0); minT = Math.min(minT, s?.ct ?? 999); maxT = Math.max(maxT, s?.ct ?? 0);
  if (i === 16) await pg.screenshot({ path: `${OUT}/desk-shot-running.png` });
  if (ran && !s?.process?.a) { endAt = Date.now() - t0; break; }
}
await wait(1500);
await pg.screenshot({ path: `${OUT}/desk-shot-done.png` });
console.log(`shot: ran ${ran}, ended by itself after ${endAt ? (endAt / 1000).toFixed(1) + ' s' : 'NOT within 60 s'}; pressure up to ${maxP.toFixed(1)} bar, weight up to ${maxW.toFixed(1)} g, temperature ${minT.toFixed(1)}-${maxT.toFixed(1)} C`);
const after = await histCount();
console.log(`shots in history: ${before} -> ${after}; page errors: ${errs.join(' || ') || 'none'}`);
await pg.screenshot({ path: `${OUT}/desk-history.png` });
await b.close();
