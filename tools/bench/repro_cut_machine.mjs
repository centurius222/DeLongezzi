// Same as repro_cut.mjs, for the REAL machine: read-only (every non-GET aborted, debug-log POSTs stubbed,
// theme/mode WebSocket messages dropped), so nothing on the machine changes.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const [B, N] = [process.argv[2], Number(process.argv[3] || 10)];
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.addInitScript(() => {
  const f = window.fetch;
  window.fetch = (u, o) => String(u).includes('/api/debug-log') && o && o.method === 'POST' ? Promise.resolve(new Response(null, { status: 204 })) : f(u, o);
  const s = WebSocket.prototype.send;
  WebSocket.prototype.send = function (d) { if (typeof d === 'string' && (d.includes('req:theme') || d.includes('req:change-mode'))) return; return s.call(this, d); };
});
await ctx.route('**/*', r => (r.request().method() !== 'GET' ? r.abort() : r.continue()));
const pg = await ctx.newPage();
const started = new Map(); let cuts = [], fails = [];
pg.on('request', r => started.set(r, Date.now()));
pg.on('requestfailed', r => {
  const u = new URL(r.url()); const t = r.failure()?.errorText || '';
  if (r.method() !== 'GET') return;
  const row = `${u.pathname} ${t} after ${Date.now() - (started.get(r) || Date.now())} ms`;
  if (t.includes('LENGTH_MISMATCH') || t.includes('CONNECTION_RESET') || t.includes('CONNECTION_CLOSED')) cuts.push(row); else if (!t.includes('ABORTED')) fails.push(row);
});
for (let i = 0; i < N; i++) {
  for (const tab of ['general', 'themes']) {
    await pg.goto(`http://${B}/settings/${tab}`, { waitUntil: 'domcontentloaded' }).catch(e => fails.push(`goto ${tab} ${String(e).slice(0, 80)}`));
    const s = pg.locator('[aria-label="Dismiss splash screen"]');
    if (await s.count().catch(() => 0)) await s.first().dispatchEvent('click').catch(() => {});
    await pg.waitForLoadState('networkidle', { timeout: 25000 }).catch(() => fails.push(`${tab} not idle 25 s`));
  }
  console.log(`round ${i + 1}: cut ${cuts.length}, other failures ${fails.length}`);
}
console.log('CUT:', cuts.join('\n     '));
console.log('OTHER:', fails.join('\n     '));
await ctx.close(); await b.close();
