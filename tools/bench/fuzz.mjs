// Bench bad-input test: broken / huge / wrongly typed / path-tricking input to the live connection and the
// web calls. After each group: did it restart or crash, did a setting go out of range, are files intact.
// Never touches Wi-Fi fields. Settings are put back from bench-settings-export.json at the end (restart).
import fs from 'node:fs';
const B = process.argv[2] || 'delongezzi-bench.local';
const DIR = new URL('../', import.meta.url).pathname;
const wait = ms => new Promise(r => setTimeout(r, ms));
const get = async (p, o = {}, t = 6000) => { try { const r = await fetch(`http://${B}${p}`, { ...o, signal: AbortSignal.timeout(t) }); return { status: r.status, body: await r.text() }; } catch (e) { return { status: 0, body: String(e.name) }; } };
const post = (p, form) => get(p, { method: 'POST', body: new URLSearchParams(form) });
const uptime = async () => { try { return JSON.parse((await get('/api/bench/state')).body).uptime; } catch { return null; } };
let fails = 0, lastUp = await uptime();
const check = async group => {
  await wait(2500);
  let up = null; for (let i = 0; i < 40 && up === null; i++) { up = await uptime(); if (up === null) await wait(1000); }
  const perm = await get('/api/log'); const boot = (perm.body.match(/BOOT #\d+ [^\n]*/) || [''])[0];
  const s = JSON.parse((await get('/api/settings')).body || '{}');
  const probs = [];
  if (up === null) probs.push('NOT BACK');
  else if (lastUp !== null && up < lastUp) probs.push(`RESTARTED (${boot})`);
  const pid = String(s.pid || '').split(',').map(Number);
  if (pid.length < 3 || pid.some(x => !Number.isFinite(x))) probs.push(`pid now "${s.pid}"`);
  for (const [k, lo, hi] of [['targetSteamTemp', 0, 170], ['targetWaterTemp', 0, 170], ['brewNumOpacity', 0, 100]]) if (s[k] !== undefined && !(s[k] >= lo && s[k] <= hi)) probs.push(`${k}=${s[k]}`);
  if (probs.length) fails++;
  console.log(`${probs.length ? 'FAIL' : 'ok  '} ${group}${probs.length ? ': ' + probs.join('; ') : ''} (uptime ${up})`);
  lastUp = up;
};
const wsSend = async (frames, waitMs = 1500) => {
  const c = new WebSocket(`ws://${B}/ws`); const answers = [];
  c.addEventListener('message', e => { try { const m = JSON.parse(e.data); if (m.tp && m.tp !== 'evt:status') answers.push(m.tp + (m.error ? ' error=' + m.error : '') + (m.msg ? ' msg=' + m.msg : '')); } catch {} });
  const ok = await new Promise(r => { c.addEventListener('open', () => r(true)); c.addEventListener('error', () => r(false)); setTimeout(() => r(false), 5000); });
  if (!ok) return ['(could not connect)'];
  for (const f of frames) { try { c.send(typeof f === 'string' ? f : JSON.stringify(f)); } catch (e) { answers.push('send failed'); } await wait(60); }
  await wait(waitMs); try { c.close(); } catch {}
  return answers;
};
const show = (name, a) => console.log(`     ${name}: ${[...new Set(a)].slice(0, 6).join(' | ') || 'no answer'}`);

show('broken frames', await wsSend(['{', 'null', '[]', '"x"', '{"tp":5}', '{"rid":"1"}', '{"tp":"req:nonsense","rid":"2"}', '\u0000\u0001', '{"tp":"req:change-mode","mode":"abc"}']));
await check('A broken/unknown frames');
show('huge frames', await wsSend(['{"tp":"req:log-note","note":"' + 'x'.repeat(70000) + '"}', '{"tp":"req:profiles:list","rid":"' + 'y'.repeat(20000) + '"}'], 3000));
await check('B huge frames (70 KB, 20 KB)');
show('modes', await wsSend([{ tp: 'req:change-mode', mode: 99, rid: 'm1' }, { tp: 'req:change-mode', mode: -1, rid: 'm2' }, { tp: 'req:change-mode', mode: 2.5, rid: 'm3' }, { tp: 'req:change-mode', mode: 1e12, rid: 'm4' }, { tp: 'req:change-mode', mode: 0, rid: 'm5' }]));
await check('C mode 99 / -1 / 2.5 / 1e12');
show('manual values', await wsSend([{ tp: 'req:manual-pressure', pressure: 1e9 }, { tp: 'req:manual-pressure', pressure: -5 }, { tp: 'req:manual-pressure', pressure: 'NaN' }, { tp: 'req:manual-weight', weight: -1 }, { tp: 'req:manual-weight', weight: 1e9 }, { tp: 'req:manual-weight', weight: 'x' }, { tp: 'req:change-brew-target', target: 1e9 }, { tp: 'req:raise-temp' }]));
const st = await new Promise(r => { const c = new WebSocket(`ws://${B}/ws`); c.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.tp === 'evt:status') { c.close(); r(m); } }); });
console.log(`     status after: manual pressure ${st.mp}, manual weight ${st.mw}, target ${st.tt}`);
await check('D manual pressure/weight/target out of range');
const big = { label: 'FUZZ ' + 'L'.repeat(5000), type: 'pro', temperature: 93, phases: Array.from({ length: 300 }, (_, i) => ({ name: 'p' + i, phase: 'brew', duration: 1, pump: { target: 'pressure', pressure: 9, flow: 0 } })) };
show('profiles', await wsSend([
  { tp: 'req:profiles:save', profile: big, rid: 'p1' },
  { tp: 'req:profiles:save', profile: { label: 'FUZZ nan', type: 'pro', temperature: 'NaN', phases: [{ name: 'a', phase: 'brew', duration: -5, pump: { target: 'pressure', pressure: 1e9, flow: -1 } }] }, rid: 'p2' },
  { tp: 'req:profiles:save', profile: { label: 'FUZZ deep', phases: [{ a: { b: { c: { d: { e: { f: {} } } } } } }] }, rid: 'p3' },
  { tp: 'req:profiles:delete', id: '../settings', rid: 'p4' }, { tp: 'req:profiles:delete', id: '../../dlzlog/prev1', rid: 'p5' },
  { tp: 'req:profiles:load', id: '../../settings', rid: 'p6' }, { tp: 'req:profiles:select', id: '', rid: 'p7' },
  { tp: 'req:profiles:reorder', order: 'notarray', rid: 'p8' }, { tp: 'req:profiles:reorder', order: Array(500).fill('x'), rid: 'p9' }], 4000));
await check('E profiles: 300 steps + 5 KB name, NaN/negative values, deep nesting, ../ ids');
show('history', await wsSend([
  { tp: 'req:history:notes:save', id: '../../settings', notes: { a: 1 }, rid: 'h1' }, { tp: 'req:history:notes:save', id: '56', notes: { big: 'z'.repeat(60000) }, rid: 'h2' },
  { tp: 'req:history:notes:get', id: '../../h/index', rid: 'h3' }, { tp: 'req:history:rename', id: '-1', profileId: '../x', profileName: 'q'.repeat(3000), rid: 'h4' },
  { tp: 'req:history:delete', id: '../../settings', rid: 'h5' }, { tp: 'req:history:delete', id: '0', rid: 'h6' }], 4000));
await check('F history: ../ ids, 60 KB notes, 3 KB name');
show('theme', await wsSend([{ tp: 'req:theme', holidayMode: '../../etc', rid: 't1' }, { tp: 'req:theme', holidayMode: 'u' + 'a'.repeat(300), rid: 't2' }, { tp: 'req:theme', pickDay: -1, rid: 't3' }, { tp: 'req:theme', pickDay: 1e15, rid: 't4' }, { tp: 'req:theme', plainPage: 'yes', randomTheme: 3, keepTheme: null, rid: 't5' }]));
await check('G theme: bad names, pickDay -1 / 1e15, wrong types');
for (const [name, form] of [['pid nan', { pid: 'nan,nan,nan,nan' }], ['pid text', { pid: 'abc' }], ['steam 1000', { targetSteamTemp: '1000' }], ['steam -50', { targetSteamTemp: '-50' }], ['water text', { targetWaterTemp: 'hot' }], ['opacity 999', { brewNumOpacity: '999' }], ['opacity -5', { brewNumOpacity: '-5' }], ['name 300 chars', { mdnsName: 'n'.repeat(300) }], ['empty', {}]]) {
  const r = await post('/api/settings', form); console.log(`     settings ${name}: ${r.status}`);
}
await check('H settings: NaN/text PID, steam 1000/-50, opacity 999/-5, 300-char name');
for (const p of ['/api/history/../settings.json', '/api/history/..%2f..%2fsettings.json', '/custom/../../dlzlog/prev1.txt', '/custom/..%2f..%2fbeans.json', '/vid/..%2f..%2fbeans.json/video', '/api/history/000056.slog/../../beans.json', '/' + 'a'.repeat(4000)]) {
  const r = await get(p); console.log(`     GET ${p.slice(0, 50)}: ${r.status} ${r.body.slice(0, 50).replace(/\s+/g, ' ')}`);
}
await check('I path tricks + 4 KB address');
for (const [p, form] of [['/api/custom-theme-meta?id=u..x', { meta: '{}' }], ['/api/custom-theme-meta?id=ufuzz', { meta: '{not json' }], ['/api/custom-theme-meta?id=ufuzz', { meta: 'm'.repeat(5000) }], ['/api/custom-theme-delete?id=../../ct', {}], ['/api/video-name?id=v../x', { name: 'x' }], ['/api/video-name?id=vbrew', { name: 'N'.repeat(500) }], ['/api/scales/connect', { uuid: 'u'.repeat(5000) }], ['/api/log-note', { note: 'n'.repeat(20000) }]]) {
  const r = await post(p, form); console.log(`     POST ${p.slice(0, 40)}: ${r.status} ${r.body.slice(0, 60)}`);
}
await check('J uploads/names/scale/log-note with bad ids and huge values');
for (const q of ['power=1e9&dur=100', 'power=-5&dur=100', 'power=NaN&dur=100', 'power=50&dur=-1', 'power=50&dur=99999999999']) { const r = await get('/api/test/pump?' + q); console.log(`     pump test ${q}: ${r.status} ${r.body}`); await wait(300); }
await get('/api/test/stop');
console.log(`     pump after: ${JSON.parse((await get('/api/bench/state')).body).pumpPower} %`);
await check('K pump test with bad numbers (bench fake pump)');
// clean up: profiles named FUZZ*, theme ufuzz, settings back from the export (restarts)
const pl = await new Promise(r => { const c = new WebSocket(`ws://${B}/ws`); c.addEventListener('open', () => c.send(JSON.stringify({ tp: 'req:profiles:list', minimal: true, rid: 'L' }))); c.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.rid === 'L') { c.close(); r(m.profiles); } }); });
console.log('     FUZZ profiles that got saved:', pl.filter(p => /^FUZZ/.test(p.label)).map(p => p.label.slice(0, 30) + (p.label.length > 30 ? `... (${p.label.length} chars)` : '')).join(', ') || 'none');
for (const p of pl.filter(p => /^FUZZ/.test(p.label))) await wsSend([{ tp: 'req:profiles:delete', id: p.id, rid: 'd' }], 500);
await post('/api/custom-theme-delete?id=ufuzz', {});
const exp = fs.readFileSync(DIR + 'bench-settings-export.json', 'utf8');
const ri = await get('/api/settings-import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: exp }, 15000);
console.log(`     settings put back from the export: ${ri.status} ${ri.body}`);
await wait(15000); lastUp = null; await check('cleanup');
console.log(`done: ${fails} FAIL`); process.exit(0);
