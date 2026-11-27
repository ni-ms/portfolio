import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { sitePath } from '../routing/sitePath';
import { addStationOcclusion, stationMetal } from './stationMetal';
import { OUTER_DECKS } from './outerCourse';
import { COURSE_BOUNDS } from './courseConfig';
import { CLIMB_LEDGES, HATCH_WIDTH, HATCH_Z } from './climbLedges';
import { buildDeckInstances, type Vec3, type KitPart, type Part } from './StationDecks';

export interface CourseGeometryProps {
  isMobile?: boolean;
  theme?: 'dark' | 'light';
  isDeterministicReview?: boolean;
}

const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const kitMetal = addStationOcclusion(stationMetal());
const metal = new THREE.MeshStandardMaterial({ color: '#383e3d', roughness: 0.54, metalness: 0.46 });
const ceramic = new THREE.MeshStandardMaterial({ color: '#e2e5db', roughness: 0.42, metalness: 0.11 });
const emitter = new THREE.MeshBasicMaterial({ color: '#ceff39', toneMapped: false });
const paint = new THREE.MeshStandardMaterial({ color: '#bacd87', roughness: 0.78, metalness: 0.05 });
const lime = new THREE.MeshStandardMaterial({color:'#67c515', roughness:.41, metalness:.08, emissive:'#305b06',emissiveIntensity:.13});
const conduit = new THREE.CylinderGeometry(.5,.5,1,12).translate(0,.5,0);
const conduitMaterial = new THREE.MeshStandardMaterial({color:'#67835c',metalness:.32,roughness:.43});
const weld = new THREE.SphereGeometry(.5,12,8);
const arrowUnderlay = new THREE.MeshBasicMaterial({color:'#29352a'});
for (const material of [metal, ceramic, lime, conduitMaterial, paint]) addStationOcclusion(material);
const builtIns: Partial<Record<Part, THREE.Material>> = {frame:metal, ceramic, tread:ceramic, strip:emitter, paint, lime, pipe:conduitMaterial, weld:conduitMaterial};

function MeshBatch({ geometry, material, matrices, name }: {
  name: string; geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; matrices: THREE.Matrix4[];
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices]);
  return <instancedMesh args={[geometry, material, matrices.length]} name={name} ref={ref}
    castShadow={material !== emitter && material !== paint} receiveShadow={material !== emitter} />;
}

// The lower service level uses one shadow-receiving PBR surface. All seams and
// drainage slots are derivative-filtered in world units to avoid distant shimmer.
function serviceFloor(light: boolean) {
  const material = new THREE.MeshStandardMaterial({
    color: light ? '#c6cdc0' : '#a7b0a4', metalness: 0.32, roughness: 0.71,
  });
  const { startRooftop, workRooftop, explorationRooftop, resumeRooftop, serviceFoundations } = COURSE_BOUNDS;
  const supports = [startRooftop.mainSlab, startRooftop.lowerLanding, workRooftop.mainSlab,
    explorationRooftop.upperTerrace, explorationRooftop.lowerTerrace, resumeRooftop.mainSlab,
    resumeRooftop.lowerLanding, ...serviceFoundations];
  const footprints = supports.map(({position, size}) => new THREE.Vector4(position[0], position[2], size[0]/2, size[2]/2));
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFootprints = {value: footprints};
    shader.vertexShader = 'varying vec3 vStationPosition;\n' + shader.vertexShader.replace('#include <project_vertex>',
      'vStationPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>');
    shader.fragmentShader = `uniform vec4 uFootprints[${footprints.length}]; varying vec3 vStationPosition;\n` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = vStationPosition.xz;
      vec2 bay = vec2(p.x + mod(floor(p.y/2.1), 2.)*1.65, p.y)/vec2(3.3,2.1);
      vec2 edge = .5 - abs(fract(bay) - .5);
      vec2 aa = max(fwidth(bay), vec2(.0001));
      vec2 seam = smoothstep(vec2(.003)-aa, vec2(.003)+aa, edge);
      float id = fract(sin(dot(floor(bay),vec2(12.9898,78.233)))*43758.5453);
      diffuseColor.rgb *= (.88 + .17*id) * (.42 + .58*min(seam.x,seam.y));
      vec2 channel = abs(fract(p/vec2(7., .24))-.5);
      float grate = 1.-smoothstep(.021,.027, channel.x);
      float slot = 1.-smoothstep(.30,.34+fwidth(p.y)*2.,channel.y);
      diffuseColor.rgb *= 1.-grate*(.17+.55*slot);
      float distanceToHull = 100.;
      for (int i = 0; i < ${footprints.length}; ++i) {
        vec4 bounds = uFootprints[i];
        distanceToHull = min(distanceToHull, length(max(abs(p-bounds.xy)-bounds.zw, 0.)));
      }
      float contact = smoothstep(0., 1.10, distanceToHull);
      diffuseColor.rgb *= mix(.41, 1., contact);
      // Stencilled keep-clear lanes along the service perimeter.
      float lane = abs(abs(p.x-1.)-10.7);
      float border = 1.-smoothstep(.025,.025+fwidth(lane),abs(lane-.32));
      float hatch = (1.-smoothstep(.30,.32,lane))*smoothstep(.42,.5,fract((p.y+p.x)*1.6));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.33,.36,.25),.48*max(border,hatch));
    `);
  };
  return material;
}

function SectorPlate({ code, title, position, width, floor = false, yaw = 0 }: {
  code: string; title: string; position: Vec3; width: number; floor?: boolean; yaw?: number;
}) {
  const map = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 288;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#202827';
    g.fillRect(0, 0, 768, 288);
    g.fillStyle = '#d6ff79';
    g.fillRect(0, 0, 14, 288);
    g.fillStyle = '#e0e4d7';
    g.font = 'bold 180px Arial, sans-serif';
    g.fillText(code, 32, 178);
    g.fillStyle = '#acb7a9';
    g.fillRect(35, 200, 690, 4);
    g.font = 'bold 49px monospace';
    g.fillText(title, 33, 259);
    g.fillStyle = '#c5e080';
    for (let i = 0; i < 4; i++) {
      g.fillRect(637 + i * 24, 38, i === 0 ? 14 : 6, 68);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }, [code, title]);
  useEffect(() => () => map.dispose(), [map]);
  return <mesh position={position} rotation={[floor ? -Math.PI / 2 : 0,yaw,0]} receiveShadow>
    <planeGeometry args={[width, width * 288 / 768]} />
    <meshStandardMaterial map={map} metalness={0.08} roughness={0.77} polygonOffset polygonOffsetFactor={-2} />
  </mesh>;
}

const arrowGeometry = new THREE.ShapeGeometry((() => {
  const shape = new THREE.Shape();
  shape.moveTo(-0.45, -0.20);
  shape.lineTo(0, 0.18);
  shape.lineTo(0.45, -0.20);
  shape.lineTo(0.45, -0.04);
  shape.lineTo(0, 0.34);
  shape.lineTo(-0.45, -0.04);
  shape.closePath();
  return shape;
})());

function Arrow({ x, y, z, dx, dz, scale = 0.65 }: {x: number; y: number; z: number; dx: number; dz: number; scale?: number}) {
  return <group position={[x, y + 0.007, z]} rotation-y={Math.atan2(-dx, -dz)} scale={scale}>
    <mesh geometry={arrowGeometry} material={arrowUnderlay} position={[0,0,.029]} rotation-x={-Math.PI / 2} scale={[1.20,1.58,1]} />
    <mesh geometry={arrowGeometry} material={emitter} position-y={.004} rotation-x={-Math.PI / 2} />
  </group>;
}

function Wayfinding() {
  const {steppingPlatforms: pads, startRooftop: start, workRooftop: work, explorationRooftop: lab, resumeRooftop: dock} = COURSE_BOUNDS;
  const destinations = [pads[1].position, work.spawnPosition, pads[3].position, lab.spawnPosition, pads[5].position, dock.spawnPosition];
  return <>
    <SectorPlate code="A0" title="LAUNCH  /  00" width={1.25} position={[-1.99, start.mainSlab.surfaceY+0.008, 3.74]} floor />
    <SectorPlate code="B1" title="RELAY  /  01" width={1.12} position={[-3.88, 3.24, -1.095]} />
    <SectorPlate code="C2" title="TRANSFER  /  02" width={1.26} position={[2.29, 1.06, 2.74]} />
    <SectorPlate code="D3" title="AIRLOCK  /  03" width={1.19} position={[8.023, dock.mainSlab.surfaceY + 2.32, 2.60]} yaw={-Math.PI / 2} />
    <Arrow x={pads[0].position[0]} y={start.mainSlab.surfaceY} z={2.33} dx={0} dz={-1} />
    <Arrow x={CLIMB_LEDGES[2].face + HATCH_WIDTH/2} y={CLIMB_LEDGES[2].top} z={HATCH_Z-.34}
      dx={0} dz={-1} scale={.46} />
    {pads.map((pad, index) =>
      <Arrow key={pad.id} x={pad.position[0]} y={pad.surfaceY} z={pad.position[2]}
        dx={destinations[index][0] - pad.position[0]} dz={destinations[index][2] - pad.position[2]} scale={0.57} />
    )}
    <Arrow x={-2.04} y={work.mainSlab.surfaceY} z={pads[2].position[2]} dx={1} dz={0} />
    <Arrow x={3.12} y={lab.upperTerrace.surfaceY} z={pads[4].position[2]} dx={1} dz={0} />
  </>;
}

export function CourseGeometry({theme = 'dark'}: CourseGeometryProps) {
  const { nodes } = useGLTF(sitePath('/station/env-00.glb'), false, false);
  const deckInstances = useMemo(() => {
    const dimensions = Object.fromEntries(Object.entries(nodes).map(([name,node])=>[name,node.userData.sourceSize])) as Record<KitPart,Vec3>;
    return buildDeckInstances(dimensions, OUTER_DECKS);
  },[nodes]);
  const floor = useMemo(() => serviceFloor(theme === 'light'), [theme]);
  useEffect(() => () => floor.dispose(), [floor]);
  const ground = COURSE_BOUNDS.groundSlab;
  return <group name="Station decks">
    <mesh position={ground.position} material={floor} receiveShadow>
      <boxGeometry args={ground.size} />
    </mesh>
    {[...deckInstances].map(([part, matrices]) => {
      const standard = builtIns[part];
      const source = standard ? undefined : nodes[part] as THREE.Mesh;
      const geometry = part==='pipe' ? conduit : part==='weld' ? weld : source?.geometry ?? box;
      return <MeshBatch key={part} geometry={geometry} material={standard ?? kitMetal}
        matrices={matrices} name={part === 'tread' ? 'Station stair treads' : 'Station ' + part} />;
    })}
    <Wayfinding />
  </group>;
}
