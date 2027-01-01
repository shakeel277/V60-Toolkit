// Tests the optional 5.7 dashboard against the existing mocked Android bridge.
const { chromium } = require('playwright'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs'), http = require('http');
const ui = path.resolve(__dirname, '../../assets/ui');
const media = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
(async () => {
  const srv = http.createServer((q, r) => {
    if (/^\/(saved|icon)\//.test(q.url)) { r.setHeader('Content-Type', 'image/svg+xml'); return r.end('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"/>'); }
    try { const f = path.join(ui, q.url === '/' ? 'index.html' : q.url.split('?')[0]); r.setHeader('Content-Type', media[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); }
    catch (_) { r.writeHead(404); r.end(); }
  });
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  let b;
  try {
    b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    const open = async (mock, width = 412) => {
      const p = await b.newPage({ viewport: { width, height: 938 }, hasTouch: true, isMobile: true }); const errors = [];
      p.on('pageerror', e => errors.push(String(e)));
      await p.addInitScript(m => { window.MOCK = m; }, { ...mock, fingerCan: false });
      await p.addInitScript({ path: path.join(__dirname, 'mock.js') });
      await p.goto('http://127.0.0.1:' + srv.address().port + '/');
      await p.waitForSelector('#dock button');
      await p.waitForSelector('#splash', { state: 'detached' });
      await p.waitForTimeout(100);
      return { p, errors };
    };
    const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    const safe = p => p.evaluate(() => calls.filter(x => ['usbConnect','flash','reboot','restore','backup','romFlash','eraseParts','wipeData'].includes(x[0])).length === 0);
    let { p, errors } = await open({ look: { dash: 'workspace', design: 'obsidian' } }, 320);
    assert.equal(await p.locator('.workspace-total').innerText(), '18/18');
    assert.match(await p.locator('.workspace-primary').innerText(), /not a new integrity check/);
    assert.match(await p.locator('.workspace-grid').innerText(), /82%/);
    assert.equal(await fits(p), true);
    await p.locator('[data-do=workspaceTarget][data-arg=cable]').click();
    await p.waitForSelector('.workspace-cable h2');
    await p.waitForFunction(() => document.querySelector('.workspace-cable h2').textContent.includes('No phone on the cable'));
    assert.equal(await p.locator('.workspace-grid').count(), 0);
    assert.equal(await fits(p), true);
    assert.equal(await safe(p), true);
    await p.evaluate(() => plug('adb'));
    await p.waitForFunction(() => document.querySelector('.workspace-cable h2').textContent.includes('A phone is ready'));
    assert.equal(await safe(p), true);
    await p.locator('[data-do=goOther]').click();
    await p.waitForSelector('[data-do=connect]');
    assert.equal(await p.evaluate(() => S.flashTab), 'other');
    assert.deepEqual(errors, []);
    await p.close();
    ({ p, errors } = await open({ usb: 'fastboot', connected: true, lang: 'ur', look: { dash: 'workspace', design: 'matrix' } }, 360));
    await p.locator('[data-do=workspaceTarget][data-arg=cable]').click();
    await p.waitForFunction(() => document.querySelector('.workspace-cable h2').textContent.includes('kona'));
    assert.match(await p.locator('.workspace-cable').innerText(), /unlock/i);
    assert.equal(await safe(p), true);
    assert.equal(await fits(p), true);
    await p.locator('[data-do=workspaceTarget][data-arg=here]').click();
    assert.match(await p.locator('.workspace-head').innerText(), /Mera phone/);
    assert.deepEqual(errors, []);
    await p.close();
    ({ p, errors } = await open({ storage: false, battery: -1, history: 0, look: { dash: 'workspace', design: 'command' } }, 320));
    assert.equal(await p.locator('.workspace-total').innerText(), '—');
    assert.match(await p.locator('.workspace-grid').innerText(), /Battery level unavailable/);
    await p.locator('#look').click();
    for (const theme of ['obsidian', 'matrix', 'command']) {
      await p.locator('.sheet [data-do=design][data-arg=' + theme + ']').click();
      assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), theme);
    }
    assert.equal(await p.locator('.sheet [data-do=design]').count(), 16);
    assert.equal(await p.locator('.sheet [data-do=dash]').count(), 8);
    await p.locator('.sheet [data-do=dash][data-arg=duo]').click();
    assert.equal(await p.locator('.duo').count(), 1);
    await p.locator('.sheet [data-do=dash][data-arg=workspace]').click();
    assert.equal(await p.locator('.workspace-tabs').count(), 1);
    assert.deepEqual(errors, []);
    await p.close();
    console.log('Workspace: local and cable states, no write/connection, Urdu, unknown values, all presets — PASS');
  } finally { if (b) await b.close(); srv.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
