import { useGLTF } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import { Mesh, PlaneGeometry, type Material, type Object3D } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { sitePath } from '../routing/sitePath';
import { COURSE_BOUNDS, stairFooting, type StairFlight, type SteppingPlatform } from './courseConfig';
import { materials } from './materials';

export const ROOFTOP_ASSET = '/rooftop/rooftop-kit.glb';
type Vector = [number, number, number];

function FittedPart({ source, position, size, yaw = 0, castShadow = false }: {
  source: Object3D;
  position: Vector;
  size: Vector;
  yaw?: number;
  castShadow?: boolean;
}) {
  const model = useMemo(() => {
    const part = source.clone();
    part.traverse((object) => {
      if (object instanceof Mesh) {
        object.castShadow = castShadow;
        object.receiveShadow = true;
      }
    });
    return part;
  }, [castShadow, source]);
  return <group position={position} scale={size} rotation-y={yaw}><primitive object={model} /></group>;
}

export function ConcreteVolume({ size, position, material = materials.concreteMain }: {
  size: Vector;
  position?: Vector;
  material?: Material;
}) {
  const [width, height, depth] = size;
  const geometry = useMemo(() => new RoundedBoxGeometry(width, height, depth, 1, 0.035), [width, height, depth]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh position={position} geometry={geometry} material={material} castShadow receiveShadow />;
}

export function PavedSurface({ position, width, depth, material }: {
  position: Vector;
  width: number;
  depth: number;
  material: Material;
}) {
  const [x, , z] = position;
  const geometry = useMemo(() => {
    const plane = new PlaneGeometry(width, depth);
    const uv = plane.attributes.uv;
    const tileSize = 1.4;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (x + (uv.getX(i) - 0.5) * width) / tileSize, (-z + (uv.getY(i) - 0.5) * depth) / tileSize);
    }
    return plane;
  }, [depth, width, x, z]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh position={position} rotation-x={-Math.PI / 2} geometry={geometry} material={material} receiveShadow />;
}

function Staircase({ flight, source }: { flight: StairFlight; source: Object3D }) {
  const { position, width, run, rise } = flight;
  const [x, base, z] = position;
  const stringerLength = Math.hypot(run, rise);
  const slopeAngle = Math.atan(rise / run);
  return (
    <group name="supported stair flight">
      <ConcreteVolume {...stairFooting(flight)} material={materials.concreteDark} />
      <FittedPart source={source} position={position} size={[width, rise, run]} castShadow />
      {[-1, 1].map(side => (
        <mesh key={side} position={[x + side * (width / 2 - 0.027), base + rise / 2 - 0.02, z]}
          rotation-x={slopeAngle} material={materials.metalFrame} receiveShadow>
          <boxGeometry args={[0.055, 0.15, stringerLength]} />
        </mesh>
      ))}
    </group>
  );
}

function ServiceDeck({ deck, paverMaterial, cornice }: {
  deck: SteppingPlatform;
  paverMaterial: Material;
  cornice: Object3D;
}) {
  const { position: [x, y, z], size: [width, height, depth], surfaceY, structure } = deck;
  const soffit = y - height / 2;
  const steel = structure === 'steel';
  return (
    <group name={deck.id}>
      <ConcreteVolume position={deck.position} size={deck.size} material={steel ? materials.metalFrame : materials.concreteTrim} />
      <PavedSurface position={[x, surfaceY + 0.003, z]} width={width - 0.06} depth={depth - 0.06}
        material={steel ? materials.concreteDark : paverMaterial} />
      {steel ? (
        <>
          {[-1, 1].map(side => (
            <mesh key={side} position={[x, soffit - 0.48, z + side * depth * 0.31]} rotation-z={0.52}
              material={materials.metalFrame} castShadow receiveShadow>
              <boxGeometry args={[width * 0.81, 0.09, 0.09]} />
            </mesh>
          ))}
          <mesh position={[x - width * 0.28, soffit / 2, z]} material={materials.metalFrame} castShadow receiveShadow>
            <boxGeometry args={[0.16, soffit, 0.24]} />
          </mesh>
        </>
      ) : (
        <ConcreteVolume position={[x, soffit / 2, z]} size={[width - 0.20, soffit, depth - 0.18]} material={materials.concreteDark} />
      )}
      <FittedPart source={cornice} position={[x, soffit + 0.035, z + depth / 2]}
        size={[width, 0.14, 0.065]} />
      <FittedPart source={cornice} position={[x + width / 2, soffit + 0.035, z]}
        size={[depth, 0.14, 0.065]} yaw={Math.PI / 2} />
    </group>
  );
}

export function RooftopArchitecture({ paverMaterial }: { paverMaterial: Material }) {
  const { nodes } = useGLTF(sitePath(ROOFTOP_ASSET), false, false);
  const { startRooftop, workRooftop, explorationRooftop, resumeRooftop, serviceFoundations, steppingPlatforms } = COURSE_BOUNDS;
  const { stairs, mainSlab } = startRooftop;
  const startFront = mainSlab.position[2] + mainSlab.size[2] / 2;
  const workFront = workRooftop.mainSlab.position[2] + workRooftop.mainSlab.size[2] / 2;
  const expFront = explorationRooftop.lowerTerrace.position[2] + explorationRooftop.lowerTerrace.size[2] / 2;
  const resumeFront = resumeRooftop.mainSlab.position[2] + resumeRooftop.mainSlab.size[2] / 2;
  return (
    <group name="Rooftop architecture">
      {[stairs, explorationRooftop.stairs, resumeRooftop.stairs].map(flight => (
        <Staircase key={flight.position[0]} flight={flight} source={nodes.Stairs_Entrance_Concrete} />
      ))}
      <FittedPart source={nodes.Stairs_Rails_Metal}
        position={[resumeRooftop.stairs.position[0], resumeRooftop.stairs.position[1], resumeRooftop.stairs.position[2] + 0.15]}
        size={[resumeRooftop.stairs.width, resumeRooftop.stairs.rise + 0.79, resumeRooftop.stairs.run + 0.30]} castShadow />
      {serviceFoundations.map(foundation => <ConcreteVolume key={foundation.id} {...foundation} material={materials.concreteDark} />)}
      {steppingPlatforms.map(deck => (
        <ServiceDeck key={deck.id} deck={deck} paverMaterial={paverMaterial} cornice={nodes.Cornice_Metal_Center} />
      ))}
      <FittedPart source={nodes.Prop_ACUnit} position={[stairs.position[0] - stairs.width / 2 - 0.43, 0.35, startFront + 0.07]}
        size={[0.7, 0.44, 0.22]} />
      {[-5.48, -4, -2.52].map(x => (
        <FittedPart key={x} source={nodes.Metal_FullWindow} position={[x, 0.42, workFront + 0.07]}
          size={[1.48, 3.08, 0.18]} />
      ))}
      {[-0.85, 0.38, 1.62, 2.85].map(x => (
        <FittedPart key={x} source={nodes.Metal_FullWindow} position={[x, 0.22, expFront + 0.043]}
          size={[1.04, 1.39, 0.13]} />
      ))}
      <FittedPart source={nodes.Metal_FullWindow} position={[7.98, 0.52, resumeFront + 0.055]} size={[0.86, 3.29, 0.15]} />
      <FittedPart source={nodes.Door_2} position={[5.83, 0.025, resumeFront + 0.078]} size={[0.65, 1.44, 0.17]} />
      <FittedPart source={nodes.Door_2} position={[-5.77, 0.025, workFront + 0.093]} size={[0.67, 1.48, 0.14]} />
    </group>
  );
}
