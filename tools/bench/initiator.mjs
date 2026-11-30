// Who asks for a given address? Opens a page on the bench and prints the JavaScript stack of every
// request whose path matches the pattern (CDP initiator).
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const [B, path, pattern, waitMs] = [process.argv[2], process.argv[3], new RegExp(process.argv[4]), Number(process.argv[5] || 15000)];
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const pg = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
const cdp = await pg.context().newCDPSession(pg);
await cdp.send('Network.enable');
cdp.on('Network.requestWillBeSent', e => {
  const u = new URL(e.request.url);
  if (!pattern.test(u.pathname)) return;
  console.log('REQUEST', u.pathname, 'type', e.type, 'initiator', e.initiator.type, e.initiator.url || '', e.initiator.lineNumber ?? '');
  for (const f of e.initiator.stack?.callFrames?.slice(0, 8) || []) console.log('   at', f.functionName || '(anon)', f.url.split('/').pop(), f.lineNumber, f.columnNumber);
});
await pg.goto(`http://${B}${path}`, { waitUntil: 'domcontentloaded' });
const splash = pg.locator('[aria-label="Dismiss splash screen"]');
if (await splash.count()) await splash.first().dispatchEvent('click').catch(() => {});
await new Promise(r => setTimeout(r, waitMs));
await b.close();
