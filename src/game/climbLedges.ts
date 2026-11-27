// West-facing service hatches. All collision, grip placement and mantle
// targeting use these same dimensions. Heights are measured at the top lip.
export const CLIMB_LEDGES = [
  { face: -1.32, top: 1.78 },
  { face: 0.16, top: 2.36 },
  { face: 1.64, top: 2.94 },
];
export const HATCH_WIDTH = 1.48;
export const HATCH_DEPTH = 1.54;
export const HATCH_Z = 3.54;
export const MANTLE_DURATION = 0.68;

export function findClimbLedge(position: {x: number; y: number; z: number}, directionX: number) {
  if (directionX < 0.72 || Math.abs(position.z - HATCH_Z) > HATCH_DEPTH / 2 - 0.23) return;
  return CLIMB_LEDGES.find(({face, top}) => {
    const approach = face - position.x;
    const rise = top - position.y;
    return approach >= 0.13 && approach <= 0.55 && rise > 0.24 && rise < 0.70;
  });
}

export interface Mantle {
  elapsed: number;
  start: {x: number; y: number; z: number};
  face: number;
  top: number;
}

function smoothStep(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

export function mantleTarget(mantle: Mantle, time: number) {
  const t = time / MANTLE_DURATION;
  // Lift the capsule clear first. The grip-side clearance exceeds its 0.2 m
  // radius until the feet have passed the lip, then settle onto the landing.
  const raised = smoothStep(t / 0.57);
  const across = smoothStep((t - 0.51) / 0.45);
  const settle = smoothStep((t - 0.89) / 0.11);
  const gripX = mantle.face - 0.22;
  return {
    x: mantle.start.x + (gripX - mantle.start.x) * raised + (mantle.face + 0.31 - gripX) * across,
    y: mantle.start.y + (mantle.top + 0.075 - mantle.start.y) * raised - 0.075 * settle,
    z: mantle.start.z,
  };
}
