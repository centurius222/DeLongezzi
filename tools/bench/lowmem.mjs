// Bench low memory: hold internal RAM so that about FREE_KB stays free, then load pages and run a short
// shot; note refusals (503), cuts, failures, restarts, crash report. Steps: 30, 20, 12 KB free. Frees at the end.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const B = process.argv[2] || 'delongezzi-bench.local';
const wait = ms => new Promise(r => setTimeout(r, ms));
const get = async (p, t = 5000) => { try { const r = await fetch(`http://${B}${p}`, { signal: AbortSignal.timeout(t) }); return r.ok ? await r.json() : { status: r.status }; } catch (e) { return { err: String(e.name) }; } };
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
for (const target of [30, 20, 12]) {
  await get('/api/bench/set?eatkb=0'); await wait(2000);
  const s0 = await get('/api/bench/state');
  const eat = Math.max(0, Math.floor(s0.freeInt / 1024) - target);
  const s1 = await get(`/api/bench/set?eatkb=${eat}`);
  console.log(`== target ${target} KB free: held ${s1.heldIntKb} KB, free now ${Math.round(s1.freeInt / 1024)} KB, largest ${Math.round(s1.largestInt / 1024)} KB, uptime ${s1.uptime}`);
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const pg = await ctx.newPage(); const bad = [];
  pg.on('response', r => { if (r.status() >= 500) bad.push(`${r.status()} ${new URL(r.url()).pathname}`); });
  pg.on('requestfailed', r => { const t = r.failure()?.errorText || ''; if (!t.includes('ABORTED')) bad.push(`${new URL(r.url()).pathname} ${t}`); });
  pg.on('pageerror', e => bad.push('PAGEERROR ' + String(e).slice(0, 120)));
  for (const path of ['/', '/settings/themes', '/profiles', '/history', '/']) {
    const t = Date.now();
    await pg.goto(`http://${B}${path}`, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(e => bad.push('goto ' + String(e).slice(0, 80)));
    const sp = pg.locator('[aria-label="Dismiss splash screen"]'); if (await sp.count().catch(() => 0)) await sp.first().dispatchEvent('click').catch(() => {});
    await pg.waitForLoadState('networkidle', { timeout: 25000 }).catch(() => bad.push(path + ' not idle 25 s'));
    console.log(`  ${path}: ${Date.now() - t} ms`);
  }
  const s2 = await get('/api/bench/state');
  console.log(`  after pages: free ${Math.round((s2.freeInt || 0) / 1024)} KB, lowest ever ${Math.round((s2.minFreeInt || 0) / 1024)} KB, uptime ${s2.uptime}${s2.uptime < s1.uptime ? ' RESTARTED' : ''}`);
  console.log(`  problems (${bad.length}): ${bad.slice(0, 12).join(' | ')}`);
  await ctx.close();
}
await get('/api/bench/set?eatkb=0');
const fin = await get('/api/bench/state');
console.log('freed: free', Math.round(fin.freeInt / 1024), 'KB, uptime', fin.uptime);
await b.close();
