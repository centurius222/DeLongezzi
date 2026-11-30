// Bench overheat test (test-only build): shutdown at 100 C, Steam mode heats the fake boiler past it.
// Restores the spare's shutdown temperature (160) and Standby at the end.
const U = 'http://delongezzi-bench.local';
const wait = ms => new Promise(r => setTimeout(r, ms));
const post = body => fetch(U + '/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
const setting = async k => (await (await fetch(U + '/api/settings', { cache: 'no-store' })).json())[k];
for (let i = 0; i < 90; i++) { try { if ((await fetch(U + '/', { signal: AbortSignal.timeout(3000) })).ok) break; } catch {} await wait(2000); }
await wait(20000);
const before = await setting('shutdownTemp');
let last = null;
const ws = new WebSocket('ws://delongezzi-bench.local/ws');
ws.onmessage = e => { try { const m = JSON.parse(e.data); if (m.tp === 'evt:status') last = m; } catch {} };
await new Promise(r => (ws.onopen = r));
await wait(3000);
try {
  await post('shutdownTemp=100'); await wait(1500);
  console.log('shutdown temperature now:', await setting('shutdownTemp'), '(was', before + ')', '| start: temp', last?.ct, 'err', last?.err, 'hf', last?.hf);
  ws.send(JSON.stringify({ tp: 'req:change-mode', mode: 2 })); // Steam
  await wait(3000);
  console.log('mode', last?.m, '| target', last?.tt);
  const t0 = Date.now(); let stop = null;
  while (Date.now() - t0 < 540000) {
    await wait(2000);
    const s = Math.round((Date.now() - t0) / 1000);
    if (s % 30 < 2) console.log(`  ${s} s: temp ${(last?.ct ?? 0).toFixed(1)} | heater ${last?.hp} | err ${last?.err} | hf ${last?.hf}`);
    if (!stop && last?.err === 4) stop = { s, temp: last.ct, hf: last.hf, heater: last.hp };
    if (stop && s > stop.s + 12) break;
  }
  console.log('safety stop:', JSON.stringify(stop));
  console.log('12 s later: temp', last?.ct, '| heater', last?.hp, '| err', last?.err, '| hf', last?.hf, '| mode', last?.m);
  const d = await (await fetch(U + '/api/diagnostics', { cache: 'no-store' })).json();
  console.log('Diagnostics: temperature', d.max31865?.temperature?.toFixed?.(1), '| controller error code', d.actuators?.errorCode, '| heater duty', d.actuators?.heaterDuty);
} finally {
  await post(`shutdownTemp=${before}`); await wait(1000);
  ws.send(JSON.stringify({ tp: 'req:change-mode', mode: 0 }));
  console.log('restored: shutdown temperature', await setting('shutdownTemp'));
  process.exit(0);
}
