// The spare after the 989 page change: front page, Settings banner, the switch, with the heat-up check off and on.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core'); // see README.md
const U = 'http://delongezzi-bench.local', OUT = process.argv[2];
const wait = ms => new Promise(r => setTimeout(r, ms));
const setSwitch = v => fetch(U + '/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'heatUpCheck=' + v });
const getSwitch = async () => (await (await fetch(U + '/api/settings', { cache: 'no-store' })).json()).heatUpCheck;
for (let i = 0; i < 60; i++) { try { if ((await fetch(U + '/', { signal: AbortSignal.timeout(3000) })).ok) break; } catch {} await wait(2000); }
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader'] });
const errs = [];
async function look(tag) {
  const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  pg.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  await pg.goto(U + '/', { waitUntil: 'domcontentloaded' });
  const sp = pg.locator('[aria-label="Dismiss splash screen"]'); for (let k = 0; k < 40 && !(await sp.count()); k++) await wait(250);
  if (await sp.count()) await sp.first().dispatchEvent('click').catch(() => {});
  await wait(6000);
  const front = { banner: await pg.locator('.alert-error').count(), brewDisabled: await pg.locator(".panel-stage button[aria-label='Start']").first().isDisabled().catch(() => 'no button') };
  await pg.screenshot({ path: `${OUT}/${tag}-front.png` });
  await pg.locator(".panel-stage button[aria-label='SETTINGS']").first().click({ timeout: 10000 });
  await wait(5000);
  const settingsBanner = await pg.locator('.alert-error').count();
  await pg.screenshot({ path: `${OUT}/${tag}-settings.png` });
  let machineTab;
  if (settingsBanner) {
    await pg.locator('.alert-error').first().click();
    await wait(5000);
  } else {
    await pg.goto(U + '/settings/machine', { waitUntil: 'domcontentloaded' }); await wait(7000);
  }
  machineTab = await pg.evaluate(() => {
    const cell = document.getElementById('heat-up-check'); if (!cell) return { cell: false, url: location.pathname + location.hash };
    const r = cell.getBoundingClientRect(); const t = cell.querySelector('input.toggle');
    return { url: location.pathname + location.hash, cellOnScreen: r.top >= 0 && r.bottom <= innerHeight, blinking: t.classList.contains('dlz-blink'), switchOn: t.checked, redBox: cell.className.includes('red'), redText: !!cell.querySelector('.text-red-500'), text: cell.innerText.replace(/\s+/g, ' ').slice(0, 160) };
  });
  await pg.screenshot({ path: `${OUT}/${tag}-machine.png` });
  console.log(tag, JSON.stringify({ front, settingsBanner, machineTab }));
  await pg.context().close();
}
const before = await getSwitch();
console.log('switch on the spare before:', before);
await look('switch-off');
await setSwitch(1); await wait(1500); console.log('switch now:', await getSwitch());
await look('switch-on');
await setSwitch(before ? 1 : 0); await wait(1500); console.log('switch put back to:', await getSwitch());
console.log('page errors:', errs.join(' || ') || 'none');
await b.close();
