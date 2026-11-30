// Where the Health light sits now: right end of each title row (spare, looks only).
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const U = 'http://delongezzi-bench.local', OUT = process.argv[2];
const wait = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 60; i++) { try { if ((await fetch(U + '/', { signal: AbortSignal.timeout(3000) })).ok) break; } catch {} await wait(2000); }
await wait(17000);
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const errs = [];
for (const [tag, vp] of [['desk', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
  const pg = await (await b.newContext({ viewport: vp })).newPage();
  pg.on('pageerror', e => errs.push(String(e).slice(0, 140)));
  const open = async path => { await pg.goto(U + path, { waitUntil: 'domcontentloaded' }); const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 20 && !(await sp.count()); k++) await wait(250); if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {}); await wait(6000); const veil = pg.locator('div.fixed.backdrop-blur-sm'); if (await veil.count() && await veil.first().isVisible()) { await veil.first().click({ position: { x: vp.width - 20, y: 400 } }); await wait(800); } };
  for (const [name, path] of [['Settings', '/settings'], ['Profiles', '/profiles'], ['Editor', '/profiles/8a0GM4APc9'], ['History', '/history'], ['Analyzer', '/analyzer'], ['Statistics', '/statistics'], ['Dashboard', '/dashboard-settings']]) {
    await open(path);
    const r = await pg.evaluate(() => { const a = [...document.querySelectorAll("a[href='/settings/diagnostics']")].find(x => x.textContent.includes('Health')); if (!a) return null; const ab = a.getBoundingClientRect(); const content = document.querySelector("[data-slot='content']").getBoundingClientRect(); const t = document.querySelector('h1, h2'); const tb = t ? t.getBoundingClientRect() : null; return { healthLeft: Math.round(ab.left), healthRight: Math.round(ab.right), contentRight: Math.round(content.right), sameRowAsTitle: tb ? Math.abs((ab.top + ab.bottom) / 2 - (tb.top + tb.bottom) / 2) < 30 : null }; });
    console.log(`${tag} ${name}: ${JSON.stringify(r)}`);
    if (['Settings', 'History', 'Editor'].includes(name)) await pg.screenshot({ path: `${OUT}/right-${tag}-${name.toLowerCase()}.png` });
  }
  await pg.context().close();
}
console.log('page errors:', errs.join(' || ') || 'none');
await b.close();
