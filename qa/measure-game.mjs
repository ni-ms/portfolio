import { chromium } from '@playwright/test';

// Run against a production preview, for example QA_BASE_URL=http://127.0.0.1:4173 node qa/measure-game.mjs
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await page.goto(process.env.QA_BASE_URL || 'http://127.0.0.1:4173/');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.enable');
  async function memory() {
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage');
    return { jsHeapBytes: usedSize, backingStorageBytes: backingStorageSize };
  }

  const cycles = [];
  let renderer;
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: 'Play Parkour Game' }).click();
    await page.getByTestId('inline-expand-btn').click({ timeout: 45000 });
    await page.waitForTimeout(800);
    renderer ??= await page.locator('canvas').evaluate(canvas => {
      const gl = canvas.getContext('webgl2');
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return { gpu: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL), width: canvas.width, height: canvas.height };
    });
    const frameIntervalsMs = await page.evaluate(async () => {
      const nextFrame = () => new Promise(requestAnimationFrame);
      const samples = [];
      let previous = await nextFrame();
      for (let frame = 0; frame < 120; frame++) {
        const current = await nextFrame();
        samples.push(current - previous);
        previous = current;
      }
      samples.sort((a, b) => a - b);
      return { p50: samples[59], p95: samples[113] };
    });
    const playing = await memory();
    await page.getByTestId('overlay-exit-btn').click();
    await page.getByRole('button', { name: 'Play Parkour Game' }).waitFor();
    await page.waitForTimeout(250);
    cycles.push({ cycle: i + 1, frameIntervalsMs, playing, afterExit: await memory(),
      remainingCanvases: await page.locator('canvas').count() });
  }
  console.log(JSON.stringify({ browser: browser.version(), renderer, cycles }, null, 2));
} finally {
  await browser.close();
}
