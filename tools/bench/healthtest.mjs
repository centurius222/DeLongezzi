// The spare after the Health change: every menu page, the front page, the switch box. Looks only.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const U = 'http://delongezzi-bench.local', OUT = process.argv[2];
const wait = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 60; i++) { try { if ((await fetch(U + '/', { signal: AbortSignal.timeout(3000) })).ok) break; } catch {} await wait(2000); }
await wait(17000); // past the 15 s start window
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 140)));
await pg.addInitScript(() => { const O = window.WebSocket; window.__hf = []; window.WebSocket = function (...a) { const s = new O(...a); s.addEventListener('message', e => { try { const m = JSON.parse(e.data); if (m.tp === 'evt:status') window.__hf.push([m.hf, m.err]); } catch {} }); return s; }; window.WebSocket.prototype = O.prototype; Object.assign(window.WebSocket, O); });
await pg.goto(U + '/', { waitUntil: 'domcontentloaded' });
const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 40 && !(await sp.count()); k++) await wait(250);
if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
await wait(5000);
console.log('front page: Health links', await pg.locator("a[href='/settings/diagnostics']").count(), '| banner', await pg.locator('.alert-error').count(), '| brew disabled', await pg.locator(".panel-stage button[aria-label='Start']").first().isDisabled().catch(() => 'n/a'));
await pg.screenshot({ path: `${OUT}/front.png` });
console.log('status hf/err seen:', JSON.stringify([...new Set((await pg.evaluate(() => window.__hf)).map(x => x.join('/')))]));
const health = async () => pg.evaluate(() => { const a = [...document.querySelectorAll("a[href='/settings/diagnostics']")].find(x => x.textContent.includes('Health')); if (!a) return 'no Health'; const dot = a.querySelector('span'); return getComputedStyle(dot).backgroundColor; });
for (const [name, path] of [['Settings', '/settings'], ['Bluetooth Devices', '/settings/bluetooth'], ['System & Updates', '/settings/system'], ['Profiles', '/profiles'], ['Profile editor', '/profiles/8a0GM4APc9'], ['Shot History', '/history'], ['Shot Analyzer', '/analyzer'], ['Statistics', '/statistics'], ['Dashboard Settings', '/dashboard-settings']]) {
  await pg.goto(U + path, { waitUntil: 'domcontentloaded' }); await wait(6000);
  console.log(`${name}: Health dot ${await health()} | banner ${await pg.locator('.alert-error').count()}`);
  if (name === 'Settings' || name === 'Profiles') await pg.screenshot({ path: `${OUT}/${name.toLowerCase()}.png` });
}
// clicking it opens Diagnostics
await pg.goto(U + '/profiles', { waitUntil: 'domcontentloaded' }); await wait(6000);
await pg.locator("a[href='/settings/diagnostics']", { hasText: 'Health' }).first().click(); await wait(4000);
console.log('after clicking Health:', await pg.evaluate(() => location.pathname));
// the switch box (looked at, not touched)
await pg.goto(U + '/settings/machine', { waitUntil: 'domcontentloaded' }); await wait(7000);
console.log('switch box:', JSON.stringify(await pg.evaluate(() => { const t = [...document.querySelectorAll('input.toggle')].find(i => i.closest('div')?.innerText.includes('Heat-up check')); const box = t.closest('.rounded-lg'); return { on: t.checked, classes: t.className, offLine: box.innerText.includes('Heat-up check is OFF'), restartBtn: !!box.querySelector('button') }; })));
await pg.screenshot({ path: `${OUT}/machine-tab.png` });
console.log('page errors:', errs.join(' || ') || 'none');
await b.close();
