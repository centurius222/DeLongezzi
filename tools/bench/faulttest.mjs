// Bench: boiler sensor fault while heating in Brew mode -> heater off, error shown, stays off after the
// sensor is back (needs a restart, by design); then the bench is restarted by the caller.
const B = process.argv[2] || 'delongezzi-bench.local';
const wait = ms => new Promise(r => setTimeout(r, ms));
let st = null; const evts = [];
const ws = new WebSocket(`ws://${B}/ws`);
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.tp === 'evt:status') st = m; else if (m.tp !== 'evt:changed') evts.push(m.tp + ' ' + JSON.stringify(m).slice(0, 100)); });
await new Promise(r => ws.addEventListener('open', r));
const bench = async q => (await fetch(`http://${B}/api/bench/${q}`)).json();
ws.send(JSON.stringify({ tp: 'req:change-mode', mode: 1, rid: 'm' }));
for (let i = 0; i < 40 && !(st && st.ct > 60); i++) await wait(1000);
let b0 = await bench('state');
console.log(`heating: temp ${st?.ct?.toFixed(1)} -> target ${st?.tt}, heater ${b0.heater}, err ${st?.err}`);
await bench('set?fault=1');
let off = null; const t = Date.now();
for (let i = 0; i < 30; i++) { await wait(1000); const b = await bench('state'); if (!off && b.heater === 0 && st?.err) off = Date.now() - t; if (off && i > 8) break; }
let b1 = await bench('state');
console.log(`sensor fault: error ${st?.err} after ${off} ms, heater ${b1.heater}, status temp ${st?.ct}, mode ${st?.m}`);
await bench('set?fault=0'); await wait(8000);
const b2 = await bench('state');
console.log(`sensor back: error ${st?.err}, heater ${b2.heater} (should stay off until restart), boiler ${b2.boiler}`);
ws.send(JSON.stringify({ tp: 'req:process:activate', rid: 'a' })); await wait(3000);
console.log(`start pressed while in error: running ${!!st?.process?.a}, pump ${(await bench('state')).pumpPower}`);
console.log('events:', evts.slice(-6).join(' || ') || 'none');
process.exit(0);
