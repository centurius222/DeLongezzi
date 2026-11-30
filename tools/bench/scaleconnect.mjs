// Bench: scan, list, connect the PC test scale, then watch the scale weight in the status for N s.
const [B, secs] = [process.argv[2] || 'delongezzi-bench.local', Number(process.argv[3] || 30)];
const wait = ms => new Promise(r => setTimeout(r, ms));
console.log('scan', (await fetch(`http://${B}/api/scales/scan`, { method: 'POST' })).status);
let found = null;
for (let i = 0; i < 20 && !found; i++) {
  await wait(1500);
  const l = await (await fetch(`http://${B}/api/scales/list`)).json().catch(() => []);
  const arr = Array.isArray(l) ? l : l.scales || [];
  if (i % 3 === 0) console.log('list', JSON.stringify(arr).slice(0, 300));
  found = arr.find(s => (s.name || '').startsWith('WeighMyBru'));
}
if (!found) { console.log('NOT FOUND'); process.exit(1); }
console.log('found', JSON.stringify(found));
const r = await fetch(`http://${B}/api/scales/connect`, { method: 'POST', body: new URLSearchParams({ uuid: found.uuid || found.address }) });
console.log('connect', r.status);
const ws = new WebSocket(`ws://${B}/ws`); let st = null;
ws.addEventListener('message', e => { try { const m = JSON.parse(e.data); if (m.tp === 'evt:status') st = m; } catch {} });
const t = Date.now();
while (Date.now() - t < secs * 1000) {
  await wait(3000);
  const info = await (await fetch(`http://${B}/api/scales/info`)).json().catch(() => ({}));
  console.log(`${Math.round((Date.now() - t) / 1000)}s info=${JSON.stringify(info).slice(0, 160)} status bw=${st?.bw} cw=${st?.cw} bc=${st?.bc}`);
}
process.exit(0);
