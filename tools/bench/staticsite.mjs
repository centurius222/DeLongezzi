// Serve a folder like GitHub Pages: files by their ending, unknown paths get 404.html (status 404).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const [port, root] = [Number(process.argv[2]), process.argv[3]];
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', json: 'application/json', webmanifest: 'application/manifest+json', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', txt: 'text/plain' };
http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile()) {
    r.writeHead(200, { 'Content-Type': T[f.split('.').pop()] || 'application/octet-stream' }); return fs.createReadStream(f).pipe(r);
  }
  r.writeHead(404, { 'Content-Type': 'text/html' }); fs.createReadStream(path.join(root, '404.html')).pipe(r);
}).listen(port, '127.0.0.1', () => console.log('serving', root, 'on', port));
