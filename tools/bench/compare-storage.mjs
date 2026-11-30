import fs from 'node:fs';
const M = 'http://delongezzi.local', R = decodeURIComponent(new URL('../../', import.meta.url).pathname).replace(/\/$/, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function get(path, asText = false) {
  for (let i = 0; i < 8; i++) {
    try { const r = await fetch(M + path, { cache: 'no-store' }); if (r.status === 503) { await wait(1200); continue; }
      if (!r.ok) return { status: r.status }; const b = Buffer.from(await r.arrayBuffer()); return { status: 200, b, t: asText ? b.toString() : null }; }
    catch { await wait(1200); }
  }
  return { status: 'fail' };
}
const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
const out = [];
// effects
const fx = await get('/api/effects', true); const fxList = JSON.parse(fx.t).effects; fs.writeFileSync((process.env.OUT || '.') + '/fx-machine-raw.json', fx.b);
const fxIds = new Set(fxList.map(e => e.id));
out.push(`EFFECTS: machine ${fxList.length} (${fx.b.length} bytes), repo storage 0`);
// themes
const mt = JSON.parse((await get('/api/custom-themes', true)).t).themes; const st = fs.readdirSync(R + '/storage/ct');
const onlyM = mt.filter(t => !st.includes(t.id)).map(t => `${t.id} (${t.name})`), onlyR = st.filter(id => !mt.find(t => t.id === id));
let metaDiff = [], picDiff = [], refs = [];
for (const t of mt) {
  for (const [k, v] of Object.entries(t)) if (typeof v === 'string' && /^f[a-z]{10}$/.test(v)) refs.push(`${t.name}.${k}=${v}${fxIds.has(v) ? '' : ' MISSING'}`);
  if (!st.includes(t.id)) continue;
  const meta = JSON.parse(fs.readFileSync(`${R}/storage/ct/${t.id}/meta.json`, 'utf8')); const a = { ...t }; delete a.id; delete a.tag; const b = { ...meta }; delete b.id; delete b.tag;
  if (canon(a) !== canon(b)) { const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => canon(a[k]) !== canon(b[k])); metaDiff.push(`${t.name}: ${keys.join(',')}`); }
  for (const p of ['page.webp', 'thumb.webp']) { const g = await get(`/custom/${t.id}/${p}`); const f = `${R}/storage/ct/${t.id}/${p}`;
    if (g.status !== 200) picDiff.push(`${t.name}/${p}: machine ${g.status}`); else if (!fs.existsSync(f) || !g.b.equals(fs.readFileSync(f))) picDiff.push(`${t.name}/${p}: differs`); }
}
out.push(`THEMES: machine ${mt.length}, repo ${st.length} | only on machine: ${onlyM.join('; ') || 'none'} | only in repo: ${onlyR.join('; ') || 'none'}`);
out.push(`  settings differ: ${metaDiff.length ? metaDiff.join(' | ') : 'none'}`);
out.push(`  pictures differ: ${picDiff.length ? picDiff.join(' | ') : 'none'}`);
out.push(`  themes using an effect: ${refs.join(' | ') || 'none'}`);
// videos
const mv = JSON.parse((await get('/api/videos', true)).t).videos; const sv = fs.readdirSync(R + '/storage/vid'); let vd = [];
for (const v of mv) { if (!sv.includes(v.id)) { vd.push(`${v.name}: only on machine`); continue; }
  const nm = fs.readFileSync(`${R}/storage/vid/${v.id}/name`, 'utf8').trim(); if (nm !== v.name) vd.push(`${v.name}: name in repo "${nm}"`);
  for (const p of ['video', 'still']) { const g = await get(`/vid/${v.id}/${p}`); const f = `${R}/storage/vid/${v.id}/${p}`;
    if (g.status !== 200) vd.push(`${v.name}/${p}: machine ${g.status}`); else if (!fs.existsSync(f) || !g.b.equals(fs.readFileSync(f))) vd.push(`${v.name}/${p}: differs`); } }
for (const id of sv) if (!mv.find(v => v.id === id)) vd.push(`${id}: only in repo`);
out.push(`VIDEOS: machine ${mv.length}, repo ${sv.length} | differences: ${vd.join(' | ') || 'none'}`);
// beans
const mb = JSON.parse((await get('/api/beans', true)).t); const sb = JSON.parse(fs.readFileSync(R + '/storage/beans.json', 'utf8'));
out.push(`BEANS: machine ${mb.length}, repo ${sb.length} | same: ${canon(mb) === canon(sb)}`);
// profiles
const ws = new WebSocket('ws://delongezzi.local/ws'); const prof = await new Promise((res, rej) => { const to = setTimeout(() => rej('no answer'), 15000);
  ws.onopen = () => ws.send(JSON.stringify({ tp: 'req:profiles:list', rid: 'cmp1' }));
  ws.onmessage = e => { try { const m = JSON.parse(e.data); if (m.rid === 'cmp1') { clearTimeout(to); res(m.profiles || m); } } catch {} }; });
ws.close(); const sp = fs.readdirSync(R + '/data/p').map(f => f.replace(/\.json$/, '')); let pd = [];
for (const p of prof) { if (!sp.includes(p.id)) { pd.push(`${p.label}: only on machine`); continue; }
  const r = JSON.parse(fs.readFileSync(`${R}/data/p/${p.id}.json`, 'utf8')); const keys = [...new Set([...Object.keys(p), ...Object.keys(r)])].filter(k => canon(p[k]) !== canon(r[k]));
  if (keys.length) pd.push(`${p.label}: ${keys.join(',')}`); }
for (const id of sp) if (!prof.find(p => p.id === id)) pd.push(`${id}: only in repo`);
out.push(`PROFILES: machine ${prof.length}, repo ${sp.length} | differences: ${pd.join(' | ') || 'none'}`);
console.log(out.join('\n'));
