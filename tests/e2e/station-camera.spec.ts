import { expect, test } from '@playwright/test';
import { enterFullCourse } from './fixtures/full-course';

test('camera changes perspective in place and turns toward the direction of movement', async ({page}, info) => {
  const phone = info.project.name === 'Mobile Target (390x844)';
  test.skip(!phone && !info.project.name.startsWith('Desktop Target'), 'Keyboard and touch profiles');
  await enterFullCourse(page, false);
  const snapshot = () => page.evaluate(() => (window as any).__gameplay.snapshot());
  const before = await snapshot();
  const button = page.getByTestId('camera-toggle');
  if (phone) await button.tap();
  else await page.keyboard.press('KeyV');
  await expect(button).toHaveAccessibleName('Switch to third-person camera');
  await expect.poll(async () => (await snapshot()).runnerVisible).toBe(false);
  expect((await snapshot()).cameraDistance).toBeCloseTo(0.76, 1);
  const surface = await page.locator('.scene-canvas-container canvas').boundingBox();
  const x = surface!.x + surface!.width * 0.5, y = surface!.y + surface!.height * 0.5;
  if (phone) {
    const session = await page.context().newCDPSession(page);
    await session.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x,y}]});
    await session.send('Input.dispatchTouchEvent', {type:'touchMove',touchPoints:[{x:x+90,y}]});
    await session.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
  } else {
    await page.mouse.move(x,y); await page.mouse.down(); await page.mouse.move(x+90,y); await page.mouse.up();
  }
  await expect.poll(async () => (await snapshot()).cameraYaw).toBeLessThan(-0.35);
  // W now has an eastward component. The character and checkpoint survive both switches.
  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await snapshot()).physical.x).toBeGreaterThan(before.physical.x + 0.12);
  await page.keyboard.up('KeyW');
  await button.click();
  await expect.poll(async () => (await snapshot()).runnerVisible).toBe(true);
  expect((await snapshot()).cp).toBe(before.cp);
});
