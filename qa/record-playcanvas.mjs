import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';

const baseURL = process.env.QA_BASE_URL || 'http://127.0.0.1:3176';
const recordings = fileURLToPath(new URL('./recordings/', import.meta.url));
const captures = fileURLToPath(new URL('../design/verification/playcanvas/', import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), 'playcanvas-recording-'));
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];

async function enter(page, touch = false) {
  await page.getByRole('button', { name: 'Play Parkour Game' }).click();
  if (!touch) await page.getByTestId('inline-expand-btn').click({ timeout: 45000 });
  await expect(page.getByTestId('overlay-exit-btn')).toBeVisible({ timeout: 45000 });
  await expect(page.locator('canvas')).toHaveCount(1);
  await page.waitForTimeout(800);
}

async function exit(page) {
  await page.getByTestId('overlay-exit-btn').click();
  await expect(page.getByRole('button', { name: 'Play Parkour Game' })).toBeFocused();
  await expect(page.locator('canvas')).toHaveCount(0);
}

function observe(page) {
  page.on('pageerror', error => errors.push(error.message));
}

async function capture(page, name) {
  await page.screenshot({ path: join(captures, name + '.jpg'), quality: 91 });
}

try {
  await Promise.all([mkdir(recordings, { recursive: true }), mkdir(captures, { recursive: true })]);
  const viewport = { width: 1440, height: 900 };
  const desktop = await browser.newContext({ baseURL, viewport, reducedMotion: 'no-preference',
    recordVideo: { dir: temporary, size: { width: 1152, height: 720 } } });
  const page = await desktop.newPage();
  observe(page);
  await page.goto('/#parkour-game');
  await enter(page);
  await capture(page, 'play-dark');

  await page.keyboard.down('KeyA');
  await page.waitForTimeout(126);
  await page.keyboard.up('KeyA');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(155);
  await page.keyboard.down('Space');
  await page.waitForTimeout(300);
  await page.keyboard.up('Space');
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(650);
  await page.keyboard.press('KeyV');
  await expect(page.getByRole('button', { name: 'Switch to third-person camera' })).toBeVisible();
  await page.keyboard.down('KeyQ');
  await page.waitForTimeout(550);
  await page.keyboard.up('KeyQ');
  await page.waitForTimeout(350);
  await page.keyboard.press('KeyV');
  await page.keyboard.press('KeyR');
  await exit(page);
  await page.getByRole('button', { name: 'Switch to light mode' }).click();
  await enter(page);
  await capture(page, 'play-light');
  await exit(page);
  await page.waitForTimeout(350);
  const video = page.video();
  await desktop.close();
  await video.saveAs(join(recordings, 'playcanvas-station.webm'));

  const phone = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const mobile = await phone.newPage();
  observe(mobile);
  await mobile.goto('/#parkour-game');
  await enter(mobile, true);
  await expect(mobile.getByTestId('touch-jump-btn')).toBeVisible();
  await capture(mobile, 'play-phone');
  await exit(mobile);
  await phone.close();
  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  await browser.close();
  await rm(temporary, { recursive: true, force: true });
}
