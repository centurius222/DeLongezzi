// Bench with the PC test scale connected: weight-stopped profiles, Manual STOP AT, the scale dropping
// and going silent mid-shot. One line per run with where it stopped.
const B = process.argv[2] || 'delongezzi-bench.local';
const SCALE = 'http://127.0.0.1:18790';
const ws = new WebSocket(`ws://${B}/ws`);
const waiters = new Map(); let st = null;
ws.addEventListener('message', e => {
  let m; try { m = JSON.parse(e.data); } catch { return; }
  if (m.tp === 'evt:status') { st = m; return; }
  if (m.rid && waiters.has(m.rid)) { waiters.get(m.rid)(m); waiters.delete(m.rid); }
});
let n = 0;
const req = d => new Promise(r => { const rid = 't' + (++n); const t = setTimeout(() => r({ __timeout: 1 }), 30000); waiters.set(rid, m => { clearTimeout(t); r(m); }); ws.send(JSON.stringify({ ...d, rid })); });
const send = d => ws.send(JSON.stringify({ ...d, rid: 'y' + (++n) }));
const wait = ms => new Promise(r => setTimeout(r, ms));
const get = async u => (await fetch(u)).json();
const heat = async mode => { send({ tp: 'req:change-mode', mode }); const t = Date.now(); await wait(1500); while (Date.now() - t < 200000 && !(st && st.tt > 0 && st.ct >= st.tt - 1.5)) await wait(1000); };
const scaleOk = async () => (await get(`http://${B}/api/scales/info`)).connected;
const run = async (name, maxS, during = null) => {
  await fetch(`http://${B}/api/bench/set?cup=0`); await wait(1500);
  const t = Date.now(); let started = false, wMax = 0, phases = new Set(), did = false;
  send({ tp: 'req:process:activate' });
  while (Date.now() - t < maxS * 1000) {
    await wait(500);
    const a = !!st?.process?.a; if (a) started = true;
    wMax = Math.max(wMax, st?.cw ?? 0); if (st?.process?.l) phases.add(st.process.l);
    if (during && !did && Date.now() - t > during.at * 1000) { did = true; console.log(`  ${during.what}: ${JSON.stringify(await get(SCALE + during.url)).slice(0, 60)}`); }
    if (started && !a) break;
  }
  const ended = started && !st?.process?.a; const secs = Math.round((Date.now() - t) / 1000);
  const cupNow = (await get(`http://${B}/api/bench/state`)).cup;
  send({ tp: 'req:process:deactivate' }); await wait(800); send({ tp: 'req:process:clear' }); await wait(500);
  console.log(`${name}: ${ended ? 'ended by itself' : started ? 'STOPPED by test at ' + maxS + ' s' : 'NEVER STARTED'} after ${secs} s, scale max ${wMax.toFixed(1)} g, cup ${cupNow} g, scale connected now ${await scaleOk()}, phases: ${[...phases].join(' > ')}`);
};
ws.addEventListener('open', async () => {
  await wait(1500);
  const list = (await req({ tp: 'req:profiles:list', minimal: true })).profiles;
  const selected = st?.puid;
  for (const label of ['Medium 18g 1:2', 'Cremina Lever']) {
    const p = list.find(x => x.label === label);
    await req({ tp: 'req:profiles:select', id: p.id }); await heat(1);
    await run(`"${label}" with the scale (should stop at its weight)`, 150);
  }
  // scale drops mid-shot (Bluetooth adapter off 3 s)
  const p = list.find(x => x.label === 'Medium 18g 1:2');
  await req({ tp: 'req:profiles:select', id: p.id }); await heat(1);
  await run('"Medium 18g 1:2", scale DROPS at 12 s', 150, { at: 12, what: 'drop', url: '/drop' });
  for (let i = 0; i < 30 && !(await scaleOk()); i++) await wait(2000);
  console.log('  scale back:', await scaleOk());
  // scale goes silent mid-shot (connected, no weights for 20 s)
  await heat(1);
  await run('"Medium 18g 1:2", scale SILENT 20 s at 12 s', 150, { at: 12, what: 'mute', url: '/mute?s=20' });
  for (let i = 0; i < 30 && !(await scaleOk()); i++) await wait(2000);
  console.log('  scale back:', await scaleOk());
  await req({ tp: 'req:profiles:select', id: selected });
  // Manual STOP AT 30 g
  send({ tp: 'req:manual-weight', weight: 30 }); await heat(5);
  await run('Manual STOP AT 30 g', 90);
  send({ tp: 'req:manual-weight', weight: 0 });
  send({ tp: 'req:change-mode', mode: 1 }); await wait(1500);
  console.log('end: mode', st?.m, 'profile', st?.p);
  process.exit(0);
});
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 2400000);
