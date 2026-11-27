import type { Page } from '@playwright/test';

type Key = 'KeyW' | 'KeyA' | 'KeyS' | 'KeyD' | 'Space';
type Point = { x: number; y: number; z: number };
type Checkpoint = 'cp-work' | 'cp-explorations' | 'cp-resume' | 'cp-garden' | 'cp-observatory';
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
  { label: 'Jump 3 · operations deck', target: [-4.03, -1.73, 3.8], jumpDelay: 85 },
  { label: 'Follow the clear path around the vents', target: [-3.29, -1.76, 3.8] },
  { label: '01 · Work checkpoint', target: [-3.20, -3.05, 3.8], checkpoint: 'cp-work' },
  { label: 'Walk to the catwalk takeoff', target: [-2.26, -3.59, 3.8] },
  { label: 'Jump 4 · steel catwalk', target: [-1.10, -3.59, 3.225], jumpDelay: 0 },
  { label: 'Jump 5 · transfer deck', target: [-0.64, -2.76, 2.95], jumpDelay: 0 },
  { label: 'Jump 6 · transfer hub', target: [-0.15, -1.20, 2.6], jumpDelay: 0 },
  { label: '02 · Explorations checkpoint', target: [1.19, -0.13, 2.6], checkpoint: 'cp-explorations' },
  { label: 'Line up with the east decks', target: [2.87, -0.22, 2.6] },
  { label: 'Jump 7 · first east deck', target: [4.10, -0.22, 3.1], jumpDelay: 82 },
  { label: 'Jump 8 · turn toward the docking arm', target: [4.67, 1.00, 3.65], jumpDelay: 50 },
  { label: 'Jump 9 · departure dock', target: [5.73, 1.98, 4.2], jumpDelay: 50 },
  { label: '03 · Résumé checkpoint', target: [6.02, 1.02, 4.2], checkpoint: 'cp-resume' },
];

const outerStages: Stage[] = [
  {label:'Leave the airlock by the east gallery', target:[7.8, 2.6, 4.2]},
  {label:'Cross the pressure gallery', target:[14.6, 2.6, 4.2]},
  {label:'Walk to the pump access', target:[21.75, 2.6, 4.2]},
  {label:'Line up at the intake', target:[21.75, 0.98, 4.2]},
  {label:'Jump 10 · lower pump', target:[21.75, -0.64, 4.8], jumpDelay:0},
  {label:'Cross the pump casing', target:[21.75, -1.53, 4.8]},
  {label:'Jump 11 · upper pump', target:[21.75, -3.36, 5.35], jumpDelay:0},
  {label:'Approach the nursery', target:[21.75, -4.44, 5.35]},
  {label:'Jump 12 · nursery access', target:[21.75, -6.12, 5.85], jumpDelay:0},
  {label:'04 · Conservatory checkpoint', target:[21.75, -14.5, 5.85], checkpoint:'cp-garden'},
  {label:'Follow the growing beds north', target:[21.75, -18.45, 5.85]},
  {label:'Enter the instrument bridge', target:[26.4, -18.45, 5.85]},
  {label:'Reach the telescope lift', target:[31.35, -18.45, 5.85]},
  {label:'Take off from the lift', target:[31.35, -19.73, 5.85]},
  {label:'Jump 13 · lower piston', target:[31.35, -21.41, 6.55], jumpDelay:0},
  {label:'Traverse the piston', target:[31.22, -22.65, 6.55]},
  {label:'Jump 14 · upper piston', target:[30.95, -24.36, 7.22], jumpDelay:0},
  {label:'Approach the tracking platform', target:[30.95, -25.34, 7.22]},
  {label:'Jump 15 · upper tracking deck', target:[30.95, -27.05, 7.85], jumpDelay:0},
  {label:'05 · Observatory checkpoint', target:[30.95, -35.05, 7.85], checkpoint:'cp-observatory'},
];

interface RouteSample {
  physical: Point;
  physicalV: Point;
  grounded: boolean;
  cp: string;
  respawns: number;
  cameraDistance: number;
  unlocked: string[];
  renderFrame?: number;
}

export function readRouteSample(page: Page): Promise<RouteSample> {
  return page.evaluate(() => (window as Window & { __gameplay?: { snapshot: () => RouteSample } }).__gameplay!.snapshot());
}

const keys: Key[] = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'];
const buttonIds = { KeyW: 'dpad-up', KeyA: 'dpad-left', KeyS: 'dpad-down', KeyD: 'dpad-right', Space: 'touch-jump-btn' };

export async function routeControls(page: Page, touch: boolean) {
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
  await page.goto(`/tests/e2e/fixtures/gameplay-harness.html${capture ? '?capture=1' : ''}`, {waitUntil: 'domcontentloaded'});
  // The preview button mounts before the assets, physics and first visible frame.
  await page.waitForFunction(() => {
    const preview = (window as Window & { __gameplay?: { snapshot: () => RouteSample } }).__gameplay?.snapshot();
    return preview?.physical && (preview.renderFrame ?? 0) > 0;
  });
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
    for (const stage of [...route, ...outerStages]) {
      await options.onStage?.(stage);
      const origin = await readRouteSample(page);
      let sample = origin;
      let peak = origin.physical.y;
      const [x, z, floor] = stage.target;
      // A straight jump starts with the cross-axis already aligned. Under
      // variable touch dispatch latency, chasing a few centimetres of lateral
      // error in midair can push the capsule off a narrow catwalk.
      const needsX = stage.jumpDelay === undefined || Math.abs(x - origin.physical.x) >= 0.18;
      const needsZ = stage.jumpDelay === undefined || Math.abs(z - origin.physical.z) >= 0.18;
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
        // Brake before fine alignment. Reversing a full-speed input each time a
        // sample crosses the mark can oscillate, particularly on multitouch.
        const nearLanding = Math.abs(p.x - x) < 0.55 && Math.abs(p.z - z) < 0.55
          && Math.abs(p.y - floor) < 0.055 && sample.grounded && Math.abs(v.y) < 0.20;
        if (nearLanding) {
          await controls.hold([]);
          await page.waitForTimeout(150);
          sample = await readRouteSample(page);
          if (overTarget(sample.physical) && sample.grounded && Math.hypot(sample.physicalV.x, sample.physicalV.z) < 0.70) {
            reached = true;
            break;
          }
          const trim: Key[] = [];
          const dx = x - sample.physical.x;
          const dz = z - sample.physical.z;
          if (Math.abs(dx) >= 0.18) trim.push(dx > 0 ? 'KeyD' : 'KeyA');
          if (Math.abs(dz) >= 0.18) trim.push(dz > 0 ? 'KeyS' : 'KeyW');
          if (trim.length) {
            await controls.hold(trim);
            // CDP synchronizes touchStart with the browser before it returns.
            // A keydown needs an explicit interval to reach a physics step.
            await page.waitForTimeout(useTouch ? 0 : 25);
            await controls.hold([]);
          }
          continue;
        }
        const next: Key[] = [];
        if (Date.now() - started >= (stage.jumpDelay ?? 0)) {
          const dx = x - p.x - v.x * 0.058;
          const dz = z - p.z - v.z * 0.058;
          if (needsX && dx > 0.08) next.push('KeyD');
          if (needsX && dx < -0.08) next.push('KeyA');
          if (needsZ && dz > 0.08) next.push('KeyS');
          if (needsZ && dz < -0.08) next.push('KeyW');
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
