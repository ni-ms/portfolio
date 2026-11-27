import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import * as THREE from 'three';
import { DockedFerry } from './DockedFerry';
import { HabitatWheel } from './HabitatWheel';
import { useReducedMotion } from '../motion/reducedMotion';

const skyVertex = /* glsl */ `
varying vec3 ray;
void main() {
  ray = position;
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = clip.xyww;
}`;

const skyFragment = /* glsl */ `
varying vec3 ray;
uniform float lightTheme;
uniform float phase;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
             mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y);
}
float turbulence(vec2 p) {
  float n = .56*noise(p) + .28*noise(p*2.13+9.);
  #ifndef MOBILE_SKY
    n += .14*noise(p*4.37-13.) + .07*noise(p*8.79);
  #endif
  return n;
}
float ridge(float angle, float scale, float seed) {
  vec2 circle = vec2(cos(angle),sin(angle));
  return turbulence(circle*scale+seed)+.16*noise(circle*scale*7.+seed);
}
void main(){
  vec3 rd=normalize(ray);
  float az=atan(rd.x,-rd.z);
  // From this altitude the lower atmosphere is a cloud ocean. Sample its
  // horizontal plane in direction space to retain a smooth, infinite horizon.
  float height=clamp(rd.y,0.,1.);
  vec3 horizon=mix(vec3(.54,.82,.51),vec3(.70,.93,.64),lightTheme);
  vec3 zenith=mix(vec3(.08,.31,.19),vec3(.16,.47,.28),lightTheme);
  vec3 color=mix(horizon,zenith,pow(height,.5));
  vec3 sun=normalize(vec3(-12.,10.,-7.));
  float glare=max(0.,dot(rd,sun));
  color+=vec3(1.16,.98,.60)*pow(glare,18.)+vec3(2.8,2.8,2.)*smoothstep(.9987,.9996,glare);
  vec2 cloudUV=rd.xz/max(.075,abs(rd.y+.05))*1.8;
  vec2 wind=vec2(phase*.50,-phase*.18);
  float deck=turbulence(cloudUV*.62+wind);
  float detail=turbulence(cloudUV*2.7+deck+wind);
  float billow=smoothstep(.30,.81,deck+.17*detail);
  float cloudLevel=1.-smoothstep(-.14,.016,rd.y);
  vec3 sea=mix(vec3(.27,.39,.30),vec3(.96,1.07,.87),billow);
  color=mix(color,sea,cloudLevel);
  // Distant ranges emerge through the clouds in several layers.
  for(int i=0;i<3;i++) {
    float k=float(i);
    float peak=-.032-k*.053+(ridge(az,5.+k*1.8,k*22.)-.44)*(.24+k*.05);
    float terrain=(1.-smoothstep(peak-.003,peak+.003,rd.y))
                    *smoothstep(-.27,-.075+k*.008,rd.y);
    vec3 rock=mix(vec3(.57,.73,.54),vec3(.25,.43,.29),k*.35);
    color=mix(color,rock,terrain*(.52+k*.12));
  }
  // High cirrus ribbons are softer than the edges on the flight route.
  vec2 windShear=rd.xz/max(.14,rd.y+.23)*vec2(2.,7.);
  float wisps=smoothstep(.58,.80,turbulence(windShear+wind*.4));
  color=mix(color,vec3(1.06,1.15,.96),wisps*.48*smoothstep(.04,.27,rd.y));
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Local reflection probe for brushed metal. Rectangular softboxes model the
// illuminated dock apertures without a network fetch or six scene renders.
function dockProbe() {
  const width = 128, height = 64;
  const pixels = new Uint16Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = x / width, v = y / height;
    const window = (u > .15 && u < .22 && v > .45 && v < .76) || (u > .58 && u < .77 && v > .68 && v < .73);
    const strip = u > .83 && u < .86 && v > .36 && v < .55;
    const longitude = (u-.5)*2*Math.PI, latitude = (v-.5)*Math.PI;
    const elevation = Math.sin(latitude), horizontal = Math.cos(latitude);
    const sunDot = (-12*horizontal*Math.cos(longitude) + 10*elevation - 7*horizontal*Math.sin(longitude)) / Math.sqrt(293);
    const sunlight = 7 * Math.pow(Math.max(0,sunDot),180);
    // A bright cloud horizon below the deck gives the underside a soft bounce;
    // the matching solar lobe makes polished rail edges catch the grazing key.
    const base = .18 + .34 * (elevation + 1) / 2 + .19 * Math.exp(-7*Math.abs(elevation));

    const rgb = window ? [2.8, 2.95, 2.72] : strip ? [1.2, 1.85, .48] : [base*.95 + sunlight, base + sunlight*.96, base*.92 + sunlight*.87];
    pixels.set([...rgb, 1].map(THREE.DataUtils.toHalfFloat), (y * width + x) * 4);
  }
  const map = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  map.mapping = THREE.EquirectangularReflectionMapping;
  map.needsUpdate = true;
  return map;
}

function DockStructures({ mobile }: { mobile: boolean }) {
  const assembly = useMemo(() => {
    const boxes = new THREE.BoxGeometry();
    const colors = ['#5a6861', '#e6e9db', '#3b514b', '#afec43'];
    const materials = colors.map((color, index) => new THREE.MeshStandardMaterial({
      color, roughness: index === 2 ? .40 : .67, metalness: .22,
      emissive: index === 3 ? '#b5cc84' : '#000000', emissiveIntensity: .64
    }));
    const matrices = colors.map(() => [] as THREE.Matrix4[]);
    const up = new THREE.Vector3(0, 1, 0);
    const box = (kind: number, x: number, y: number, z: number, w: number, h: number, d: number) => {
      matrices[kind].push(new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z));
    };
    const girder = (a: THREE.Vector3, b: THREE.Vector3, width: number, kind = 0) => {
      const direction = b.clone().sub(a);
      const length = direction.length();
      matrices[kind].push(new THREE.Matrix4().compose(a.clone().lerp(b, .5),
        new THREE.Quaternion().setFromUnitVectors(up, direction.normalize()),
        new THREE.Vector3(width, length, width)));
    };
    // A pair of asymmetric cantilever cranes above the maintenance trench.
    for (const [x, z, top, span] of [[-8, -20, 7.4, 7], [-19, -23, 9, 9], [41, -38, 15, -8]]) {
      const v = (dx: number, dy: number, dz: number) => new THREE.Vector3(x + dx, dy, z + dz);
      for (const dx of [-.74, .74]) for (const dz of [-.6, .6]) {
        girder(v(dx, -21, dz), v(dx, top, dz), .23);
      }
      for (let y = top - 3; y > -20; y -= 3) {
        box(1, x, y, z, 1.82, .22, 1.5);
        girder(v(-.74, y, .6), v(.74, y + 3, .6), .14);
        girder(v(.74, y, -.6), v(.74, y + 3, .6), .14);
      }
      const bays = 6;
      for (const dz of [-.42, .42]) {
        girder(v(0, top, dz), v(span, top, dz), .16, 1);
        girder(v(0, top + 1, dz), v(span, top + 1, dz), .14);
        for (let i = 0; i < bays; i++) {
          girder(v(i * span / bays, top + (i % 2), dz), v((i + 1) * span / bays, top + ((i + 1) % 2), dz), .11);
        }
      }
      box(2, x + span * .8, top - .26, z, 1.2, .55, 1.12);
      box(3, x + span * .8, top - .28, z + .57, .76, .07, .035);
      girder(v(span * .8, top - .5, 0), v(span * .8, top - 3, 0), .045);
    }
    // Photovoltaic wings sit below the flight deck and read in parallax
    // through the gaps. Shared matrix batches keep the panel count inexpensive.
    for (let i = 0; i < (mobile ? 3 : 6); i++) {
      const z = -6 - i * 5.4;
      for (const side of [-1, 1]) {
        const x = side * (side > 0 ? 41+i*.8 : 18+i*.8);
        box(0, x, -5.35, z, 9, .4, .5);
        for (let panel = 0; panel < 4; panel++) {
          const px = x + (panel - 1.5) * 2.12;
          box(2, px, -5, z, 2.04, .16, 3.8);
          for (const edge of [-.91, .91]) box(1, px + edge, -4.90, z, .045, .035, 3.77);
          box(1, px, -4.90, z, 1.88, .035, .046);
        }
      }
    }
    // Outboard habitation terraces stand below the course; their vertical
    // glazing and service galleries continue across several layers of depth.
    const towers = [
      [-15,-16,5.8,12.4,5],[-9,-25,4.3,17,4.6],[-24,-21,8,9,7],
      [-21,-39,6,19,5],[-1,-45,6.1,14.6,4.5],[14,-48,8.1,13.2,6.8],
      [34,-49,6.5,17,6],[43,-32,5,11.8,7],[48,-11,8.2,18,7.4],
      [-26,8,7,16,6],[-31,24,9,14,9],[8,29,5,12,7]
    ];
    const base=-9;
    for (const [x,z,w,height,depth] of towers) {
      const top=base+height;
      const glazing = Math.max(.75,w*.58);
      const floors=Math.floor(height/1.8);
      box(1,x,base+height/2,z,w,height,depth);
      for(let tier=0;tier<floors;tier++) {
        const y=top-1.-tier*1.8;
        const setback = tier===0 ? .72 : 1.;
        const front=z+depth/2;
        box(2,x,y,front+.04,glazing*setback,.89,.10);
        box(1,x,y+.52,front+.12,glazing*setback+.23,.13,.31);
        for (let mullion=-1;mullion<=1;mullion++){
          box(0,x+mullion*glazing*.34,y,front+.12,.064,.9,.08);
        }
        const wing=x+w*.5+.03;
        box(2,wing,y,z,.11,.67,depth*.7);
        for(let slit=0;slit<3;slit++) {
          box(0,x-w*.39,y+(slit-1)*.13,front+.055,w*.14,.042,.08);
        }
        if (tier%3===0) {
          box(1,x,y-.67,front+.11,w*.88,.17,.4);
          box(3,x+w*.35,y+.32,front+.09,.13,.51,.13);
        }
      }
      // External circulation shaft; its continuous vertical silhouette cuts
      // through the horizontal gallery stack and screens the rear service face.
      box(0,x-w*.43,base+height*.5,z-depth*.37,.50,height+.90,.65);
      box(1,x-w*.43,base+height*.5,z-depth*.39,.28,height+.98,.47);
      const collar=Math.max(1.3,w*.58);
      box(1,x,top+.39,z,collar,.76,depth*.52);
      box(3,x,top+.82,z,collar+.12,.11,depth*.54);
      box(2,x,top+1.02,z,collar*.72,.28,depth*.4);
      box(1,x+w*.30,top+1.24,z-depth*.2,.15,2.45,.15);
      box(3,x+w*.30,top+2.52,z-depth*.2,.19,.20,.19);
    }
    const group = new THREE.Group();
    matrices.forEach((batch, index) => {
      const mesh = new THREE.InstancedMesh(boxes, materials[index], batch.length);
      batch.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      mesh.computeBoundingSphere();
      group.add(mesh);
    });
    return {
      group, dispose: () => {
        group.children.forEach(child => (child as THREE.InstancedMesh).dispose());
        boxes.dispose(); materials.forEach(material => material.dispose());
      }
    };
  }, [mobile]);
  useEffect(() => () => assembly.dispose(), [assembly]);
  return <primitive object={assembly.group} />;
}

// Two electric transit cars move on separate outboard lanes. The loops are
// large enough to stay outside all playable geometry, including the upper pier.
function SkyTraffic({still}: {still:boolean}) {
  const cars=useRef<THREE.Group>(null);
  const phase=useRef(0);
  useFrame((_,dt)=>{
    if(!still) phase.current+=Math.min(dt,.08)*.075;
    cars.current?.children.forEach((car,i)=>{
      const t=phase.current*(i===1?-.73:1)+i*2.25;
      car.position.set(-23+Math.sin(t)*17,5.6+i*2.2+Math.sin(t*2)*.35,-33+Math.cos(t)*5.2);
      car.rotation.y=Math.atan2(17*Math.cos(t),-5.2*Math.sin(t));
    });
  });
  return <group ref={cars} name="Outboard transit">
    {[0,1].map(i=><group key={i}>
      <mesh scale={[.98,.43,3.4]}><boxGeometry/><meshStandardMaterial color="#dce4d4" metalness={.22} roughness={.32}/></mesh>
      <mesh position-y={.26} scale={[.78,.25,2.5]}><boxGeometry/><meshStandardMaterial color="#3d5750" metalness={.45} roughness={.19}/></mesh>
      <mesh position={[0,-.035,1.72]} scale={[.73,.09,.04]}><boxGeometry/><meshBasicMaterial color="#ceff59"/></mesh>
      <mesh scale={[1.34,.07,1.3]} position={[0,-.20,-.32]}><boxGeometry/><meshStandardMaterial color="#99d842"/></mesh>
    </group>)}
  </group>;
}
export function StationAtmosphere({ theme, isMobile, isDeterministicReview }: {
  theme: 'dark' | 'light'; isMobile: boolean; isDeterministicReview: boolean
}) {
  const reduced = useReducedMotion();
  const uniforms = useMemo(() => ({ lightTheme: { value: theme === 'light' ? 1 : 0 }, phase: { value: 0 } }), [theme]);
  const probe = useMemo(dockProbe, []);
  useEffect(() => () => probe.dispose(), [probe]);
  useFrame((_, delta) => {
    if (!reduced && !isDeterministicReview) uniforms.phase.value += Math.min(delta, .1) * .002;
  });
  return <>
    <Environment map={probe} environmentIntensity={theme === 'light' ? .9 : .72} />
    <fog attach="fog" args={[theme === 'light' ? '#b8d3b3' : '#a5c7a2', 18, 84]} />
    <mesh name="Cloud sea and alpine horizon" frustumCulled={false} renderOrder={20}>
      <sphereGeometry args={[1, 24, 16]} />
      <shaderMaterial key={isMobile ? 'mobile' : 'desktop'} side={THREE.BackSide} depthWrite={false}
        uniforms={uniforms} defines={isMobile ? { MOBILE_SKY: 1 } : {}} vertexShader={skyVertex} fragmentShader={skyFragment} />
    </mesh>
    <DockStructures mobile={isMobile} />
    <DockedFerry />
    <group position={[-40,2,-10]}><HabitatWheel deterministic={isDeterministicReview} /></group>
    <SkyTraffic still={reduced || isDeterministicReview} />
  </>;
}
