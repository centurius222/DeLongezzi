// Bench overheat test: room 175 C, watch the fake boiler pass the shutdown temperature, check the stop + Health.
const U = 'http://delongezzi-bench.local';
const wait = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 90; i++) { try { if ((await fetch(U + '/', { signal: AbortSignal.timeout(3000) })).ok) break; } catch {} await wait(2000); }
await wait(20000);
const settings = await (await fetch(U + '/api/settings', { cache: 'no-store' })).json();
console.log('shutdown temperature setting:', settings.shutdownTemp, '| heat-up check:', settings.heatUpCheck);
let last = null;
const ws = new WebSocket('ws://delongezzi-bench.local/ws');
ws.onmessage = e => { try { const m = JSON.parse(e.data); if (m.tp === 'evt:status') last = m; } catch {} };
await wait(4000);
const state = async () => { try { return await (await fetch(U + '/api/bench/state', { cache: 'no-store' })).json(); } catch { return null; } };
const st0 = await state();
console.log('before: status temp', last?.ct, '| err', last?.err, '| hf', last?.hf, '| bench', JSON.stringify(st0).slice(0, 160));
await fetch(U + '/api/bench/set?room=175');
const t0 = Date.now(); let crossed = null, stopped = null;
while (Date.now() - t0 < 900000) {
  await wait(3000);
  const t = last?.ct ?? 0;
  if (!crossed && t > settings.shutdownTemp) crossed = { s: Math.round((Date.now() - t0) / 1000), t };
  if (!stopped && last?.err === 4) { stopped = { s: Math.round((Date.now() - t0) / 1000), t, hf: last.hf }; }
  if (stopped && Date.now() - t0 > (stopped.s + 12) * 1000) break;
  if (((Date.now() - t0) / 1000) % 60 < 3) console.log(`  ${Math.round((Date.now() - t0) / 1000)} s: temp ${t.toFixed(1)} | err ${last?.err} | hf ${last?.hf} | heater ${last?.hp}`);
}
console.log('crossed shutdown temperature:', JSON.stringify(crossed));
console.log('safety stop seen:', JSON.stringify(stopped));
console.log('now: temp', last?.ct, '| err', last?.err, '| hf', last?.hf, '| heater power', last?.hp);
const diag = await (await fetch(U + '/api/diagnostics', { cache: 'no-store' })).json();
console.log('Diagnostics: temperature', diag.max31865?.temperature, '| controller error code', diag.actuators?.errorCode, '| heater duty', diag.actuators?.heaterDuty);
process.exit(0);
