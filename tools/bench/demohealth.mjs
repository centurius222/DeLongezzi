const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const U = process.argv[2], OUT = process.argv[3];
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 140)));
const open = async path => { await pg.goto(U + path, { waitUntil: 'domcontentloaded' }); const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 20 && !(await sp.count()); k++) await wait(250); if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {}); await wait(4000); };
for (const p of ['settings', 'profiles', 'history', 'statistics']) {
  await open(p);
  console.log(p + ':', await pg.evaluate(() => { const a = [...document.querySelectorAll("a[href='/settings/diagnostics']")].find(x => x.textContent.includes('Health')); return a ? getComputedStyle(a.querySelector('span')).backgroundColor : 'no Health'; }), '| banner', await pg.locator('.alert-error').count());
}
await open('settings/themes');
console.log('themes order:', JSON.stringify(await pg.evaluate(() => [...document.querySelectorAll("[data-slot='content'] h2")].map(h => h.textContent.trim()).slice(0, 5))));
await pg.screenshot({ path: `${OUT}/demo-themes.png` });
console.log('page errors:', errs.join(' || ') || 'none');
await b.close();
