// Bench function test over the page's own WebSocket and settings calls: profiles (copy, favorite,
// select, reorder, delete), theme picks, Old style dashboard, a settings save + read back.
// Prints each step with its answer time; FAIL lines for wrong answers.
const B = process.argv[2] || 'delongezzi-bench.local';
const ws = new WebSocket(`ws://${B}/ws`);
const waiters = new Map(); const events = []; let status = null;
ws.addEventListener('message', e => {
  let m; try { m = JSON.parse(e.data); } catch { return; }
  if (m.tp === 'evt:status') { status = m; return; }
  if (m.rid && waiters.has(m.rid)) { waiters.get(m.rid)(m); waiters.delete(m.rid); return; }
  if (m.tp?.startsWith('evt:')) events.push(m);
});
let n = 0, fails = 0;
const req = (data, timeout = 30000) => new Promise(res => {
  const rid = 'b' + (++n); const t = Date.now();
  const timer = setTimeout(() => { waiters.delete(rid); res({ __timeout: true, ms: Date.now() - t }); }, timeout);
  waiters.set(rid, m => { clearTimeout(timer); m.ms = Date.now() - t; res(m); });
  ws.send(JSON.stringify({ ...data, rid }));
});
const step = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${extra}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const settings = async () => (await fetch(`http://${B}/api/settings`)).json();
ws.addEventListener('open', async () => {
  // profiles
  let r = await req({ tp: 'req:profiles:list' });
  const before = r.profiles || [];
  step('profiles:list', !r.__timeout && !r.error && before.length > 0, `${before.length} profiles, ${r.ms} ms`);
  const src = before[0];
  r = await req({ tp: 'req:profiles:load', id: src.id });
  step('profiles:load', !!r.profile && r.profile.id === src.id, `${src.label}, ${r.ms} ms`);
  const copy = { ...r.profile, id: undefined, label: 'BENCH TEST copy', favorite: false, selected: false };
  delete copy.id;
  r = await req({ tp: 'req:profiles:save', profile: copy });
  const newId = r.profile?.id;
  step('profiles:save (new)', !!newId && !r.error, `${newId} ${r.error || ''} ${r.ms} ms`);
  r = await req({ tp: 'req:profiles:list', minimal: true });
  step('list has the copy', (r.profiles || []).some(p => p.id === newId), `${r.ms} ms`);
  r = await req({ tp: 'req:profiles:save', profile: { ...copy, id: newId, label: 'BENCH TEST renamed' } });
  step('profiles:save (edit)', r.profile?.label === 'BENCH TEST renamed', `${r.ms} ms`);
  r = await req({ tp: 'req:profiles:favorite', id: newId });
  step('favorite', !r.error && !r.__timeout, `${r.ms} ms`);
  r = await req({ tp: 'req:profiles:load', id: newId });
  step('favorite stuck', r.profile?.favorite === true, `favorite=${r.profile?.favorite}`);
  r = await req({ tp: 'req:profiles:unfavorite', id: newId });
  r = await req({ tp: 'req:profiles:load', id: newId });
  step('unfavorite stuck', r.profile?.favorite === false, `favorite=${r.profile?.favorite}`);
  const selectedBefore = before.find(p => p.selected)?.id;
  r = await req({ tp: 'req:profiles:select', id: newId });
  await wait(1500);
  step('select copy', !r.error && status?.puid === newId, `status profile=${status?.p} ${r.ms} ms`);
  r = await req({ tp: 'req:profiles:select', id: 'does-not-exist' });
  step('select missing refused', r.error === 'Profile not found', `${r.error}`);
  r = await req({ tp: 'req:profiles:select', id: selectedBefore });
  await wait(1500);
  step('select back', status?.puid === selectedBefore, `status profile=${status?.p}`);
  const order = before.map(p => p.id);
  r = await req({ tp: 'req:profiles:reorder', order: [newId, ...order] });
  r = await req({ tp: 'req:profiles:list', minimal: true });
  step('reorder puts copy first', r.profiles?.[0]?.id === newId, `first=${r.profiles?.[0]?.label}`);
  r = await req({ tp: 'req:profiles:reorder', order });
  r = await req({ tp: 'req:profiles:delete', id: newId });
  step('delete copy', !r.error, `${r.ms} ms`);
  r = await req({ tp: 'req:profiles:list', minimal: true });
  step('list without copy, same count', !(r.profiles || []).some(p => p.id === newId) && r.profiles.length === before.length, `${r.profiles?.length}`);
  r = await req({ tp: 'req:profiles:save', profile: { label: '' } });
  step('save without name refused', !!r.error, r.error || '');

  // themes
  const s0 = await settings();
  const themes = await (await fetch(`http://${B}/api/custom-themes`)).json().catch(() => null);
  const list = Array.isArray(themes) ? themes : themes?.themes || [];
  step('theme list', list.length > 0, `${list.length} themes`);
  const pick = list.find(t => t.id !== s0.holidayMode) || list[0];
  r = await req({ tp: 'req:theme', holidayMode: pick.id, pickDay: 20261127 });
  await wait(1500);
  let s1 = await settings();
  step('theme pick saved', s1.holidayMode === pick.id && s1.pickDay === 20261127, `${pick.id} -> ${s1.holidayMode} pickDay=${s1.pickDay}`);
  const ev = events.filter(e => e.tp === 'evt:changed' && (e.what || []).includes('theme')).pop();
  step('evt:changed sent', !!ev && (ev.what || []).includes('theme'), JSON.stringify(ev || {}).slice(0, 120));
  r = await req({ tp: 'req:theme', plainPage: true });
  await wait(1500);
  s1 = await settings();
  step('Old style dashboard ON saved', s1.plainPage === true, `plainPage=${s1.plainPage}`);
  r = await req({ tp: 'req:theme', randomTheme: true, pickDay: 0 });
  await wait(1500);
  s1 = await settings();
  step('Random ON saved', s1.randomTheme === true && s1.pickDay === 0, `random=${s1.randomTheme} pickDay=${s1.pickDay}`);
  r = await req({ tp: 'req:theme', randomTheme: s0.randomTheme });

  // settings save (form POST like Save Settings) + read back
  const body = new URLSearchParams({ brewNumOpacity: String(s0.brewNumOpacity === 35 ? 40 : 35) });
  const t = Date.now();
  const pr = await fetch(`http://${B}/api/settings`, { method: 'POST', body });
  const s2 = await settings();
  step('settings POST + read back', pr.ok && s2.brewNumOpacity === Number(body.get('brewNumOpacity')), `${pr.status} ${Date.now() - t} ms opacity=${s2.brewNumOpacity}`);
  console.log(`done, ${fails} FAIL; plainPage now ${s2.plainPage} (left ON for the restart test)`);
  process.exit(0);
});
setTimeout(() => { console.log('TIMEOUT whole test'); process.exit(1); }, 240000);
