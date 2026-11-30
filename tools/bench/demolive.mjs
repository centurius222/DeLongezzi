const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const [U, OUT, tag] = [process.argv[2], process.argv[3], process.argv[4]];
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
for (const [vp, name] of [[{ width: 1280, height: 800 }, 'desk'], [{ width: 412, height: 900 }, 'phone']]) {
  const pg = await (await b.newContext({ viewport: vp, isMobile: vp.width < 600, hasTouch: vp.width < 600 })).newPage();
  await pg.goto(U, { waitUntil: 'domcontentloaded' });
  const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 40 && !(await sp.count()); k++) await pg.waitForTimeout(250);
  if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
  await pg.waitForTimeout(4000);
  const hints = await pg.evaluate(() => [...document.querySelectorAll('.demo-hint')].filter(h => !h.hidden).map(h => h.textContent));
  const menuOpen = await pg.evaluate(() => { const a = [...document.querySelectorAll('a')].find(x => /Shot History/.test(x.innerText)); if (!a) return 'no menu'; const r = a.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.left < innerWidth ? 'menu OPEN' : 'menu closed'; });
  await pg.screenshot({ path: `${OUT}/${tag}-${name}.png` });
  console.log(`${tag} ${name}: ${menuOpen}; bubbles (${hints.length}): ${hints.join(' | ')}`);
}
await b.close();
