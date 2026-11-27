import type { Checkpoint, CheckpointId } from '../types/game';

type Vec3 = [number, number, number];
export interface OuterDeck {
  id: string;
  position: Vec3;
  size: Vec3;
  surfaceY: number;
  checkpointId?: CheckpointId;
}

function deck(id: string, x: number, z: number, top: number, width: number, depth: number, height = 0.48,
  checkpointId?: CheckpointId): OuterDeck {
  return { id, position: [x, top - height / 2, z], size: [width, height, depth], surfaceY: top, checkpointId };
}

// The long gallery shields the agricultural wing from the launch basin. A turn
// at its eastern end reveals the greenhouses; the telescope is above a second bend.
export const OUTER_DECKS: OuterDeck[] = [
  deck('transfer-gallery', 14.25, 2.60, 4.20, 11.5, 2.0),
  deck('turntable', 21.75, 2.60, 4.20, 3.5, 4.0, 1.10),
  deck('pumping-station', 21.75, -.84, 4.80, 2.35, 2.1),
  deck('water-intake', 21.75, -3.72, 5.35, 2.35, 2.1),
  deck('greenhouse-entrance', 21.75, -8.08, 5.85, 3.0, 5.0),
  deck('conservatory', 21.75, -15.6, 5.85, 7.6, 10.04, 1.3, 'cp-garden'),
  deck('maintenance-bridge', 27.75, -18.45, 5.85, 4.4, 1.7),
  deck('lift-base', 31.35, -18.45, 5.85, 2.8, 3.25, 1.05),
  deck('east-piston', 31.35, -21.89, 6.55, 2.1, 2.2, 1.6),
  deck('west-piston', 30.95, -24.69, 7.22, 2.15, 2.15, 2.15),
  deck('tracking-platform', 30.95, -28.90, 7.85, 3.1, 4.7, 0.8),
  deck('observatory', 30.95, -35.05, 7.85, 7.6, 7.6, 1.2, 'cp-observatory'),
];

export const OUTER_CHECKPOINTS: Checkpoint[] = [
  { id: 'cp-garden', index: 4, label: '04 / CONSERVATORY', shortTitle: 'CONSERVATORY', targetRoute: '', targetSectionId: '',
    position: [21.75, 5.85, -14.5], spawnPosition: [21.75, 6.35, -14.5], unlocked: false },
  { id: 'cp-observatory', index: 5, label: '05 / OBSERVATORY', shortTitle: 'OBSERVATORY', targetRoute: '', targetSectionId: '',
    position: [30.95, 7.85, -35.05], spawnPosition: [30.95, 8.35, -35.05], unlocked: false },
];

export interface OuterWall { position: Vec3; size: Vec3; }
export const OUTER_WALLS: OuterWall[] = [
  // Continuous opaque pressure wall, with the break at the far end opening the vista.
  { position: [14.1, 6.45, 1.48], size: [10.75, 4.5, 0.23] },
  { position: [14.1, 4.70, 3.70], size: [10.75, 1.00, 0.16] },
  { position: [23.46, 4.68, 2.63], size: [0.14, 0.96, 3.86] },
  { position: [21.80, 4.68, 4.51], size: [3.33, 0.96, 0.14] },
  { position: [18.08, 6.42, -15.6], size: [0.20, 1.14, 9.72] },
  { position: [25.41, 6.42, -13.82], size: [0.20, 1.14, 6.18] },
  { position: [21.75, 6.42, -20.45], size: [7.23, 1.14, 0.20] },
  { position: [27.75, 6.26, -19.24], size: [4.15, 0.82, 0.12] },
  { position: [27.75, 6.26, -17.66], size: [4.15, 0.82, 0.12] },
  { position: [27.26, 8.38, -35.06], size: [0.16, 1.06, 7.45] },
  { position: [34.64, 8.38, -35.06], size: [0.16, 1.06, 7.45] },
  { position: [30.95, 8.38, -38.72], size: [7.40, 1.06, 0.16] },
];

// Raised nursery beds occupy the margins; a clear path runs between the two rows.
export const NURSERY_BEDS: OuterWall[] = [-1, 1].flatMap(side =>
  [-12.8, -16.5].map(z => ({ position: [21.75 + side * 2.45, 6.19, z] as Vec3,
    size: [1.35, 0.68, 2.8] as Vec3 })));
