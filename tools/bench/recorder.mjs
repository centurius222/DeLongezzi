// Bench recorder: every 10 s the snapshot + model state + status (with how long each answer took),
// every 60 s the warnings/errors log, every 5 min the permanent log. Stops after HOURS or when STOP exists.
import fs from 'node:fs';
const [B, outDir, hours] = [process.argv[2], process.argv[3], Number(process.argv[4] || 4)];
fs.mkdirSync(outDir, { recursive: true });
const t0 = Date.now();
const get = async (path, timeout = 8000) => {
  const s = Date.now();
  try {
    const r = await fetch(`http://${B}${path}`, { signal: AbortSignal.timeout(timeout) });
    const body = await r.text();
    return { ok: r.ok, status: r.status, ms: Date.now() - s, body };
  } catch (e) { return { ok: false, status: 0, ms: Date.now() - s, err: String(e.name || e) }; }
};
let n = 0, lastUptime = null;
while (Date.now() - t0 < hours * 3600e3 && !fs.existsSync(`${outDir}/STOP`)) {
  const [snap, state, status] = await Promise.all([get('/api/bench/snap'), get('/api/bench/state'), get('/api/status')]);
  const row = { t: new Date().toISOString(), snapMs: snap.ms, stateMs: state.ms, statusMs: status.ms, errs: [snap, state, status].filter(x => !x.ok).map(x => x.status || x.err) };
  try { Object.assign(row, { snap: JSON.parse(snap.body) }); } catch {}
  try { Object.assign(row, { state: JSON.parse(state.body) }); } catch {}
  try { Object.assign(row, { status: JSON.parse(status.body) }); } catch {}
  const up = row.snap?.uptime;
  if (up != null && lastUptime != null && up < lastUptime) row.RESTART = true;
  if (up != null) lastUptime = up;
  fs.appendFileSync(`${outDir}/samples.jsonl`, JSON.stringify(row) + '\n');
  if (n % 6 === 0) { const l = await get('/api/bench/log'); if (l.ok) fs.writeFileSync(`${outDir}/benchlog.txt`, l.body); }
  if (n % 30 === 0) { const l = await get('/api/log', 15000); if (l.ok) fs.writeFileSync(`${outDir}/permlog.txt`, l.body); }
  n++;
  await new Promise(r => setTimeout(r, 10000));
}
console.log('recorder done, samples', n);
