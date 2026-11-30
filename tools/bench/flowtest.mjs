import fs from 'node:fs';
const src = JSON.parse(fs.readFileSync((process.env.OUT || '.') + '/machine-profiles.json')).find(p => p.id === 'od2hGCoLRH');
const prof = structuredClone(src); delete prof.id; delete prof.selected;
prof.label = '70 Grams (bench, 30 s)'; prof.phases[0].stopBy = 'time'; prof.phases[0].duration = 30;
const ws = new WebSocket('ws://delongezzi-bench.local/ws');
let rid = 0; const pending = {};
const req = m => new Promise(res => { const id = 'r' + (++rid); pending[id] = res; ws.send(JSON.stringify({ ...m, rid: id })); });
const rows = []; let t0 = 0, last = -1;
ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; }
  if (m.rid && pending[m.rid]) { pending[m.rid](m); delete pending[m.rid]; }
  if (m.tp === 'evt:status' && t0) { const s = Math.floor((Date.now() - t0) / 1000);
    if (s !== last) { last = s; const pr = m.process || {}; rows.push(`${String(s).padStart(3)}s  mode ${m.m}  phase ${pr.s ?? '-'}/${pr.l ?? '-'}  active ${pr.a ?? '-'}  pt ${(+m.pt).toFixed(1)}  pr ${(+m.pr).toFixed(2)}  pw ${(+m.pw).toFixed(0)}  fl ${(+m.fl).toFixed(2)}`); } } };
await new Promise(r => ws.onopen = r);
const saved = await req({ tp: 'req:profiles:save', profile: prof }); const id = saved.profile?.id;
console.log('saved bench profile id', id);
await req({ tp: 'req:profiles:select', id });
ws.send(JSON.stringify({ tp: 'req:change-mode', mode: 1 }));
await new Promise(r => setTimeout(r, 1500));
t0 = Date.now(); ws.send(JSON.stringify({ tp: 'req:process:activate' }));
await new Promise(r => setTimeout(r, 34000));
ws.send(JSON.stringify({ tp: 'req:process:deactivate' })); ws.send(JSON.stringify({ tp: 'req:change-mode', mode: 0 }));
await new Promise(r => setTimeout(r, 1000));
console.log(rows.join('\n')); process.exit(0);
