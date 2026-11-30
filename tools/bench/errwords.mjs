const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const U = 'http://127.0.0.1:18802';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const errs = [];
async function run(name, fake) {
  const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  pg.on('pageerror', e => errs.push(String(e).slice(0, 140)));
  await pg.goto(U + '/settings/diagnostics', { waitUntil: 'domcontentloaded' });
  const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 20 && !(await sp.count()); k++) await wait(250);
  if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
  if (fake) await pg.evaluate(f => { const orig = window.fetch; window.fetch = async (u, o) => { const r = await orig(u, o); const s = String(u); if (s.includes('/api/diagnostics') || s.includes('/api/settings')) { const d = await r.clone().json(); if (s.includes('/api/diagnostics')) { d.actuators.errorCode = f.code; d.max31865.present = f.present; d.max31865.temperature = f.temp; } else { d.shutdownTemp = 160; if (f.trip) d.heatUpTrip = { from: 38.1, to: 37.9, target: 98, ago: 30 }; } return new Response(JSON.stringify(d), { headers: { 'Content-Type': 'application/json' } }); } return r; }; }, fake);
  await wait(6000);
  const txt = await pg.evaluate(() => { const row = [...document.querySelectorAll('*')].find(e => e.childElementCount <= 3 && /^Controller error code/.test(e.textContent || '')); return row ? row.textContent.replace(/\s+/g, ' ').trim() : 'row not found'; });
  console.log(`${name}: ${txt}`);
  await pg.context().close();
}
await run('normal', null);
await run('overheat', { code: 4, present: true, temp: 165 });
await run('sensor fault', { code: 4, present: false, temp: 0 });
await run('heat-up trip', { code: 4, present: true, temp: 38, trip: true });
await run('other stop', { code: 4, present: true, temp: 120 });
await run('link timeout', { code: 5, present: true, temp: 93 });
console.log('page errors:', errs.join(' || ') || 'none');
await b.close();
