// Records the README demo (site/demo.gif) from the real extension running against the mock claude.ai.
// Needs the mock server (see screenshots.cjs for the one-liner) and ffmpeg on PATH.
//
//   node tick/tools/demo-gif.cjs
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EXT = path.resolve(__dirname, '../extension');
const OUT = path.resolve(__dirname, '../../site/demo.gif');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tick-demo-'));
const VW = 1000, VH = 600;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A visible cursor: recordings don't include the real one.
const CURSOR = `(() => {
  const c = document.createElement('div');
  c.style.cssText = 'position:fixed;left:0;top:0;width:18px;height:24px;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px)';
  c.innerHTML = '<svg width="18" height="24" viewBox="0 0 18 24"><path d="M1 1v19l5-5 3.5 7 3-1.5L9 13.5h7z" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  addEventListener('mousemove', (e) => (c.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'), true);
  addEventListener('DOMContentLoaded', () => document.documentElement.appendChild(c));
})();`;

(async () => {
  const ctx = await chromium.launchPersistentContext(path.join(TMP, 'profile'), {
    channel: 'chromium', headless: true, ignoreHTTPSErrors: true,
    viewport: { width: VW, height: VH },
    recordVideo: { dir: TMP, size: { width: VW, height: VH } },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`,
      '--host-resolver-rules=MAP claude.ai:443 127.0.0.1:8443', '--no-proxy-server', '--ignore-certificate-errors']
  });
  await ctx.addInitScript(CURSOR);
  if (!ctx.serviceWorkers().length) await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage();
  const t0 = Date.now();
  await sleep(800);
  for (const p of ctx.pages()) if (p !== page) await p.close();

  // Warm load so accounts and theme are cached, then the take we keep.
  await page.goto('https://claude.ai/chat/abc?s=max&theme=light');
  await page.waitForSelector('[data-tick]');
  await sleep(1500);
  await page.mouse.move(VW / 2, 200);
  const start = Date.now() - t0;
  await page.goto('https://claude.ai/chat/abc?s=max&theme=light');
  await page.waitForFunction(() => document.querySelector('[data-tick]')?.shadowRoot?.querySelectorAll('.item').length >= 3);
  await sleep(1800); // fill animation

  const item = (i) => page.locator('[data-tick] .item').nth(i);
  const center = async (loc) => { const b = await loc.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  let [x, y] = await center(item(0));
  await page.mouse.move(x, y, { steps: 25 });
  await sleep(2200); // tooltip: reset time + projection
  [x, y] = await center(item(2));
  await page.mouse.move(x, y, { steps: 20 });
  await sleep(1800); // per-model chip tooltip
  [x, y] = await center(page.locator('[data-tick] .more'));
  await page.mouse.move(x, y, { steps: 20 });
  await sleep(300);
  await page.mouse.click(x, y);
  await sleep(3200); // breakdown panel
  await page.keyboard.press('Escape');
  await sleep(900);
  const end = Date.now() - t0;

  // Crop: the composer, the meter, and room above for the panel.
  const r = await page.evaluate(() => {
    const box = document.querySelector('.bg-surface-3').getBoundingClientRect();
    const m = document.querySelector('[data-tick]').getBoundingClientRect();
    return { left: Math.min(box.left, m.left), right: Math.max(box.right, m.right), bottom: m.bottom };
  });
  const video = await page.video().path();
  await ctx.close();

  const pad = 24;
  const cw = Math.round(r.right - r.left + pad * 2), ch = 530;
  const cx = Math.max(0, Math.round(r.left - pad)), cy = Math.max(0, Math.round(r.bottom + pad - ch));
  const filters = `crop=${cw}:${ch}:${cx}:${cy},fps=15,scale=${cw}:-1:flags=lanczos`;
  const palette = path.join(TMP, 'palette.png');
  const trim = ['-ss', (start / 1000).toFixed(2), '-t', ((end - start) / 1000).toFixed(2), '-i', video];
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...trim, '-vf', `${filters},palettegen=stats_mode=diff`, palette]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...trim, '-i', palette, '-lavfi', `${filters}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`, '-loop', '0', OUT]);
  console.log(`✔ ${OUT} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KiB, ${cw}x${ch})`);
})().catch((e) => { console.error(e); process.exit(1); });
