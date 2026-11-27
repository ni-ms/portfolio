import RAPIER from '@dimforge/rapier3d-compat';
import type { CheckpointId } from '../../types/game';
import { JumpController, normalizeMovementInput } from '../controllerUtils';
import {
  AIRLOCK_FRAME, CHECKPOINTS, COURSE_BOUNDS, PAD_COLUMNS, RAMP_DEFINITIONS, stairFooting, stairRails,
  type RampConfig,
} from '../courseConfig';
import { CLIMB_LEDGES, findClimbLedge, HATCH_DEPTH, HATCH_WIDTH, HATCH_Z, mantleTarget, MANTLE_DURATION, type Mantle } from '../climbLedges';
import { NURSERY_BEDS, OUTER_DECKS, OUTER_WALLS } from '../outerCourse';
import { gameStore } from '../gameStore';
import { livePlayerTransform } from '../playerTransform';

type Triple = [number, number, number];
interface Box { position: Triple; size: Triple }
interface Surface {
  type: 'ground' | 'platform' | 'barrier' | 'ramp';
  checkpointId?: CheckpointId;
  ramp?: RampConfig;
}

const floor: Surface = {type: 'ground'};
const platform: Surface = {type: 'platform'};
const barrier: Surface = {type: 'barrier'};
const zero = {x: 0, y: 0, z: 0};

function createCourse(world: RAPIER.World) {
  // All static shapes share one rigid body. Each collider carries its own surface
  // classification for the ground probe, including named ramps and checkpoint decks.
  const station = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const surfaces = new Map<number, Surface>();

  function cuboid(position: Triple, half: Triple, surface: Surface, friction: number, pitch = 0, yaw = 0) {
    const shape = RAPIER.ColliderDesc.cuboid(...half).setTranslation(...position).setFriction(friction);
    if (pitch) shape.setRotation({x: Math.sin(pitch / 2), y: 0, z: 0, w: Math.cos(pitch / 2)});
    if (yaw) shape.setRotation({x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2)});
    surfaces.set(world.createCollider(shape, station).handle, surface);
  }

  function box({position, size}: Box, surface = platform, friction = 0.5) {
    cuboid(position, [size[0] / 2, size[1] / 2, size[2] / 2], surface, friction);
  }

  const {startRooftop: start, workRooftop: work, explorationRooftop: hub, resumeRooftop: dock} = COURSE_BOUNDS;
  box(COURSE_BOUNDS.groundSlab, floor, 0.8);
  box(start.mainSlab, {type: 'platform', checkpointId: 'cp-start'}, 0.8);
  box(work.mainSlab, {type: 'platform', checkpointId: 'cp-work'}, 0.8);
  box(hub.upperTerrace, {type: 'platform', checkpointId: 'cp-explorations'}, 0.8);
  box(dock.mainSlab, {type: 'platform', checkpointId: 'cp-resume'}, 0.8);
  for (const slab of [start.lowerLanding, hub.lowerTerrace, dock.lowerLanding, ...COURSE_BOUNDS.steppingPlatforms]) {
    box(slab, platform, 0.8);
  }
  for (const deck of OUTER_DECKS) box(deck, {type: 'platform', checkpointId: deck.checkpointId}, 0.8);
  for (const ramp of RAMP_DEFINITIONS) {
    cuboid(ramp.position, ramp.colliderArgs, {type: 'ramp', ramp}, 0, ramp.rotation[0]);
  }
  for (const flight of [start.stairs, hub.stairs, dock.stairs]) box(stairFooting(flight));
  for (const rail of stairRails(dock.stairs)) cuboid(rail.position, rail.colliderArgs, barrier, 0.5, rail.rotation[0]);
  for (const base of [...COURSE_BOUNDS.serviceFoundations, ...PAD_COLUMNS]) box(base, floor);

  for (const {position: [x, y, z], size} of work.hvacUnits) box({position: [x, y + size[1] / 2, z], size}, barrier);
  for (const {position: [x, y, z], size} of hub.planters) box({position: [x, y + size[1] / 2, z], size}, barrier, 0.6);
  const obstacles = [...COURSE_BOUNDS.architecturalObstacles, ...AIRLOCK_FRAME, ...OUTER_WALLS, ...NURSERY_BEDS];
  for (const obstacle of obstacles) box(obstacle, barrier);
  for (const {start: [x, y, z], end, height, thickness} of COURSE_BOUNDS.balustrades) {
    const dx = end[0] - x;
    const dz = end[2] - z;
    cuboid([x + dx / 2, y + height / 2, z + dz / 2],
      [thickness / 2, height / 2, Math.hypot(dx, dz) / 2], barrier, 0.2, 0, Math.atan2(dx, dz));
  }
  for (const {face, top} of CLIMB_LEDGES) {
    box({position: [face + HATCH_WIDTH / 2, top / 2, HATCH_Z], size: [HATCH_WIDTH, top, HATCH_DEPTH]});
  }
  box({position: [-7.7, 2.05, -2.7], size: [2.64, 4.1, 1.72]});
  const killPlane = world.createCollider(RAPIER.ColliderDesc.cuboid(50, 0.5, 50).setTranslation(0, -4, 0).setSensor(true), station);
  return {surfaces, killPlane};
}

function currentSpawn() {
  const {currentCheckpointId, checkpoints} = gameStore.getState();
  return (checkpoints.find(cp => cp.id === currentCheckpointId) ?? checkpoints[0]).spawnPosition;
}

const restingMotion = {
  jumped: false, climbing: false, nearGround: true, stairContact: false, grounded: true,
  verticalSpeed: 0, horizontalSpeed: 0, mantleProgress: 0,
};

// Shared with the runner. A jump edge persists across substeps until the renderer consumes it.
export const runnerMotion = {...restingMotion, respawnCount: 0};

let initialization: Promise<void> | undefined;
function initRapier() {
  return initialization ??= RAPIER.init().catch(error => {
    initialization = undefined;
    throw error;
  });
}

export async function createPhysics() {
  await initRapier();
  const world = new RAPIER.World({x: 0, y: -18, z: 0});
  const {surfaces, killPlane} = createCourse(world);
  const spawn = currentSpawn();
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...spawn)
    .lockRotations().setLinearDamping(0.6).setAngularDamping(1).setUserData({type: 'player'}));
  const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(0.2, 0.2)
    .setTranslation(0, 0.4, 0).setFriction(0.2), body);
  const groundRay = new RAPIER.Ray({...zero}, {x: 0, y: -1, z: 0});
  const jump = new JumpController();
  const previousPosition = body.translation();
  const currentPosition = body.translation();
  let previousYaw = Math.PI;
  let rotation = Math.PI;
  let heading = Math.PI;
  let clockMs = 0;
  let mantle: Mantle | undefined;
  let freed = false;
  Object.assign(runnerMotion, restingMotion, {respawnCount: 0});
  livePlayerTransform.linvel.set(0, 0, 0);

  function reset() {
    const [x, y, z] = currentSpawn();
    body.setTranslation({x, y, z}, true);
    body.setLinvel(zero, true);
    body.setAngvel(zero, true);
    Object.assign(previousPosition, {x, y, z});
    Object.assign(currentPosition, previousPosition);
    previousYaw = rotation = heading = Math.PI;
    mantle = undefined;
    jump.reset();
    Object.assign(runnerMotion, restingMotion);
    runnerMotion.respawnCount++;
    livePlayerTransform.linvel.set(0, 0, 0);
    gameStore.setState({isRespawning: false, isGrounded: true});
  }

  function driveMantle(climb: Mantle, dt: number, position: RAPIER.Vector) {
    climb.elapsed += dt;
    const target = mantleTarget(climb, climb.elapsed);
    const invDt = 1 / Math.max(dt, 1 / 120);
    const x = Math.min(3.8, Math.max(-3.8, (target.x - position.x) * invDt));
    const y = Math.min(3.8, Math.max(-3.8, (target.y - position.y) * invDt + 0.15));
    const z = Math.min(2, Math.max(-2, (target.z - position.z) * invDt));
    body.setLinvel({x, y, z}, true);
    heading = Math.PI / 2;
    Object.assign(runnerMotion, {climbing: true, jumped: false, grounded: false, nearGround: false,
      stairContact: false, verticalSpeed: y, horizontalSpeed: Math.hypot(x, z),
      mantleProgress: Math.min(1, climb.elapsed / MANTLE_DURATION)});
    if (climb.elapsed >= MANTLE_DURATION) mantle = undefined;
  }

  function drive(yaw: number, dt: number) {
    const store = gameStore.getState();
    if (store.isRespawning) return reset();
    const position = body.translation();
    if (position.y < -15 || world.intersectionPair(capsule, killPlane)) return store.actions.respawnPlayer();

    Object.assign(groundRay.origin, position);
    groundRay.origin.y += 0.35;
    const hit = world.castRay(groundRay, 0.58, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, body);
    const distance = hit?.timeOfImpact ?? Infinity;
    const surface = hit && surfaces.get(hit.collider.handle);
    const grounded = hit !== null;
    if (store.isGrounded !== grounded) gameStore.setState({isGrounded: grounded});
    jump.updateGrounded(grounded, clockMs);
    jump.updateJumpInput(Boolean(store.input.jump), clockMs);

    const velocity = body.linvel();
    if (distance <= 0.4 && velocity.y <= 0.3) {
      if (surface?.type === 'ground') return store.actions.respawnPlayer();
      if (surface?.checkpointId && surface.checkpointId !== store.currentCheckpointId) {
        const cp = CHECKPOINTS.find(checkpoint => checkpoint.id === surface.checkpointId)!;
        if (Math.hypot(position.x - cp.position[0], position.z - cp.position[2]) <= 0.76) store.actions.reachCheckpoint(cp.id);
      }
    }

    const input = normalizeMovementInput(store.input);
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const moveX = cos * input.x + sin * input.z;
    const moveZ = cos * input.z - sin * input.x;
    const wantsJump = jump.canJump(clockMs, grounded);
    if (!mantle && wantsJump && distance <= 0.42) {
      const ledge = findClimbLedge(position, moveX);
      if (ledge) {
        jump.executeJump(clockMs);
        mantle = {...ledge, start: position, elapsed: 0};
      }
    }
    if (mantle) return driveMantle(mantle, dt, position);
    if (wantsJump) jump.executeJump(clockMs);
    const acceleration = 1 - Math.exp(-(grounded ? 24 : 18) * dt);
    const x = velocity.x + (moveX * 5.2 - velocity.x) * acceleration;
    const z = velocity.z + (moveZ * 5.2 - velocity.z) * acceleration;
    let y = wantsJump ? 6.55 : velocity.y;
    const ramp = distance <= 0.49 && surface?.ramp;
    if (!jump.isJumping(clockMs)) {
      if (ramp) {
        const slopeSpeed = (x * ramp.uphillDirXZ[0] + z * ramp.uphillDirXZ[1]) * ramp.slope;
        y = Math.min(slopeSpeed, Math.max(0, ramp.maxY + 0.025 - position.y) / Math.max(dt, 1 / 60));
      } else if (runnerMotion.stairContact && surface?.type === 'platform' && distance <= 0.49) {
        y = Math.min(y, 0);
      }
    }
    body.setLinvel({x, y, z}, true);
    if (input.isMoving) heading = Math.atan2(moveX, moveZ);
    Object.assign(runnerMotion, {jumped: runnerMotion.jumped || wantsJump, climbing: false, grounded,
      nearGround: distance <= 0.4, stairContact: Boolean(ramp), horizontalSpeed: Math.hypot(velocity.x, velocity.z),
      verticalSpeed: y, mantleProgress: 0});
  }

  function interpolate(alpha: number) {
    livePlayerTransform.position.set(
      previousPosition.x + (currentPosition.x - previousPosition.x) * alpha,
      previousPosition.y + (currentPosition.y - previousPosition.y) * alpha,
      previousPosition.z + (currentPosition.z - previousPosition.z) * alpha,
    );
    livePlayerTransform.rotationY = previousYaw + (rotation - previousYaw) * alpha;
    livePlayerTransform.isGrounded = runnerMotion.grounded;
  }

  function step(yaw: number, dt: number) {
    clockMs += dt * 1000;
    world.timestep = dt;
    previousYaw = rotation;
    Object.assign(previousPosition, currentPosition);
    drive(yaw, dt);
    world.step();
    Object.assign(currentPosition, body.translation());
    const delta = Math.atan2(Math.sin(heading - rotation), Math.cos(heading - rotation));
    rotation += delta * (1 - Math.exp(-18 * dt));
    const velocity = body.linvel();
    livePlayerTransform.linvel.set(velocity.x, velocity.y, velocity.z);
    interpolate(1);
  }

  interpolate(1);
  return {
    world, body, rapier: RAPIER, step, interpolate, motion: runnerMotion, previousPosition, currentPosition,
    get facing() { return rotation; },
    free() {
      if (freed) return;
      freed = true;
      surfaces.clear();
      world.free();
    },
  };
}
