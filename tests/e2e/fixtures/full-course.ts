import type { Page } from '@playwright/test';

type Key = 'KeyW' | 'KeyA' | 'KeyS' | 'KeyD' | 'Space';
type Point = { x: number; y: number; z: number };
type Checkpoint = 'cp-work' | 'cp-explorations' | 'cp-resume';
interface Stage {
  label: string;
  target: [x: number, z: number, floor: number];
  jumpDelay?: number;
  checkpoint?: Checkpoint;
}

const stages: Stage[] = [
  { label: 'Line up on the takeoff strip', target: [-4.12, 2.85, 1.2] },
  { label: 'Jump 1 · first service deck', target: [-4.12, 1.16, 1.95], jumpDelay: 0 },
  { label: 'Jump 2 · upper service deck', target: [-4.12, -0.52, 2.86], jumpDelay: 60 },
  { label: 'Jump 3 · Work roof', target: [-4.03, -1.73, 3.8], jumpDelay: 85 },
  { label: 'Follow the clear path around the vents', target: [-3.29, -1.76, 3.8] },
  { label: '01 · Work checkpoint', target: [-3.20, -3.05, 3.8], checkpoint: 'cp-work' },
  { label: 'Walk to the catwalk takeoff', target: [-2.26, -3.20, 3.8] },
  { label: 'Jump 4 · steel catwalk', target: [-1.13, -3.20, 3.225], jumpDelay: 0 },
  { label: 'Jump 5 · transfer deck', target: [-0.80, -2.07, 2.95], jumpDelay: 0 },
  { label: 'Jump 6 · courtyard terrace', target: [-0.15, -1.20, 2.6], jumpDelay: 0 },
  { label: '02 · Explorations checkpoint', target: [1.19, -0.13, 2.6], checkpoint: 'cp-explorations' },
  { label: 'Line up with the east decks', target: [2.87, -0.22, 2.6] },
  { label: 'Jump 7 · first east deck', target: [3.89, -0.22, 3.1], jumpDelay: 82 },
  { label: 'Jump 8 · upper east deck', target: [4.76, -0.20, 3.65], jumpDelay: 115 },
  { label: 'Jump 9 · Résumé roof', target: [5.77, -0.20, 4.2], jumpDelay: 92 },
  { label: '03 · Résumé checkpoint', target: [6.02, 1.02, 4.2], checkpoint: 'cp-resume' },
];

interface RouteSample {
  physical: Point;
  physicalV: Point;
  grounded: boolean;
  cp: string;
  respawns: number;
  cameraDistance: number;
  unlocked: string[];
}

export function readRouteSample(page: Page): Promise<RouteSample> {
  return page.evaluate(() => (window as Window & { __gameplay?: { snapshot: () => RouteSample } }).__gameplay!.snapshot());
}

const keys: Key[] = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'];
const buttonIds = { KeyW: 'dpad-up', KeyA: 'dpad-left', KeyS: 'dpad-down', KeyD: 'dpad-right', Space: 'touch-jump-btn' };

async function routeControls(page: Page, touch: boolean) {
  let held: Key[] = [];
  const cdp = touch ? await page.context().newCDPSession(page) : undefined;
  const points = new Map<Key, {x: number; y: number; id: number}>();
  if (cdp) {
    for (const [id, key] of keys.entries()) {
      const box = await page.getByTestId(buttonIds[key]).boundingBox();
      if (!box) throw new Error(`Touch control ${key} is missing`);
      points.set(key, { id: id + 1, x: box.x + box.width / 2, y: box.y + box.height / 2 });
    }
  }
  return {
    async hold(next: Key[]) {
      const released = held.filter(key => !next.includes(key));
      const pressed = next.filter(key => !held.includes(key));
      if (cdp) {
        if (released.length) await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchEnd', touchPoints: released.length === held.length ? [] : released.map(key => points.get(key)!),
        });
        if (pressed.length) await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart', touchPoints: next.map(key => points.get(key)!),
        });
      } else {
        for (const key of released) await page.keyboard.up(key);
        for (const key of pressed) await page.keyboard.down(key);
      }
      held = next;
    },
  };
}

export async function enterFullCourse(page: Page, capture: boolean) {
  await page.goto(`/tests/e2e/fixtures/gameplay-harness.html${capture ? '?capture=1' : ''}`);
  await page.getByTestId('enter-play-btn').click();
  if (capture && await page.getByTestId('inline-expand-btn').isVisible()) {
    await page.getByTestId('inline-expand-btn').click();
  }
  await page.waitForFunction(() => {
    const runner = (window as Window & { __gameplay?: { snapshot: () => RouteSample } }).__gameplay?.snapshot();
    return runner?.physical && runner.grounded && Math.abs(runner.physical.y - 1.2) < 0.04;
  });
}

export async function runFullCourse(page: Page, useTouch: boolean, options: {
  onStage?: (stage: Stage) => Promise<void>;
  onLanding?: (stage: Stage, sample: RouteSample, peak: number) => Promise<void>;
  checkStairs?: boolean;
} = {}) {
  const controls = await routeControls(page, useTouch);
  const start = await readRouteSample(page);
  const route = options.checkStairs ? [...stages.flatMap(stage => stage.checkpoint === 'cp-explorations' ? [stage,
    { label: 'Descend the courtyard stairs', target: [1.14, 1.69, 1.8] },
    { label: 'Climb back to the courtyard roof', target: [1.14, -0.15, 2.6] },
  ] satisfies Stage[] : [stage]),
    { label: 'Enter the Résumé stair flight', target: [6.90, 2.75, 4.2] },
    { label: 'Descend onto its lower landing', target: [6.90, 6.38, 3.0] },
    { label: 'Climb the stairs back to the Résumé roof', target: [6.90, 2.63, 4.2] },
  ] satisfies Stage[] : stages;
  const completed: string[] = [];
  let expectedCheckpoint = start.cp;
  try {
    for (const stage of route) {
      await options.onStage?.(stage);
      const origin = await readRouteSample(page);
      let sample = origin;
      let peak = origin.physical.y;
      const [x, z, floor] = stage.target;
      const overTarget = (point: Point) => Math.abs(point.x - x) < 0.18 && Math.abs(point.z - z) < 0.18
        && Math.abs(point.y - floor) < 0.055;
      if (stage.jumpDelay !== undefined) await controls.hold(['Space']);
      const started = Date.now();
      let reached = false;
      while (Date.now() - started < 4200) {
        sample = await readRouteSample(page);
        const { physical: p, physicalV: v } = sample;
        peak = Math.max(peak, p.y);
        if (sample.respawns !== start.respawns) throw new Error(`${stage.label} respawned at ${JSON.stringify(p)}`);
        if (overTarget(p) && sample.grounded && Math.abs(v.y) < 0.20 && Math.hypot(v.x, v.z) < 2.0) {
          await controls.hold([]);
          await page.waitForTimeout(115);
          sample = await readRouteSample(page);
          if (overTarget(sample.physical) && Math.hypot(sample.physicalV.x, sample.physicalV.z) < 0.70) {
            reached = true;
            break;
          }
          continue;
        }
        const next: Key[] = [];
        if (Date.now() - started >= (stage.jumpDelay ?? 0)) {
          const dx = x - p.x - v.x * 0.058;
          const dz = z - p.z - v.z * 0.058;
          if (dx > 0.08) next.push('KeyD');
          if (dx < -0.08) next.push('KeyA');
          if (dz > 0.08) next.push('KeyS');
          if (dz < -0.08) next.push('KeyW');
        }
        if (stage.jumpDelay !== undefined && Date.now() - started < 240) next.push('Space');
        await controls.hold(next);
        await page.waitForTimeout(22);
      }
      await controls.hold([]);
      if (!reached || !sample.grounded || (stage.jumpDelay !== undefined && peak < origin.physical.y + 0.23)) {
        throw new Error(`${stage.label}: expected ${JSON.stringify(stage.target)}, got ${JSON.stringify(sample)} (peak ${peak.toFixed(2)})`);
      }
      expectedCheckpoint = stage.checkpoint ?? expectedCheckpoint;
      if (sample.cp !== expectedCheckpoint || !sample.unlocked.includes(expectedCheckpoint)) {
        throw new Error(`${stage.label}: expected ${expectedCheckpoint}, got ${sample.cp}`);
      }
      completed.push(stage.label);
      await options.onLanding?.(stage, sample, peak);
    }
  } finally {
    await controls.hold([]);
  }
  return completed;
}
