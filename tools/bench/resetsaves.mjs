// Bench: reset (like a power cut) in the middle of saves, at different moments; after every restart check
// that nothing is broken. Scenarios: settings save, profile save, theme upload, end of a shot, shot notes.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
const B = process.argv[2] || 'delongezzi-bench.local';
const ONLY = process.argv[3] || 'all';
const TOOLS = new URL('./', import.meta.url).pathname;
const PY = (process.env.PYTHON || 'python3');
const wait = ms => new Promise(r => setTimeout(r, ms));
const get = async (p, t = 4000) => { try { const r = await fetch(`http://${B}${p}`, { signal: AbortSignal.timeout(t) }); return { status: r.status, body: await r.text() }; } catch (e) { return { status: 0, err: String(e.name) }; } };
const json = async (p, tries = 8) => { for (let i = 0; i < tries; i++) { const r = await get(p, 8000); if (r.status === 200) { try { return JSON.parse(r.body); } catch { return { __bad: r.body.slice(0, 80) }; } } await wait(1500); } return null; };
// one reset server, port opened once (opening it resets the board, so that happens here, before the tests)
const rd = spawn(PY, [TOOLS + 'resetd.py']);
let rdWait = null; rd.stdout.on('data', d => { if (rdWait) { const f = rdWait; rdWait = null; f(String(d)); } });
await new Promise(r => { rdWait = r; });
const resetAt = async ms => { await wait(ms); await new Promise(r => { rdWait = r; rd.stdin.write('R\n'); }); };
const wsReq = (msgs, pick, timeout = 10000) => new Promise(res => { const c = new WebSocket(`ws://${B}/ws`); let done = false; const fin = v => { if (!done) { done = true; try { c.close(); } catch {} res(v); } }; setTimeout(() => fin(null), timeout); c.addEventListener('open', () => msgs.forEach(m => c.send(JSON.stringify(m)))); c.addEventListener('message', e => { const m = JSON.parse(e.data); const v = pick(m); if (v !== undefined) fin(v); }); c.addEventListener('error', () => fin(null)); });
const profiles = () => wsReq([{ tp: 'req:profiles:list', rid: 'L' }], m => (m.rid === 'L' ? m.profiles : undefined));
let base = null, fails = 0;
const backUp = async () => { const t = Date.now(); while (Date.now() - t < 60000) { const r = await get('/api/bench/state', 1500); if (r.status === 200) return Date.now() - t; await wait(500); } return null; };
const health = async label => {
  const back = await backUp();
  if (back === null) { fails++; console.log(`  FAIL ${label}: bench NOT back on Wi-Fi in 60 s`); return null; }
  await wait(6000); // let the boot settle (controller half starts at ~5 s)
  const s = await json('/api/settings'); const th = await json('/api/custom-themes', 12); const pl = await profiles();
  const idx = await get('/api/history/index.bin', 8000); const perm = await get('/api/log', 8000);
  const boot = (perm.body || '').split('\n').find(l => l.includes('BOOT #')) || '';
  const probs = [];
  if (!s || s.__bad) probs.push('settings unreadable');
  else { for (const k of ['pid', 'targetSteamTemp', 'mdnsName', 'savedScale']) if (s[k] === undefined || s[k] === '') probs.push(`settings ${k} missing`); if (base) for (const k of Object.keys(base.s)) if (!['brewNumOpacity', 'debugLeftMs', 'holidayMode', 'pickDay'].includes(k) && JSON.stringify(base.s[k]) !== JSON.stringify(s[k])) probs.push(`setting ${k} changed ${JSON.stringify(base.s[k])} -> ${JSON.stringify(s[k])}`); }
  if (!th || th.__bad || !Array.isArray(th.themes)) probs.push('theme list unreadable'); else if (base && th.themes.length < base.themes) probs.push(`themes ${base.themes} -> ${th.themes.length}`);
  if (!pl) probs.push('profile list unreadable'); else { const bad = pl.filter(p => !p.label || !Array.isArray(p.phases) || !p.phases.length); if (bad.length) probs.push(`${bad.length} broken profiles`); }
  if (idx.status !== 200) probs.push(`history index ${idx.status}`);
  if (!/coredump=0 B/.test(boot)) probs.push('crash report: ' + boot.slice(0, 90));
  if (probs.length) fails++;
  console.log(`  ${probs.length ? 'FAIL' : 'ok  '} ${label}: back in ${(back / 1000).toFixed(1)} s; profiles ${pl?.length}, themes ${th?.themes?.length}, free ${th?.free}, opacity ${s?.brewNumOpacity}${probs.length ? ' | ' + probs.join('; ') : ''}`);
  return { s, th, pl };
};
// the port opening reset the board: wait for it
{ const t = Date.now(); await wait(3000); while (Date.now() - t < 60000) { if ((await get('/api/bench/state', 1500)).status === 200) break; await wait(500); } await wait(8000); }
// baseline
{ const s = await json('/api/settings'); const th = await json('/api/custom-themes', 12); const pl = await profiles(); base = { s, themes: th.themes.length, free: th.free, profiles: pl.length }; console.log(`baseline: profiles ${pl.length}, themes ${th.themes.length}, free ${th.free}`); }

if (ONLY === 'all' || ONLY === 'settings') {
  console.log('== settings save, reset after d ms (the machine stores settings within ~5 s)');
  for (const d of [0, 100, 400, 1000, 2500, 4000, 5000, 6000, 8000]) {
    const before = (await json('/api/settings')).brewNumOpacity; const want = before === 41 ? 42 : 41;
    await fetch(`http://${B}/api/settings`, { method: 'POST', body: new URLSearchParams({ brewNumOpacity: String(want) }) }).catch(() => {});
    await resetAt(d);
    const h = await health(`settings d=${d}`);
    if (h?.s) console.log(`     value after: ${h.s.brewNumOpacity} (${h.s.brewNumOpacity === want ? 'new kept' : h.s.brewNumOpacity === before ? 'old (save lost)' : 'OTHER!'})`);
  }
}
if (ONLY === 'all' || ONLY === 'profile') {
  console.log('== profile save, reset after d ms');
  const src = (await profiles())[0];
  for (const [i, d] of [0, 20, 60, 120, 250, 500, 1000].entries()) {
    const copy = { ...src, label: `RESET TEST ${i}` }; delete copy.id;
    const c = new WebSocket(`ws://${B}/ws`); await new Promise(r => c.addEventListener('open', r));
    c.send(JSON.stringify({ tp: 'req:profiles:save', profile: copy, rid: 'S' })); await resetAt(d); try { c.close(); } catch {}
    const h = await health(`profile d=${d}`);
    const p = h?.pl?.find(x => x.label === `RESET TEST ${i}`);
    console.log(`     profile after: ${p ? 'there, ' + (p.phases?.length === src.phases.length ? 'complete' : 'INCOMPLETE ' + p.phases?.length + '/' + src.phases.length + ' steps') : 'not there (save lost)'}`);
  }
  const pl = await profiles();
  for (const p of pl.filter(x => /^RESET TEST/.test(x.label))) await wsReq([{ tp: 'req:profiles:delete', id: p.id, rid: 'D' }], m => (m.rid === 'D' ? 1 : undefined));
}
if (ONLY === 'all' || ONLY === 'theme') {
  console.log('== theme picture upload (~0.9 MB, ~20 s), reset after d ms');
  for (const d of [500, 3000, 8000, 15000]) {
    const up = spawn('curl', ['-s', '-m', '60', '-o', '/dev/null', '-F', `file=@${TOOLS}fill_900k.webp;type=image/webp;filename=page.webp`, `http://${B}/api/custom-theme-file?id=ubenchreset`]);
    await resetAt(d); up.kill();
    await health(`theme upload d=${d}`);
    await fetch(`http://${B}/api/custom-theme-delete?id=ubenchreset`, { method: 'POST' }).catch(() => {});
    await wait(4000);
    const th = await json('/api/custom-themes', 12);
    console.log(`     after deleting the half upload: free ${th?.free} (baseline ${base.free}, diff ${th ? th.free - base.free : '?'} B)`);
  }
}
if (ONLY === 'all' || ONLY === 'shot') {
  console.log('== end of a shot (history being written), reset at the end +- ');
  const pl = await profiles(); const soup = pl.find(p => p.label === 'Soup Pro Beta');
  await wsReq([{ tp: 'req:profiles:select', id: soup.id, rid: 'P' }], m => (m.rid === 'P' ? 1 : undefined));
  for (const d of [-500, 200, 600, 1500, 3000]) {
    const idx0 = (await get('/api/history/index.bin', 8000)).body?.length;
    const c = new WebSocket(`ws://${B}/ws`); let st = null; c.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.tp === 'evt:status') st = m; });
    await new Promise(r => c.addEventListener('open', r));
    c.send(JSON.stringify({ tp: 'req:change-mode', mode: 1, rid: 'm' }));
    for (let i = 0; i < 150 && !(st && st.ct >= st.tt - 1.5); i++) await wait(1000);
    c.send(JSON.stringify({ tp: 'req:process:activate', rid: 'a' }));
    let started = false, endAt = null; const t = Date.now();
    while (Date.now() - t < 90000) { await wait(100); if (st?.process?.a) started = true; if (started && !st?.process?.a) { endAt = Date.now(); break; } if (started && d < 0 && st?.process?.l === 'YeeYee' && (Date.now() - t) > 29500) { endAt = Date.now() - d; break; } }
    const waitMore = d < 0 ? 0 : d; await resetAt(waitMore); try { c.close(); } catch {}
    const h = await health(`shot end ${d > 0 ? '+' : ''}${d} ms`);
    const idx1 = (await get('/api/history/index.bin', 8000)).body?.length;
    const recent = await get('/api/history/recent.bin?limit=3', 8000);
    console.log(`     history index ${idx0} -> ${idx1} B, recent list ${recent.status} ${recent.body?.length} B`);
  }
}
if (ONLY === 'all' || ONLY === 'notes') {
  console.log('== shot notes save, reset after d ms');
  for (const [i, d] of [0, 30, 100, 300].entries()) {
    const c = new WebSocket(`ws://${B}/ws`); await new Promise(r => c.addEventListener('open', r));
    c.send(JSON.stringify({ tp: 'req:history:notes:save', id: '56', notes: { rating: (i % 5) + 1, beans: `RESET ${i}`, notes: 'x'.repeat(400) }, rid: 'N' }));
    await resetAt(d); try { c.close(); } catch {}
    await health(`notes d=${d}`);
    const n = await wsReq([{ tp: 'req:history:notes:get', id: '56', rid: 'G' }], m => (m.rid === 'G' ? m : undefined));
    console.log(`     notes after: ${n ? JSON.stringify(n.notes || null).slice(0, 60) : 'NO ANSWER'}`);
  }
}
console.log(`done: ${fails} FAIL`);
rd.stdin.end(); await wait(500);
process.exit(0);
