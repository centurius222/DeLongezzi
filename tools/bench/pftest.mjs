const ws = new WebSocket('ws://delongezzi-bench.local/ws');
let rid = 0; const pending = {};
const req = m => new Promise(res => { const id = 'r' + (++rid); pending[id] = res; ws.send(JSON.stringify({ ...m, rid: id })); });
const rows = []; let t0 = 0, last = -1;
ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; }
  if (m.tp && m.tp !== 'evt:status' && t0 && !m.rid) rows.push('   event ' + JSON.stringify(m).slice(0,140)); if (m.rid && pending[m.rid]) { pending[m.rid](m); delete pending[m.rid]; }
  if (m.tp === 'evt:status' && t0) { const s = Math.floor((Date.now() - t0) / 1000);
    if (s !== last && (s % 2 === 0 || s < 8)) { last = s; const pr = m.process || {};
      rows.push(`${String(s).padStart(3)}s ${String(pr.l ?? '-').padEnd(9)} pr ${(+m.pr).toFixed(2)} pw ${(+m.pw).toFixed(0).padStart(3)} | pump fl ${(+m.fl).toFixed(2)} | puck pf ${m.pf === undefined ? 'none' : (+m.pf).toFixed(2)} | tf ${m.tf ?? '-'} | bc ${m.bc} w ${(+m.bw).toFixed(1)}`); } } };
await new Promise(r => ws.onopen = r);
const list = await req({ tp: 'req:profiles:list' });
const p = (list.profiles || []).find(x => x.label === '70 Grams (bench, 30 s)');
console.log('bench profile:', p ? p.id + ' valve ' + p.phases[0].valve : 'MISSING');
await req({ tp: 'req:profiles:select', id: p.id });
ws.send(JSON.stringify({ tp: 'req:process:clear' })); ws.send(JSON.stringify({ tp: 'req:change-mode', mode: 1 }));
await new Promise(r => setTimeout(r, 1500));
t0 = Date.now(); ws.send(JSON.stringify({ tp: 'req:process:activate' }));
await new Promise(r => setTimeout(r, 38000));
ws.send(JSON.stringify({ tp: 'req:process:deactivate' })); ws.send(JSON.stringify({ tp: 'req:change-mode', mode: 0 }));
await new Promise(r => setTimeout(r, 800));
console.log(rows.join('\n')); process.exit(0);
