import { useMemo } from 'react';
import { useReducedMotion } from '../motion/reducedMotion';
import { useFrame } from '@react-three/fiber';
import { useGameStore } from './gameStore';

const vertexShader = /* glsl */ `
  varying vec2 vPad;
  void main() {
    vPad = uv * 2.0 - 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec2 vPad;
  uniform float uUnlocked;
  uniform float uSweep;
  void main() {
    float radius = length(vPad);
    float aa = max(fwidth(radius), 0.002);
    float angle = atan(vPad.y, vPad.x);
    float rim = 1.0 - smoothstep(0.025, 0.025 + aa, abs(radius - 0.86));
    float breaks = smoothstep(0.20, 0.30, abs(sin(angle * 2.0 + 0.785)));
    float ticks = smoothstep(0.80, 0.98, cos(angle * 24.0));
    float scale = ticks * (1.0 - smoothstep(0.025, 0.025 + aa, abs(radius - 0.72)));
    float track = max(rim * breaks, scale);
    float bed = (1.0 - smoothstep(0.051, 0.051+aa, abs(radius-0.86))) * breaks;
    float coverage = max(track, bed);
    if (coverage < 0.015) discard;
    vec3 ink = mix(vec3(0.08, 0.14, 0.06), vec3(0.34, 0.86, 0.018), uUnlocked);
    float sweep = smoothstep(0.77, 1.0, cos(angle - uSweep)) * uUnlocked;
    gl_FragColor = vec4(mix(vec3(.032,.048,.038), ink * (0.85 + 0.45 * sweep), track), coverage * 0.96);
    #include <colorspace_fragment>
  }`;

function RegistrationRing({ position, unlocked, animate }: {
  position: [number, number, number]; unlocked: boolean; animate: boolean;
}) {
  const uniforms = useMemo(() => ({ uUnlocked: { value: 0 }, uSweep: { value: 0 } }), []);
  useFrame((_, delta) => {
    uniforms.uUnlocked.value = Number(unlocked);
    if (animate && unlocked) uniforms.uSweep.value = (uniforms.uSweep.value + delta * 0.62) % (Math.PI * 2);
  });
  return <mesh position={position} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
    <planeGeometry args={[1.12, 1.12]} />
    <shaderMaterial transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2}
      uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader} />
  </mesh>;
}

export function StationGuidance({ deterministic }: { deterministic: boolean }) {
  const checkpoints = useGameStore(state => state.checkpoints);
  const reducedMotion = useReducedMotion();
  return <group name="Checkpoint registration rings">
    {checkpoints.map(cp => {
      const [x, y, z] = cp.position;
      // The transfer hub sensor sits on the lip. Paint its ring just inside the deck.
      return <RegistrationRing key={cp.id} position={[x, y + 0.014, cp.id === 'cp-explorations' ? z - 0.53 : z]}
        unlocked={cp.unlocked} animate={!deterministic && !reducedMotion} />;
    })}
  </group>;
}
