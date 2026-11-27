import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, Object3D, type InstancedMesh } from 'three';
import { CityKitBuildings } from './CityKitBuildings';

type XYZ = [number, number, number];
interface CityPiece {
  position: XYZ;
  size: XYZ;
  shade: string;
}

function CityBatch({ name, pieces, roughness = 0.86, metalness = 0 }: {
  name: string;
  pieces: CityPiece[];
  roughness?: number;
  metalness?: number;
}) {
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const instance = mesh.current;
    if (!instance) return;
    const pose = new Object3D();
    const color = new Color();
    pieces.forEach(({ position, size, shade }, i) => {
      pose.position.set(...position);
      pose.scale.set(...size);
      pose.updateMatrix();
      instance.setMatrixAt(i, pose.matrix);
      instance.setColorAt(i, color.set(shade));
    });
    instance.instanceMatrix.needsUpdate = true;
    if (instance.instanceColor) instance.instanceColor.needsUpdate = true;
    instance.computeBoundingSphere();
  }, [pieces]);

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, pieces.length]} name={name} receiveShadow>
      <boxGeometry />
      <meshStandardMaterial roughness={roughness} metalness={metalness} />
    </instancedMesh>
  );
}

// x, z, width, depth and height. The near blocks leave the playable roofs and camera corridor open.
const blocks = [
  [-12.5, -3.5, 4.6, 5.4, 5.2], [-12.6, 3.8, 5.2, 5.3, 2.7],
  [13.6, -3.4, 4.5, 5.5, 7.6], [13.7, 3.8, 4.9, 5.7, 5.2],
  [-12.4, -13.4, 5.4, 5.5, 7.0], [-5.5, -13.1, 4.4, 5.2, 4.8],
  [0.3, -13.5, 4.8, 5.7, 8.2], [6.6, -13.4, 4.6, 5.8, 5.6],
  [13.8, -13.1, 4.9, 5.2, 8.9],
  [-20.2, -7.8, 5.7, 6.8, 9.3], [21.4, -8.6, 6.3, 7.1, 12.7],
  [-20.9, -21.2, 6.7, 7.6, 10.8], [-12.1, -22.0, 6.0, 7.8, 8.7],
  [-4.1, -22.2, 5.5, 6.9, 9.2], [4.4, -22.7, 6.8, 8.0, 9.0],
  [13.5, -22.7, 6.1, 8.0, 13.7], [22.9, -21.8, 6.2, 7.6, 9.4],
  [-24.0, -35.5, 7.1, 8.5, 13.4], [-13.0, -34.4, 7.2, 8.3, 9.6],
  [-3.1, -34.2, 6.4, 8.4, 10.0], [7.0, -35.2, 7.6, 8.7, 10.7],
  [18.8, -36.5, 7.2, 8.4, 15.8], [28.0, -36.0, 7.6, 8.1, 11.3],
];

function buildCity(isLight: boolean, isMobile: boolean, detailedCount: number) {
  const masonry = isLight ? ['#a7aba5', '#8c9795', '#b4b6aa', '#939b96'] : ['#737d79', '#667575', '#969a8e', '#7b8781'];
  const glass = isLight ? ['#64777b', '#7d9295', '#9ea9a5'] : ['#465b60', '#60767a', '#89938e'];
  const pavement = isLight ? '#a2a8a2' : '#78847e';
  const asphalt = isLight ? '#737d7b' : '#596967';
  const paint = isLight ? '#d3d4c5' : '#b1bcad';
  const buildings: CityPiece[] = [];
  const windows: CityPiece[] = [];
  const street: CityPiece[] = [];
  const add = (group: CityPiece[], position: XYZ, size: XYZ, shade: string) => group.push({ position, size, shade });

  add(street, [0, -0.07, -9], [128, 0.1, 122], pavement);
  add(street, [0, -0.028, 0.5], [15.3, 0.05, 16.8], isLight ? '#b1b6ad' : '#8b958a');
  for (const x of [-8.65, 10.25]) {
    add(street, [x, -0.008, -11], [2.65, 0.025, 50], asphalt);
    for (let z = -33; z < 14; z += 2.35) add(street, [x, 0.007, z], [0.055, 0.006, 0.96], paint);
    for (const offset of [-1.56, 1.56]) add(street, [x + offset, 0.02, -11], [0.44, 0.08, 50], pavement);
    const curb = x < 0 ? 1.54 : -1.54;
    for (const z of [-16.5, -6.3, 2.9, 7.2]) {
      add(buildings, [x + curb, 1.1, z], [0.065, 2.2, 0.065], '#596460');
      add(buildings, [x + curb * 0.88, 2.17, z], [0.41, 0.075, 0.09], '#596460');
      add(windows, [x + curb * 0.78, 2.13, z], [0.17, 0.04, 0.095], '#bcc2b4');
    }
  }
  for (const z of [-9.1, 9.9, -18]) {
    add(street, [0, -0.009, z], [55, 0.025, 2.65], asphalt);
    for (let x = -24; x < 25; x += 2.65) {
      if (Math.abs(x + 8.65) > 1.6 && Math.abs(x - 10.25) > 1.6) add(street, [x, 0.007, z], [1.06, 0.006, 0.055], paint);
    }
    for (const cross of [-8.65, 10.25]) {
      for (const offset of [-0.87, -0.43, 0, 0.43, 0.87]) {
        add(street, [cross + offset, 0.008, z + 0.86], [0.21, 0.006, 0.66], paint);
      }
    }
  }
  // Paving seams and raised curbs frame the playable block as an actual city parcel.
  for (const x of [-7.25, 8.75]) add(street, [x, 0.018, 0.3], [0.13, 0.065, 16.4], '#aab1a6');
  for (const z of [-7.62, 8.48]) add(street, [0.75, 0.018, z], [16.0, 0.065, 0.13], '#aab1a6');
  for (const z of [7.95, 7.80, 7.65, 7.50]) add(street, [-3, 0.006, z], [2.75, 0.005, 0.018], asphalt);

  blocks.forEach(([x, z, w, d, h], i) => {
    if (i < detailedCount) return;
    if (isMobile && z < -31 && i % 2 === 0) return;
    const shade = masonry[i % masonry.length];
    add(buildings, [x, h / 2, z], [w, h, d], shade);
    add(buildings, [x, 0.39, z], [w + 0.12, 0.78, d + 0.12], masonry[(i + 1) % masonry.length]);
    add(buildings, [x, h - 0.09, z], [w + 0.14, 0.2, d + 0.14], shade);
    for (const edge of [-1, 1]) {
      add(buildings, [x, h + 0.1, z + edge * d * 0.47], [w, 0.29, 0.13], shade);
      add(buildings, [x + edge * w * 0.47, h + 0.1, z], [0.13, 0.29, d], shade);
    }
    add(buildings, [x + w * 0.16, h + 0.31, z - d * 0.17], [w * 0.35, 0.62 + i % 3 * 0.2, d * 0.31], masonry[(i + 2) % masonry.length]);
    const floors = Math.max(2, Math.floor((h - 0.34) / 1.14));
    const interval = (h - 0.5) / floors;
    for (let level = 0; level < floors; level++) {
      const y = 0.58 + (level + 0.4) * interval;
      for (const edge of [-1, 1]) {
        const columns = Math.floor(w / 0.94);
        for (let column = 0; column < columns; column++) {
          const wx = x + (column + 0.5 - columns / 2) * w / columns;
          add(windows, [wx, y, z + edge * (d / 2 + 0.012)], [w / columns * 0.62, interval * 0.59, 0.025], glass[(i + level + column * 2) % glass.length]);
        }
        const sideColumns = Math.floor(d / 1.2);
        for (let column = 0; column < sideColumns; column++) {
          const wz = z + (column + 0.5 - sideColumns / 2) * d / sideColumns;
          add(windows, [x + edge * (w / 2 + 0.012), y, wz], [0.025, interval * 0.59, d / sideColumns * 0.62], glass[(i + level * 2 + column) % glass.length]);
        }
      }
    }
  });
  return { buildings, windows, street };
}

export function CityContext({ theme, isMobile }: { theme: 'dark' | 'light'; isMobile: boolean }) {
  const detailedCount = isMobile ? 10 : 17;
  const detailed = useMemo(() => blocks.slice(0, detailedCount), [detailedCount]);
  const city = useMemo(() => buildCity(theme === 'light', isMobile, detailedCount), [theme, isMobile, detailedCount]);
  return (
    <group name="City blocks and streets">
      <CityKitBuildings blocks={detailed} isLight={theme === 'light'} />
      <CityBatch name="City pavement and street markings" pieces={city.street} />
      <CityBatch name="City building volumes" pieces={city.buildings} />
      <CityBatch name="City window bays" pieces={city.windows} roughness={0.38} metalness={0.18} />
    </group>
  );
}
