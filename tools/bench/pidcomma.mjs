// Bench: the PID typed with decimal commas, the way the page would send it ("58,4, 1,0, 249" + ",1"),
// then 150 s in Brew from cold: what does the boiler do? Settings back from the export after.
import fs from 'node:fs';
const B = process.argv[2] || 'delongezzi-bench.local';
const DIR = new URL('../', import.meta.url).pathname;
const wait = ms => new Promise(r => setTimeout(r, ms));
const bench = async () => (await fetch(`http://${B}/api/bench/state`)).json();
const send = m => new Promise(r => { const c = new WebSocket(`ws://${B}/ws`); c.addEventListener('open', () => { c.send(JSON.stringify(m)); setTimeout(() => { c.close(); r(); }, 800); }); });
const run = async label => {
  await fetch(`http://${B}/api/bench/set?room=21`); 
  await send({ tp: 'req:change-mode', mode: 0, rid: 'a' }); await wait(1000);
  for (let i = 0; i < 120 && (await bench()).boiler > 30; i++) await wait(2000); // cool down first (model cools slowly)
  await send({ tp: 'req:change-mode', mode: 1, rid: 'b' });
  const pts = []; const t = Date.now();
  while (Date.now() - t < 150000) { await wait(5000); pts.push((await bench()).sensor); }
  const after60 = pts.slice(12); const max = Math.max(...pts), minLate = Math.min(...after60), maxLate = Math.max(...after60);
  console.log(`${label}: peak ${max.toFixed(1)} C (target 86), last 90 s between ${minLate.toFixed(1)} and ${maxLate.toFixed(1)} C`);
  await send({ tp: 'req:change-mode', mode: 0, rid: 'c' });
};
await run('normal PID 58.397,1.027,249.055');
await fetch(`http://${B}/api/settings`, { method: 'POST', body: new URLSearchParams({ pid: '58,4, 1,0, 249,1' }) });
console.log('saved pid now:', (await (await fetch(`http://${B}/api/settings`)).json()).pid);
await run('decimal commas "58,4, 1,0, 249" (read as 58, 4, 1, 0)');
const exp = fs.readFileSync(DIR + 'bench-settings-export.json', 'utf8');
await fetch(`http://${B}/api/settings-import`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: exp }); await wait(20000);
console.log('settings put back; pid', (await (await fetch(`http://${B}/api/settings`)).json()).pid);
process.exit(0);
