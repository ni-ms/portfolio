import { Vec3 } from 'playcanvas';

export interface PlayerLiveTransform {
  position: Vec3;
  rotationY: number;
  linvel: Vec3;
  isGrounded: boolean;
}

// Physics publishes the interpolated pose once per frame for both runner and camera.
export const livePlayerTransform: PlayerLiveTransform = {
  position: new Vec3(-3.5, 1.7, 3.5),
  rotationY: 0,
  linvel: new Vec3(0, 0, 0),
  isGrounded: true,
};

export function updateLivePlayerTransform(
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  rotY: number,
  isGrounded: boolean
): void {
  livePlayerTransform.position.set(x, y, z);
  livePlayerTransform.linvel.set(vx, vy, vz);
  livePlayerTransform.rotationY = rotY;
  livePlayerTransform.isGrounded = isGrounded;
}
