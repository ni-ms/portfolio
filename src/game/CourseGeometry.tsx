import { sitePath } from '../routing/sitePath';
import React, { useRef, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useGLTF, useTexture } from '@react-three/drei';
import { materials } from './materials';
import { COURSE_BOUNDS, CHECKPOINTS, ArchitecturalObstacle } from './courseConfig';
import { CityContext } from './CityContext';
import { ConcreteVolume, PavedSurface, RooftopArchitecture } from './RooftopArchitecture';

export interface CourseGeometryProps {
  isMobile?: boolean;
  theme?: 'dark' | 'light';
  isDeterministicReview?: boolean;
}

function RoofVolume({ position, size, material, paverMaterial }: {
  position: [number, number, number];
  size: [number, number, number];
  material: THREE.Material;
  paverMaterial: THREE.Material;
}) {
  const [width, height, depth] = size;
  return (
    <group position={position}>
      <ConcreteVolume size={size} material={material} />
      <mesh position={[0, height / 2 - 0.09, 0]} material={materials.concreteTrim} castShadow receiveShadow>
        <boxGeometry args={[width + 0.035, 0.12, depth + 0.035]} />
      </mesh>
      <PavedSurface position={[0, height / 2 + 0.002, 0]} width={width - 0.07} depth={depth - 0.07} material={paverMaterial} />
    </group>
  );
}

/**
 * Architectural Glass & Steel Balustrade along perimeter edges.
 * Features:
 * - Tempered translucent safety glass panels
 * - Brushed stainless steel stanchions and top cap handrail
 * - Structural base mounting shoes
 */
interface BalustradeProps {
  start: [number, number, number];
  end: [number, number, number];
  height?: number;
  postSpacing?: number;
}

const GlassBalustrade: React.FC<BalustradeProps> = ({
  start,
  end,
  height = 0.88,
  postSpacing = 1.15,
}) => {
  const dx = end[0] - start[0];
  const dz = end[2] - start[2];
  const length = Math.sqrt(dx * dx + dz * dz);
  if (length < 0.2) return null;

  const angle = Math.atan2(dx, dz);
  const midX = (start[0] + end[0]) / 2;
  const midZ = (start[2] + end[2]) / 2;
  const baseY = start[1];

  const postCount = Math.max(2, Math.floor(length / postSpacing) + 1);
  const posts: number[] = [];
  for (let i = 0; i < postCount; i++) {
    posts.push(-length / 2 + (i / (postCount - 1)) * length);
  }

  const postThickness = 0.038;
  const railThickness = 0.034;
  const glassMargin = 0.04;
  const glassHeight = height - 0.12;

  return (
    <group position={[midX, baseY, midZ]} rotation={[0, angle, 0]}>
      {/* Metal Posts with Base Mounting Shoes */}
      {posts.map((offset, idx) => (
        <group key={`post-${idx}`} position={[0, 0, offset]}>
          {/* Base mounting shoe */}
          <mesh position={[0, 0.03, 0]} material={materials.metalRails} castShadow>
            <boxGeometry args={[postThickness * 1.8, 0.06, postThickness * 1.8]} />
          </mesh>
          {/* Vertical Stanchion */}
          <mesh position={[0, height / 2, 0]} material={materials.metalRails} castShadow>
            <boxGeometry args={[postThickness, height, postThickness]} />
          </mesh>
        </group>
      ))}

      {/* Top Brushed Handrail with subtle chamfer highlight */}
      <mesh position={[0, height, 0]} material={materials.metalRails} castShadow>
        <boxGeometry args={[railThickness, railThickness, length]} />
      </mesh>

      {/* Mid safety stabilization bar */}
      <mesh position={[0, 0.08, 0]} material={materials.metalRails} castShadow>
        <boxGeometry args={[railThickness * 0.7, 0.025, length]} />
      </mesh>

      {/* Translucent Tempered Safety Glass Panels */}
      <mesh position={[0, 0.08 + glassHeight / 2, 0]} material={materials.glassBalustrade}>
        <boxGeometry args={[0.015, glassHeight, length - glassMargin * 2]} />
      </mesh>
    </group>
  );
};

/**
 * Architectural concrete staircase with tread bevels, side stringers,
 * and warm linear toe-kick reveal lighting under each tread bullnose.
 * Stringer beams are oriented with negative-X angle so they ascend in exact lockstep
 * from the lowest step (z = -run/2, y = 0) to the highest step (z = +run/2, y = rise).
 */
// Fit the visual asset inside the existing HVAC collider, preserving the clear path.
function HVACUnit({ position, size }: { position: [number, number, number]; size: [number, number, number] }) {
  const { scene } = useGLTF(sitePath('/rooftop/aircon.glb'));
  const { model, offset, dimensions } = useMemo(() => {
    const model = scene.clone();
    model.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    return {
      model,
      offset: new THREE.Vector3(-center.x, -bounds.min.y, -center.z),
      dimensions: bounds.getSize(new THREE.Vector3()),
    };
  }, [scene]);
  return (
    <group position={position} scale={[size[0] / dimensions.x, size[1] / dimensions.y, size[2] / dimensions.z]}>
      <primitive object={model} position={offset} />
    </group>
  );
}

/**
 * Communications & Sensor Mast on Work Rooftop.
 * - Position and pedestal bounds derived directly from canonical COURSE_BOUNDS.architecturalObstacles
 * - Uses isolated limeMastBeacon material (never bleeds into shared limeEmissive)
 * - Subscribes to live matchMedia('(prefers-reduced-motion: reduce)') with cleanup
 * - Freezes pulse cleanly under both forceDeterministic and reduced motion without triggering React rerenders
 */
const CommunicationsMast: React.FC<{
  obstacle?: ArchitecturalObstacle;
  isReview?: boolean;
}> = ({ obstacle, isReview = false }) => {
  const beaconRef = useRef<THREE.Mesh>(null);
  const reducedMotionRef = useRef(false);

  // Subscribe to live prefers-reduced-motion media query changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mq.matches;

    const handleChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
      if (e.matches && beaconRef.current) {
        (beaconRef.current.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.0;
      }
    };

    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    } else if (typeof (mq as any).addListener === 'function') {
      (mq as any).addListener(handleChange);
      return () => (mq as any).removeListener(handleChange);
    }
  }, []);

  useFrame(({ clock }) => {
    if (beaconRef.current) {
      if (isReview || reducedMotionRef.current) {
        (beaconRef.current.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.0;
        return;
      }
      const t = clock.getElapsedTime();
      const pulse = Math.sin(t * 3.5) > 0.4 ? 1.8 : 0.2;
      (beaconRef.current.material as THREE.MeshStandardMaterial).emissiveIntensity = pulse;
    }
  });

  // Base dimensions and position derived directly from canonical obstacle definition
  const [ox, oy, oz] = obstacle?.position ?? [-5.8, 3.9, -5.1];
  const [sw, sh, sd] = obstacle?.size ?? [0.45, 0.2, 0.45];
  const baseY = oy - sh / 2;

  return (
    <group position={[ox, baseY, oz]}>
      {/* Base mounting pedestal matching physics obstacle bounds exactly */}
      <mesh position={[0, sh / 2, 0]} material={materials.concreteTrim} castShadow>
        <boxGeometry args={[sw, sh, sd]} />
      </mesh>

      {/* Pedestal steel anchor plate */}
      <mesh position={[0, sh + 0.01, 0]} material={materials.metalRails} castShadow>
        <boxGeometry args={[sw * 0.75, 0.02, sd * 0.75]} />
      </mesh>

      {/* Vertical Mast Column */}
      <mesh position={[0, sh + 1.3, 0]} material={materials.metalMast} castShadow>
        <cylinderGeometry args={[0.035, 0.06, 2.6, 12]} />
      </mesh>

      {/* Cross Arms */}
      <mesh position={[0, sh + 1.7, 0]} material={materials.metalMast}>
        <boxGeometry args={[0.7, 0.03, 0.03]} />
      </mesh>
      <mesh position={[0, sh + 2.2, 0]} material={materials.metalMast}>
        <boxGeometry args={[0.45, 0.025, 0.025]} />
      </mesh>

      {/* Microwave Dish Antenna */}
      <mesh position={[0.2, sh + 1.7, 0]} rotation={[0, 0, Math.PI / 6]} material={materials.metalRails} castShadow>
        <cylinderGeometry args={[0.22, 0.05, 0.08, 16]} />
      </mesh>

      {/* Top Obstruction Beacon using isolated limeMastBeacon material */}
      <mesh ref={beaconRef} position={[0, sh + 2.65, 0]} material={materials.limeMastBeacon}>
        <sphereGeometry args={[0.05, 12, 12]} />
      </mesh>
    </group>
  );
};

/**
 * Roof Access Hatch with diamond-plate lid, grab handle, and curb chamfer.
 * Derived directly from canonical COURSE_BOUNDS.architecturalObstacles.
 */
const RoofAccessHatch: React.FC<{
  obstacle?: ArchitecturalObstacle;
}> = ({ obstacle }) => {
  const [ox, oy, oz] = obstacle?.position ?? [-2.4, 3.88, -2.1];
  const [sw, sh, sd] = obstacle?.size ?? [0.94, 0.16, 0.94];
  const baseY = oy - sh / 2;

  return (
    <group position={[ox, baseY, oz]}>
      {/* Raised curb matching physics obstacle bounds */}
      <mesh position={[0, sh / 2, 0]} material={materials.concreteTrim} castShadow receiveShadow>
        <boxGeometry args={[sw, sh, sd]} />
      </mesh>
      {/* Slanted metal lid with perimeter overhang */}
      <mesh position={[0, sh + 0.02, 0]} rotation={[0.06, 0, 0]} material={materials.metalHatch} castShadow>
        <boxGeometry args={[sw + 0.04, 0.04, sd + 0.04]} />
      </mesh>
      {/* Grab handle */}
      <mesh position={[0, sh + 0.05, sd * 0.35]} material={materials.metalRails}>
        <boxGeometry args={[0.22, 0.03, 0.03]} />
      </mesh>
      {/* Heavy-duty padlock latch assembly */}
      <mesh position={[0, sh + 0.04, -sd * 0.42]} material={materials.metalBolt}>
        <boxGeometry args={[0.06, 0.03, 0.04]} />
      </mesh>
    </group>
  );
};

/**
 * Refined Architectural Foliage for Planter Boxes:
 * Clean, elegant leaf & grass silhouettes with open air gaps and authentic depth
 * rather than dense lumpy mass clusters.
 */
interface ArchitecturalLandscapingProps {
  position: [number, number, number];
  size: [number, number, number];
  sparseFoliage?: boolean;
}

const PlanterBox: React.FC<ArchitecturalLandscapingProps> = ({
  position,
  size,
  sparseFoliage = false,
}) => {
  const [w, h, d] = size;
  const wallThickness = 0.06;
  const rimOverhang = 0.025;

  return (
    <group position={position}>
      {/* Concrete Planter Body with Chamfer Rim */}
      <mesh position={[0, h / 2, 0]} material={materials.concreteTrim} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
      </mesh>

      {/* Top perimeter coping rim lip */}
      <mesh position={[0, h, 0]} material={materials.concreteMain} castShadow receiveShadow>
        <boxGeometry args={[w + rimOverhang * 2, 0.035, d + rimOverhang * 2]} />
      </mesh>

      {/* Dark potting soil */}
      <mesh position={[0, h - 0.02, 0]} material={materials.planterSoil} receiveShadow>
        <boxGeometry args={[w - wallThickness * 2, 0.02, d - wallThickness * 2]} />
      </mesh>

      {/* Refined Architectural Landscaping: Slender Stems with Fan Leaf Silhouettes */}
      <group position={[0, h, 0]}>
        {/* Central Architectural Ficus / Bamboo Stalks */}
        {[-w * 0.18, w * 0.18].map((sx, idx) => {
          const stemH = 0.46 + idx * 0.06;
          return (
            <group key={`stem-${idx}`} position={[sx, 0, (idx === 0 ? -1 : 1) * 0.06]}>
              {/* Slender vertical stem */}
              <mesh position={[0, stemH / 2, 0]} material={materials.foliageStem} castShadow>
                <cylinderGeometry args={[0.012, 0.016, stemH, 8]} />
              </mesh>
              {/* Delicate horizontal fan leaves at distinct nodes */}
              {[0.55, 0.9].map((nodeFrac, lIdx) => (
                <group key={`fan-${lIdx}`} position={[0, stemH * nodeFrac, 0]} rotation={[0, (idx + lIdx) * 1.3, 0]}>
                  {/* Left leaf blade */}
                  <mesh
                    position={[0.08, 0, 0]}
                    rotation={[0.15, 0, -0.2]}
                    material={materials.foliageMain}
                    castShadow
                  >
                    <boxGeometry args={[0.12, 0.005, 0.05]} />
                  </mesh>
                  {/* Right leaf blade */}
                  <mesh
                    position={[-0.08, 0.01, 0.02]}
                    rotation={[-0.15, 0, 0.2]}
                    material={materials.foliageLight}
                    castShadow
                  >
                    <boxGeometry args={[0.12, 0.005, 0.05]} />
                  </mesh>
                </group>
              ))}
            </group>
          );
        })}

        {!sparseFoliage && (
          <>
            {/* Tapered architectural fountain grass blades with graceful curve */}
            <group position={[0, 0, 0.12]}>
              {[-0.2, 0, 0.2].map((rotZ, ri) => (
                <mesh
                  key={`blade-${ri}`}
                  position={[rotZ * 0.08, 0.18, 0]}
                  rotation={[0, ri * 0.8, rotZ]}
                  material={materials.foliageAccent}
                  castShadow
                >
                  <coneGeometry args={[0.035, 0.34, 4]} />
                </mesh>
              ))}
            </group>

            {/* Overhanging trailing ivy leaf tendril over the planter rim */}
            <mesh position={[w / 2 + 0.015, -0.06, 0]} material={materials.foliageLight} castShadow>
              <boxGeometry args={[0.02, 0.14, 0.10]} />
            </mesh>
          </>
        )}
      </group>
    </group>
  );
};

/**
 * Rectangular Overhead Steel Pavilion Frame on Résumé rooftop (Centerpiece).
 * Features:
 * - 4 vertical steel box columns with heavy base anchor shoes
 * - Top header box beams with welded corner plates
 * - Intermediate architectural rafters with underside recessed linear acid-lime light strips
 * - Horizontal sunshade louvers casting intricate geometric linear shadows on the deck
 */
const OverheadSteelFrame: React.FC<{
  center: [number, number, number];
  width: number;
  height: number;
  depth: number;
}> = ({ center, width, height, depth }) => {
  const [cx, cy, cz] = center;
  const colSize = 0.085;
  const beamSize = 0.085;
  const halfW = width / 2;
  const halfH = height / 2;
  const halfD = depth / 2;

  return (
    <group position={[cx, cy, cz]}>
      {/* 4 Vertical Steel Columns with Base Anchor Plates */}
      {[-halfW, halfW].map((x) =>
        [-halfD, halfD].map((z) => (
          <group key={`col-${x}-${z}`} position={[x, 0, z]}>
            {/* Base anchor shoe plate */}
            <mesh position={[0, -halfH + 0.03, 0]} material={materials.metalFrame} castShadow>
              <boxGeometry args={[colSize * 1.6, 0.06, colSize * 1.6]} />
            </mesh>
            {/* Main vertical column */}
            <mesh position={[0, 0, 0]} material={materials.metalFrame} castShadow>
              <boxGeometry args={[colSize, height, colSize]} />
            </mesh>
          </group>
        ))
      )}

      {/* Top Header Box Beams */}
      <mesh position={[0, halfH, -halfD]} material={materials.metalFrame} castShadow>
        <boxGeometry args={[width, beamSize, beamSize]} />
      </mesh>
      <mesh position={[0, halfH, halfD]} material={materials.metalFrame} castShadow>
        <boxGeometry args={[width, beamSize, beamSize]} />
      </mesh>
      <mesh position={[-halfW, halfH, 0]} material={materials.metalFrame} castShadow>
        <boxGeometry args={[beamSize, beamSize, depth]} />
      </mesh>
      <mesh position={[halfW, halfH, 0]} material={materials.metalFrame} castShadow>
        <boxGeometry args={[beamSize, beamSize, depth]} />
      </mesh>

      {/* Intermediate Architectural Rafters with Underside Acid-Lime Linear Light Strips */}
      {[-0.6, -0.3, 0, 0.3, 0.6].map((factor, i) => (
        <group key={`rafter-${i}`} position={[halfW * factor, halfH, 0]}>
          <mesh material={materials.metalFrame} castShadow>
            <boxGeometry args={[beamSize * 0.7, beamSize * 0.75, depth]} />
          </mesh>
          {/* Underside recessed architectural lime linear light strip */}
          <mesh position={[0, -beamSize * 0.38, 0]} material={materials.limeEmissive}>
            <boxGeometry args={[0.02, 0.01, depth * 0.9]} />
          </mesh>
        </group>
      ))}

      {/* Sunshade louvers on top surface casting linear shadows */}
      {[-halfD * 0.7, -halfD * 0.35, 0, halfD * 0.35, halfD * 0.7].map((lz, li) => (
        <mesh
          key={`sunshade-${li}`}
          position={[0, halfH + beamSize * 0.45, lz]}
          material={materials.metalFrame}
          castShadow
        >
          <boxGeometry args={[width * 0.95, 0.015, 0.04]} />
        </mesh>
      ))}
    </group>
  );
};

const routePaint = new THREE.MeshBasicMaterial({ color: '#bedc62', toneMapped: false });
const routeBacking = new THREE.MeshBasicMaterial({ color: '#303737' });

function RouteStripe({ position, length, yaw = 0 }: {
  position: [number, number, number];
  length: number;
  yaw?: number;
}) {
  return (
    <group position={position} rotation-y={yaw}>
      <mesh rotation-x={-Math.PI / 2} material={routeBacking}>
        <planeGeometry args={[length + 0.04, 0.071]} />
      </mesh>
      <mesh position-y={0.001} rotation-x={-Math.PI / 2} material={routePaint}>
        <planeGeometry args={[length, 0.038]} />
      </mesh>
    </group>
  );
}

function CheckpointBeacon({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position-y={0.012} material={materials.metalFrame} receiveShadow>
        <cylinderGeometry args={[0.35, 0.36, 0.024, 32]} />
      </mesh>
      <mesh position-y={0.026} rotation-x={-Math.PI / 2} material={routePaint}>
        <ringGeometry args={[0.27, 0.30, 32]} />
      </mesh>
      <RouteStripe position={[0, 0.028, 0]} length={0.22} />
    </group>
  );
}

function CourseWayfinding() {
  const [first, second, catwalk, transfer, eastFirst, eastSecond] = COURSE_BOUNDS.steppingPlatforms;
  return (
    <group name="course wayfinding">
      <RouteStripe position={[first.position[0], 1.205, 2.85]} length={0.85} />
      <RouteStripe position={[-3.77, 1.205, 3.31]} length={0.30} yaw={-1.0} />
      <RouteStripe position={[-3.98, 1.205, 3.10]} length={0.30} yaw={-1.0} />
      {[first, second, catwalk, transfer, eastFirst, eastSecond].map(deck => (
        <RouteStripe key={deck.id} position={[deck.position[0], deck.surfaceY + 0.006, deck.position[2]]}
          length={Math.min(deck.size[0] - 0.2, 0.61)} yaw={deck === eastFirst || deck === eastSecond ? Math.PI / 2 : 0} />
      ))}
      <RouteStripe position={[-2.33, 3.807, catwalk.position[2]]} length={0.62} yaw={Math.PI / 2} />
      <RouteStripe position={[3.03, 2.607, eastFirst.position[2]]} length={0.62} yaw={Math.PI / 2} />
    </group>
  );
}

/**
 * Complete Course Geometry component.
 */
export const CourseGeometry: React.FC<CourseGeometryProps> = ({
  isMobile = false,
  theme = 'dark',
  isDeterministicReview = false,
}) => {
  const [concreteColor, concreteNormal] = useTexture([sitePath('/rooftop/concrete.jpg'), sitePath('/rooftop/concrete-normal.jpg')]);
  const terraceMaterial = useMemo(() => {
    concreteColor.colorSpace = THREE.SRGBColorSpace;
    for (const map of [concreteColor, concreteNormal]) {
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(1, 1);
      map.needsUpdate = true;
    }
    return new THREE.MeshStandardMaterial({
      color: '#b5b8b1',
      map: concreteColor,
      normalMap: concreteNormal,
      normalScale: new THREE.Vector2(0.11, 0.11),
      roughness: 0.82,
    });
  }, [concreteColor, concreteNormal]);
  useEffect(() => {
    terraceMaterial.color.set(theme === 'light' ? '#d9d9cf' : '#b3b4a9');
  }, [terraceMaterial, theme]);
  useEffect(() => () => terraceMaterial.dispose(), [terraceMaterial]);

  const { startRooftop, workRooftop, explorationRooftop, resumeRooftop, balustrades, architecturalObstacles } = COURSE_BOUNDS;
  const mastObstacle = architecturalObstacles.find(o => o.id === 'obstacle-mast-pedestal');
  const hatchObstacle = architecturalObstacles.find(o => o.id === 'obstacle-roof-hatch');
  const buildings = [startRooftop.mainSlab, startRooftop.lowerLanding, workRooftop.mainSlab,
    explorationRooftop.upperTerrace, explorationRooftop.lowerTerrace, resumeRooftop.mainSlab, resumeRooftop.lowerLanding];

  return (
    <group name="course-geometry">
      <CityContext theme={theme} isMobile={isMobile} />
      {buildings.map(slab => (
        <RoofVolume key={slab.position.join(',')} position={slab.position} size={slab.size}
          material={materials.concreteMain} paverMaterial={terraceMaterial} />
      ))}
      <RooftopArchitecture paverMaterial={terraceMaterial} />
      {workRooftop.hvacUnits.map(hvac => (
        <HVACUnit key={hvac.position.join(',')} position={hvac.position} size={hvac.size} />
      ))}
      <CommunicationsMast obstacle={mastObstacle} isReview={isDeterministicReview} />
      <RoofAccessHatch obstacle={hatchObstacle} />
      {explorationRooftop.planters.map(planter => (
        <PlanterBox key={planter.position.join(',')} position={planter.position} size={planter.size} sparseFoliage={isMobile} />
      ))}
      <OverheadSteelFrame center={resumeRooftop.overheadFrame.center} width={resumeRooftop.overheadFrame.width}
        height={resumeRooftop.overheadFrame.height} depth={resumeRooftop.overheadFrame.depth} />
      {CHECKPOINTS.slice(1).map(checkpoint => <CheckpointBeacon key={checkpoint.id} position={checkpoint.position} />)}
      {balustrades.map(barrier => (
        <GlassBalustrade key={barrier.id} start={barrier.start} end={barrier.end} height={barrier.height} />
      ))}
      <CourseWayfinding />
    </group>
  );
};
