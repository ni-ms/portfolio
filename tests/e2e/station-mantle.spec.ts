import { expect, test } from '@playwright/test';
import { enterFullCourse, readRouteSample } from './fixtures/full-course';
import { climbServiceHatches } from './fixtures/station-mantle';

test('marked hatches support three consecutive animated mantles from the arrival deck', async ({page}, info) => {
  const touch = info.project.name === 'Mobile Target (390x844)';
  test.skip(!touch && info.project.name !== 'Desktop Target (1585x992)', 'Primary keyboard and touch profiles');
  await enterFullCourse(page, false);
  const start = await readRouteSample(page);
  const heights = await climbServiceHatches(page, touch);
  for (const [i, top] of [1.78, 2.36, 2.94].entries()) expect(Math.abs(heights[i] - top)).toBeLessThan(0.01);
  expect((await readRouteSample(page)).respawns).toBe(start.respawns);
});
