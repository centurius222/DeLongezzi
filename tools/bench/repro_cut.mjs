// Repeat: Settings > General then Themes, N times; count responses cut short (CONTENT_LENGTH_MISMATCH)
// and other failures, with timing.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const [B, N] = [process.argv[2], Number(process.argv[3] || 10)];
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const pg = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
const started = new Map(); let cuts = [], fails = [];
pg.on('request', r => started.set(r, Date.now()));
pg.on('requestfailed', r => {
  const u = new URL(r.url()); const t = r.failure()?.errorText || '';
  const row = `${u.pathname} ${t} after ${Date.now() - (started.get(r) || Date.now())} ms`;
  if (t.includes('LENGTH_MISMATCH')) cuts.push(row); else if (!t.includes('ABORTED')) fails.push(row);
});
for (let i = 0; i < N; i++) {
  for (const tab of ['general', 'themes']) {
    await pg.goto(`http://${B}/settings/${tab}`, { waitUntil: 'domcontentloaded' }).catch(() => {});
    const s = pg.locator('[aria-label="Dismiss splash screen"]');
    if (await s.count().catch(() => 0)) await s.first().dispatchEvent('click').catch(() => {});
    await pg.waitForLoadState('networkidle', { timeout: 25000 }).catch(() => fails.push(`${tab} not idle 25 s`));
  }
  console.log(`round ${i + 1}: cut ${cuts.length}, other failures ${fails.length}`);
}
console.log('CUT:', cuts.join('\n     '));
console.log('OTHER:', fails.join('\n     '));
await b.close();
