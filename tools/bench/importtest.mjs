// Bench settings export -> change two settings -> import the export -> after the restart the two are
// back and nothing else changed. The export holds the Wi-Fi password: kept in bench-data only, never printed.
import fs from 'node:fs';
const B = process.argv[2] || 'delongezzi-bench.local';
const dir = new URL('../', import.meta.url).pathname;
const wait = ms => new Promise(r => setTimeout(r, ms));
const settings = async () => (await fetch(`http://${B}/api/settings`)).json();
const exp = await (await fetch(`http://${B}/api/settings-export`)).text();
fs.writeFileSync(dir + 'bench-settings-export.json', exp);
const before = await settings();
console.log('export', exp.length, 'B, format', JSON.parse(exp).format, '| keys in settings', Object.keys(before).length);
await fetch(`http://${B}/api/settings`, { method: 'POST', body: new URLSearchParams({ brewNumOpacity: '50', chartTimerOpacity: '20' }) });
const changed = await settings();
console.log('changed: brewNumOpacity', changed.brewNumOpacity, 'chartTimerOpacity', changed.chartTimerOpacity);
const up0 = (await (await fetch(`http://${B}/api/bench/state`)).json()).uptime;
const r = await fetch(`http://${B}/api/settings-import`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: exp });
console.log('import', r.status, await r.text());
let after = null;
for (let i = 0; i < 60; i++) { await wait(2000); try { const st = await (await fetch(`http://${B}/api/bench/state`, { signal: AbortSignal.timeout(2000) })).json(); if (st.uptime < up0) { await wait(4000); after = await settings(); console.log('restarted, uptime', st.uptime); break; } } catch {} }
if (!after) { console.log('NO RESTART SEEN'); process.exit(1); }
const diff = Object.keys(before).filter(k => !/pass/i.test(k) && JSON.stringify(before[k]) !== JSON.stringify(after[k]));
console.log('after import: brewNumOpacity', after.brewNumOpacity, 'chartTimerOpacity', after.chartTimerOpacity, '| keys different from before the change:', diff.length ? diff.map(k => `${k}: ${JSON.stringify(before[k])} -> ${JSON.stringify(after[k])}`).join(', ') : 'none');
process.exit(0);
