import { COURSE_BOUNDS, type StairFlight } from './courseConfig';

const { startRooftop, workRooftop, explorationRooftop, resumeRooftop, steppingPlatforms } = COURSE_BOUNDS;
const roofs = [startRooftop.mainSlab, startRooftop.lowerLanding, workRooftop.mainSlab,
  explorationRooftop.upperTerrace, explorationRooftop.lowerTerrace, resumeRooftop.mainSlab,
  resumeRooftop.lowerLanding, ...steppingPlatforms];
const flights = [startRooftop.stairs, explorationRooftop.stairs, resumeRooftop.stairs];

// Normalized tread ends and top heights measured down the center of Stairs_Entrance_Concrete.
const treads = [[-0.301, 1], [-0.089, 0.813], [0.112, 0.626], [0.307, 0.421], [0.5, 0.218]] as const;

export function stairTreadHeight(flight: StairFlight, x: number, z: number): number | undefined {
  const [centerX, bottomY, centerZ] = flight.position;
  const depth = (z - centerZ) / flight.run;
  if (Math.abs(x - centerX) > flight.width / 2 || depth < -0.5 || depth > 0.5) return;
  const tread = treads.find(([end]) => depth <= end);
  if (tread) return bottomY + flight.rise * tread[1];
}

export function runnerFootSurface(x: number, z: number, bodyY: number): number | undefined {
  let height: number | undefined;
  const min = bodyY - 0.26;
  const max = bodyY + 0.29;
  for (const { position, size, surfaceY } of roofs) {
    if (surfaceY >= min && surfaceY <= max && (height === undefined || surfaceY > height)
      && Math.abs(x - position[0]) <= size[0] / 2 && Math.abs(z - position[2]) <= size[2] / 2) {
      height = surfaceY;
    }
  }
  for (const flight of flights) {
    const tread = stairTreadHeight(flight, x, z);
    if (tread !== undefined && tread >= min && tread <= max && (height === undefined || tread > height)) height = tread;
  }
  return height;
}
