// Bench autotune on the fake boiler (the page's own defaults: 120 s, 6 samples, 1000 W): does it finish,
// what does it find, is the result saved; then the old PID goes back.
const B = process.argv[2] || 'delongezzi-bench.local';
const wait = ms => new Promise(r => setTimeout(r, ms));
const s0 = await (await fetch(`http://${B}/api/settings`)).json();
console.log('PID before', s0.pid);
const ws = new WebSocket(`ws://${B}/ws`); let result = null, st = null, maxT = 0;
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.tp === 'evt:status') { st = m; maxT = Math.max(maxT, m.ct || 0); } if (/autotune/.test(m.tp || '')) result = m; });
await new Promise(r => ws.addEventListener('open', r));
await wait(1000);
console.log('start: mode', st?.m, 'temp', st?.ct?.toFixed(1));
ws.send(JSON.stringify({ tp: 'req:autotune-start', time: 120, samples: 6, wattage: 1000, rid: 'a' }));
const t = Date.now();
while (!result && Date.now() - t < 420000) { await wait(5000); if ((Date.now() - t) % 60000 < 5000) console.log(`  ${Math.round((Date.now() - t) / 1000)} s: temp ${st?.ct?.toFixed(1)}, mode ${st?.m}`); }
const s1 = await (await fetch(`http://${B}/api/settings`)).json();
console.log(`result after ${Math.round((Date.now() - t) / 1000)} s: ${JSON.stringify(result)} | highest temp ${maxT.toFixed(1)} | PID saved ${s1.pid}`);
await fetch(`http://${B}/api/settings`, { method: 'POST', body: new URLSearchParams({ pid: s0.pid }) });
console.log('PID put back:', (await (await fetch(`http://${B}/api/settings`)).json()).pid);
process.exit(0);
