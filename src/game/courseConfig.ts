import { OUTER_CHECKPOINTS } from './outerCourse';
import { Checkpoint, CameraPreset } from '../types/game';

export interface RooftopBounds {
  id: string;
  name: string;
  center: [number, number, number];
  size: [number, number, number];
  surfaceY: number;
}

export interface SteppingPlatform {
  id: string;
  position: [number, number, number];
  size: [number, number, number];
  surfaceY: number;
  structure: 'concrete' | 'steel';
}

export interface BarrierDefinition {
  id: string;
  name: string;
  start: [number, number, number];
  end: [number, number, number];
  height: number;
  thickness: number;
}

export interface ArchitecturalObstacle {
  id: string;
  name: string;
  position: [number, number, number];
  size: [number, number, number];
}

export interface RampConfig {
  id: string;
  name: string;
  position: [number, number, number];
  rotation: [number, number, number];
  colliderArgs: [number, number, number]; // [halfWidth, halfThickness, halfLength]
  slope: number;
  halfWidth: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  // Horizontal uphill direction in world space.
  uphillDirXZ: [number, number];
}

export const CHECKPOINTS: Checkpoint[] = [
  {
    id: 'cp-start',
    index: 0,
    label: '00 / START',
    shortTitle: 'START',
    targetRoute: '/',
    targetSectionId: 'hero',
    position: [-3.5, 1.2, 3.5],
    spawnPosition: [-3.5, 1.7, 3.5],
    unlocked: true,
  },
  {
    id: 'cp-work',
    index: 1,
    label: '01 / WORK',
    shortTitle: 'WORK',
    targetRoute: '/projects',
    targetSectionId: 'work',
    position: [-3.2, 3.8, -3.0],
    spawnPosition: [-3.2, 4.3, -2.5],
    unlocked: false,
  },
  {
    id: 'cp-explorations',
    index: 2,
    label: '02 / EXPLORATIONS',
    shortTitle: 'EXPLORATIONS',
    targetRoute: '/about',
    targetSectionId: 'explorations',
    position: [1.2, 2.6, 0.2],
    spawnPosition: [1.2, 3.1, 0.0],
    unlocked: false,
  },
  {
    id: 'cp-resume',
    index: 3,
    label: '03 / RÉSUMÉ',
    shortTitle: 'RÉSUMÉ',
    targetRoute: '/resume',
    targetSectionId: 'resume',
    position: [6.0, 4.2, 1.0],
    spawnPosition: [6.0, 4.7, 1.4],
    unlocked: false,
  },
  ...OUTER_CHECKPOINTS,
];

export interface StairFlight {
  position: [number, number, number];
  width: number;
  run: number;
  rise: number;
  steps: number;
}

export function stairFooting({ position: [x, floor, z], width, run }: StairFlight) {
  return { position: [x, floor / 2, z] as [number, number, number], size: [width, floor, run] as [number, number, number] };
}

export function stairRails({ position: [x, floor, z], rise, run, width }: StairFlight) {
  return [-1, 1].map(side => ({
    position: [x + side * (width / 2 + 0.065), floor + rise / 2 + 0.42, z] as [number, number, number],
    rotation: [Math.atan(rise / run), 0, 0] as [number, number, number],
    colliderArgs: [0.041, 0.38, Math.hypot(rise, run) / 2] as [number, number, number],
  }));
}

const START_STAIRS: StairFlight = { position: [-3.5, 0.6, 4.8], width: 2.2, run: 0.8, rise: 0.6, steps: 5 };
const EXPLORATION_STAIRS: StairFlight = { position: [1.0, 1.8, 0.6], width: 2.4, run: 0.8, rise: 0.8, steps: 5 };
const RESUME_STAIRS: StairFlight = { position: [6.9, 3.0, 4.7], width: 1.65, run: 2.0, rise: 1.2, steps: 5 };

function stairsRamp(id: string, name: string, stairs: StairFlight): RampConfig {
  const [x, floor, z] = stairs.position;
  const slope = stairs.rise / stairs.run;
  const angle = Math.atan(slope);
  const halfThickness = 0.04;
  return {
    id, name, slope,
    // Center the top face of the collider on the two landing edges.
    position: [x, floor + stairs.rise / 2 - Math.cos(angle) * halfThickness, z - Math.sin(angle) * halfThickness],
    rotation: [angle, 0, 0],
    colliderArgs: [stairs.width / 2, halfThickness, Math.hypot(stairs.run, stairs.rise) / 2],
    halfWidth: stairs.width / 2,
    minY: floor,
    maxY: floor + stairs.rise,
    minZ: z - stairs.run / 2,
    maxZ: z + stairs.run / 2,
    uphillDirXZ: [0, -1],
  };
}

export const START_STAIRS_RAMP = stairsRamp('ramp-start', 'start-stairs-ramp', START_STAIRS);
export const EXPLORATION_STAIRS_RAMP = stairsRamp('ramp-explorations', 'explorations-stairs-ramp', EXPLORATION_STAIRS);
export const RESUME_STAIRS_RAMP = stairsRamp('ramp-resume', 'resume-stairs-ramp', RESUME_STAIRS);

export const RAMP_DEFINITIONS: RampConfig[] = [
  START_STAIRS_RAMP,
  EXPLORATION_STAIRS_RAMP,
  RESUME_STAIRS_RAMP,
];

/**
 * Canonical perimeter balustrades with real collision bounds.
 * Traversal route gaps are deliberately kept open:
 * - Start roof northwest corner open for first jump toward stepping platform 1 ([-4.2, 1.8, 1.125])
 * - Start roof north-center open for stairs descent/ascent
 * - Work roof east edge open for beam jump ([-1.67, 3.1, -3.2])
 * - Explorations east terrace open for stepping stones jump ([3.95, 2.95, -0.22])
 * - Résumé north edge open for landing
 */
export const BALUSTRADE_DEFINITIONS: BarrierDefinition[] = [
  // 1. Start Rooftop West Balustrade (guards drop-off to the west, preventing fall on hold A)
  {
    id: 'balustrade-start-west',
    name: 'start-rooftop-west-balustrade',
    start: [-5.6, 1.2, 4.4],
    end: [-5.6, 1.2, 1.6],
    height: 0.88,
    thickness: 0.08,
  },
  // 2. Start Rooftop North Corner (stops west-bound drift, leaves jump gap [-3.5.. -1.4] open)
  {
    id: 'balustrade-start-north',
    name: 'start-rooftop-north-balustrade',
    start: [-5.6, 1.2, 1.6],
    end: [-5.18, 1.2, 1.6],
    height: 0.88,
    thickness: 0.08,
  },
  // 3. Start Lower Landing South Balustrade
  {
    id: 'balustrade-start-landing-south',
    name: 'start-landing-south-balustrade',
    start: [-4.7, 0.6, 6.4],
    end: [-2.3, 0.6, 6.4],
    height: 0.88,
    thickness: 0.08,
  },
  // 4. Work Rooftop West Balustrade
  {
    id: 'balustrade-work-west',
    name: 'work-rooftop-west-balustrade',
    start: [-6.3, 3.8, -5.6],
    end: [-6.3, 3.8, -1.4],
    height: 0.88,
    thickness: 0.08,
  },
  // 5. Work Rooftop North Balustrade
  {
    id: 'balustrade-work-north',
    name: 'work-rooftop-north-balustrade',
    start: [-6.3, 3.8, -5.6],
    end: [-1.7, 3.8, -5.6],
    height: 0.88,
    thickness: 0.08,
  },
  // 6. Work Rooftop East Return (leaves jump gap open at z=-3.2)
  {
    id: 'balustrade-work-east',
    name: 'work-rooftop-east-balustrade',
    start: [-1.7, 3.8, -5.6],
    end: [-1.7, 3.8, -4.22],
    height: 0.88,
    thickness: 0.08,
  },
  // 7. Exploration Upper Terrace North Balustrade
  {
    id: 'balustrade-exp-north',
    name: 'explorations-north-balustrade',
    start: [0.2, 2.6, -2.3],
    end: [3.6, 2.6, -2.3],
    height: 0.88,
    thickness: 0.08,
  },
  // 8. Exploration Lower Terrace South Balustrade
  {
    id: 'balustrade-exp-south',
    name: 'explorations-south-balustrade',
    start: [-1.3, 1.8, 2.4],
    end: [1.50, 1.8, 2.4],
    height: 0.88,
    thickness: 0.08,
  },
  // 9. Résumé Rooftop East Balustrade
  {
    id: 'balustrade-resume-east',
    name: 'resume-rooftop-east-balustrade',
    start: [8.5, 4.2, -0.7],
    end: [8.5, 4.2, 1.46],
    height: 0.88,
    thickness: 0.08,
  },
  // 10. Résumé Rooftop North Return and service stair arrival
  {
    id: 'balustrade-resume-north',
    name: 'resume-rooftop-north-balustrade',
    start: [5.3, 4.2, -0.7],
    end: [8.5, 4.2, -0.7],
    height: 0.88,
    thickness: 0.08,
  },
];

/**
 * Solid architectural obstacles with matching Rapier collision colliders.
 */
export const ARCHITECTURAL_OBSTACLES: ArchitecturalObstacle[] = [
  // Communications mast pedestal base on Work rooftop
  {
    id: 'obstacle-mast-pedestal',
    name: 'mast-pedestal',
    position: [-5.8, 3.9, -5.1],
    size: [0.45, 0.2, 0.45],
  },
  // Roof access hatch on Work rooftop
  {
    id: 'obstacle-roof-hatch',
    name: 'roof-access-hatch',
    position: [-2.4, 3.88, -2.1],
    size: [0.94, 0.16, 0.94],
  },
];

// A walk-through gate marks the actual east exit to the pressure gallery.
export const AIRLOCK_FRAME: ArchitecturalObstacle[] = [
  { id: 'airlock-north-jamb', name: 'Airlock north jamb', position: [8.17, 5.31, 1.59], size: [0.26, 2.22, 0.18] },
  { id: 'airlock-south-jamb', name: 'Airlock south jamb', position: [8.17, 5.31, 3.61], size: [0.26, 2.22, 0.18] },
  { id: 'airlock-header', name: 'Airlock header', position: [8.17, 6.51, 2.60], size: [0.27, 0.18, 2.20] },
];

export const COURSE_BOUNDS = {
  // Ground slab base
  groundSlab: {
    position: [1.0, -0.25, 0.5] as [number, number, number],
    size: [28, 0.5, 24] as [number, number, number],
    surfaceY: 0.0,
  },

  // 1. Foreground-left starting rooftop
  startRooftop: {
    id: 'start-rooftop',
    name: 'Arrival Dock',
    mainSlab: {
      position: [-3.5, 0.6, 3.0] as [number, number, number],
      size: [4.2, 1.2, 2.8] as [number, number, number],
      surfaceY: 1.2,
    },
    lowerLanding: {
      position: [-3.5, 0.3, 5.8] as [number, number, number],
      size: [2.4, 0.6, 1.2] as [number, number, number],
      surfaceY: 0.6,
    },
    stairs: START_STAIRS,
    ramp: START_STAIRS_RAMP,
    spawnPosition: [-3.5, 1.7, 3.5] as [number, number, number],
    floorArrowsPosition: [-3.5, 1.205, 3.2] as [number, number, number],
    startMarkingPosition: [-3.5, 1.205, 4.0] as [number, number, number],
  },

  // 2. Back-left elevated work rooftop
  workRooftop: {
    id: 'work-rooftop',
    name: 'Operations Deck (Checkpoint 01)',
    mainSlab: {
      position: [-4.0, 1.9, -3.5] as [number, number, number],
      size: [4.6, 3.8, 4.2] as [number, number, number],
      surfaceY: 3.8,
    },
    beaconPosition: [-3.2, 3.8, -3.0] as [number, number, number],
    spawnPosition: [-3.2, 4.3, -2.5] as [number, number, number],
    hvacUnits: [
      { position: [-5.0, 3.8, -4.2] as [number, number, number], size: [1.4, 0.9, 1.3] as [number, number, number] },
      { position: [-5.0, 3.8, -2.6] as [number, number, number], size: [1.4, 0.9, 1.3] as [number, number, number] },
    ],
  },

  // 3. Central exploration rooftop
  explorationRooftop: {
    id: 'explorations-rooftop',
    name: 'Transfer Hub (Checkpoint 02)',
    upperTerrace: {
      position: [1.0, 1.3, -1.05] as [number, number, number],
      size: [5.2, 2.6, 2.5] as [number, number, number],
      surfaceY: 2.6,
    },
    lowerTerrace: {
      position: [1.0, 0.9, 1.7] as [number, number, number],
      size: [4.6, 1.8, 1.4] as [number, number, number],
      surfaceY: 1.8,
    },
    stairs: EXPLORATION_STAIRS,
    ramp: EXPLORATION_STAIRS_RAMP,
    beaconPosition: [1.2, 2.6, 0.2] as [number, number, number],
    spawnPosition: [1.2, 3.1, 0.0] as [number, number, number],
    planters: [
      { position: [-1.2, 2.6, -1.20] as [number, number, number], size: [0.6, 0.45, 1.16] as [number, number, number] },
      { position: [3.2, 2.6, -1.32] as [number, number, number], size: [0.6, 0.45, 1.24] as [number, number, number] },
    ],
  },

  // 4. Far-right elevated résumé rooftop
  resumeRooftop: {
    id: 'resume-rooftop',
    name: 'Departure Dock (Checkpoint 03)',
    mainSlab: {
      position: [6.9, 2.1, 1.5] as [number, number, number],
      size: [3.2, 4.2, 4.4] as [number, number, number],
      surfaceY: 4.2,
    },
    beaconPosition: [6.0, 4.2, 1.0] as [number, number, number],
    spawnPosition: [6.0, 4.7, 1.4] as [number, number, number],
    overheadFrame: {
      center: [8.17, 5.4, 2.60] as [number, number, number],
      width: 0.27,
      height: 2.4,
      depth: 2.20,
      topY: 6.6,
    },
    lowerLanding: {
      position: [6.9, 1.5, 6.4] as [number, number, number],
      size: [2.0, 3.0, 1.4] as [number, number, number],
      surfaceY: 3.0,
    },
    stairs: RESUME_STAIRS,
    ramp: RESUME_STAIRS_RAMP,
  },

  // Stepping platforms and narrow beams
  steppingPlatforms: [
    // Start to Work route
    {
      id: 'step-start-work-1',
      position: [-4.2, 1.8, 1.06] as [number, number, number],
      size: [1.4, 0.3, 0.84] as [number, number, number],
      surfaceY: 1.95,
      structure: 'concrete',
    },
    {
      id: 'step-start-work-2',
      position: [-4.2, 2.71, -0.55] as [number, number, number],
      size: [1.5, 0.3, 1.40] as [number, number, number],
      surfaceY: 2.86,
      structure: 'concrete',
    },
    // Work to Explorations route
    {
      id: 'beam-work-exp',
      position: [-1.10, 3.1, -3.59] as [number, number, number],
      size: [0.94, 0.25, 0.80] as [number, number, number],
      surfaceY: 3.225,
      structure: 'steel',
    },
    {
      id: 'step-work-exp',
      position: [-0.64, 2.8, -2.76] as [number, number, number],
      size: [1.20, 0.3, 0.76] as [number, number, number],
      surfaceY: 2.95,
      structure: 'steel',
    },
    // Explorations to Resume route (unburied, single-jump heights ~0.55m)
    {
      id: 'step-exp-resume-1',
      position: [4.11, 2.95, -0.22] as [number, number, number],
      size: [0.78, 0.3, 1.08] as [number, number, number],
      surfaceY: 3.10,
      structure: 'concrete',
    },
    {
      id: 'step-exp-resume-2',
      position: [4.72, 3.5, 1.04] as [number, number, number],
      size: [0.88, 0.3, 1.03] as [number, number, number],
      surfaceY: 3.65,
      structure: 'concrete',
    },
  ] as SteppingPlatform[],

  serviceFoundations: [
    { id: 'west service wing', position: [-4.2, 0.5, 0.1], size: [1.17, 1, 3.0] },
    { id: 'east service wing', position: [4.48, 0.65, -0.22], size: [1.52, 1.3, 1.05] },
  ] as ArchitecturalObstacle[],

  // Canonical balustrades
  balustrades: BALUSTRADE_DEFINITIONS,

  // Canonical architectural obstacles
  architecturalObstacles: ARCHITECTURAL_OBSTACLES,
};

// Each service pad bears on a narrower column. Where a plinth exists, start
// the column at its top so separate solids meet without occupying the same space.
export const PAD_COLUMNS = COURSE_BOUNDS.steppingPlatforms.map(pad => {
  const [x, centerY, z] = pad.position;
  const width = Math.min(pad.size[0], pad.size[2]) * 0.44;
  const footing = COURSE_BOUNDS.serviceFoundations.find(({position, size}) =>
    Math.abs(x - position[0]) + width/2 <= size[0]/2 &&
    Math.abs(z - position[2]) + width/2 <= size[2]/2);
  const base = footing ? footing.position[1] + footing.size[1]/2 : 0;
  const top = centerY - pad.size[1]/2;
  return {
    id: pad.id + '-column',
    position: [x, (base+top)/2, z] as [number, number, number],
    size: [width, top-base, width] as [number, number, number],
  };
});

/**
 * Calibrated camera presets:
 * - desktopOverview: Architectural hero perspective framing the entire rooftop diorama
 *   from Start (X=-5.6) through Résumé (X=8.5) and Résumé pergola roof (Y=6.6) without clipping.
 * - mobilePreview: Centered over Start/Work exploration corridor with prominent player scale.
 * - mobilePlay: Third-person chase cam angled behind runner.
 */
/**
 * Two clearly labeled actual-scene architectural camera options at lower oblique angles:
 * - Option A (Courtyard Hero): Lower oblique human-scale courtyard framing Start rooftop,
 *   ascending stairs, glazed terrace facade, and lime wayfinding with dramatic vertical depth.
 * - Option B (Dynamic Vista): Low oblique vista framing Start through Work elevation,
 *   stepping stone flight, and skyline backdrop.
 */

/**
 * Calibrated camera presets:
 * - desktopOverview: Option B: Dynamic Vista - Low oblique architectural hero perspective
 *   framing Start rooftop through elevated Work terrace, stepping platform flight, and skyline backdrop.
 * - mobilePreview: Option B Mobile: Low oblique framing with Start and next landing clearly in frame.
 * - mobilePlay: Third-person chase cam angled behind runner.
 */
export const CAMERA_PRESETS: Record<'desktopOverview' | 'mobilePreview' | 'mobilePlay', CameraPreset> = {
  desktopOverview: {
    position: [-0.6, 8.5, 17.5],
    target: [-1.8, 2.5, 0.8],
    zoom: 1.0,
  },
  mobilePreview: {
    position: [-3.2, 11.0, 18.5],
    target: [-3.5, 2.2, 1.2],
    zoom: 1.0,
  },
  mobilePlay: {
    position: [-3.5, 7.0, 8.4],
    target: [-3.5, 1.7, 3.5],
    zoom: 1.0,
  },
};
