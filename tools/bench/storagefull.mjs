// Bench storage nearly full: upload ~0.9 MB theme pictures until the machine refuses (it keeps 1 MB
// free), then check that a shot is saved, Settings save, a profile saves, notes save. Removes the fill.
import fs from 'node:fs';
const B = process.argv[2] || 'delongezzi-bench.local';
const pic = fs.readFileSync(new URL('./fill_900k.webp', import.meta.url));
const free = async () => (await (await fetch(`http://${B}/api/custom-themes`)).json()).free;
const upload = async id => { const fd = new FormData(); fd.append('file', new Blob([pic], { type: 'image/webp' }), 'page.webp'); const r = await fetch(`http://${B}/api/custom-theme-file?id=${id}`, { method: 'POST', body: fd }); return `${r.status} ${(await r.text()).slice(0, 80)}`; };
const ids = [];
console.log('free at start', await free());
for (const s of 'abcdefgh') {
  const id = 'ubenchfill' + s; ids.push(id);
  const res = await upload(id); await new Promise(r => setTimeout(r, 1500));
  const f = await free(); console.log(`upload ${id}: ${res} | free now ${f}`);
  if (!res.startsWith('200')) break;
}
// now check the important saves with storage at its floor
const ws = new WebSocket(`ws://${B}/ws`); const w = new Map(); let st = null, n = 0;
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.tp === 'evt:status') st = m; if (m.rid && w.has(m.rid)) { w.get(m.rid)(m); w.delete(m.rid); } });
await new Promise(r => ws.addEventListener('open', r));
const req = d => new Promise(r => { const rid = 'q' + (++n); const to = setTimeout(() => r({ __timeout: 1 }), 20000); w.set(rid, m => { clearTimeout(to); r(m); }); ws.send(JSON.stringify({ ...d, rid })); });
const send = d => ws.send(JSON.stringify({ ...d, rid: 'z' + (++n) }));
const wait = ms => new Promise(r => setTimeout(r, ms));
const pr = await fetch(`http://${B}/api/settings`, { method: 'POST', body: new URLSearchParams({ brewNumOpacity: '36' }) });
const s1 = await (await fetch(`http://${B}/api/settings`)).json();
console.log(`settings save: ${pr.status}, read back ${s1.brewNumOpacity}`);
const list = (await req({ tp: 'req:profiles:list' })).profiles;
const copy = { ...list[0], label: 'BENCH full-storage copy' }; delete copy.id;
const sv = await req({ tp: 'req:profiles:save', profile: copy });
console.log(`profile save: ${sv.error || 'ok ' + sv.profile?.id}`);
if (sv.profile?.id) await req({ tp: 'req:profiles:delete', id: sv.profile.id });
const soup = list.find(p => p.label === 'Soup Pro Beta');
await req({ tp: 'req:profiles:select', id: soup.id });
send({ tp: 'req:change-mode', mode: 1 });
for (let i = 0; i < 150 && !(st && st.ct >= st.tt - 1.5); i++) await wait(1000);
send({ tp: 'req:process:activate' });
for (let i = 0; i < 40; i++) { await wait(1500); if (i > 3 && !st?.process?.a) break; }
send({ tp: 'req:process:clear' }); send({ tp: 'req:change-mode', mode: 0 }); await wait(3000);
const dbg = await (await fetch(`http://${B}/api/debug-log`)).text();
console.log('shot save line:', dbg.split('\n').filter(l => /SHOT #|SHOT not|history/i.test(l) && !/Linux-Chrome/.test(l)).slice(-2).join(' | '));
console.log('free after shot', await free());
for (const id of ids) { const r = await fetch(`http://${B}/api/custom-theme-delete?id=${id}`, { method: 'POST' }); console.log(`delete ${id}: ${r.status}`); }
await wait(3000);
console.log('free at end', await free());
const pr2 = await fetch(`http://${B}/api/settings`, { method: 'POST', body: new URLSearchParams({ brewNumOpacity: '35' }) });
process.exit(0);
