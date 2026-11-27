import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useRapier } from '@react-three/rapier';
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { GameMode } from '../types/game';
import { useReducedMotion } from '../motion/reducedMotion';
import { livePlayerTransform } from './playerTransform';
import { useCameraLook } from './useCameraLook';

interface CameraRigProps {
  mode: GameMode;
  firstPerson: boolean;
  isMobile: boolean;
  playerPosition?: [number, number, number];
  recenterSignal: number;
  forceDeterministic: boolean;
}

export function CameraRig({mode, firstPerson, isMobile, playerPosition, recenterSignal, forceDeterministic}: CameraRigProps) {
  const {camera, gl, size} = useThree();
  const {world, rapier} = useRapier();
  const playing = mode !== 'preview';
  const reduced = useReducedMotion();
  const look = useCameraLook(gl.domElement, playing);
  const armLength = useRef(3.2);
  const anchor = useMemo(() => new Vector3(), []);
  const direction = useMemo(() => new Vector3(), []);
  const cameraGuard = useMemo(() => new rapier.Ball(0.12), [rapier]);

  useEffect(() => {
    look.current.yaw = 0;
    look.current.pitch = 0;
  }, [recenterSignal, look]);

  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.fov = playing ? (firstPerson ? 73 : isMobile ? 59 : 55) : 38;
    camera.near = firstPerson ? 0.035 : 0.07;
    camera.updateProjectionMatrix();
  }, [camera, playing, firstPerson, isMobile]);

  useFrame(({clock}, delta) => {
    if (!playing) {
      const mobile = isMobile || size.width < 640;
      const drift = reduced || forceDeterministic ? 0 : Math.sin(clock.elapsedTime * 0.32) * 0.09;
      camera.position.set(mobile ? -1.9 : 0.7 + drift, mobile ? 4.85 : 4.1, mobile ? 8.7 : 8.05);
      camera.lookAt(-3.2, 2.0, 0.18);
      return;
    }
    anchor.copy(livePlayerTransform.position);
    if (playerPosition) anchor.fromArray(playerPosition);
    const view = look.current;
    view.yaw += (Number(view.left) - Number(view.right)) * Math.min(delta, 0.08) * 1.85;
    camera.rotation.order = 'YXZ';
    if (firstPerson) {
      camera.position.copy(anchor);
      camera.position.y += 0.76;
      camera.rotation.set(view.pitch - 0.07, view.yaw, 0, 'YXZ');
      return;
    }

    anchor.y += 0.74;
    const elevation = MathUtils.clamp(0.38 - view.pitch, 0.08, 1.10);
    const horizontal = Math.cos(elevation);
    direction.set(Math.sin(view.yaw) * horizontal, Math.sin(elevation), Math.cos(view.yaw) * horizontal);
    const reach = isMobile ? 3.4 : 3.05;
    // Sweep the complete near-plane footprint, including the wide inline viewport.
    const halfHeight = camera instanceof PerspectiveCamera ? camera.near * Math.tan(MathUtils.degToRad(camera.fov / 2)) : 0.07;
    cameraGuard.radius = Math.hypot(halfHeight, halfHeight * size.width / Math.max(1, size.height), 0.07);
    const hit = world.castShape(anchor, {x:0,y:0,z:0,w:1}, direction, cameraGuard, 0.012, reach, true,
      rapier.QueryFilterFlags.ONLY_FIXED | rapier.QueryFilterFlags.EXCLUDE_SENSORS);
    const available = hit ? MathUtils.clamp(hit.time_of_impact - 0.012, 0, reach) : reach;
    // Retract immediately at a bulkhead. Ease back out once the passage opens.
    armLength.current = reduced || forceDeterministic || available <= armLength.current
      ? available : MathUtils.damp(armLength.current, available, 8, delta);
    camera.position.copy(anchor).addScaledVector(direction, armLength.current);
    camera.rotation.set(-elevation + 0.12, view.yaw, 0, 'YXZ');
  });
  return null;
}
