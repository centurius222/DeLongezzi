// Bench soak (leak check): one page on the front the whole time; every 10 min a short shot (Soup Pro,
// ~32 s); every 5 min a second page opens Settings > Themes and closes. Idle free memory is noted
// 3 min after each shot (same moment in each cycle) so a slow leak shows as a falling line.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const [B, MIN] = [process.argv[2] || 'delongezzi-bench.local', Number(process.argv[3] || 90)];
const wait = ms => new Promise(r => setTimeout(r, ms));
const get = async p => { try { return await (await fetch(`http://${B}${p}`, { signal: AbortSignal.timeout(5000) })).json(); } catch { return null; } };
const wsReq = (msgs, waitFor = null, timeout = 8000) => new Promise(res => {
  const c = new WebSocket(`ws://${B}/ws`); let done = false; const out = {};
  const fin = v => { if (!done) { done = true; try { c.close(); } catch {} res(v); } };
  setTimeout(() => fin(out), timeout);
  c.addEventListener('open', () => msgs.forEach(m => c.send(JSON.stringify({ ...m, rid: m.rid || 'k' + Math.random() }))));
  c.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.tp === 'evt:status') out.status = m; if (waitFor && waitFor(m)) fin(m); });
  c.addEventListener('error', () => fin(out));
});
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const front = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
let pageErrs = 0; front.on('pageerror', () => pageErrs++);
await front.goto(`http://${B}/`, { waitUntil: 'domcontentloaded' });
const sp = front.locator('[aria-label="Dismiss splash screen"]'); if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
const list = (await wsReq([{ tp: 'req:profiles:list', minimal: true, rid: 'L' }], m => m.rid === 'L')).profiles || [];
const soup = list.find(p => p.label === 'Soup Pro Beta');
await wsReq([{ tp: 'req:profiles:select', id: soup.id }], null, 2000);
const t0 = Date.now(); let cycle = 0;
while (Date.now() - t0 < MIN * 60000) {
  cycle++;
  // shot
  await wsReq([{ tp: 'req:change-mode', mode: 1 }], null, 2000);
  for (let i = 0; i < 120; i++) { const s = (await wsReq([], m => m.tp === 'evt:status', 4000)); if (s?.ct >= s?.tt - 1.5) break; await wait(1000); }
  await get('/api/bench/set?cup=0');
  await wsReq([{ tp: 'req:process:activate' }], null, 2000);
  for (let i = 0; i < 60; i++) { await wait(2000); const s = await wsReq([], m => m.tp === 'evt:status', 4000); if (s && !s.process?.a && i > 3) break; }
  await wsReq([{ tp: 'req:process:clear' }, { tp: 'req:change-mode', mode: 0 }], null, 2000);
  // themes page at +2 min, idle reading at +3 min, themes again at +7 min
  await wait(120000);
  const p2 = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await p2.goto(`http://${B}/settings/themes`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await p2.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  await p2.context().close();
  await wait(60000);
  const s = await get('/api/bench/snap'); const st = await get('/api/bench/state');
  console.log(`cycle ${cycle} (${Math.round((Date.now() - t0) / 60000)} min): idle free ${Math.round(s?.freeInt / 1024)} KB, largest ${Math.round(s?.largestInt / 1024)} KB, lowest ever ${Math.round(s?.minFreeInt / 1024)} KB, PSRAM free ${Math.round(s?.freePsram / 1024)} KB, tasks ${s?.tasks}, ws ${s?.wsClients}, uptime ${st?.uptime}, page errors ${pageErrs}`);
  await wait(240000);
}
await b.close(); process.exit(0);
