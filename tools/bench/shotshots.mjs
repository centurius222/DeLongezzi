const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
await pg.addInitScript(() => { const f = window.fetch; window.fetch = (u, o) => (String(u).includes('/api/debug') ? Promise.resolve(new Response('{}')) : f(u, o)); });
await pg.goto('http://delongezzi-bench.local/', { waitUntil: 'domcontentloaded' });
const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 24 && !(await sp.count()); k++) await wait(250);
if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
const send = m => pg.evaluate(msg => new Promise(r => { const ws = new WebSocket(`ws://${location.host}/ws`); ws.onopen = () => { for (const x of msg) ws.send(JSON.stringify(x)); setTimeout(() => { ws.close(); r(); }, 400); }; }), m);
await send([{ tp: 'req:process:clear' }, { tp: 'req:change-mode', mode: 1 }]); await wait(4000);
await send([{ tp: 'req:process:activate' }]); await wait(15000);
await pg.screenshot({ path: 'during.png', clip: { x: 190, y: 200, width: 900, height: 130 } });
await wait(19000);
await pg.screenshot({ path: 'after.png', clip: { x: 190, y: 200, width: 900, height: 130 } });
await b.close();
