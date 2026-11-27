import {
  AppBase,
  AppOptions,
  AnimComponentSystem,
  CameraComponentSystem,
  LightComponentSystem,
  RenderComponentSystem,
  ContainerHandler,
  RenderHandler,
  TextureHandler,
  AnimClipHandler,
  WebglGraphicsDevice,
  Entity,
  Color,
  Vec3,
  TONEMAP_ACES,
} from 'playcanvas';
import { createEnvironment } from './environment';
import { createRunner } from './runner';
import { createPhysics } from './physics';
import type { GameMode } from '../../types/game';
import { livePlayerTransform } from '../playerTransform';

export interface ViewState {
  mode: GameMode;
  light: boolean;
  mobile: boolean;
  reduced: boolean;
  deterministic: boolean;
  visible: boolean;
  firstPerson: boolean;
}
export interface LookState {
  yaw: number;
  pitch: number;
  left: boolean;
  right: boolean;
}

function createApplication(canvas: HTMLCanvasElement) {
  const options = new AppOptions();
  options.graphicsDevice = new WebglGraphicsDevice(canvas, {
    alpha: false,
    stencil: false,
    antialias: true,
    powerPreference: 'high-performance',
  });
  options.componentSystems = [
    RenderComponentSystem,
    CameraComponentSystem,
    LightComponentSystem,
    AnimComponentSystem,
  ];
  options.resourceHandlers = [ContainerHandler, RenderHandler, TextureHandler, AnimClipHandler];
  const app = new AppBase(canvas);
  app.init(options);
  // The two directional lights do not use a local-light cluster or its textures.
  app.scene.clusteredLightingEnabled = false;
  return app;
}

export async function createGame(canvas: HTMLCanvasElement, read: () => ViewState, look: LookState, signal?: AbortSignal) {
  const app = createApplication(canvas);
  const context = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
  function closeApplication() {
    app.destroy();
    // Release the drawing buffer immediately when the on-demand game closes.
    context?.loseContext();
  }
  const results = await Promise.allSettled([
    createPhysics(),
    createEnvironment(app, read().mobile, signal),
    createRunner(app, signal),
  ] as const);
  const [simulation, station, actor] = results;
  if (simulation.status !== 'fulfilled' || station.status !== 'fulfilled' || actor.status !== 'fulfilled') {
    if (simulation.status === 'fulfilled') simulation.value.free();
    if (station.status === 'fulfilled') station.value.destroy();
    if (actor.status === 'fulfilled') actor.value.destroy();
    closeApplication();
    throw results.find((result) => result.status === 'rejected')?.reason;
  }
  const physics = simulation.value,
    environment = station.value,
    runner = actor.value;
  const camera = new Entity('Station camera', app);
  camera.addComponent('camera', { farClip: 220, toneMapping: TONEMAP_ACES });
  app.root.addChild(camera);
  const sun = new Entity('Station key light', app);
  sun.addComponent('light', {
    type: 'directional',
    castShadows: true,
    shadowDistance: 26,
    shadowResolution: read().mobile ? 1024 : 2048,
    shadowBias: 0.12,
    normalOffsetBias: 0.025,
  });
  sun.setEulerAngles(54, -120, 0);
  app.root.addChild(sun);
  const fill = new Entity('Station rim light', app);
  fill.addComponent('light', { type: 'directional', color: new Color(0.8, 0.88, 0.85), intensity: 0.2 });
  fill.setEulerAngles(67, 25, 0);
  app.root.addChild(fill);
  const anchor = new Vec3(),
    direction = new Vec3(),
    position = new Vec3();
  const guard = new physics.rapier.Ball(0.12);
  const identity = { x: 0, y: 0, z: 0, w: 1 };
  let arm = 3.05,
    elapsed = 0,
    accumulator = 0;
  let resumed = true;
  let active = true,
    disposed = false,
    light: boolean | undefined;
  const step = 1 / 60;
  let resolutionScale = 1;
  let sampleTime = 0, sampleFrames = 0;
  function resize() {
    const { mobile } = read();
    const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
    const budget = mobile ? 950_000 : 3_200_000;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.75,
      Math.sqrt(budget / (width * height)));
    app.graphicsDevice.maxPixelRatio = pixelRatio * resolutionScale;
    app.graphicsDevice.resizeCanvas(width, height);
  }
  function adaptResolution(dt: number) {
    sampleTime += dt;
    sampleFrames++;
    if (sampleTime < 2) return;
    const average = sampleTime / sampleFrames;
    sampleTime = sampleFrames = 0;
    const next = average > 0.041 ? Math.max(0.7, resolutionScale - 0.1)
      : average < 0.024 ? Math.min(1, resolutionScale + 0.05) : resolutionScale;
    if (next !== resolutionScale) {
      resolutionScale = next;
      resize();
    }
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  function update(frameDelta: number) {
    if (!active || disposed) return;
    const state = read();
    const dt = resumed ? 0 : Math.min(frameDelta, 0.1);
    resumed = false;
    elapsed += dt;
    if (!state.deterministic && dt > 0) adaptResolution(dt);
    if (state.light !== light) {
      light = state.light;
      environment.theme(light);
      app.scene.ambientLight.set(light ? 0.55 : 0.45, light ? 0.58 : 0.49, light ? 0.55 : 0.47);
      app.scene.exposure = light ? 0.88 : 0.77;
      sun.light!.intensity = light ? 2.2 : 1.9;
      camera.camera!.clearColor = light ? new Color(0.39, 0.45, 0.42) : new Color(0.055, 0.074, 0.075);
    }
    const playing = state.mode !== 'preview';
    if (playing) {
      look.yaw += (Number(look.left) - Number(look.right)) * dt * 1.85;
      accumulator += dt;
      while (accumulator >= step) {
        physics.step(look.yaw, step);
        accumulator -= step;
      }
      physics.interpolate(accumulator / step);
    } else accumulator = 0;
    const p = livePlayerTransform.position;
    runner.update(dt, playing && state.firstPerson, p.x, p.y, p.z, physics.motion, state.deterministic);
    physics.motion.jumped = false;
    environment.update(dt, state.deterministic || state.reduced);
    const lens = camera.camera!;
    lens.fov = playing ? (state.firstPerson ? 73 : state.mobile ? 59 : 55) : 38;
    lens.nearClip = state.firstPerson ? 0.035 : 0.07;
    if (!playing) {
      const narrow = state.mobile || canvas.clientWidth < 640;
      const drift = state.reduced || state.deterministic ? 0 : Math.sin(elapsed * 0.32) * 0.09;
      camera.setPosition(narrow ? -1.9 : 0.7 + drift, narrow ? 4.85 : 4.1, narrow ? 8.7 : 8.05);
      camera.lookAt(-3.2, 2, 0.18);
    } else if (state.firstPerson) {
      camera.setPosition(p.x, p.y + 0.76, p.z);
      camera.setEulerAngles(((look.pitch - 0.07) * 180) / Math.PI, (look.yaw * 180) / Math.PI, 0);
    } else {
      anchor.set(p.x, p.y + 0.74, p.z);
      const elevation = Math.max(0.08, Math.min(1.1, 0.38 - look.pitch));
      const horizontal = Math.cos(elevation),
        reach = state.mobile ? 3.4 : 3.05;
      direction.set(Math.sin(look.yaw) * horizontal, Math.sin(elevation), Math.cos(look.yaw) * horizontal);
      const h = lens.nearClip * Math.tan((lens.fov * Math.PI) / 360);
      guard.radius = Math.hypot(h, (h * canvas.clientWidth) / Math.max(1, canvas.clientHeight), 0.07);
      const filter = physics.rapier.QueryFilterFlags;
      const hit = physics.world.castShape(
        anchor,
        identity,
        direction,
        guard,
        0.012,
        reach,
        true,
        filter.ONLY_FIXED | filter.EXCLUDE_SENSORS,
      );
      const available = hit ? Math.max(0, Math.min(reach, hit.time_of_impact - 0.012)) : reach;
      arm =
        state.reduced || state.deterministic || available < arm
          ? available
          : arm + (available - arm) * (1 - Math.exp(-8 * dt));
      camera.setPosition(position.copy(direction).mulScalar(arm).add(anchor));
      camera.setEulerAngles(((-elevation + 0.12) * 180) / Math.PI, (look.yaw * 180) / Math.PI, 0);
    }
  }
  function visible(value: boolean) {
    if (disposed || value === active) return;
    active = value;
    resumed = true;
    if (active) app.requestAnimationFrame();
    else cancelAnimationFrame(app.frameRequestId);
  }
  const runtime = {
    app,
    camera,
    physics,
    runner,
    look,
    visible,
    get active() {
      return active;
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(app.frameRequestId);
      observer.disconnect();
      games.delete(canvas);
      runner.destroy();
      environment.destroy();
      physics.free();
      closeApplication();
    },
  };
  games.set(canvas, runtime);
  app.on('update', update);
  app.start();
  visible(read().visible);
  return runtime;
}
export type GameRuntime = Awaited<ReturnType<typeof createGame>>;
const games = new WeakMap<HTMLCanvasElement, GameRuntime>();
export function gameForCanvas(canvas: HTMLCanvasElement | null) {
  return canvas ? games.get(canvas) : undefined;
}
