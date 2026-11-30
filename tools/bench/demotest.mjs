// The new demo (local copy): bubbles at desk and phone size, then a simulated shot on the Neo front.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const [U, OUT] = [process.argv[2], process.argv[3]];
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const wait = ms => new Promise(r => setTimeout(r, ms));
const open = async (vp, name) => {
  const pg = await (await b.newContext({ viewport: vp, isMobile: vp.width < 600, hasTouch: vp.width < 600 })).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 140))); pg.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 140)); });
  await pg.goto(U, { waitUntil: 'domcontentloaded' });
  const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 40 && !(await sp.count()); k++) await wait(250);
  if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
  await wait(4000);
  const hints = await pg.evaluate(() => [...document.querySelectorAll('.demo-hint')].filter(h => !h.hidden).map(h => h.textContent));
  const front = await pg.evaluate(() => (document.querySelector('.panel-stage') ? 'Neo picture front' : document.querySelector("[data-slot='manual']") ? 'plain Manual screen' : 'other'));
  await pg.screenshot({ path: `${OUT}/${name}.png` });
  console.log(`${name}: ${front}; bubbles shown (${hints.length}): ${hints.join(' | ')}; errors: ${errs.join(' || ') || 'none'}`);
  return { pg, errs };
};
const { pg } = await open({ width: 1280, height: 800 }, 'desk');
await open({ width: 412, height: 900 }, 'phone');
// a simulated shot on the Neo front: profile button (Classic) -> brew mode, wait for heat, Start
const led = () => pg.evaluate(() => [...document.querySelectorAll('.panel-stage')].map(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 0))[0]);
const status = () => pg.evaluate(() => window.__demoStatus || null);
await pg.locator(".panel-stage button[aria-label='Classic']").first().click().catch(e => console.log('profile button', String(e).slice(0, 80)));
await wait(1500);
const readout = async () => pg.evaluate(() => {
  const t = s => [...document.querySelectorAll('.panel-stage *')].find(e => e.children.length === 0 && e.textContent.trim() === s);
  return document.querySelector('.panel-stage')?.innerText.replace(/\s+/g, ' ').slice(0, 160);
});
for (let i = 0; i < 40; i++) { await wait(1000); }
await pg.screenshot({ path: `${OUT}/desk-heated.png` });
await pg.locator(".panel-stage button[aria-label='Start']").first().click().catch(e => console.log('start', String(e).slice(0, 80)));
await wait(12000);
await pg.screenshot({ path: `${OUT}/desk-shot-running.png` });
await wait(30000);
await pg.screenshot({ path: `${OUT}/desk-shot-after.png` });
await pg.goto(U.replace(/\/$/, '') + '/history', { waitUntil: 'domcontentloaded' }).catch(() => {});
await wait(5000);
const hist = await pg.evaluate(() => (document.querySelector('main') || document.body).innerText.replace(/\s+/g, ' ').slice(0, 300));
await pg.screenshot({ path: `${OUT}/desk-history.png` });
console.log('history page:', hist);
await b.close();
