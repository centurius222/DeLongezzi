const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const wait = ms => new Promise(r => setTimeout(r, ms));
const mode = +process.argv[2];
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
await pg.addInitScript(() => { const f = window.fetch; window.fetch = (u, o) => (String(u).includes('/api/debug') ? Promise.resolve(new Response('{}')) : f(u, o)); });
await pg.goto('http://delongezzi-bench.local/', { waitUntil: 'domcontentloaded' });
const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 24 && !(await sp.count()); k++) await wait(250);
if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
await pg.evaluate(m => new Promise(r => { const ws = new WebSocket(`ws://${location.host}/ws`); ws.onopen = () => { ws.send(JSON.stringify({ tp: 'req:change-mode', mode: m })); setTimeout(() => { ws.close(); r(); }, 500); }; }), mode);
await wait(6000);
const r = await pg.evaluate(() => { const out = []; for (const el of document.querySelectorAll('*')) { if (el.childElementCount === 0 && /^flow$/i.test((el.textContent || '').trim())) { const box = el.closest('div')?.parentElement; out.push((box?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80)); } } return out; });
const leds = await pg.evaluate(() => [...document.querySelectorAll('[class*=led], [data-spot]')].map(e => e.textContent.trim()).filter(Boolean).slice(0, 12));
console.log(`mode ${mode}: url ${pg.url()} | Flow blocks: ${JSON.stringify(r)} | LED texts: ${JSON.stringify(leds)}`);
await pg.screenshot({ path: `page-mode${mode}.png` });
await b.close();
