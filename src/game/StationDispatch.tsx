import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { AnimationMixer, Group, Mesh, MeshStandardMaterial } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { useReducedMotion } from '../motion/reducedMotion';
import { sitePath } from '../routing/sitePath';
import { RUNNER_ASSET, RUNNER_SCALE } from './runnerAnimation';

// The enclosed dispatch booth gives the ferry a crew. Occupants and machinery
// are inside one fixed building collider, away from the running line.
export function StationDispatch({ deterministic }: { deterministic: boolean }) {
  const {scene, animations} = useGLTF(sitePath(RUNNER_ASSET), false, false);
  const reduced = useReducedMotion();
  const service = useMemo(() => {
    const operator = clone(scene);
    const coat = new MeshStandardMaterial({color:'#93b847',roughness:0.56,metalness:0.18});
    operator.traverse(node => {
      if (node instanceof Mesh) {
        if (node.material.name === 'Concrete shell') node.material = coat;
        node.castShadow = true;
      }
    });
    const mixer = new AnimationMixer(operator);
    const idle = animations.find(clip => clip.name === 'Idle');
    return {operator,coat,mixer,idle};
  }, [scene, animations]);
  useEffect(() => {
    if (service.idle) {
      service.mixer.clipAction(service.idle).play();
      service.mixer.update(0.24);
    }
    return () => {
      service.mixer.stopAllAction();
      service.mixer.uncacheRoot(service.operator);
      service.coat.dispose();
    };
  }, [service]);
  const cargo = useRef<Group>(null);
  const timer = useRef(0);
  useFrame((_,dt) => {
    if (deterministic || reduced) return;
    service.mixer.update(dt);
    timer.current += Math.min(dt,.08);
    // The overhead carrier dwells at each end while its load is transferred.
    const travel = Math.max(-1,Math.min(1,1.3*Math.sin(timer.current*.41)));
    if (cargo.current) cargo.current.position.x = 0.38 + travel * 0.83;
  });
  return <RigidBody type="fixed" colliders={false} position={[-7.7,0,-2.7]} userData={{type:'platform',name:'dispatch-booth'}}>
    <CuboidCollider position={[0,2.05,0]} args={[1.32,2.05,.86]} />
    <mesh position-y={1.31} castShadow receiveShadow>
      <boxGeometry args={[2.64,2.62,1.72]}/><meshStandardMaterial color="#7c8981" metalness={.45} roughness={.53}/>
    </mesh>
    <mesh position={[0,3.35,-.80]}>
      <boxGeometry args={[2.56,1.48,.12]}/><meshStandardMaterial color="#2a3533"/>
    </mesh>
    <mesh position-y={4.04} castShadow><boxGeometry args={[2.64,.12,1.72]}/><meshStandardMaterial color="#e9eee1"/></mesh>
    {[-1.26,1.26].map(x => <mesh key={x} position={[x,3.34,.77]}><boxGeometry args={[.08,1.5,.1]}/><meshStandardMaterial color="#394641"/></mesh>)}
    <mesh position={[0,3.95,.86]}><boxGeometry args={[2.6,.06,.035]}/><meshBasicMaterial color="#a5de43"/></mesh>
    <mesh position={[0,3.93,-.56]}><boxGeometry args={[2.1,.035,.16]}/><meshBasicMaterial color="#f2ffd8"/></mesh>
    <primitive object={service.operator} position={[-.77,2.62,.06]} rotation-y={1.2} scale={RUNNER_SCALE}/>
    <mesh position={[-.38,2.88,.18]}><boxGeometry args={[.31,.5,.45]}/><meshStandardMaterial color="#424f48"/></mesh>
    <mesh position={[-.38,3.17,.18]} rotation-z={.25}><boxGeometry args={[.36,.035,.42]}/><meshBasicMaterial color="#b1f55b"/></mesh>
    <mesh position={[.38,3.69,-.43]}><boxGeometry args={[1.84,.06,.09]}/><meshStandardMaterial color="#dee8d7"/></mesh>
    <group ref={cargo} position={[.38,3.55,-.43]}>
      <mesh><boxGeometry args={[.22,.26,.22]}/><meshStandardMaterial color="#344039"/></mesh>
      <mesh position-y={-.25}><boxGeometry args={[.46,.29,.38]}/><meshStandardMaterial color="#b7ca69" roughness={.47}/></mesh>
    </group>
    <mesh position={[0,3.31,.82]}><planeGeometry args={[2.47,1.33]}/>
      <meshStandardMaterial color="#adcfbc" transparent opacity={.12} metalness={.44} roughness={.2} depthWrite={false}/></mesh>
  </RigidBody>;
}
