const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const U = 'http://delongezzi-bench.local', OUT = process.argv[2];
const wait = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 60; i++) { try { if ((await fetch(U + '/', { signal: AbortSignal.timeout(3000) })).ok) break; } catch {} await wait(2000); }
await wait(8000);
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 140)));
await pg.goto(U + '/settings/themes', { waitUntil: 'domcontentloaded' });
const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 20 && !(await sp.count()); k++) await wait(250);
if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
await wait(8000);
console.log('Themes tab cards in order:', JSON.stringify(await pg.evaluate(() => [...document.querySelectorAll("[data-slot='content'] h2, [data-slot='content'] .card-title")].map(h => h.textContent.trim()).filter(Boolean).slice(0, 8))));
await pg.screenshot({ path: `${OUT}/themes-tab.png` });
console.log('page errors:', errs.join(' || ') || 'none');
await b.close();
