// Regenerates the Chrome Web Store screenshots in store/screenshots (1280x800) from the real
// extension running against the mock claude.ai. Uses Playwright's bundled Chromium.
//
//   cd tick/test && openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 3 \
//     -subj "/CN=claude.ai" -addext "subjectAltName=DNS:claude.ai" && node mock-server.js &
//   node tick/tools/screenshots.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const EXT = path.resolve(__dirname, '../extension');
const OUT = path.resolve(__dirname, '../../store/screenshots') + '/';
const SRC_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tick-src-')) + '/';
const SRC = 'file://' + SRC_DIR;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function rect(page) {
  return page.evaluate(() => {
    const h = document.querySelector('[data-tick]');
    const box = document.querySelector('.bg-surface-3').getBoundingClientRect();
    const mr = h.getBoundingClientRect();
    return { x: Math.min(box.left, mr.left), y: box.top, w: Math.max(box.width, mr.width), h: mr.bottom - box.top };
  });
}
async function waitMeter(page, n = 1) {
  for (let i = 0; i < 60; i++) {
    const ok = await page.evaluate((n) => { const h = document.querySelector('[data-tick]'); return !!(h && h.shadowRoot && h.shadowRoot.querySelectorAll('.item').length >= n); }, n).catch(() => false);
    if (ok) return;
    await sleep(150);
  }
  throw new Error('meter never appeared');
}
const clip = (r, pad, extraTop = 0) => ({ x: r.x - pad, y: r.y - pad - extraTop, width: r.w + pad * 2, height: r.h + pad * 2 + extraTop });
async function capture() {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'tick-shots-')), {
    channel: 'chromium', headless: true, ignoreHTTPSErrors: true, viewport: { width: 1000, height: 720 }, deviceScaleFactor: 2,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`,
      '--host-resolver-rules=MAP claude.ai:443 127.0.0.1:8443', '--no-proxy-server', '--ignore-certificate-errors'] });
  const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker'));
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await sleep(800);
  for (const q of ctx.pages()) if (q !== page) await q.close();
  await page.evaluate(() => fetch('/__reset')).catch(() => {});

  // 1. meter, light, Pro
  await page.goto('https://claude.ai/chat/abc?s=pro&theme=light'); await waitMeter(page, 2); await sleep(1400);
  await page.screenshot({ path: SRC_DIR + 'meter-light.png', clip: clip(await rect(page), 20) });
  // seen accounts for the popup
  for (const s of ['team', 'ent-capped']) { await page.goto(`https://claude.ai/chat/abc?s=${s}&theme=light`); await waitMeter(page); await sleep(1200); }
  // 5. enterprise spend
  await page.screenshot({ path: SRC_DIR + 'enterprise-light.png', clip: clip(await rect(page), 20) });
  // 2. tooltip, light, Max
  await page.goto('https://claude.ai/chat/abc?s=max&theme=light'); await waitMeter(page, 3); await sleep(1400);
  await page.locator('[data-tick] .item').first().hover(); await sleep(400);
  await page.screenshot({ path: SRC_DIR + 'tooltip-light.png', clip: clip(await rect(page), 20, 90) });
  // 3. panel, dark, Max
  await page.goto('https://claude.ai/chat/abc?s=max&theme=dark'); await waitMeter(page, 3); await sleep(1400);
  await page.locator('[data-tick] .more').click(); await sleep(600);
  const pr = await page.evaluate(() => { const r = document.querySelector('[data-tick]').shadowRoot.querySelector('.panel').getBoundingClientRect(); return { y: r.top }; });
  const r = await rect(page);
  const top = Math.min(pr.y, r.y) - 20;
  await page.screenshot({ path: SRC_DIR + 'panel-dark.png', clip: { x: r.x - 20, y: top, width: r.w + 40, height: r.y + r.h - top + 20 } });
  await page.keyboard.press('Escape');
  // 4. popup, light + dark
  for (const theme of ['light', 'dark']) {
    await sw.evaluate((t) => chrome.storage.local.set({ theme: t }), theme);
    await page.goto(`https://claude.ai/chat/abc?s=max&theme=${theme}`); await waitMeter(page, 3); await sleep(800);
    const pop = await ctx.newPage();
    await pop.setViewportSize({ width: 372, height: 900 });
    await pop.goto(`chrome-extension://${extId}/popup/popup.html`); await sleep(1500);
    await pop.evaluate(() => document.body.classList.remove('tab'));
    const h = await pop.evaluate(() => document.querySelector('main').getBoundingClientRect().height);
    await pop.screenshot({ path: SRC_DIR + `popup-${theme}.png`, clip: { x: 0, y: 0, width: 372, height: Math.ceil(h) } });
    await pop.close();
  }
  await ctx.close();
}

const base = (dark) => `
<style>
html,body{margin:0}
body{width:1280px;height:800px;overflow:hidden;box-sizing:border-box;padding:64px 80px 0;
  background:${dark ? '#1f1e1d' : '#f0eee6'};color:${dark ? '#faf9f5' : '#1f1e1d'};
  font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
h1{font-size:46px;line-height:1.12;margin:0 0 14px;letter-spacing:-.02em;font-weight:700}
p{font-size:22px;line-height:1.45;margin:0;color:${dark ? 'rgba(250,249,245,.7)' : 'rgba(31,30,29,.68)'};max-width:980px}
.shot{border-radius:18px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,${dark ? '.5' : '.14'}),0 0 0 1px rgba(${dark ? '250,249,245,.08' : '31,30,29,.08'})}
.shot img{display:block}
</style>`;
const frames = [
  ['1-meter.png', false, `
    <h1>Your Claude limits, right under the chat box</h1>
    <p>5-hour and weekly bars, read straight from claude.ai for the account you're signed into. Nothing to configure.</p>
    <div class="shot" style="position:absolute;left:84px;top:310px;width:1112px"><img src="${SRC}meter-light.png" style="width:1112px"></div>`],
  ['2-pace.png', false, `
    <h1>The tick shows even pace</h1>
    <p>Fill past the tick means you're burning faster than the window allows. Hover any bar for the reset time and a projection.</p>
    <div class="shot" style="position:absolute;left:84px;top:300px;width:1112px;height:250px"><img src="${SRC}tooltip-light.png" style="width:1112px;margin-top:-134px"></div>`],
  ['3-breakdown.png', true, `
    <div style="position:absolute;left:72px;top:230px;width:330px">
      <h1>Every limit,<br>one click away</h1>
      <p>Exact reset times, straight-line projections, per-model weekly caps, and usage credits. Light and dark, matched to claude.ai.</p>
    </div>
    <div class="shot" style="position:absolute;right:40px;top:122px;width:820px"><img src="${SRC}panel-dark.png" style="width:820px"></div>`],
  ['4-popup.png', false, `
    <div style="position:absolute;left:72px;top:230px;width:400px">
      <h1>Every account, in the toolbar</h1>
      <p>Personal and organization accounts side by side, a percentage badge on the icon, and optional alerts at 75, 90, or 95% and when a limit resets.</p>
    </div>
    <div class="shot" style="position:absolute;left:520px;top:134px;width:340px;height:532px"><img src="${SRC}popup-light.png" style="width:340px"></div>
    <div class="shot" style="position:absolute;left:890px;top:134px;width:340px;height:532px"><img src="${SRC}popup-dark.png" style="width:340px"></div>`],
  ['5-spend.png', false, `
    <h1>Usage-based Enterprise? Spend vs. your cap</h1>
    <p>Month-to-date spend against your personal cap. Runs entirely in your browser: no servers, no analytics, no API keys.</p>
    <div class="shot" style="position:absolute;left:84px;top:310px;width:1112px"><img src="${SRC}enterprise-light.png" style="width:1112px"></div>`]
];
async function compose() {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  for (const [file, dark, body] of frames) {
    const f = path.join(SRC_DIR, 'frame.html');
    fs.writeFileSync(f, `<!DOCTYPE html><html><head><meta charset="utf-8">${base(dark)}</head><body>${body}</body></html>`);
    await p.goto('file://' + f);
    await p.waitForLoadState('load');
    await p.screenshot({ path: OUT + file });
  }
  await b.close();
}

capture()
  .then(compose)
  .then(() => console.log('✔ ' + fs.readdirSync(OUT).join(' ')))
  .catch((e) => { console.error(e); process.exit(1); });
