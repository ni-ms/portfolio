import React, { useRef, useMemo, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  RigidBody,
  RapierRigidBody,
  CapsuleCollider,
  useRapier,
} from '@react-three/rapier';
import * as THREE from 'three';
import { gameStore } from './gameStore';
import { normalizeMovementInput, JumpController } from './controllerUtils';
import { updateLivePlayerTransform } from './playerTransform';
import { CHECKPOINTS, RAMP_DEFINITIONS } from './courseConfig';
import { RUNNER_SCALE, useRunnerAnimation } from './runnerAnimation';

export interface PlayerControllerProps {
  initialPosition?: [number, number, number];
  moveSpeed?: number;
  jumpVelocity?: number;
  playerRef?: React.RefObject<THREE.Object3D | null>;
}

export function PlayerController({
  initialPosition,
  moveSpeed = 5.2,
  jumpVelocity = 6.55,
  playerRef,
}: PlayerControllerProps) {
  const rigidBodyRef = useRef<RapierRigidBody>(null);
  const visualGroupRef = useRef<THREE.Group>(null);
  const currentRotationY = useRef(Math.PI);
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

  useFrame((state, delta) => {
    const rb = rigidBodyRef.current;
    if (!rb) return;

    // Freeze simulation updates if tab/document is hidden
    if (typeof document !== 'undefined' && document.hidden) return;

    const store = gameStore.getState();
    const isPlayActive = store.mode === 'play-inline' || store.mode === 'play-overlay';

    // When in preview mode, pause controller update to preserve simulation state without drift
    if (!isPlayActive) return;

    const safeDelta = Math.min(delta, 0.05);
    const now = performance.now();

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
      wasOnStairs.current = false;
      runner.reset();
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

    const jumped = jumpController.canJump(now, isGrounded);
    if (jumped) {
      jumpController.executeJump(now);
      newVy = jumpVelocity;
    }

    // 6. Camera-relative horizontal movement
    const { forward: camDir, right: camRight, move: moveDir, up } = directions;
    state.camera.getWorldDirection(camDir);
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

    // 7. Visual character orientation
    if (visualGroupRef.current && norm.isMoving && moveDir.lengthSq() > 0.01) {
      const targetAngle = Math.atan2(moveDir.x, moveDir.z);
      const currentAngle = currentRotationY.current;
      const difference = THREE.MathUtils.euclideanModulo(targetAngle - currentAngle + Math.PI, 2 * Math.PI) - Math.PI;
      currentRotationY.current = THREE.MathUtils.damp(currentAngle, currentAngle + difference, 18, safeDelta);
      visualGroupRef.current.rotation.y = currentRotationY.current;
    }

    runner.update(safeDelta, {
      jumped,
      grounded: isGrounded,
      // The controller ray begins 0.35 m above the feet. The longer movement
      // tolerance lets jumps buffer early, while the pose waits for contact.
      nearGround: groundDistance <= 0.4,
      stairContact: onStairs,
      verticalSpeed: newVy,
      horizontalSpeed: Math.hypot(currentLinvel.x, currentLinvel.z),
    }, reducedMotion);

    // 8. Update live player transform for CameraRig and diagnostics
    updateLivePlayerTransform(
      pos.x,
      pos.y,
      pos.z,
      newVx,
      newVy,
      newVz,
      currentRotationY.current,
      isGrounded
    );

    if (playerRef?.current) {
      playerRef.current.position.set(pos.x, pos.y, pos.z);
    }
  });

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

      <group ref={visualGroupRef} rotation-y={Math.PI}>
        <primitive object={runner.model} scale={RUNNER_SCALE} />
      </group>
    </RigidBody>
  );
}
