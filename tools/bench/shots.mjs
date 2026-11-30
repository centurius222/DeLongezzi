// Bench: a pretend shot with every profile, then Manual, flush, steam, hot water; back to standby and
// the profile that was selected. One line per run.
const B = process.argv[2] || 'delongezzi-bench.local';
const ws = new WebSocket(`ws://${B}/ws`);
const waiters = new Map(); let st = null; const errs = new Set();
ws.addEventListener('message', e => {
  let m; try { m = JSON.parse(e.data); } catch { return; }
  if (m.tp === 'evt:status') { st = m; if (m.err) errs.add(String(m.err)); return; }
  if (m.rid && waiters.has(m.rid)) { waiters.get(m.rid)(m); waiters.delete(m.rid); }
  if (m.tp && /err|error|warn/i.test(m.tp)) console.log('  EVENT', JSON.stringify(m).slice(0, 200));
});
let n = 0;
const req = data => new Promise(res => { const rid = 's' + (++n); const t = setTimeout(() => res({ __timeout: true }), 30000); waiters.set(rid, m => { clearTimeout(t); res(m); }); ws.send(JSON.stringify({ ...data, rid })); });
const send = data => ws.send(JSON.stringify({ ...data, rid: 'x' + (++n) }));
const wait = ms => new Promise(r => setTimeout(r, ms));
const bench = async q => (await fetch(`http://${B}/api/bench/${q}`)).json();
const heat = async (mode, max = 180) => { send({ tp: 'req:change-mode', mode }); const t = Date.now(); await wait(1500); while (Date.now() - t < max * 1000 && !(st && st.tt > 0 && st.ct >= st.tt - 1.5)) await wait(1000); return Math.round((Date.now() - t) / 1000); };
const run = async (name, maxS, start = () => send({ tp: 'req:process:activate' })) => {
  await fetch(`http://${B}/api/bench/set?cup=0`);
  const t = Date.now(); let pMax = 0, tMin = 999, tMax = 0, phases = new Set(), started = false;
  start();
  while (Date.now() - t < maxS * 1000) {
    await wait(500);
    const a = !!st?.process?.a; if (a) started = true;
    pMax = Math.max(pMax, st?.pr || 0); tMin = Math.min(tMin, st?.ct ?? 999); tMax = Math.max(tMax, st?.ct ?? 0);
    if (st?.process?.l) phases.add(st.process.l);
    if (started && !a) break;
  }
  const ended = started && !st?.process?.a;
  send({ tp: 'req:process:deactivate' }); await wait(800); send({ tp: 'req:process:clear' }); await wait(500);
  const b = await bench('state');
  console.log(`${name}: ${ended ? 'ended by itself' : started ? 'STOPPED by test at ' + maxS + ' s' : 'NEVER STARTED'} after ${Math.round((Date.now() - t) / 1000)} s, max ${pMax.toFixed(1)} bar, temp ${tMin.toFixed(1)}-${tMax.toFixed(1)}, cup ${b.cup} g, phases: ${[...phases].join(' > ')}`);
};
ws.addEventListener('open', async () => {
  await wait(1500);
  const list = (await req({ tp: 'req:profiles:list', minimal: true })).profiles || [];
  const selected = st?.puid;
  console.log('profiles:', list.map(p => p.label).join(', '), '| selected', st?.p);
  for (const p of list) {
    await req({ tp: 'req:profiles:select', id: p.id }); await wait(1000);
    const h = await heat(1);
    await run(`profile "${p.label}" (heated in ${h} s)`, 150);
  }
  await req({ tp: 'req:profiles:select', id: selected });
  // Manual
  const hm = await heat(5); await run(`Manual (heated in ${hm} s)`, 20);
  // flush
  await heat(1); await run('Flush', 20, () => send({ tp: 'req:flush:start' }));
  // steam: heat to the steam target
  const hs = await heat(2, 240); console.log(`Steam: target ${st?.tt}, reached ${st?.ct?.toFixed(1)} in ${hs} s, err ${st?.err ?? ''}`);
  // hot water
  const hw = await heat(3, 240); await run(`Hot water (temp ok in ${hw} s)`, 15);
  send({ tp: 'req:change-mode', mode: 0 }); await wait(1500);
  console.log('end: mode', st?.m, 'profile', st?.p, 'errors seen', [...errs].join(',') || 'none');
  process.exit(0);
});
setTimeout(() => { console.log('TIMEOUT whole test'); process.exit(1); }, 3000000);
