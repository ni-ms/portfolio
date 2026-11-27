// From the repository root: node design/scene/playcanvas-bake.mjs
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import react from '@vitejs/plugin-react';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../../', import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), 'station-art-vite-'));
let server;
let browser;
try {
  server = await createServer({
    root,
    configFile: false,
    cacheDir: temporary,
    logLevel: 'error',
    plugins: [react()],
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
    optimizeDeps: {
      entries: ['design/scene/playcanvas-authoring.html'],
      include: ['three/addons/exporters/GLTFExporter.js', 'three/addons/utils/BufferGeometryUtils.js'],
    },
  });
  await server.listen();
  const address = server.httpServer.address();
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(error));
  await page.goto('http://127.0.0.1:' + address.port + '/design/scene/playcanvas-authoring.html');
  await page.waitForFunction(() => typeof window.bakeStation === 'function', null, { timeout: 120000 });
  const result = await page.evaluate(() => window.bakeStation());
  const assets = new URL('../../public/station/', import.meta.url);
  await Promise.all([
    writeFile(new URL('playcanvas-station.glb', assets), Buffer.from(result.glb, 'base64')),
    writeFile(new URL('playcanvas-visibility.png', assets), Buffer.from(result.visibility, 'base64')),
  ]);
} finally {
  await browser?.close();
  await server?.close();
  await rm(temporary, { recursive: true, force: true });
}
