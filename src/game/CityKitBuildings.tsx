import { useGLTF } from '@react-three/drei';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Matrix4, Mesh, MeshPhysicalMaterial, Object3D, type BufferGeometry, type InstancedMesh, type Material } from 'three';
import { sitePath } from '../routing/sitePath';

export const CITY_KIT_ASSET = '/rooftop/city-kit.glb';

const kit = ['Building_Small_1', 'Building_Medium_2_001', 'Building_Large_2'] as const;

interface FacadeBatch {
  id: string;
  geometry: BufferGeometry;
  material: Material;
  matrices: Matrix4[];
}

function Facades({ batch }: { batch: FacadeBatch }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    batch.matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [batch]);
  return <instancedMesh ref={ref} args={[batch.geometry, batch.material, batch.matrices.length]} receiveShadow />;
}

export function CityKitBuildings({ blocks, isLight }: { blocks: number[][]; isLight: boolean }) {
  const { nodes, scene } = useGLTF(sitePath(CITY_KIT_ASSET), false, true);
  const glass = useMemo(() => new MeshPhysicalMaterial({
    color: isLight ? '#607489' : '#435375',
    metalness: 0.40,
    roughness: 0.21,
    clearcoat: 0.62,
    clearcoatRoughness: 0.19,
    envMapIntensity: isLight ? 0.65 : 0.86,
  }), [isLight]);
  useEffect(() => () => glass.dispose(), [glass]);

  const batches = useMemo(() => {
    scene.updateMatrixWorld(true);
    const placements = new Map<string, Matrix4[]>(kit.map(name => [name, []]));
    const pose = new Object3D();
    blocks.forEach(([x, z, width, depth, height], index) => {
      const side = index < 4;
      pose.position.set(x, -0.018, z);
      pose.rotation.y = side ? (x < 0 ? Math.PI / 2 : -Math.PI / 2) : 0;
      pose.scale.set(side ? depth : width, height, side ? width : depth);
      pose.updateMatrix();
      placements.get(kit[index % kit.length])?.push(pose.matrix.clone());
    });
    const batches: FacadeBatch[] = [];
    for (const [name, matrices] of placements) {
      nodes[name]?.traverse(object => {
        if (!(object instanceof Mesh) || Array.isArray(object.material)) return;
        batches.push({ id: object.uuid, geometry: object.geometry,
          material: object.material.name === 'MI_Glass' ? glass : object.material,
          matrices: matrices.map(matrix => new Matrix4().multiplyMatrices(matrix, object.matrixWorld)) });
      });
    }
    return batches;
  }, [blocks, glass, nodes, scene]);

  return <group name="Downtown City kit buildings">{batches.map(batch => <Facades key={batch.id} batch={batch} />)}</group>;
}
