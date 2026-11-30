// Bench: what do the bad values the Settings form accepts actually do? Steam 1000 C; PID "abc"; a profile
// with temperature NaN, 1e9 bar and a negative step time. Settings back from the export at the end.
import fs from 'node:fs';
const B = process.argv[2] || 'delongezzi-bench.local';
const DIR = new URL('../', import.meta.url).pathname;
const wait = ms => new Promise(r => setTimeout(r, ms));
let st = null;
const statusNow = () => new Promise(res => { const c = new WebSocket(`ws://${B}/ws`); const t = setTimeout(() => { try { c.close(); } catch {} res(st); }, 5000); c.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.tp === 'evt:status') { clearTimeout(t); st = m; c.close(); res(m); } }); });
const send = msgs => new Promise(res => { const c = new WebSocket(`ws://${B}/ws`); const ans = []; c.addEventListener('open', () => msgs.forEach(m => c.send(JSON.stringify(m)))); c.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.rid) ans.push(m); }); setTimeout(() => { c.close(); res(ans); }, 2500); });
const bench = async () => (await fetch(`http://${B}/api/bench/state`)).json();
const post = form => fetch(`http://${B}/api/settings`, { method: 'POST', body: new URLSearchParams(form) });
// 1) steam 1000
await post({ targetSteamTemp: '1000' });
console.log('saved steam target:', (await (await fetch(`http://${B}/api/settings`)).json()).targetSteamTemp);
await send([{ tp: 'req:change-mode', mode: 2, rid: 'm' }]);
let t = Date.now(), maxB = 0;
while (Date.now() - t < 180000) { await wait(3000); const b = await bench(); const s = await statusNow(); maxB = Math.max(maxB, b.boiler); if (s.err || b.boiler > 170) break; }
let s = await statusNow(); let b = await bench();
console.log(`steam 1000: status target ${s.tt}, highest boiler ${maxB.toFixed(1)} C, error ${s.err}, mode ${s.m}, heater ${b.heater} after ${Math.round((Date.now() - t) / 1000)} s`);
const exp = fs.readFileSync(DIR + 'bench-settings-export.json', 'utf8');
const putBack = async () => { await fetch(`http://${B}/api/settings-import`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: exp }); await wait(20000); };
await putBack(); // restart clears the error too
// 2) PID "abc"
await post({ pid: 'abc' });
console.log('saved pid:', (await (await fetch(`http://${B}/api/settings`)).json()).pid);
await send([{ tp: 'req:change-mode', mode: 1, rid: 'm' }]);
const b0 = await bench(); await wait(60000); const b1 = await bench(); s = await statusNow();
console.log(`pid "abc" in Brew for 60 s: boiler ${b0.boiler.toFixed(1)} -> ${b1.boiler.toFixed(1)} C (target ${s.tt}), error ${s.err}`);
await send([{ tp: 'req:change-mode', mode: 0, rid: 'm' }]);
await putBack();
// 3) the bad profile
const prof = { label: 'BENCH bad values', type: 'pro', temperature: 'NaN', phases: [{ name: 'neg', phase: 'brew', duration: -5, pump: { target: 'pressure', pressure: 1e9, flow: -1 } }, { name: 'big', phase: 'brew', duration: 20, pump: { target: 'pressure', pressure: 1e9, flow: 0 } }] };
const sv = (await send([{ tp: 'req:profiles:save', profile: prof, rid: 'S' }]))[0];
console.log('saved bad profile:', sv?.error || sv?.profile?.id, '| temperature stored as', sv?.profile?.temperature, '| step 1 duration', sv?.profile?.phases?.[0]?.duration);
await send([{ tp: 'req:profiles:select', id: sv.profile.id, rid: 'P' }, { tp: 'req:change-mode', mode: 1, rid: 'm' }]);
await wait(3000); s = await statusNow(); console.log('selected; brew target shown', s.tt);
for (let i = 0; i < 60 && !(s && s.ct >= (s.tt || 93) - 2); i++) { await wait(1000); s = await statusNow(); }
await send([{ tp: 'req:process:activate', rid: 'a' }]);
t = Date.now(); let maxP = 0, maxPow = 0, phases = new Set();
while (Date.now() - t < 40000) { await wait(1000); s = await statusNow(); b = await bench(); maxP = Math.max(maxP, b.pressure); maxPow = Math.max(maxPow, b.pumpPower); if (s.process?.l) phases.add(s.process.l); if (i0(s)) break; }
function i0(x) { return x && x.process && !x.process.a && Date.now() - t > 3000; }
console.log(`bad profile shot: phases ${[...phases].join(' > ')}, highest pressure ${maxP.toFixed(1)} bar, pump ${maxPow}%, temp target ${s.tt}, error ${s.err}, ran ${Math.round((Date.now() - t) / 1000)} s`);
await send([{ tp: 'req:process:deactivate', rid: 'd' }, { tp: 'req:process:clear', rid: 'c' }, { tp: 'req:profiles:delete', id: sv.profile.id, rid: 'x' }]);
await putBack();
console.log('settings put back'); process.exit(0);
