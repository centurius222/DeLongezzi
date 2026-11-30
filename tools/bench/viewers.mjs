// N pages on the front at once for S seconds: per page, the longest gap between status updates,
// connection drops, console errors, failed requests.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const [B, N, S] = [process.argv[2], Number(process.argv[3] || 3), Number(process.argv[4] || 600)];
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const pages = [];
for (let i = 0; i < N; i++) {
  const ctx = await b.newContext({ viewport: i === 1 ? { width: 412, height: 900 } : { width: 1280, height: 900 } });
  await ctx.addInitScript(() => {
    window.__st = { n: 0, last: 0, maxGap: 0, gaps5: 0, opens: 0, closes: 0 };
    const O = window.WebSocket;
    window.WebSocket = function (...a) {
      const s = new O(...a); window.__st.opens++;
      s.addEventListener('close', () => window.__st.closes++);
      s.addEventListener('message', e => {
        if (typeof e.data === 'string' && e.data.startsWith('{"tp":"evt:status"')) {
          const now = performance.now(), st = window.__st;
          if (st.last) { const g = now - st.last; st.maxGap = Math.max(st.maxGap, g); if (g > 5000) st.gaps5++; }
          st.last = now; st.n++;
        }
      });
      return s;
    };
    window.WebSocket.prototype = O.prototype; Object.assign(window.WebSocket, O);
  });
  const pg = await ctx.newPage();
  const rec = { i, errors: [], failed: [] };
  pg.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) rec.errors.push(m.text().slice(0, 150)); });
  pg.on('pageerror', e => rec.errors.push('PAGEERROR ' + String(e).slice(0, 150)));
  pg.on('requestfailed', r => { const t = r.failure()?.errorText || ''; if (!t.includes('ABORTED')) rec.failed.push(new URL(r.url()).pathname + ' ' + t); });
  await pg.goto(`http://${B}/`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  const s = pg.locator('[aria-label="Dismiss splash screen"]');
  if (await s.count().catch(() => 0)) await s.first().dispatchEvent('click').catch(() => {});
  pages.push({ pg, rec });
}
const t0 = Date.now();
while (Date.now() - t0 < S * 1000) {
  await new Promise(r => setTimeout(r, 60000));
  const rows = [];
  for (const { pg, rec } of pages) { const st = await pg.evaluate(() => window.__st).catch(() => null); rows.push(`p${rec.i}: ${st?.n} updates, max gap ${Math.round(st?.maxGap || 0)} ms, gaps>5s ${st?.gaps5}, ws opens ${st?.opens} closes ${st?.closes}, errors ${rec.errors.length}, failed ${rec.failed.length}`); }
  console.log(`${Math.round((Date.now() - t0) / 1000)}s | ${rows.join(' | ')}`);
}
for (const { rec } of pages) { if (rec.errors.length || rec.failed.length) console.log(`p${rec.i} errors:`, rec.errors.slice(0, 8).join(' || '), '| failed:', rec.failed.slice(0, 8).join(' || ')); }
await b.close();
