import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BoundingBox, Entity, Mat4, Ray, Vec3, type MeshInstance } from 'playcanvas';
import { gameForCanvas } from '../../../src/game/playcanvas/runtime';
import { GameExperience } from '../../../src/game/GameExperience';
import { gameStore } from '../../../src/game/gameStore';
import { livePlayerTransform } from '../../../src/game/playerTransform';
import { CHECKPOINTS, COURSE_BOUNDS } from '../../../src/game/courseConfig';

function runtime() {
  return gameForCanvas(document.querySelector('canvas'));
}

function body() {
  return runtime()?.physics.body;
}

function coords(v: { x: number; y: number; z: number }) {
  return [v.x, v.y, v.z];
}

let respawns = 0;
let isRespawning = false;
gameStore.subscribe(() => {
  const next = gameStore.getState().isRespawning;
  if (next && !isRespawning) respawns++;
  isRespawning = next;
});

function snapshot() {
  const game = runtime();
  const treads = game?.app.root.findByName('Station stair treads');
  const camera = game?.camera.getPosition();
  const runner = game?.runner.entity;
  const knee = runner?.findByName('calf_l')?.getLocalRotation();
  const p = livePlayerTransform;
  const b = body();
  return {
    t: performance.now(),
    mode: gameStore.getState().mode,
    cp: gameStore.getState().currentCheckpointId,
    unlocked: gameStore.getState().checkpoints.filter((cp) => cp.unlocked).map((cp) => cp.id),
    input: { ...gameStore.getState().input },
    grounded: p.isGrounded,
    p: coords(p.position),
    v: coords(p.linvel),
    physical: b?.translation(),
    respawns,
    cameraYaw: game ? Math.atan2(-game.camera.forward.x, -game.camera.forward.z) : undefined,
    runnerVisible: runner?.enabled,
    cameraDistance: camera ? Math.hypot(camera.x - p.position.x, camera.y - p.position.y, camera.z - p.position.z) : undefined,
    cameraPosition: camera && coords(camera),
    runnerPosition: runner && coords(runner.getPosition()),
    physicalV: b?.linvel(),
    frameloop: game ? (game.active ? 'always' : 'never') : undefined,
    hidden: document.hidden,
    visibility: document.visibilityState,
    rect: document.querySelector('.scene-canvas-container')?.getBoundingClientRect().toJSON(),
    canvas: document.querySelectorAll('canvas').length,
    renderFrame: game?.app.graphicsDevice.renderVersion,
    runnerPose: game?.runner.pose,
    runnerKnee: knee && [knee.x, knee.y, knee.z, knee.w],
    landingDetails: treads instanceof Entity && Boolean(treads.render?.meshInstances.length),
    locked: document.body.classList.contains('scroll-locked'),
    scrollY: window.scrollY,
    focus:
      (document.activeElement as HTMLElement)?.getAttribute('data-testid') ||
      document.activeElement?.id ||
      document.activeElement?.tagName,
  };
}

const boundsByBatch = new WeakMap<MeshInstance, BoundingBox[]>();

function treadBounds(batch: MeshInstance) {
  const saved = boundsByBatch.get(batch);
  if (saved) return saved;
  const instances = batch.instancingData;
  if (!instances?.vertexBuffer || !batch.mesh) return [];
  const transforms = new Float32Array(instances.vertexBuffer.storage);
  const bounds: BoundingBox[] = [];
  const matrix = new Mat4();
  for (let i = 0; i < instances.count; i++) {
    matrix.data.set(transforms.subarray(16 * i, 16 * (i + 1)));
    const box = new BoundingBox();
    // The station's instanced stair treads are axis-aligned solid boxes.
    box.setFromTransformedAabb(batch.mesh.aabb, matrix);
    bounds.push(box);
  }
  boundsByBatch.set(batch, bounds);
  return bounds;
}

function soles() {
  const game = runtime();
  if (!game) return [];
  const treads = game.app.root.findByName('Station stair treads');
  const batches = treads instanceof Entity ? treads.render?.meshInstances : undefined;
  const bounds = batches?.flatMap(treadBounds) ?? [];
  const ray = new Ray(new Vec3(), new Vec3(0, -1, 0));
  const hit = new Vec3();
  return game.runner.getSoles().map(sole => {
    const point = sole.getPosition();
    ray.origin.copy(point).y += 0.55;
    let tread: number | undefined;
    for (const box of bounds) {
      if (box.intersectsRay(ray, hit) && ray.origin.y - hit.y <= 0.86 && (tread === undefined || hit.y > tread)) {
        tread = hit.y;
      }
    }
    return {y: point.y, tread};
  });
}

(window as any).__gameplay = {
  snapshot,
  soles,
  body,
  CHECKPOINTS,
  COURSE_BOUNDS,
  gameStore,
};

function App() {
  const [mounted, setMounted] = useState(true);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  (window as any).__gameplay.setMounted = setMounted;
  (window as any).__gameplay.setTheme = setTheme;

  return (
    <>
      <div id="toolbar">
        <a id="before-link" href="#after">
          Outside before
        </a>
        <button id="theme-btn" onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}>
          Toggle Theme
        </button>
      </div>
      <div id="viewport">
        {mounted && (
          <GameExperience
            theme={theme}
            forceDeterministic={!new URLSearchParams(location.search).has('capture')}
            onNavigate={(href) => {
              (window as any).__lastNav = href;
            }}
          />
        )}
      </div>
      <div id="after">
        <a id="after-link" href="#toolbar">
          Outside after
        </a>
        <p>Scrollable page content for viewport and focus cleanup verification.</p>
      </div>
    </>
  );
}

createRoot(document.getElementById('gameplay-root')!).render(<App />);
