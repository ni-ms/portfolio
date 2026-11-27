import { expect, test } from '@playwright/test';
import { enterFullCourse } from './fixtures/full-course';

test('planted feet meet the visible stair treads during traversal', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'Desktop Target (1585x992)', 'World-space foot probe uses the desktop profile');
  await enterFullCourse(page, false);
  const trace = page.evaluate(async () => {
    const game = (window as any).__gameplay;
    const samples: { bodyY: number; feet: { y: number; tread: number }[] }[] = [];
    const start = performance.now();
    while (performance.now() - start < 2200) {
      await new Promise(requestAnimationFrame);
      samples.push({
        bodyY: game.body().translation().y,
        feet: game.soles().filter((sole: { tread?: number }) => sole.tread !== undefined),
      });
    }
    return samples;
  });

  await page.keyboard.down('KeyS');
  await page.waitForFunction(() => (window as any).__gameplay.body().translation().z >= 4.58);
  await page.keyboard.up('KeyS');
  await page.waitForTimeout(400);
  await page.keyboard.down('KeyS');
  await page.waitForFunction(() => (window as any).__gameplay.body().translation().z >= 5.62);
  await page.keyboard.up('KeyS');
  await page.waitForTimeout(130);
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => (window as any).__gameplay.body().translation().z <= 3.73);
  await page.keyboard.up('KeyW');

  const samples = await trace;
  const stairFrames = samples.map(sample => sample.feet).filter(feet => feet.length > 0);
  const contactFrames = stairFrames.filter(feet => feet.some(({ y, tread }) => Math.abs(y - tread) < 0.045));
  expect(stairFrames.length).toBeGreaterThan(10);
  expect(contactFrames.length).toBeGreaterThan(stairFrames.length * 0.40);
  expect(Math.max(...samples.map(sample => sample.bodyY))).toBeLessThan(1.30);
});
