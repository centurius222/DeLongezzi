// Press the new bench button once, check the real stop happens, then restart the spare clean.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const U = 'http://delongezzi-bench.local', OUT = process.argv[2];
const wait = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 90; i++) { try { if ((await fetch(U + '/', { signal: AbortSignal.timeout(3000) })).ok) break; } catch {} await wait(2000); }
await wait(18000);
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 140)));
await pg.addInitScript(() => { const O = window.WebSocket; window.__st = null; window.WebSocket = function (...a) { const s = new O(...a); s.addEventListener('message', e => { try { const m = JSON.parse(e.data); if (m.tp === 'evt:status') window.__st = m; } catch {} }); return s; }; window.WebSocket.prototype = O.prototype; Object.assign(window.WebSocket, O); });
await pg.goto(U + '/settings/diagnostics', { waitUntil: 'domcontentloaded' });
const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 20 && !(await sp.count()); k++) await wait(250);
if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
await wait(7000);
const btn = pg.locator('button', { hasText: 'Emulate heater going over the shutdown temperature' });
console.log('button shown:', await btn.count() > 0, '| before: err', (await pg.evaluate(() => window.__st))?.err);
await btn.first().click(); await wait(6000);
const st = await pg.evaluate(() => window.__st);
console.log('after pressing: temp', st?.ct?.toFixed?.(1), '| err', st?.err, '| heater', st?.hp, '| mode', st?.m, '| message:', await pg.locator('text=Boiler set to').first().textContent().catch(() => '-'));
await pg.screenshot({ path: `${OUT}/bench-button.png` });
console.log('page errors:', errs.join(' || ') || 'none');
await b.close();
await fetch(U + '/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'restart=1' });
console.log('spare restarted to clear the stop');
