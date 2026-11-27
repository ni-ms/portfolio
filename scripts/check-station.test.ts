import { readFileSync } from 'node:fs';
import { Box3, Matrix4, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { buildDeckInstances, type KitPart, type Vec3 } from '../src/game/StationDecks';
import { createArchitecture } from '../src/game/OuterStation';
import { OUTER_DECKS } from '../src/game/outerCourse';

type Instance = { label: string; shape: string; matrix: Matrix4; box?: Box3 };
interface Face {
  u: number;
  v: number;
  U: number;
  V: number;
  label: string;
  finish: string;
}
const centered = new Box3(new Vector3(-.5, -.5, -.5), new Vector3(.5, .5, .5));
const footed = centered.clone().translate(new Vector3(0, .5, 0));

function stationInstances(): Instance[] {
  const binary = readFileSync('public/station/env-00.glb');
  const document = JSON.parse(binary.toString('utf8', 20, 20 + binary.readUInt32LE(12)));
  const dimensions = Object.fromEntries(document.nodes.map((node: {name: string; extras: {sourceSize: Vec3}}) =>
    [node.name, node.extras.sourceSize])) as Record<KitPart, Vec3>;
  const result: Instance[] = [];
  for (const [part, batch] of buildDeckInstances(dimensions, OUTER_DECKS)) {
    batch.forEach((matrix, i) => result.push({label: `deck/${part}/${i}`, shape: part, matrix,
      box: ['ceramic','lime','tread','paint','frame','strip'].includes(part) ? footed : undefined}));
  }
  for (const [part, batch] of createArchitecture()) {
    batch.forEach(({matrix}, i) => result.push({label: `outer/${part}/${i}`, shape: part, matrix,
      box: ['stem','leaf','collar'].includes(part) ? undefined : centered}));
  }
  return result;
}

test('station instances have finite positive transforms and unique placements', () => {
  const seen = new Map<string,string>();
  const faults: string[] = [];
  for (const {label, shape, matrix, box} of stationInstances()) {
    if (!matrix.elements.every(Number.isFinite) || matrix.determinant() <= 0) faults.push(label + ' invalid transform');
    const key = [box === footed ? 'footed box' : box === centered ? 'centered box' : shape,
      ...matrix.elements.map(n => Math.round(n * 1e6))].join(',');
    if (seen.has(key)) faults.push(label + ' duplicates ' + seen.get(key));
    else seen.set(key,label);
  }
  expect(faults).toEqual([]);
});

test('axis-aligned structural faces from different finishes do not compete for depth', () => {
  const planes = new Map<string, Face[]>();
  const faults: string[] = [];
  for (const { label, shape, matrix, box } of stationInstances()) {
    if (!box) continue;
    // A transformed bounding box represents the actual mesh faces only when
    // each basis vector lies on a world axis. Skip pitched rails and braces.
    const aligned = [0, 4, 8].every(col =>
      matrix.elements.slice(col, col + 3).filter(n => Math.abs(n) > 1e-7).length === 1);
    if (!aligned) continue;
    const bounds = box.clone().applyMatrix4(matrix);
    const finish = label.split('/')[0] + '/' + shape;
    for (let axis = 0; axis < 3; axis++) {
      const uAxis = (axis + 1) % 3;
      const vAxis = (axis + 2) % 3;
      for (const side of ['min', 'max'] as const) {
        // Keep opposite-facing (mating) surfaces in separate plane buckets.
        const plane = Math.round(bounds[side].getComponent(axis) * 1e5);
        const key = [axis, side, plane].join(',');
        const face = {
          u: bounds.min.getComponent(uAxis), U: bounds.max.getComponent(uAxis),
          v: bounds.min.getComponent(vAxis), V: bounds.max.getComponent(vAxis),
          label, finish,
        };
        const others = planes.get(key) ?? [];
        for (const other of others) {
          if (finish === other.finish) continue;
          const width = Math.min(face.U, other.U) - Math.max(face.u, other.u);
          const height = Math.min(face.V, other.V) - Math.max(face.v, other.v);
          if (width > .001 && height > .001) {
            faults.push(`${other.label} and ${label} share ${(width * height).toFixed(5)} m² on ${'xyz'[axis]}=${plane / 1e5}`);
          }
        }
        others.push(face);
        planes.set(key, others);
      }
    }
  }
  expect(faults).toEqual([]);
});
