import { expect, test } from '@playwright/test';
import { enterFullCourse, readRouteSample, runFullCourse } from './fixtures/full-course';

test('all nine jumps and three checkpoints work in order', async ({ page }, testInfo) => {
  const touch = testInfo.project.name === 'Mobile Target (390x844)';
  test.skip(!touch && testInfo.project.name !== 'Desktop Target (1585x992)', 'Primary keyboard and touch profiles');
  test.setTimeout(60_000);
  await enterFullCourse(page, false);
  expect((await readRouteSample(page)).cameraDistance).toBeLessThan(9);
  const visited = await runFullCourse(page, touch, {
    checkStairs: true,
    async onLanding(stage) {
      if (stage.checkpoint) await expect(page.getByTestId('checkpoint-action-btn')).toBeVisible();
      if (stage.label.startsWith('Jump 1')) {
        await expect.poll(() => page.evaluate(() => {
          const feet = (window as any).__gameplay.soles() as { y: number }[];
          return feet.length === 2 && feet.every(sole => Math.abs(sole.y - 1.95) < 0.037);
        })).toBe(true);
      }
    },
  });
  expect(visited.filter(label => label.startsWith('Jump '))).toHaveLength(9);
  expect((await readRouteSample(page)).unlocked).toEqual(['cp-start', 'cp-work', 'cp-explorations', 'cp-resume']);
  if (touch) await page.getByTestId('touch-reset-btn').tap();
  else await page.keyboard.press('KeyR');
  await expect.poll(async () => (await readRouteSample(page)).physical.z).toBeCloseTo(1.4, 2);
  await expect.poll(async () => (await readRouteSample(page)).physical.y).toBeCloseTo(4.2, 2);
});
