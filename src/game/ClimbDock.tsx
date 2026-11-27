import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { RoundedBox } from '@react-three/drei';
import { MeshStandardMaterial } from 'three';
import { CLIMB_LEDGES, HATCH_DEPTH, HATCH_WIDTH, HATCH_Z } from './climbLedges';

// Panel dimensions are in metres on all three faces. Machined seams, captive
// fasteners and grip chevrons retain their proportions on every casing.
const housing = new MeshStandardMaterial({color:'#e2e6dd', roughness:0.55, metalness:0.27});
housing.onBeforeCompile = shader => {
  const varyings = 'varying vec3 hatchSurface; varying vec3 hatchNormal;\n';
  shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    hatchSurface = (modelMatrix * vec4(transformed, 1.)).xyz;
    hatchNormal = normal;
  `);
  shader.fragmentShader = varyings + shader.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    vec3 n = abs(normalize(hatchNormal));
    vec2 panel = n.y > 0.8 ? hatchSurface.xz : vec2(n.x>n.z ? hatchSurface.z : hatchSurface.x, hatchSurface.y);
    vec2 uv = fract((panel + vec2(.16,.20)) / .74) * .74 - .37;
    vec2 bevel = abs(uv);
    float edge = max(max(bevel.x, bevel.y), (bevel.x + bevel.y + .04)*.5);
    float aa = max(fwidth(edge), .001);
    float seam = 1.-smoothstep(.004, .004+aa, abs(edge-.342));
    float lip = 1.-smoothstep(.005,.005+aa,abs(edge-.330));
    vec2 corner = abs(uv) - vec2(.281,.283);
    float screw = 1.-smoothstep(.010,.014+aa,length(corner));
    float tool = 1.-smoothstep(.001,.003+aa,abs(corner.x + corner.y));
    // A pressed hand recess with a thin lower highlight in each access panel.
    float pocket = max(abs(uv.x)-.105, abs(uv.y-.205)-.019);
    float socket = 1.-smoothstep(.0,aa,pocket);
    diffuseColor.rgb *= 1.-.59*seam-.13*lip;
    diffuseColor.rgb *= 1.-screw*(.43+.35*tool);
    diffuseColor.rgb *= 1.-.69*socket;
    if(n.y > .8) {
      float band = 1.-smoothstep(.034,.039,abs(mod(hatchSurface.x + 1.32,1.48)-.14));
      float stripe = smoothstep(.4,.48,fract((hatchSurface.z + hatchSurface.x)*7.));
      diffuseColor.rgb = mix(diffuseColor.rgb,mix(vec3(.08,.10,.09),vec3(.58,.87,.15),stripe),band*.88);
    }
  `);
};

export function ClimbDock() {
  return <group name="Arrival maintenance hatches">
    {CLIMB_LEDGES.map(({face, top}, index) => <RigidBody key={face} type="fixed" colliders={false}
      position={[face + HATCH_WIDTH / 2, top / 2, HATCH_Z]} userData={{type:'platform', name:'service-grip-' + index}}>
      <CuboidCollider args={[HATCH_WIDTH / 2, top / 2, HATCH_DEPTH / 2]} />
      <RoundedBox args={[HATCH_WIDTH - 0.012, top, HATCH_DEPTH]} radius={0.028} smoothness={1} castShadow receiveShadow material={housing}/>
      <mesh position={[-HATCH_WIDTH / 2 - 0.004, top / 2 - 0.20, 0]}>
        <boxGeometry args={[0.023, 0.34, HATCH_DEPTH - 0.09]} />
        <meshStandardMaterial color="#47534f" roughness={0.62} />
      </mesh>
      {[-0.48, 0, 0.48].map(z => <RoundedBox key={z} position={[-HATCH_WIDTH/2 - 0.028, top/2 - 0.10, z]}
        args={[0.074, 0.067, 0.38]} radius={0.022} smoothness={1}>
        <meshStandardMaterial color="#ccfb73" emissive="#a7db44" emissiveIntensity={0.5} />
      </RoundedBox>)}
      <mesh position={[0, top / 2 + 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.22, 0.238, 8]} />
        <meshStandardMaterial color="#78847b" roughness={0.8} />
      </mesh>
    </RigidBody>)}
  </group>;
}
