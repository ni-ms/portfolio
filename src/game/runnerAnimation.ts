import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { AnimationMixer, BoxGeometry, LoopOnce, Mesh, type AnimationAction } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { sitePath } from '../routing/sitePath';
import { useReducedMotion } from '../motion/reducedMotion';
import { materials } from './materials';
import { createRunnerFootPlacement } from './runnerFootPlacement';

export const RUNNER_ASSET = '/rooftop/runner.glb';
export const RUNNER_SCALE = 0.49;
const routeBadgeGeometry = new BoxGeometry(0.23, 0.10, 0.035);

interface RunnerMotion {
  jumped: boolean;
  climbing?: boolean;
  nearGround: boolean;
  stairContact: boolean;
  grounded: boolean;
  verticalSpeed: number;
  horizontalSpeed: number;
}

type RunnerPose = 'Idle' | 'Run' | 'Takeoff' | 'Airborne' | 'Land' | 'Mantle';

export function useRunnerAnimation() {
  const { scene, animations } = useGLTF(sitePath(RUNNER_ASSET), false, false);
  const reducedMotion = useReducedMotion();
  const runner = useMemo(() => {
    const model = clone(scene);
    model.name = 'Parkour runner';
    model.traverse((object) => {
      if (object instanceof Mesh) object.castShadow = true;
    });
    const badge = new Mesh(routeBadgeGeometry, materials.limeEmissive);
    badge.position.set(0, 0.12, -0.16);
    model.getObjectByName('spine_03')?.add(badge);

    const feet = createRunnerFootPlacement(model, RUNNER_SCALE);
    const mixer = new AnimationMixer(model);
    const actions = new Map(animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
    const takeoff = actions.get('Takeoff')!;
    const land = actions.get('Land')!;
    for (const action of [takeoff, land, actions.get('Mantle')!]) {
      action.setLoop(LoopOnce, 1);
      action.clampWhenFinished = true;
    }

    let pose: RunnerPose;
    let active: AnimationAction | undefined;

    function setPose(next: RunnerPose, fade = 0.075) {
      if (active && pose === next) return;
      active?.fadeOut(fade);
      pose = next;
      model.userData.pose = next;
      active = actions.get(next)!;
      active.reset().setEffectiveWeight(1).play();
      if (fade > 0) active.fadeIn(fade);
    }

    function reset() {
      feet.restore();
      feet.clear();
      mixer.stopAllAction();
      active = undefined;
      setPose('Idle', 0);
      mixer.update(0);
    }

    // Start in a posed stance before the first physics tick, including the preview.
    reset();

    return {
      model,
      reset,
      update(delta: number, motion: RunnerMotion, freezeIdle: boolean) {
        const inAir = pose === 'Takeoff' || pose === 'Airborne';
        const nearSurface = motion.nearGround || motion.stairContact;
        const locomotion = motion.horizontalSpeed > (pose === 'Run' ? 0.32 : 0.55) ? 'Run' : 'Idle';
        if (motion.climbing) {
          setPose('Mantle', 0.06);
        } else if (motion.jumped) {
          setPose('Takeoff', 0.035);
          // Skip the clip's anticipatory crouch. The body has already taken off.
          takeoff.time = 0.07;
          takeoff.setEffectiveTimeScale(2);
        } else if (inAir && nearSurface && motion.verticalSpeed <= 0.3) {
          setPose('Land', 0.055);
          land.setEffectiveTimeScale(2.5);
        } else if (inAir || !motion.grounded) {
          if (pose !== 'Takeoff' || takeoff.time >= 0.28) setPose('Airborne');
        } else if (pose !== 'Land' || land.time >= (locomotion === 'Run' ? 0.32 : 0.63)) {
          setPose(locomotion);
        }
        if (pose === 'Run') {
          // The source sprint covers 5.5 m in 2/3 s at full mannequin size.
          active?.setEffectiveTimeScale(Math.max(0.15, motion.horizontalSpeed / (8.25 * RUNNER_SCALE)));
        } else if (pose === 'Idle') {
          active?.setEffectiveTimeScale(freezeIdle ? 0 : 1);
        }
        feet.restore();
        mixer.update(delta);
        if (nearSurface && pose !== 'Mantle' && pose !== 'Takeoff' && pose !== 'Airborne') {
          feet.place(delta, motion.horizontalSpeed < 0.95 && pose !== 'Run');
        } else {
          feet.clear();
        }
      },
    };
  }, [scene, animations]);

  return { runner, reducedMotion };
}
