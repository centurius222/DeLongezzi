// one theme picture upload to the bench, timed, with the machine's own lines after it
import fs from 'node:fs';
const [B, id] = [process.argv[2], process.argv[3]];
const pic = fs.readFileSync(new URL('./fill_900k.webp', import.meta.url));
const fd = new FormData(); fd.append('file', new Blob([pic], { type: 'image/webp' }), 'page.webp');
const t = Date.now();
try { const r = await fetch(`http://${B}/api/custom-theme-file?id=${id}`, { method: 'POST', body: fd }); console.log(`upload ${id}: ${r.status} ${await r.text()} in ${Date.now() - t} ms`); }
catch (e) { console.log(`upload ${id}: FAILED ${e.cause?.code || e} after ${Date.now() - t} ms`); }
