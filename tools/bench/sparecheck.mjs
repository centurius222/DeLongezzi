// Look only (no clicks that change anything): the spare's status for 10 s, its front page, Settings and Machine tab.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const U = 'http://delongezzi-bench.local', OUT = process.argv[2];
const wait = ms => new Promise(r => setTimeout(r, ms));
const set = await (await fetch(U + '/api/settings', { cache: 'no-store' })).json();
console.log('setting: heatUpCheck =', set.heatUpCheck, '| heatUpTrip =', JSON.stringify(set.heatUpTrip));
const diag = await (await fetch(U + '/api/diagnostics', { cache: 'no-store' })).json();
console.log('uptime s =', diag.uptime);
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
const pg = await ctx.newPage();
const errs = [], logs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 150))); pg.on('console', m => { if (m.type() === 'error') logs.push(m.text().slice(0, 150)); });
await pg.addInitScript(() => { const O = window.WebSocket; window.__st = []; window.WebSocket = function (...a) { const s = new O(...a); s.addEventListener('message', e => { try { const m = JSON.parse(e.data); if (m.tp === 'evt:status') window.__st.push({ t: Date.now(), m: m.m, err: m.err, ct: m.ct, tt: m.tt }); } catch {} }); return s; }; window.WebSocket.prototype = O.prototype; Object.assign(window.WebSocket, O); });
await pg.goto(U + '/', { waitUntil: 'domcontentloaded' });
const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 40 && !(await sp.count()); k++) await wait(250);
if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
await wait(3000); await pg.screenshot({ path: `${OUT}/front-1.png` });
await wait(4000); await pg.screenshot({ path: `${OUT}/front-2.png` });
const st = await pg.evaluate(() => window.__st);
const modes = [...new Set(st.map(s => s.m))], errsSeen = [...new Set(st.map(s => s.err))];
console.log(`front: ${st.length} status messages in ~7 s; modes seen ${JSON.stringify(modes)}; err seen ${JSON.stringify(errsSeen)}; temp ${st.at(-1)?.ct} target ${st.at(-1)?.tt}`);
console.log('front: banner', await pg.locator('.alert-error').count(), '| brew button disabled', await pg.locator(".panel-stage button[aria-label='Start']").first().isDisabled().catch(() => 'n/a'));
await pg.goto(U + '/settings/machine', { waitUntil: 'domcontentloaded' }); await wait(7000);
const cell = await pg.evaluate(() => { const c = document.getElementById('heat-up-check'); if (!c) return null; const t = c.querySelector('input.toggle'); return { switchOn: t.checked, classes: t.className, box: c.className.replace(/.*p-3 /, ''), restartBtn: !!c.querySelector('button'), text: c.innerText.replace(/\s+/g, ' ') }; });
console.log('machine tab:', JSON.stringify(cell));
console.log('settings banner:', await pg.locator('.alert-error').count());
await pg.screenshot({ path: `${OUT}/machine-tab.png` });
console.log('page errors:', errs.join(' || ') || 'none', '| console errors:', logs.slice(0, 3).join(' || ') || 'none');
await b.close();
