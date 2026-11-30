const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const [U, OUT] = [process.argv[2], process.argv[3]];
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const wait = ms => new Promise(r => setTimeout(r, ms));
const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 140)));
await pg.goto(U, { waitUntil: 'domcontentloaded' });
const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 40 && !(await sp.count()); k++) await wait(250);
if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
await wait(3000);
const labels = await pg.evaluate(() => [...document.querySelectorAll('.panel-stage button[aria-label]')].map(b => b.getAttribute('aria-label')));
console.log('panel buttons:', labels.join(', '));
const prof = labels.find(l => /classic/i.test(l));
await pg.locator(`.panel-stage button[aria-label="${prof}"]`).first().click({ timeout: 10000 });
await wait(2500);
// the profile list window may open: pick Classic there (that closes it)
if (await pg.locator('.panel-sheet').count()) {
  await pg.locator('.panel-sheet .panel-sheet-name', { hasText: /Classic/ }).first().click({ timeout: 10000 });
  await wait(2000);
}
console.log('sheet still open:', await pg.locator('.panel-sheet').count() > 0);
await pg.locator(".panel-stage button[aria-label='Start']").first().click({ timeout: 15000 });
const t0 = Date.now(); let started = false, done = null;
while (Date.now() - t0 < 240000) {
  await wait(1000);
  const lab = await pg.evaluate(() => [...document.querySelectorAll('.panel-stage button[aria-label]')].map(b => b.getAttribute('aria-label')));
  if (lab.includes('Stop')) started = true;
  if (started && lab.includes('Start') && !lab.includes('Stop')) { done = Date.now() - t0; break; }
  if (Date.now() - t0 > 15000 && Date.now() - t0 < 17000) await pg.screenshot({ path: `${OUT}/desk-profile-running.png` });
}
console.log(`profile shot "${prof}": started ${started}, finished after ${done ? (done / 1000).toFixed(0) + ' s' : 'NOT within 240 s'}`);
await wait(2000);
// in-page navigation (a reload would restart the demo machine): SETTINGS, then the menu's Shot History
await pg.locator(".panel-stage button[aria-label='SETTINGS']").first().click({ timeout: 10000 });
await wait(2500);
await pg.locator('a', { hasText: 'Shot History' }).first().click({ timeout: 10000 });
await wait(4000);
console.log('history:', await pg.evaluate(() => (document.body.innerText.match(/\d+ of \d+ shots/) || ['?'])[0]), '| newest:', await pg.evaluate(() => { const t = document.body.innerText; const i = t.indexOf('Newest First'); return t.slice(i, i + 140).replace(/\s+/g, ' '); }));
await pg.screenshot({ path: `${OUT}/desk-history.png` });
console.log('page errors:', errs.join(' || ') || 'none');
await b.close();
