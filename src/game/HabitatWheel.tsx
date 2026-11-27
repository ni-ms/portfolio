import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, Shape } from 'three';
import { useReducedMotion } from '../motion/reducedMotion';

const sectors = 12;
const step = Math.PI * 2 / sectors;

// One sealed habitat per sector, with a gap for the connecting passage.
function annularSector(radius: number, width: number) {
  const inner = radius - width;
  const half = step * 0.47;
  const shape = new Shape();
  shape.absarc(0, 0, radius, -half, half, false);
  shape.lineTo(inner * Math.cos(half), inner * Math.sin(half));
  shape.absarc(0, 0, inner, half, -half, true);
  shape.closePath();
  return shape;
}

export function HabitatWheel({ deterministic }: { deterministic: boolean }) {
  const rotor = useRef<Group>(null);
  const reduced = useReducedMotion();
  const hull = useMemo(() => annularSector(8.6, 1.22), []);
  useFrame((_, dt) => {
    if (rotor.current && !reduced && !deterministic) rotor.current.rotation.z += Math.min(dt, 0.08) * 0.012;
  });
  return <group position={[16, 2.7, -29]} rotation={[0.08, -0.65, -0.13]} name="Rotating habitat">
    <group ref={rotor}>
      <mesh>
        <torusGeometry args={[7.86, 0.46, 6, 72]} />
        <meshStandardMaterial color="#393f40" metalness={0.62} roughness={0.4} />
      </mesh>
      {Array.from({length: sectors}, (_, i) => <group key={i} rotation-z={i * step}>
        <mesh position-z={-0.37}>
          <extrudeGeometry args={[hull, {depth:0.74, bevelEnabled:false, curveSegments:8}]} />
          <meshStandardMaterial color={i % 3 === 0 ? '#737c79' : '#abb2ac'} roughness={0.54} metalness={0.4} />
        </mesh>
        <mesh position={[8.03, 0, 0.40]}>
          <boxGeometry args={[0.13, 2.85, 0.05]} />
          <meshBasicMaterial color={i % 3 === 0 ? '#b9d77b' : '#666f69'} />
        </mesh>
        {i % 2 === 0 && <mesh position-x={4.1} rotation-z={-0.07}>
          <boxGeometry args={[7.1, 0.26, 0.46]} />
          <meshStandardMaterial color="#8a928d" metalness={0.5} roughness={0.58} />
        </mesh>}
      </group>)}
      <mesh rotation-x={Math.PI / 2}><cylinderGeometry args={[1.25, 1.05, 2.15, 12]} />
        <meshStandardMaterial color="#aeb6af" metalness={0.55} roughness={0.46} /></mesh>
    </group>
  </group>;
}
