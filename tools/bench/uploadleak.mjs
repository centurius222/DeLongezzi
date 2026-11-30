// Does an upload cut by a reset leave storage behind? Control: N plain resets. Test: N uploads cut by a reset
// + delete. Free space read after each boot (the machine recounts at boot). Debug OFF during this.
import { spawn } from 'node:child_process';
const B = process.argv[2] || 'delongezzi-bench.local'; const N = 4;
const TOOLS = new URL('./', import.meta.url).pathname;
const wait = ms => new Promise(r => setTimeout(r, ms));
const get = async (p, t = 6000) => { try { const r = await fetch(`http://${B}${p}`, { signal: AbortSignal.timeout(t) }); return { status: r.status, body: await r.text() }; } catch { return { status: 0 }; } };
const free = async () => { for (let i = 0; i < 15; i++) { const r = await get('/api/custom-themes', 8000); if (r.status === 200) return JSON.parse(r.body).free; await wait(1500); } return null; };
const rd = spawn((process.env.PYTHON || 'python3'), [TOOLS + 'resetd.py']);
let w = null; rd.stdout.on('data', d => { if (w) { const f = w; w = null; f(); } });
await new Promise(r => { w = r; });
const back = async () => { await wait(2500); for (let i = 0; i < 80; i++) { if ((await get('/api/bench/state', 1500)).status === 200) break; await wait(500); } await wait(9000); };
const reset = async () => { await new Promise(r => { w = r; rd.stdin.write('R\n'); }); await back(); };
await back();
await fetch(`http://${B}/api/debug-log-set`, { method: 'POST', body: new URLSearchParams({ until: '0' }) });
await reset(); await reset(); await reset(); // the previous-run logs fill their 3 slots first
const f0 = await free(); console.log('start free', f0);
for (let i = 0; i < N; i++) await reset();
const f1 = await free(); console.log(`control: ${N} plain resets -> free ${f1} (${f1 - f0} B)`);
for (let i = 0; i < N; i++) {
  const up = spawn('curl', ['-s', '-m', '60', '-o', '/dev/null', '-F', `file=@${TOOLS}fill_900k.webp;type=image/webp;filename=page.webp`, `http://${B}/api/custom-theme-file?id=ubenchleak`]);
  await wait(4000 + i * 3000); await reset(); up.kill();
  await fetch(`http://${B}/api/custom-theme-delete?id=ubenchleak`, { method: 'POST' }).catch(() => {}); await wait(3000);
}
await reset();
const f2 = await free(); console.log(`test: ${N} uploads cut by a reset + delete (+1 reset) -> free ${f2} (${f2 - f1} B vs control ${f1 - f0} B for ${N} resets)`);
await fetch(`http://${B}/api/debug-log-set`, { method: 'POST', body: new URLSearchParams({ until: '1' }) });
rd.stdin.end(); await wait(500); process.exit(0);
