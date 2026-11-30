// The Old style dashboard switch in Settings > Dashboard and Themes: same state, flip once, flip back.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const U = 'http://delongezzi-bench.local', OUT = process.argv[2];
const wait = ms => new Promise(r => setTimeout(r, ms));
const keys = async () => { const d = await (await fetch(U + '/api/settings', { cache: 'no-store' })).json(); return { plainPage: d.plainPage, holidayMode: d.holidayMode }; };
for (let i = 0; i < 60; i++) { try { if ((await fetch(U + '/', { signal: AbortSignal.timeout(3000) })).ok) break; } catch {} await wait(2000); }
await wait(8000);
const before = await keys(); console.log('spare before:', JSON.stringify(before));
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 140)));
const open = async path => { await pg.goto(U + path, { waitUntil: 'domcontentloaded' }); const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 20 && !(await sp.count()); k++) await wait(250); if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {}); await wait(6000); };
const sw = () => pg.locator("label:has-text('Old style dashboard') input[role='switch']").first();
try {
  await open('/settings/dashboard');
  console.log('Dashboard tab: switch shown', await sw().count() > 0, '| on', await sw().isChecked());
  await pg.screenshot({ path: `${OUT}/dashboard-tab.png` });
  await sw().click(); await wait(2500);
  console.log('after flipping in Dashboard: on', await sw().isChecked(), '| machine', JSON.stringify(await keys()));
  await pg.locator('a, button', { hasText: 'Themes' }).first().click(); await wait(3000);
  console.log('Themes tab shows: on', await sw().isChecked());
  await sw().click(); await wait(3000);
  console.log('flipped back in Themes: on', await sw().isChecked(), '| machine', JSON.stringify(await keys()));
} finally {
  const after = await keys();
  console.log('spare after:', JSON.stringify(after), after.plainPage === before.plainPage && after.holidayMode === before.holidayMode ? '(same as before)' : '(DIFFERENT)');
  console.log('page errors:', errs.join(' || ') || 'none');
  await b.close();
}
