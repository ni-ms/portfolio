import { Entity, StandardMaterial, math, type AppBase, type ContainerResource } from 'playcanvas';
import { loadGameAsset } from './assets';
import { isReducedMotion } from '../../motion/reducedMotion';
import { livePlayerTransform } from '../playerTransform';
import { RUNNER_ASSET, RUNNER_SCALE } from '../runnerAnimation';
import { runnerFeet } from './runnerFeet';

type Pose = 'Idle' | 'Run' | 'Takeoff' | 'Airborne' | 'Land' | 'Mantle';

interface RunnerMotion {
  jumped: boolean;
  climbing: boolean;
  nearGround: boolean;
  stairContact: boolean;
  grounded: boolean;
  verticalSpeed: number;
  horizontalSpeed: number;
  respawnCount: number;
}

function animate(model: Entity, resource: ContainerResource, poses: readonly Pose[]) {
  model.addComponent('anim', { activate: false });
  const anim = model.anim!;
  for (const pose of poses) {
    const track = resource.animations.find(asset => asset.resource?.name === pose)?.resource;
    if (!track) throw new Error('Runner GLB is missing the ' + pose + ' animation');
    const loop = pose === 'Idle' || pose === 'Run' || pose === 'Airborne';
    anim.assignAnimation(pose, track, undefined, 1, loop);
  }
  const layer = anim.baseLayer!;
  layer.play('Idle');
  // The game steps the skeleton between physical interpolation and foot IK.
  // Leave the component out of the engine's automatic animation update.
  anim.playing = false;
  layer.update(0);
  return layer;
}

function poseForMotion(current: Pose, time: number, motion: RunnerMotion): Pose {
  if (motion.climbing) return 'Mantle';
  if (motion.jumped) return 'Takeoff';
  const airborne = current === 'Takeoff' || current === 'Airborne';
  if (airborne && (motion.nearGround || motion.stairContact) && motion.verticalSpeed <= 0.3) return 'Land';
  if (airborne || !motion.grounded) return current === 'Takeoff' && time < 0.28 ? 'Takeoff' : 'Airborne';
  const moving = motion.horizontalSpeed > (current === 'Run' ? 0.32 : 0.55);
  if (current === 'Land' && time < (moving ? 0.32 : 0.63)) return 'Land';
  return moving ? 'Run' : 'Idle';
}

function clipSpeed(pose: Pose, motion: RunnerMotion) {
  if (pose === 'Run') return Math.max(0.15, motion.horizontalSpeed / (8.25 * RUNNER_SCALE));
  if (pose === 'Takeoff') return 2;
  if (pose === 'Land') return 2.5;
  return 1;
}

export async function createRunner(app: AppBase, signal?: AbortSignal) {
  const asset = await loadGameAsset(app, RUNNER_ASSET, 'container', signal);
  const resource = asset.resource!;
  const entity = new Entity('Parkour runner', app);
  const model = resource.instantiateRenderEntity({ castShadows: true });
  const operator = resource.instantiateRenderEntity({ castShadows: true });
  const attendant = new Entity('Dispatch operator', app);
  attendant.addChild(operator);
  const badgeMaterial = new StandardMaterial();
  const coat = new StandardMaterial();

  function destroy() {
    entity.destroy();
    attendant.destroy();
    badgeMaterial.destroy();
    coat.destroy();
    app.assets.remove(asset);
    asset.unload();
  }

  try {
    entity.addChild(model);
    app.root.addChild(entity);
    app.root.addChild(attendant);
    const feet = runnerFeet(model, RUNNER_SCALE);
    const soles = [feet[0].sole, feet[1].sole] as const;
    model.setLocalScale(RUNNER_SCALE, RUNNER_SCALE, RUNNER_SCALE);
    const badge = new Entity('Route badge', app);
    badgeMaterial.diffuse.set(0.84, 1, 0.39);
    badgeMaterial.emissive.set(0.22, 0.34, 0.065);
    badgeMaterial.update();
    badge.addComponent('render', { type: 'box', material: badgeMaterial, castShadows: false });
    model.findByName('spine_03')!.addChild(badge);
    badge.setLocalScale(0.23, 0.10, 0.035);
    badge.setLocalPosition(0, 0.12, -0.16);
    const layer = animate(model, resource, ['Idle', 'Run', 'Takeoff', 'Airborne', 'Land', 'Mantle']);

    coat.diffuse.set(0.576, 0.722, 0.278);
    coat.useMetalness = true;
    coat.metalness = 0.18;
    coat.gloss = 0.44;
    coat.update();
    for (const renderer of operator.findComponents('render')) {
      for (const mesh of renderer.meshInstances) {
        if (mesh.material?.name === 'Concrete shell') mesh.material = coat;
      }
    }
    // Keep the glTF scene root name intact for animation track binding.
    attendant.setLocalPosition(-8.47, 2.62, -2.64);
    attendant.setLocalScale(RUNNER_SCALE, RUNNER_SCALE, RUNNER_SCALE);
    attendant.setLocalEulerAngles(0, 1.2 * math.RAD_TO_DEG, 0);
    const idle = animate(operator, resource, ['Idle']);
    idle.update(0.24);

    let pose: Pose = 'Idle';
    let respawns = 0;
    return {
      entity,
      get pose() { return pose; },
      getSoles() { return soles; },
      update(dt: number, firstPerson: boolean, x: number, y: number, z: number, motion: RunnerMotion, deterministic = false) {
        const delta = Math.min(dt, 0.05);
        entity.setLocalPosition(x, y, z);
        entity.setLocalEulerAngles(0, livePlayerTransform.rotationY * math.RAD_TO_DEG, 0);
        entity.enabled = !firstPerson;
        for (const foot of feet) foot.restore();
        if (respawns !== motion.respawnCount) {
          respawns = motion.respawnCount;
          layer.play('Idle');
          layer.activeStateCurrentTime = 0;
          pose = 'Idle';
          for (const foot of feet) foot.clear();
        }
        const next = poseForMotion(pose, layer.activeStateCurrentTime, motion);
        if (next !== pose) {
          const fade = next === 'Takeoff' ? 0.035 : next === 'Land' ? 0.055 : next === 'Mantle' ? 0.06 : 0.075;
          layer.transition(next, fade);
          if (next === 'Takeoff') layer.activeStateCurrentTime = 0.07;
          pose = next;
        }
        const freezeIdle = isReducedMotion() || deterministic;
        // Finish the blend into the resting pose before freezing it.
        const speed = pose === 'Idle' && freezeIdle && !layer.transitioning ? 0 : clipSpeed(pose, motion);
        layer.update(delta * speed);
        if (!freezeIdle) idle.update(delta);
        const groundedPose = pose === 'Idle' || pose === 'Run' || pose === 'Land';
        for (const foot of feet) {
          if (!firstPerson && (motion.nearGround || motion.stairContact) && groundedPose) {
            foot.place(y, delta, motion.horizontalSpeed < 0.95 && pose !== 'Run');
          } else {
            foot.clear();
          }
        }
      },
      destroy,
    };
  } catch (error) {
    destroy();
    throw error;
  }
}

export type Runner = Awaited<ReturnType<typeof createRunner>>;
