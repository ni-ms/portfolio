import React, { useRef, useMemo, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  RigidBody,
  RapierRigidBody,
  CapsuleCollider,
  useRapier,
  useBeforePhysicsStep,
} from '@react-three/rapier';
import * as THREE from 'three';
import { gameStore } from './gameStore';
import { normalizeMovementInput, JumpController } from './controllerUtils';
import { livePlayerTransform, updateLivePlayerTransform } from './playerTransform';
import { findClimbLedge, mantleTarget, MANTLE_DURATION, type Mantle } from './climbLedges';
import { CHECKPOINTS, RAMP_DEFINITIONS } from './courseConfig';
import { RUNNER_SCALE, useRunnerAnimation } from './runnerAnimation';

export interface PlayerControllerProps {
  firstPerson?: boolean;
  initialPosition?: [number, number, number];
  moveSpeed?: number;
  jumpVelocity?: number;
  playerRef?: React.RefObject<THREE.Object3D | null>;
}

export function PlayerController({
  initialPosition,
  firstPerson = false,
  moveSpeed = 5.2,
  jumpVelocity = 6.55,
  playerRef,
}: PlayerControllerProps) {
  const rigidBodyRef = useRef<RapierRigidBody>(null);
  const visualGroupRef = useRef<THREE.Group>(null);
  const currentRotationY = useRef(Math.PI);
  const mantle = useRef<Mantle | null>(null);
  const camera = useThree(state => state.camera);
  const simulationTime = useRef(0);
  const facing = useRef(Math.PI);
  const motion = useRef({ jumped:false, climbing:false, grounded:true, nearGround:true, stairContact:false,
    horizontalSpeed:0, verticalSpeed:0 });
  const wasOnStairs = useRef(false);
  const { runner, reducedMotion } = useRunnerAnimation();
  const directions = useMemo(() => ({
    forward: new THREE.Vector3(),
    right: new THREE.Vector3(),
    move: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0),
  }), []);

  const rapier = useRapier();
  const jumpController = useMemo(() => new JumpController(100, 120, 200), []);

  // Compute spawn position strictly once on mount
  const initialSpawn = useRef(
    initialPosition ||
    gameStore.getState().checkpoints.find(
      (c) => c.id === gameStore.getState().currentCheckpointId
    )?.spawnPosition ||
    gameStore.getState().checkpoints[0].spawnPosition
  ).current;

  // Initial placement strictly on mount (or if initialPosition prop changes).
  // IMPORTANT: Reaching checkpoints during normal traversal must NEVER teleport the player.
  useEffect(() => {
    if (rigidBodyRef.current) {
      rigidBodyRef.current.setTranslation(
        { x: initialSpawn[0], y: initialSpawn[1], z: initialSpawn[2] },
        true
      );
      rigidBodyRef.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
      rigidBodyRef.current.setAngvel({ x: 0, y: 0, z: 0 }, true);
      updateLivePlayerTransform(
        initialSpawn[0],
        initialSpawn[1],
        initialSpawn[2],
        0,
        0,
        0,
        currentRotationY.current,
        true
      );
    }
  }, [initialSpawn]);

  useBeforePhysicsStep((world) => {
    const rb = rigidBodyRef.current;
    if (!rb) return;

    // Freeze simulation updates if tab/document is hidden
    if (typeof document !== 'undefined' && document.hidden) return;

    const store = gameStore.getState();
    const isPlayActive = store.mode === 'play-inline' || store.mode === 'play-overlay';

    // When in preview mode, pause controller update to preserve simulation state without drift
    if (!isPlayActive) return;

    const safeDelta = world.timestep;
    simulationTime.current += safeDelta * 1000;
    const now = simulationTime.current;

    // 1. Check for manual or kill-plane respawn request
    if (store.isRespawning) {
      const targetCp =
        store.checkpoints.find((c) => c.id === store.currentCheckpointId) ||
        store.checkpoints[0];
      const [sx, sy, sz] = targetCp.spawnPosition;

      rb.setTranslation({ x: sx, y: sy, z: sz }, true);
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      rb.setAngvel({ x: 0, y: 0, z: 0 }, true);

      jumpController.reset();
      mantle.current = null;
      wasOnStairs.current = false;
      runner.reset();
      facing.current = Math.PI;
      Object.assign(motion.current, {jumped:false, climbing:false, grounded:true, nearGround:true, stairContact:false, horizontalSpeed:0, verticalSpeed:0});
      currentRotationY.current = Math.PI;
      if (visualGroupRef.current) visualGroupRef.current.rotation.y = Math.PI;
      updateLivePlayerTransform(sx, sy, sz, 0, 0, 0, currentRotationY.current, true);
      if (playerRef?.current) {
        playerRef.current.position.set(sx, sy, sz);
      }
      gameStore.setState({ isRespawning: false, isGrounded: true });
      return;
    }

    const pos = rb.translation();

    // 2. Kill plane check (fallback if below course)
    if (pos.y < -15.0) {
      store.actions.respawnPlayer();
      return;
    }

    // 3. Ground detection via Rapier downward raycast, strictly excluding sensors
    const rayOrigin = { x: pos.x, y: pos.y + 0.35, z: pos.z };
    const rayDir = { x: 0, y: -1, z: 0 };
    const maxRayDistance = 0.58; // 0.35 to capsule bottom + 0.23 ground margin for ramps/stairs

    let isGrounded = false;
    let groundDistance = Infinity;
    let groundUserData: any = null;

    try {
      const ray = new rapier.rapier.Ray(rayOrigin, rayDir);
      const queryFilterFlags = rapier.rapier.QueryFilterFlags
        ? rapier.rapier.QueryFilterFlags.EXCLUDE_SENSORS
        : undefined;

      const hit = rapier.world.castRay(
        ray,
        maxRayDistance,
        true,
        queryFilterFlags,
        undefined,
        undefined,
        rb
      );

      if (hit && hit.timeOfImpact <= maxRayDistance && !hit.collider.isSensor()) {
        isGrounded = true;
        groundDistance = hit.timeOfImpact;
        groundUserData = hit.collider.parent()?.userData;
      }
    } catch {
      // Fallback: check linear velocity Y near 0 if raycast fails
      const linvel = rb.linvel();
      isGrounded = Math.abs(linvel.y) < 0.15;
      if (isGrounded) groundDistance = 0;
    }

    // Update jump controller and game store
    jumpController.updateGrounded(isGrounded, now);
    if (store.isGrounded !== isGrounded) {
      gameStore.setState({ isGrounded });
    }

    // 4. Edge-triggered input processing
    const input = store.input;
    jumpController.updateJumpInput(Boolean(input.jump), now);

    // 5. Jump execution
    const currentLinvel = rb.linvel();
    let newVy = currentLinvel.y;

    if (groundDistance <= 0.4 && currentLinvel.y <= 0.3) {
      if (groundUserData?.type === 'ground') {
        store.actions.respawnPlayer();
        return;
      }
      const checkpoint = CHECKPOINTS.find(cp => cp.id === groundUserData?.checkpointId);
      if (checkpoint && checkpoint.id !== store.currentCheckpointId
        && Math.hypot(pos.x - checkpoint.position[0], pos.z - checkpoint.position[2]) <= 0.76) {
        store.actions.reachCheckpoint(checkpoint.id);
      }
    }

    // 6. Camera-relative horizontal movement
    const { forward: camDir, right: camRight, move: moveDir, up } = directions;
    camera.getWorldDirection(camDir);
    camDir.y = 0;
    camDir.normalize();

    camRight.crossVectors(camDir, up).normalize();

    const norm = normalizeMovementInput(input);
    moveDir.set(0, 0, 0);
    // norm.z: forward is -1, backward is +1
    moveDir.addScaledVector(camDir, -norm.z);
    // norm.x: right is +1, left is -1
    moveDir.addScaledVector(camRight, norm.x);

    if (moveDir.lengthSq() > 0.001) {
      moveDir.normalize();
    }

    const wantsJump = jumpController.canJump(now, isGrounded);
    if (!mantle.current && wantsJump && groundDistance <= 0.42) {
      const ledge = findClimbLedge(pos, moveDir.x);
      if (ledge) {
        jumpController.executeJump(now);
        mantle.current = {elapsed: 0, start: {...pos}, face: ledge.face, top: ledge.top};
      }
    }
    if (mantle.current) {
      const climb = mantle.current;
      climb.elapsed += safeDelta;
      const target = mantleTarget(climb, climb.elapsed);
      // Drive the dynamic body rather than teleporting its collider. Rapier
      // remains responsible for contacts throughout the lift and pull-over.
      const dt = Math.max(safeDelta, 1 / 120);
      const velocity = {
        x: THREE.MathUtils.clamp((target.x - pos.x) / dt, -3.8, 3.8),
        y: THREE.MathUtils.clamp((target.y - pos.y) / dt + 0.15, -3.8, 3.8),
        z: THREE.MathUtils.clamp((target.z - pos.z) / dt, -2, 2),
      };
      rb.setLinvel(velocity, true);
      facing.current = Math.PI / 2;
      Object.assign(motion.current,{climbing:true, jumped:false, grounded:false, nearGround:false,
        stairContact:false, verticalSpeed:velocity.y, horizontalSpeed:Math.hypot(velocity.x, velocity.z)});
      livePlayerTransform.linvel.set(velocity.x, velocity.y, velocity.z);
      if (climb.elapsed >= MANTLE_DURATION) mantle.current = null;
      return;
    }

    const jumped = wantsJump;
    if (jumped) {
      jumpController.executeJump(now);
      newVy = jumpVelocity;
    }

    // Responsive acceleration with smooth stairs/ground damping
    const targetVx = moveDir.x * moveSpeed * (norm.isMoving ? 1 : 0);
    const targetVz = moveDir.z * moveSpeed * (norm.isMoving ? 1 : 0);

    const accel = isGrounded ? 24 : 18; // High ground friction/responsiveness, crisp air control
    const newVx = THREE.MathUtils.damp(currentLinvel.x, targetVx, accel, safeDelta);
    const newVz = THREE.MathUtils.damp(currentLinvel.z, targetVz, accel, safeDelta);

    const ramp = RAMP_DEFINITIONS.find((flight) => flight.name === groundUserData?.name);
    const onStairs = ramp !== undefined && groundDistance <= 0.49;
    if (!jumped && !jumpController.isJumping(now)) {
      if (onStairs) {
        const [uphillX, uphillZ] = ramp.uphillDirXZ;
        // The ramp's end face can have a steep normal. Only the authored slope drives stair motion.
        const slopeSpeed = (newVx * uphillX + newVz * uphillZ) * ramp.slope;
        const remainingRise = Math.max(0, ramp.maxY + 0.025 - pos.y);
        newVy = Math.min(slopeSpeed, remainingRise / Math.max(safeDelta, 1 / 60));
      } else if (wasOnStairs.current && groundUserData?.type === 'platform' && groundDistance <= 0.49) {
        newVy = Math.min(newVy, 0);
      }
    }
    wasOnStairs.current = onStairs;

    rb.setLinvel({ x: newVx, y: newVy, z: newVz }, true);

    if (norm.isMoving) facing.current = Math.atan2(moveDir.x, moveDir.z);
    // A render frame may contain multiple physics steps. Keep a takeoff edge
    // until the animation mixer has observed it.
    Object.assign(motion.current, {jumped:motion.current.jumped || jumped, climbing:false, grounded:isGrounded,
      nearGround:groundDistance <= 0.4, stairContact:onStairs, verticalSpeed:newVy,
      horizontalSpeed:Math.hypot(currentLinvel.x,currentLinvel.z)});
    livePlayerTransform.linvel.set(newVx,newVy,newVz);
  });

  // Rapier updates and interpolates its scene nodes at priority -2. Read the
  // exact position used to draw the runner before the camera follows it at 0.
  useFrame((_,delta) => {
    const visual = visualGroupRef.current;
    if (!visual || gameStore.getState().mode === 'preview') return;
    const elapsed = Math.min(delta, 0.05);
    const difference = THREE.MathUtils.euclideanModulo(facing.current-currentRotationY.current+Math.PI, 2*Math.PI)-Math.PI;
    currentRotationY.current += difference * (1 - Math.exp(-18 * elapsed));
    visual.rotation.y = currentRotationY.current;
    visual.getWorldPosition(livePlayerTransform.position);
    livePlayerTransform.rotationY = currentRotationY.current;
    livePlayerTransform.isGrounded = motion.current.grounded;
    playerRef?.current?.position.copy(livePlayerTransform.position);
    runner.update(elapsed,motion.current,reducedMotion);
    motion.current.jumped = false;
  }, -1);

  return (
    <RigidBody
      ref={rigidBodyRef}
      colliders={false}
      type="dynamic"
      position={initialSpawn}
      enabledRotations={[false, false, false]}
      friction={0.2}
      restitution={0}
      linearDamping={0.6}
      angularDamping={1.0}
      userData={{ type: 'player' }}
    >
      {/* 
        Capsule collider: height ~0.8m, radius ~0.2m.
        In Rapier, args are [halfHeight, radius].
        Total height = 2 * halfHeight + 2 * radius = 2*(0.2) + 2*(0.2) = 0.8m.
      */}
      <CapsuleCollider args={[0.2, 0.2]} position={[0, 0.4, 0]} />

      <group visible={!firstPerson} ref={visualGroupRef} rotation-y={Math.PI}>
        <primitive object={runner.model} scale={RUNNER_SCALE} />
      </group>
    </RigidBody>
  );
}
