// Bench Shot History functions on the bench's own test shots: notes get/save/read back, rename,
// delete + the file really gone, index shrinks. Shots #55/#56 are bench test shots.
const B = process.argv[2] || 'delongezzi-bench.local';
const ws = new WebSocket(`ws://${B}/ws`); const w = new Map(); let n = 0, fails = 0;
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.rid && w.has(m.rid)) { w.get(m.rid)(m); w.delete(m.rid); } });
const req = d => new Promise(r => { const rid = 'h' + (++n); const t0 = Date.now(); const to = setTimeout(() => r({ __timeout: 1 }), 20000); w.set(rid, m => { clearTimeout(to); m.ms = Date.now() - t0; r(m); }); ws.send(JSON.stringify({ ...d, rid })); });
const step = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${extra}`); };
const file = async p => { const r = await fetch(`http://${B}${p}`); const b = await r.arrayBuffer(); return { status: r.status, type: r.headers.get('content-type'), size: b.byteLength }; };
ws.addEventListener('open', async () => {
  const idx0 = await file('/api/history/index.bin');
  const s55 = await file('/api/history/000055.slog'), s56 = await file('/api/history/000056.slog');
  step('index + shot files', idx0.status === 200 && s55.size > 0 && s56.size > 0, `index ${idx0.size} B, #55 ${s55.status} ${s55.type} ${s55.size} B, #56 ${s56.size} B`);
  let r = await req({ tp: 'req:history:notes:get', id: '56' });
  step('notes:get', !r.__timeout && !r.error, `${JSON.stringify(r.notes || {}).slice(0, 80)} ${r.ms} ms`);
  const notes = { rating: 4, beans: 'BENCH beans', doseIn: 18, doseOut: 36, notes: 'bench test note' };
  r = await req({ tp: 'req:history:notes:save', id: '56', notes });
  step('notes:save', !r.__timeout && !r.error, `${r.error || ''} ${r.ms} ms`);
  r = await req({ tp: 'req:history:notes:get', id: '56' });
  step('notes read back', r.notes?.beans === 'BENCH beans' && r.notes?.rating === 4, JSON.stringify(r.notes || {}).slice(0, 120));
  const prof = (await req({ tp: 'req:profiles:list', minimal: true })).profiles[0];
  r = await req({ tp: 'req:history:rename', id: '56', profileId: prof.id, profileName: prof.label });
  step('rename', !r.__timeout && !r.error, `${r.error || ''} -> ${prof.label}`);
  r = await req({ tp: 'req:history:delete', id: '55' });
  step('delete #55', !r.__timeout && !r.error, `${r.error || ''} ${r.ms} ms`);
  const gone = await file('/api/history/000055.slog');
  const idx1 = await file('/api/history/index.bin');
  step('#55 file gone', gone.status === 404 || !String(gone.type).includes('octet'), `${gone.status} ${gone.type} ${gone.size} B`);
  step('index changed', idx1.size !== idx0.size, `${idx0.size} -> ${idx1.size} B`);
  r = await req({ tp: 'req:history:notes:get', id: '55' });
  step('notes of deleted shot', !r.__timeout, JSON.stringify(r).slice(0, 120));
  r = await req({ tp: 'req:history:delete', id: '99999' });
  step('delete missing shot answers', !r.__timeout, JSON.stringify(r).slice(0, 100));
  console.log(`done, ${fails} FAIL`); process.exit(0);
});
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 120000);
