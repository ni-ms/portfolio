import { MathUtils, Object3D, Quaternion, Vector3 } from 'three';
import { runnerFootSurface } from './runnerFootSurfaces';

const up = new Vector3(0, 1, 0);

function makeLeg(model: Object3D, side: 'l' | 'r', scale: number) {
  const thigh = model.getObjectByName(`thigh_${side}`);
  const calf = model.getObjectByName(`calf_${side}`);
  const foot = model.getObjectByName(`foot_${side}`);
  if (!thigh || !calf || !foot) throw new Error(`Runner is missing the ${side} leg`);

  // The neutral sole is centered between the heel and ball of the foot in the source rig.
  const sole = new Object3D();
  sole.name = `Runner sole ${side}`;
  sole.position.copy(foot.worldToLocal(new Vector3(side === 'l' ? 0.089 : -0.089, 0, 0.035)));
  foot.add(sole);
  const restFoot = foot.getWorldQuaternion(new Quaternion());
  const forward = new Vector3(0, 0, 1).applyQuaternion(restFoot.clone().invert());

  const saved = [new Quaternion(), new Quaternion(), new Quaternion()];
  const joints = [thigh, calf, foot];
  let adjusted = false;
  const hip = new Vector3();
  const knee = new Vector3();
  const ankle = new Vector3();
  const contact = new Vector3();
  const target = new Vector3();
  const axis = new Vector3();
  const bend = new Vector3();
  const planted = new Vector3();
  const localForward = new Vector3();
  const desiredKnee = new Vector3();
  const currentDirection = new Vector3();
  const desiredDirection = new Vector3();
  const footRotation = new Quaternion();
  const boneRotation = new Quaternion();
  const parentRotation = new Quaternion();
  const aimRotation = new Quaternion();
  const floorRotation = new Quaternion();
  let locked = false;
  let correction = 0;

  function orient(bone: Object3D, original: Vector3, wanted: Vector3) {
    bone.getWorldQuaternion(boneRotation);
    bone.parent!.getWorldQuaternion(parentRotation).invert();
    aimRotation.setFromUnitVectors(original.normalize(), wanted.normalize());
    bone.quaternion.copy(parentRotation.multiply(aimRotation.multiply(boneRotation)));
    bone.updateWorldMatrix(false, true);
  }

  return {
    restore() {
      if (!adjusted) return;
      joints.forEach((bone, i) => bone.quaternion.copy(saved[i]));
      adjusted = false;
    },
    clear() {
      locked = false;
      correction = 0;
    },
    place(bodyY: number, delta: number, mayLock: boolean) {
      sole.getWorldPosition(contact);
      const floor = runnerFootSurface(contact.x, contact.z, bodyY);
      if (floor === undefined) {
        locked = false;
        correction = 0;
        return;
      }
      const clipLift = MathUtils.smoothstep(contact.y - bodyY, 0.034, 0.144);
      const treadClearance = MathUtils.smoothstep(contact.y - floor, 0.012, 0.081);
      const stance = 1 - Math.min(clipLift, treadClearance);
      if (stance <= 0.02) {
        locked = false;
        correction = 0;
        return;
      }

      target.copy(contact);
      if (mayLock && stance > 0.76) {
        if (!locked || Math.hypot(contact.x - planted.x, contact.z - planted.z) > 0.14
          || Math.abs(floor - planted.y) > 0.035) {
          planted.set(contact.x, floor, contact.z);
        }
        locked = true;
        target.x = MathUtils.lerp(contact.x, planted.x, stance * 0.8);
        target.z = MathUtils.lerp(contact.z, planted.z, stance * 0.8);
      } else {
        locked = false;
      }
      const goal = MathUtils.clamp(floor + 0.005 - contact.y, -0.17, 0.20);
      correction = MathUtils.damp(correction, goal, goal > correction ? 54 : 38, delta);
      target.y += correction * stance;

      foot.getWorldQuaternion(footRotation);
      localForward.copy(forward).applyQuaternion(footRotation);
      floorRotation.setFromAxisAngle(up, Math.atan2(localForward.x, localForward.z)).multiply(restFoot);
      footRotation.slerp(floorRotation, stance * 0.7);
      target.sub(currentDirection.copy(sole.position).multiplyScalar(scale).applyQuaternion(footRotation));

      // Solve the two leg segments in the animated knee's bend plane.
      thigh.getWorldPosition(hip);
      calf.getWorldPosition(knee);
      foot.getWorldPosition(ankle);
      const upper = hip.distanceTo(knee);
      const lower = knee.distanceTo(ankle);
      axis.subVectors(target, hip);
      const reach = MathUtils.clamp(axis.length(), Math.abs(upper - lower) + 0.004, upper + lower - 0.003);
      axis.normalize();
      bend.subVectors(knee, hip);
      bend.addScaledVector(axis, -bend.dot(axis));
      if (bend.lengthSq() < 0.000001) return;
      bend.normalize();
      const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
      desiredKnee.copy(hip).addScaledVector(axis, along).addScaledVector(bend, Math.sqrt(Math.max(0, upper * upper - along * along)));
      target.copy(hip).addScaledVector(axis, reach);

      joints.forEach((bone, i) => saved[i].copy(bone.quaternion));
      adjusted = true;
      orient(thigh, currentDirection.subVectors(knee, hip), desiredDirection.subVectors(desiredKnee, hip));
      calf.getWorldPosition(knee);
      foot.getWorldPosition(ankle);
      orient(calf, currentDirection.subVectors(ankle, knee), desiredDirection.subVectors(target, knee));
      calf.getWorldQuaternion(parentRotation).invert();
      foot.quaternion.copy(parentRotation.multiply(footRotation));
      foot.updateWorldMatrix(false, true);
    },
  };
}

export function createRunnerFootPlacement(model: Object3D, scale: number) {
  model.updateWorldMatrix(true, true);
  const legs = [makeLeg(model, 'l', scale), makeLeg(model, 'r', scale)];
  return {
    restore() { for (const leg of legs) leg.restore(); },
    clear() { for (const leg of legs) leg.clear(); },
    place(delta: number, mayLock: boolean) {
      model.updateWorldMatrix(true, true);
      const bodyY = model.matrixWorld.elements[13];
      for (const leg of legs) leg.place(bodyY, delta, mayLock);
    },
  };
}
