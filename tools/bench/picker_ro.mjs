// REAL machine, read-only: fresh tablet-size browser, front, hold the logo to open the theme picker,
// wait for the pictures; count loaded / cut / failed. Nothing is picked; nothing changes.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const [B, N] = [process.argv[2], Number(process.argv[3] || 3)];
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
for (let i = 0; i < N; i++) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => { const f = window.fetch; window.fetch = (u, o) => String(u).includes('/api/debug-log') && o && o.method === 'POST' ? Promise.resolve(new Response(null, { status: 204 })) : f(u, o); const s = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { if (typeof d === 'string' && (d.includes('req:theme') || d.includes('req:change-mode'))) return; return s.call(this, d); }; });
  await ctx.route('**/*', r => (r.request().method() !== 'GET' ? r.abort() : r.continue()));
  const pg = await ctx.newPage(); let ok = 0, cut = [], fail = [], busy = 0;
  pg.on('response', r => { const u = new URL(r.url()); if (/thumb\.webp|page\.webp/.test(u.pathname)) { if (r.status() === 200) ok++; else if (r.status() === 503) busy++; else fail.push(`${r.status()} ${u.pathname}`); } });
  pg.on('requestfailed', r => { const u = new URL(r.url()); const t = r.failure()?.errorText || ''; if (/LENGTH_MISMATCH|RESET|CLOSED/.test(t)) cut.push(`${u.pathname} ${t}`); else if (!/ABORTED/.test(t)) fail.push(`${u.pathname} ${t}`); });
  await pg.goto(`http://${B}/`, { waitUntil: 'domcontentloaded' });
  const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 20 && !(await sp.count()); k++) await pg.waitForTimeout(250);
  if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
  await pg.waitForLoadState('networkidle', { timeout: 25000 }).catch(() => {});
  const logo = pg.locator("[data-slot='logo']").first();
  const box = await logo.boundingBox().catch(() => null);
  if (!box) { console.log(`round ${i + 1}: no logo found`); await ctx.close(); continue; }
  await pg.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await pg.mouse.down(); await pg.waitForTimeout(900); await pg.mouse.up();
  const open = await pg.locator('[data-part="theme-picker"]').count();
  const t = Date.now(); await pg.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
  await pg.waitForTimeout(3000);
  const tiles = await pg.locator('[data-part="theme-picker"] button img').count();
  const shown = await pg.evaluate(() => [...document.querySelectorAll('[data-part="theme-picker"] button img')].filter(i => i.complete && i.naturalWidth > 0 && !i.className.includes('opacity-0')).length);
  console.log(`round ${i + 1}: picker ${open ? 'open' : 'NOT open'}, ${Math.round((Date.now() - t) / 1000)} s; pictures shown ${shown}/${tiles} tiles; responses ok ${ok}, busy(503) ${busy}, cut ${cut.length}, failed ${fail.length} ${cut.concat(fail).slice(0, 4).join(' | ')}`);
  await ctx.close();
}
await b.close();
