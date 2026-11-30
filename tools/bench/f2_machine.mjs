// REAL machine, read-only: N fresh browsers (no cache) open the front at phone size; count cut files
// and "Failed to fetch dynamically imported module" page errors. Non-GET aborted, debug POSTs stubbed,
// theme/mode messages dropped: nothing on the machine changes.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const [B, N] = [process.argv[2], Number(process.argv[3] || 20)];
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
let cuts = [], modErr = [], loadMs = [];
for (let i = 0; i < N; i++) {
  const ctx = await b.newContext({ viewport: { width: 412, height: 900 } });
  await ctx.addInitScript(() => {
    const f = window.fetch;
    window.fetch = (u, o) => String(u).includes('/api/debug-log') && o && o.method === 'POST' ? Promise.resolve(new Response(null, { status: 204 })) : f(u, o);
    const s = WebSocket.prototype.send;
    WebSocket.prototype.send = function (d) { if (typeof d === 'string' && (d.includes('req:theme') || d.includes('req:change-mode'))) return; return s.call(this, d); };
  });
  await ctx.route('**/*', r => (r.request().method() !== 'GET' ? r.abort() : r.continue()));
  const pg = await ctx.newPage();
  pg.on('requestfailed', r => { const t = r.failure()?.errorText || ''; if (/LENGTH_MISMATCH|RESET|CLOSED/.test(t)) cuts.push(`round ${i + 1}: ${new URL(r.url()).pathname} ${t}`); });
  pg.on('pageerror', e => { if (/dynamically imported module/.test(String(e))) modErr.push(`round ${i + 1}: ${String(e).slice(0, 160)}`); });
  const t = Date.now();
  await pg.goto(`http://${B}/`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  const s = pg.locator('[aria-label="Dismiss splash screen"]');
  if (await s.count().catch(() => 0)) await s.first().dispatchEvent('click').catch(() => {});
  await pg.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  loadMs.push(Date.now() - t);
  await new Promise(r => setTimeout(r, 4000)); // let the retries (1 s apart) finish
  await ctx.close();
  console.log(`round ${i + 1}: ${loadMs.at(-1)} ms, cuts so far ${cuts.length}, module errors ${modErr.length}`);
}
console.log('CUTS:', cuts.join('\n      ') || 'none');
console.log('MODULE ERRORS:', modErr.join('\n      ') || 'none');
await b.close();
