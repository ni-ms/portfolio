import { GraphNode, Quat, Vec3, math } from 'playcanvas';
import { runnerFootSurface } from '../runnerFootSurfaces';

function joint(model: GraphNode, name: string) {
  const bone = model.findByName(name);
  if (!bone) throw new Error('Runner rig is missing ' + name);
  return bone;
}

function leg(model: GraphNode, side: 'l' | 'r', scale: number) {
  const thigh = joint(model, 'thigh_' + side);
  const calf = joint(model, 'calf_' + side);
  const foot = joint(model, 'foot_' + side);
  // Compute the local marker in the bind pose, before the runner is scaled.
  const sole = new GraphNode('Runner sole ' + side);
  foot.addChild(sole);
  sole.setPosition(side === 'l' ? 0.089 : -0.089, 0, 0.035);
  const restFoot = foot.getRotation().clone();
  const localForward = restFoot.clone().invert().transformVector(Vec3.BACK);
  const joints = [thigh, calf, foot];
  const saved = joints.map(() => new Quat());
  const planted = new Vec3();
  const target = new Vec3();
  const axis = new Vec3();
  const bend = new Vec3();
  const desiredKnee = new Vec3();
  const before = new Vec3();
  const after = new Vec3();
  const footRotation = new Quat();
  const floorRotation = new Quat();
  const aim = new Quat();
  let adjusted = false;
  let locked = false;
  let correction = 0;

  function clear() {
    locked = false;
    correction = 0;
  }

  function orient(bone: GraphNode) {
    aim.setFromDirections(before.normalize(), after.normalize()).mul(bone.getRotation());
    bone.setRotation(aim);
  }

  function place(bodyY: number, dt: number, mayLock: boolean) {
    const contact = sole.getPosition();
    const floor = runnerFootSurface(contact.x, contact.z, bodyY);
    if (floor === undefined) return clear();
    const lift = math.smoothstep(0.034, 0.144, contact.y - bodyY);
    const clearance = math.smoothstep(0.012, 0.081, contact.y - floor);
    const stance = 1 - Math.min(lift, clearance);
    if (stance <= 0.02) return clear();

    target.copy(contact);
    if (mayLock && stance > 0.76) {
      if (!locked || Math.hypot(contact.x - planted.x, contact.z - planted.z) > 0.14 ||
          Math.abs(floor - planted.y) > 0.035) {
        planted.set(contact.x, floor, contact.z);
      }
      locked = true;
      target.x = math.lerp(contact.x, planted.x, stance * 0.8);
      target.z = math.lerp(contact.z, planted.z, stance * 0.8);
    } else {
      locked = false;
    }
    const goal = math.clamp(floor + 0.005 - contact.y, -0.17, 0.20);
    correction += (goal - correction) * (1 - Math.exp(-(goal > correction ? 54 : 38) * dt));
    target.y += correction * stance;

    footRotation.copy(foot.getRotation());
    footRotation.transformVector(localForward, before);
    floorRotation.setFromAxisAngle(Vec3.UP, Math.atan2(before.x, before.z) * math.RAD_TO_DEG).mul(restFoot);
    footRotation.slerp(footRotation, floorRotation, stance * 0.7);
    footRotation.transformVector(sole.getLocalPosition(), before);
    target.addScaled(before, -scale);

    // Solve the knee in its animated bend plane, then align the sole with the tread.
    const hip = thigh.getPosition();
    const knee = calf.getPosition();
    const ankle = foot.getPosition();
    const upper = hip.distance(knee);
    const lower = knee.distance(ankle);
    axis.sub2(target, hip);
    const reach = math.clamp(axis.length(), Math.abs(upper - lower) + 0.004, upper + lower - 0.003);
    axis.normalize();
    bend.sub2(knee, hip);
    bend.addScaled(axis, -bend.dot(axis));
    if (bend.lengthSq() < 0.000001) return;
    bend.normalize();
    const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
    desiredKnee.copy(hip).addScaled(axis, along).addScaled(bend, Math.sqrt(Math.max(0, upper * upper - along * along)));
    target.copy(hip).addScaled(axis, reach);

    for (let i = 0; i < joints.length; i++) saved[i].copy(joints[i].getLocalRotation());
    adjusted = true;
    before.sub2(knee, hip);
    after.sub2(desiredKnee, hip);
    orient(thigh);
    before.sub2(foot.getPosition(), calf.getPosition());
    after.sub2(target, calf.getPosition());
    orient(calf);
    foot.setRotation(footRotation);
  }

  return {
    sole, clear, place,
    restore() {
      if (!adjusted) return;
      for (let i = 0; i < joints.length; i++) joints[i].setLocalRotation(saved[i]);
      adjusted = false;
    },
  };
}

export function runnerFeet(model: GraphNode, scale: number) {
  return [leg(model, 'l', scale), leg(model, 'r', scale)] as const;
}
