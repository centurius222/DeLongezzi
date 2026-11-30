const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const U = 'http://delongezzi-bench.local', OUT = process.argv[2];
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 140)));
const open = async path => { await pg.goto(U + path, { waitUntil: 'domcontentloaded' }); const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 20 && !(await sp.count()); k++) await wait(250); if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {}); await wait(6000); };
await open('/profiles');
await pg.locator("a[href='/settings/diagnostics']", { hasText: 'Health' }).first().click(); await wait(4000);
console.log('after clicking Health on Profiles:', await pg.evaluate(() => location.pathname));
await pg.screenshot({ path: `${OUT}/diagnostics.png` });
await open('/settings/machine');
console.log('switch box:', JSON.stringify(await pg.evaluate(() => { const t = [...document.querySelectorAll('input.toggle')].find(i => (i.closest('.rounded-lg')?.innerText || '').includes('Heat-up check')); const box = t.closest('.rounded-lg'); return { on: t.checked, classes: t.className, offLine: box.innerText.includes('Heat-up check is OFF'), restartBtn: !!box.querySelector('button') }; })));
await pg.screenshot({ path: `${OUT}/machine-tab.png` });
console.log('page errors:', errs.join(' || ') || 'none');
await b.close();
