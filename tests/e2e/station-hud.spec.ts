import { expect, test } from '@playwright/test';
import { enterFullCourse } from './fixtures/full-course';

test('reachable controls stay outside the rendered world at a checkpoint', async ({page}, info) => {
  test.skip(!['Desktop Target (1585x992)', 'Mobile Target (390x844)'].includes(info.project.name), 'Primary input profiles');
  const touch = info.project.name.startsWith('Mobile');
  const sizes = touch ? [{width:360,height:740},{width:740,height:360}] : [{width:1440,height:900}];
  for (const size of sizes) {
    await page.setViewportSize(size);
    await enterFullCourse(page,false);
    if (!touch) await page.getByTestId('inline-expand-btn').click();
    await page.getByTestId('camera-toggle').click();
    await page.evaluate(() => {
      const body=(window as any).__gameplay.body();
      body.setTranslation({x:1.2,y:2.62,z:0},true);
      body.setLinvel({x:0,y:0,z:0},true);
    });
    await expect(page.getByTestId('checkpoint-action-btn')).toBeVisible();
    const canvas = page.locator('.game-experience-root canvas');
    await expect.poll(async () => {
      const image = await canvas.screenshot();
      return page.evaluate(async data => {
        const bitmap = new Image();
        bitmap.src = "data:image/png;base64," + data;
        await bitmap.decode();
        const sample = document.createElement("canvas");
        sample.width = sample.height = 32;
        const ctx = sample.getContext("2d")!;
        ctx.drawImage(bitmap,0,0,32,32);
        const pixels = ctx.getImageData(0,0,32,32).data;
        const tones = new Set<number>();
        for (let i=0; i<pixels.length; i+=4) tones.add(pixels[i] >> 3);
        return tones.size;
      },image.toString("base64"));
    }).toBeGreaterThan(7);
    await expect.poll(() => page.evaluate(() => {
      const world = document.querySelector('.game-experience-root canvas')!.getBoundingClientRect();
      const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.game-experience-root button'))
        .filter(button => button.offsetWidth && button.offsetHeight);
      return buttons.filter(button => {
        const b = button.getBoundingClientRect();
        const hit = document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
        return !button.contains(hit) || (Math.min(b.right,world.right) > Math.max(b.left,world.left)
          && Math.min(b.bottom,world.bottom) > Math.max(b.top,world.top));
      }).map(b=>b.getAttribute('data-testid'));
    })).toEqual([]);
  }
});

test('the chase camera retracts when backed against the service wall', async ({page},info) => {
  test.skip(!info.project.name.startsWith('Desktop Target'), 'Keyboard diagnostic');
  await enterFullCourse(page,false);
  const distance = () => page.evaluate(() => (window as any).__gameplay.snapshot().cameraDistance as number);
  const open = await distance();
  // Ground the player on the pressure gallery, with the +Z camera arm against its solid parapet.
  await page.evaluate(() => {
    const rb=(window as any).__gameplay.body();
    rb.setTranslation({x:14,y:4.21,z:3.32},true);
    rb.setLinvel({x:0,y:0,z:0},true);
  });
  await expect.poll(distance).toBeLessThan(1.1);
  expect(open).toBeGreaterThan(2);
});
