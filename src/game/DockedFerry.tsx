import { useEffect, useMemo } from 'react';
import {
  BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Matrix4,
  MeshStandardMaterial, Quaternion, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Point = [number, number, number];
type Section = [x: number, halfBeam: number, keel: number, shoulder: number, crown: number];
type Finish = 'ceramic' | 'alloy' | 'carbon' | 'glass' | 'marking' | 'lamp';

const finishes = {
  ceramic: { color: '#b9beb5', metalness: .34, roughness: .43 },
  alloy: { color: '#68736d', metalness: .72, roughness: .35 },
  carbon: { color: '#292e2f', metalness: .48, roughness: .65 },
  glass: { color: '#182b2a', metalness: .83, roughness: .12 },
  marking: { color: '#bfd46c', metalness: .19, roughness: .53 },
  lamp: { color: '#e5f7bc', emissive: '#c1db82', emissiveIntensity: 1.35 },
};

function buildFerry() {
  const parts: Record<Finish, BufferGeometry[]> = {
    ceramic: [], alloy: [], carbon: [], glass: [], marking: [], lamp: [],
  };
  function place(finish: Finish, geometry: BufferGeometry) {
    const surface = geometry.index ? geometry.toNonIndexed() : geometry;
    surface.deleteAttribute('uv');
    surface.computeVertexNormals();
    parts[finish].push(surface);
    if (surface !== geometry) geometry.dispose();
  }
  function box(finish: Finish, center: Point, size: Point) {
    place(finish, new BoxGeometry(...size).translate(...center));
  }
  function face(finish: Finish, a: Point, b: Point, c: Point, d: Point) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    place(finish, geometry);
  }
  function tube(finish: Finish, a: Point, b: Point, ra: number, rb = ra, sides = 8) {
    const start = new Vector3(...a), end = new Vector3(...b);
    const direction = end.clone().sub(start);
    const length = direction.length();
    const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize());
    const pose = new Matrix4().compose(start.lerp(end, .5), rotation, new Vector3(1, 1, 1));
    place(finish, new CylinderGeometry(rb, ra, length, sides).applyMatrix4(pose));
  }

  // Hull stations define a flattened octagonal section. The underside,
  // shoulder and upper armour have independent material boundaries.
  const sections: Section[] = [
    [-3.32, .95, -.39, .13, .67], [-2.91, 1.28, -.54, .18, .75],
    [-.84, 1.4, -.63, .17, .79], [1.04, 1.34, -.54, .14, .71],
    [2.52, .99, -.38, .13, .58], [3.57, .48, -.17, .13, .32],
    [3.90, .16, -.01, .10, .16],
  ];
  function ring([x, beam, keel, shoulder, crown]: Section): Point[] {
    return [
      [x, keel, -beam * .67], [x, keel, beam * .67], [x, shoulder - .17, beam],
      [x, shoulder + .08, beam], [x, crown, beam * .61], [x, crown, -beam * .61],
      [x, shoulder + .08, -beam], [x, shoulder - .17, -beam],
    ];
  }
  const rings = sections.map(ring);
  const plating: Finish[] = ['carbon', 'alloy', 'carbon', 'ceramic', 'ceramic', 'ceramic', 'carbon', 'alloy'];
  for (let n = 1; n < rings.length; n++) {
    for (let edge = 0; edge < 8; edge++) {
      const next = (edge + 1) % 8;
      face(plating[edge], rings[n - 1][edge], rings[n][edge], rings[n][next], rings[n - 1][next]);
    }
  }
  for (const n of [0, rings.length - 1]) {
    const vertices = rings[n];
    for (let j = 1; j < vertices.length - 1; j++) {
      const a = vertices[0], b = vertices[j], c = vertices[j + 1];
      if (n === 0) face('carbon', a, b, c, a);
      else face('alloy', a, c, b, a);
    }
  }

  // Raised flight deck with three individually framed bridge panes per side.
  const fore: Point = [2.59, .56, .51];
  const visor: Point = [1.78, 1.17, .47];
  const aft: Point = [-.07, 1.26, .59];
  const sill: Point = [-.57, .71, .77];
  const mirror = ([x, y, z]: Point): Point => [x, y, -z];
  face('glass', fore, visor, aft, sill);
  face('glass', mirror(sill), mirror(aft), mirror(visor), mirror(fore));
  face('glass', fore, mirror(fore), mirror(visor), visor);
  face('ceramic', visor, mirror(visor), mirror(aft), aft);
  face('alloy', aft, mirror(aft), mirror(sill), sill);
  for (const side of [1, -1]) {
    const flip = ([x, y, z]: Point): Point => [x, y, z * side];
    for (const [bottom, top] of [
      [fore, visor], [[1.40, .62, .61], [1.03, 1.21, .52]],
      [[.44, .67, .69], [.26, 1.24, .57]], [sill, aft],
    ] as [Point, Point][]) tube('ceramic', flip(bottom), flip(top), .044);
    tube('alloy', flip(visor), flip(aft), .055);
    tube('carbon', flip(fore), flip(sill), .067);
    // Outer engine housings, segmented nozzles and deeply recessed exhaust mouths.
    const z = side * 1.0;
    tube('alloy', [-3.42, -.04, z], [-1.87, -.04, z], .47, .38, 12);
    tube('carbon', [-3.84, -.04, z], [-3.42, -.04, z], .38, .44, 12);
    tube('alloy', [-3.95, -.04, z], [-3.84, -.04, z], .41, .38, 12);
    tube('carbon', [-3.96, -.04, z], [-3.95, -.04, z], .32, .32, 12);
    for (let j = 0; j < 5; j++) {
      const x = -3.28 + j * .19;
      tube('carbon', [x, -.04, z], [x + .047, -.04, z], .466 - j * .012, .466 - j * .012, 12);
    }
    // Canted thermal vanes and vents set into the upper aft plating.
    for (let j = 0; j < 8; j++) {
      const radiator = new BoxGeometry(.113, .35, .60).rotateZ(-.28);
      place('carbon', radiator.translate(-2.85 + j * .22, .81, side * .52));
    }
    box('alloy', [-2.08, .83, side * .81], [1.77, .08, .08]);

    // Compression legs, diagonal drag braces and four broad landing shoes.
    for (const [x, spread] of [[-2.05, 1.43], [1.68, 1.18]]) {
      const foot: Point = [x - .16, -1.20, side * spread];
      tube('carbon', [x, -.16, side * .80], foot, .115, .08);
      tube('alloy', [x + .46, -.28, side * .71], foot, .055);
      box('alloy', [foot[0], -1.27, foot[2]], [.70, .12, .32]);
    }
    box('marking', [1.53, -.12, side * 1.23], [.40, .11, .10]);
  }
  tube('ceramic', [1.78, 1.17, -.47], [1.78, 1.17, .47], .044);
  tube('alloy', [2.59, .56, -.51], [2.59, .56, .51], .043);
  tube('alloy', [2.59, .56, 0], [1.78, 1.17, 0], .025);
  box('carbon', [-.52, .81, 0], [.56, .18, .57]);
  box('lamp', [-.48, .92, 0], [.25, .055, .10]);

  // A flush dorsal stencil and segmented hazard band identify the ferry at dock.
  box('carbon', [-.87, .81, .05], [.48, .033, 1.35]);
  for (const z of [-.49, -.25, -.01, .23, .47]) {
    const dash = new BoxGeometry(.35, .018, .10).rotateY(-.30);
    place('marking', dash.translate(-.87, .839, z));
  }

  // The berth is integrated with the gear, so the stationary vehicle has a
  // visible contact plane and reads as docked from both camera elevations.
  box('alloy', [0, -1.48, 0], [8.7, .30, 3.88]);
  box('carbon', [0, -1.77, 0], [8.3, .28, 3.52]);
  for (const x of [-3.7, -2.3, 2.3, 3.7]) {
    box('lamp', [x, -1.318, 1.71], [.54, .028, .075]);
  }
  for (const x of [-2.8, 2.8]) {
    box('carbon', [x, -4.82, -.85], [.65, 6, .62]);
    tube('alloy', [x, -4.32, -.85], [x, -1.83, 1.55], .14);
  }

  return (Object.keys(parts) as Finish[]).map(finish => {
    const geometry = mergeGeometries(parts[finish]);
    parts[finish].forEach(part => part.dispose());
    const material = new MeshStandardMaterial(finishes[finish]);
    return { finish, geometry, material };
  });
}

export function DockedFerry() {
  const batches = useMemo(buildFerry, []);
  useEffect(() => () => {
    batches.forEach(({ geometry, material }) => { geometry.dispose(); material.dispose(); });
  }, [batches]);
  return <group name="Docked passenger ferry" position={[-13.45, 1.18, -5.8]} rotation={[0, -.32, 0]} dispose={null}>
    {batches.map(({ finish, geometry, material }) =>
      <mesh key={finish} geometry={geometry} material={material} receiveShadow />)}
  </group>;
}
