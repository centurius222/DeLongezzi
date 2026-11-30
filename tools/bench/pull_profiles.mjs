// The machine's profiles (WebSocket list, read only) as data/p/<id>.json, pretty like the repo's files.
import fs from 'node:fs';
const [M, OUT] = [process.argv[2], process.argv[3]];
fs.mkdirSync(OUT, { recursive: false });
const ws = new WebSocket(`ws://${M}/ws`);
ws.addEventListener('open', () => ws.send(JSON.stringify({ tp: 'req:profiles:list', rid: 'L' })));
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data); if (m.rid !== 'L') return;
  for (const p of m.profiles) fs.writeFileSync(`${OUT}/${p.id}.json`, JSON.stringify(p, null, 2) + '\n');
  console.log(`profiles: ${m.profiles.length} -> ${m.profiles.map(p => p.id + ' (' + p.label + ')').join(', ')}`);
  process.exit(0);
});
setTimeout(() => { console.log('FAILED: no answer'); process.exit(1); }, 20000);
