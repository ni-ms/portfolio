import type { Page } from '@playwright/test';
import { CLIMB_LEDGES } from '../../../src/game/climbLedges';
import { routeControls } from './full-course';

export async function climbServiceHatches(page: Page, touch: boolean) {
  const controls = await routeControls(page, touch);
  const landings: number[] = [];
  try {
    for (const {face, top} of CLIMB_LEDGES) {
      await controls.hold(['KeyD']);
      await page.waitForFunction((face: number) => (window as any).__gameplay.body().translation().x >= face - 0.40, face);
      await controls.hold(['KeyD', 'Space']);
      try {
        await page.waitForFunction(() => (window as any).__gameplay.snapshot().runnerPose === 'Mantle', undefined, {timeout:2500});
      } catch {
        const state = await page.evaluate(() => (window as any).__gameplay.snapshot());
        throw new Error(`Missing mantle at hatch ${face}, state ${JSON.stringify(state)}`);
      }
      await controls.hold([]);
      await page.waitForFunction(({face, top}) => {
        const player = (window as any).__gameplay.snapshot();
        return player.runnerPose !== 'Mantle' && player.grounded && player.physical.x > face + 0.22
          && Math.abs(player.physical.y - top) < 0.009 && Math.abs(player.physicalV.y) < 0.06;
      }, {face, top}, {timeout:3000});
      landings.push(await page.evaluate(() => (window as any).__gameplay.body().translation().y));
    }
  } finally {
    await controls.hold([]);
  }
  return landings;
}
