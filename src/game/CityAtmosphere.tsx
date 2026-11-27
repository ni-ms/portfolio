import { Environment, useEnvironment } from '@react-three/drei';
import { useMemo } from 'react';
import { BackSide, Color } from 'three';
import { sitePath } from '../routing/sitePath';

const vertexShader = /* glsl */ `
  varying vec3 worldPosition;
  void main() {
    worldPosition = cameraPosition + position;
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPosition, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D panorama;
  uniform float exposure;
  uniform vec3 haze;
  varying vec3 worldPosition;

  void main() {
    vec3 direction = normalize(worldPosition - cameraPosition);
    float longitude = atan(direction.z, direction.x) * 0.15915494 + 0.5;
    float altitude = asin(clamp(direction.y, -1.0, 1.0)) * 0.31830989;
    vec3 radiance = texture2D(panorama, vec2(fract(longitude + 0.339), 0.5 + altitude)).rgb;
    vec3 sky = 1.0 - exp(-radiance * exposure);
    float horizon = 1.0 - smoothstep(-0.16, 0.025, direction.y);
    gl_FragColor = vec4(mix(sky, haze, horizon), 1.0);
    #include <colorspace_fragment>
  }
`;

export function CityAtmosphere({ theme }: { theme: 'dark' | 'light' }) {
  const panorama = useEnvironment({ files: sitePath('/rooftop/qwantani-dusk.hdr') });
  const isLight = theme === 'light';
  const haze = isLight ? '#9b8f9e' : '#625d78';
  const uniforms = useMemo(() => ({
    panorama: { value: panorama },
    exposure: { value: isLight ? 0.52 : 0.36 },
    haze: { value: new Color(haze) },
  }), [haze, isLight, panorama]);

  return (
    <>
      <Environment map={panorama} environmentIntensity={isLight ? 0.66 : 0.53} environmentRotation={[0, 2.13, 0]} />
      <fog attach="fog" args={[haze, 24, 77]} />
      <mesh name="Qwantani Dusk sky" renderOrder={20} frustumCulled={false}>
        <sphereGeometry args={[80, 32, 16]} />
        <shaderMaterial uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader}
          side={BackSide} depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  );
}
