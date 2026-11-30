// The spare: switch on, Settings banner with its button (desk and phone), click the button, switch back off.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const U = 'http://delongezzi-bench.local', OUT = process.argv[2];
const wait = ms => new Promise(r => setTimeout(r, ms));
const setSwitch = v => fetch(U + '/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'heatUpCheck=' + v });
const getSwitch = async () => (await (await fetch(U + '/api/settings', { cache: 'no-store' })).json()).heatUpCheck;
for (let i = 0; i < 60; i++) { try { if ((await fetch(U + '/', { signal: AbortSignal.timeout(3000) })).ok) break; } catch {} await wait(2000); }
const before = await getSwitch(); await setSwitch(1); await wait(1500);
try {
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const errs = [];
for (const [tag, vp] of [['desk', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
  const pg = await (await b.newContext({ viewport: vp })).newPage();
  pg.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  await pg.goto(U + '/settings', { waitUntil: 'domcontentloaded' });
  const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 20 && !(await sp.count()); k++) await wait(250);
  if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
  await wait(6000);
  // phone size opens with the side menu over the page: close it the way a person would (tap beside it)
  const veil = pg.locator('div.fixed.backdrop-blur-sm');
  if (await veil.count() && await veil.first().isVisible()) { await veil.first().click({ position: { x: 370, y: 400 } }); await wait(800); }
  const btn = pg.locator('.alert-error .btn', { hasText: 'Click here to go to settings' });
  const shown = await btn.count();
  await pg.screenshot({ path: `${OUT}/banner-${tag}.png` });
  if (shown) { await btn.first().click(); await wait(4500); }
  const after = await pg.evaluate(() => { const c = document.getElementById('heat-up-check'); const t = c && c.querySelector('input.toggle'); const r = c && c.getBoundingClientRect(); return { url: location.pathname + location.hash, onScreen: !!r && r.top >= 0 && r.bottom <= innerHeight, blinking: !!t && t.classList.contains('dlz-blink') }; });
  console.log(tag, JSON.stringify({ buttonShown: shown, ...after }));
  await pg.context().close();
}
await b.close();
console.log('page errors:', errs.join(' || ') || 'none');
} finally {
  await setSwitch(before ? 1 : 0); await wait(1500);
  console.log('switch put back to:', await getSwitch());
}
