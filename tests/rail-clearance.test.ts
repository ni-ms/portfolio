import { Box3, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { COURSE_BOUNDS, stairRails } from '../src/game/courseConfig';
import { CLIMB_LEDGES, HATCH_DEPTH, HATCH_WIDTH, HATCH_Z } from '../src/game/climbLedges';

// Check the solid pads as well as the space occupied by a standing runner.
// For stair flights, check each individual tread instead of the enclosing ramp.
test('perimeter guard rails clear the jump pads, stair treads and mantle landings', () => {
  const { startRooftop, explorationRooftop, resumeRooftop, steppingPlatforms, balustrades } = COURSE_BOUNDS;
  const surfaces: {name: string; box: Box3}[] = [];
  function surface(name: string, x: number, z: number, width: number, depth: number, bottom: number, top: number) {
    surfaces.push({name, box: new Box3(
      new Vector3(x - width / 2, bottom, z - depth / 2),
      new Vector3(x + width / 2, top + 0.8, z + depth / 2),
    )});
  }
  for (const pad of steppingPlatforms) {
    surface(pad.id, pad.position[0], pad.position[2], pad.size[0], pad.size[2],
      pad.surfaceY - pad.size[1], pad.surfaceY);
  }
  for (const roof of [startRooftop, explorationRooftop, resumeRooftop]) {
    const { width, run, steps, rise, position: [x, y, z] } = roof.stairs;
    for (let i = 0; i < steps; i++) {
      const depth = run / steps;
      surface(roof.id + ' tread ' + i, x, z + run / 2 - (i + 0.5) * depth, width, depth,
        y + i * rise / steps, y + (i + 1) * rise / steps);
    }
  }
  for (const {face, top} of CLIMB_LEDGES) {
    surface('grip at ' + face, face + HATCH_WIDTH / 2, HATCH_Z, HATCH_WIDTH, HATCH_DEPTH, top - 0.1, top);
  }
  const failures: string[] = [];
  for (const rail of balustrades) {
    const [x, y, z] = rail.start;
    const [endX, , endZ] = rail.end;
    // The rendered endpoint posts extend half their 77 mm section beyond
    // the centerline. Include those as well as the continuous Rapier rail.
    expect(x === endX || z === endZ, rail.id).toBe(true);
    const halfX = x === endX ? rail.thickness / 2 : 0.077 / 2;
    const halfZ = z === endZ ? rail.thickness / 2 : 0.077 / 2;
    const box = new Box3(new Vector3(Math.min(x, endX) - halfX, y, Math.min(z, endZ) - halfZ),
      new Vector3(Math.max(x, endX) + halfX, y + rail.height, Math.max(z, endZ) + halfZ));
    for (const target of surfaces) {
      const overlap = box.clone().intersect(target.box).getSize(new Vector3());
      if (Math.min(overlap.x, overlap.y, overlap.z) > 0.001) failures.push(rail.id + ' intersects ' + target.name);
    }
  }
  expect(failures).toEqual([]);
});

test('each service jump pad has a distinct landing footprint', () => {
  const { startRooftop, workRooftop, explorationRooftop, resumeRooftop, steppingPlatforms } = COURSE_BOUNDS;
  const roofs = [startRooftop.mainSlab, startRooftop.lowerLanding, workRooftop.mainSlab,
    explorationRooftop.upperTerrace, explorationRooftop.lowerTerrace, resumeRooftop.mainSlab, resumeRooftop.lowerLanding];
  for (const [index, pad] of steppingPlatforms.entries()) {
    for (const other of [...roofs, ...steppingPlatforms.slice(index + 1)]) {
      const dx = (pad.size[0] + other.size[0]) / 2 - Math.abs(pad.position[0] - other.position[0]);
      const dz = (pad.size[2] + other.size[2]) / 2 - Math.abs(pad.position[2] - other.position[2]);
      expect.soft(Math.min(dx, dz), pad.id + ' crosses deck at ' + other.position).toBeLessThanOrEqual(0.001);
    }
  }
});

test('departure stair rails mount outside the tread width', () => {
  const stairs = COURSE_BOUNDS.resumeRooftop.stairs;
  for (const rail of stairRails(stairs)) {
    const innerEdge = Math.abs(rail.position[0] - stairs.position[0]) - rail.colliderArgs[0];
    expect(innerEdge).toBeGreaterThanOrEqual(stairs.width / 2 - 0.001);
  }
});
