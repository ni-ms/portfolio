import { OUTER_DECKS } from './outerCourse';
import { COURSE_BOUNDS, type StairFlight } from './courseConfig';

const { startRooftop, workRooftop, explorationRooftop, resumeRooftop, steppingPlatforms } = COURSE_BOUNDS;
const roofs = [startRooftop.mainSlab, startRooftop.lowerLanding, workRooftop.mainSlab,
  explorationRooftop.upperTerrace, explorationRooftop.lowerTerrace, resumeRooftop.mainSlab,
  resumeRooftop.lowerLanding, ...steppingPlatforms, ...OUTER_DECKS];
const flights = [startRooftop.stairs, explorationRooftop.stairs, resumeRooftop.stairs];

export function stairTreadHeight(flight: StairFlight, x: number, z: number): number | undefined {
  const [centerX, bottomY, centerZ] = flight.position;
  const depth = (z - centerZ) / flight.run;
  if (Math.abs(x - centerX) > flight.width / 2 || depth < -0.5 || depth > 0.5) return;
  const step = Math.min(flight.steps, Math.max(1, Math.ceil((0.5 - depth) * flight.steps)));
  return bottomY + flight.rise * step / flight.steps;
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
