import { expect, test } from '@playwright/test';
import { enterFullCourse } from './fixtures/full-course';

test('camera tracks the interpolated runner on every moving frame', async ({page}, info) => {
  test.skip(!info.project.name.startsWith('Desktop Target'), 'Measures the third-person camera on the long pressure gallery');
  await enterFullCourse(page, false);
  await page.evaluate(() => {
    const body = (window as any).__gameplay.body();
    body.setTranslation({x:10, y:4.21, z:2.6}, true);
    body.setLinvel({x:0, y:0, z:0}, true);
  });
  await page.keyboard.down('KeyD');
  try {
    const errors = await page.evaluate(async () => {
      const game = (window as any).__gameplay;
      const visibleBody = game.physics().rigidBodyStates.get(game.body().handle).object;
      const samples: number[] = [];
      const start = performance.now();
      while (performance.now() - start < 1100) {
        await new Promise(requestAnimationFrame);
        const frame = game.snapshot();
        if (frame.v[0] > 3) {
          samples.push(Math.hypot(frame.p[0] - visibleBody.position.x,
            frame.p[1] - visibleBody.position.y, frame.p[2] - visibleBody.position.z));
        }
      }
      return samples;
    });
    expect(errors.length).toBeGreaterThan(8);
    expect(Math.max(...errors)).toBeLessThan(0.001);
  } finally {
    await page.keyboard.up('KeyD');
  }
});
