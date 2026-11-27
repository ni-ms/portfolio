import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { OUTER_DECKS, OUTER_WALLS, NURSERY_BEDS } from './outerCourse';
import { useReducedMotion } from '../motion/reducedMotion';

type Vec = [number, number, number];
type Part = 'ceramic' | 'seal' | 'steel' | 'lime' | 'light' | 'pipe' | 'stem' | 'collar' | 'leaf';
type Placement = { matrix: THREE.Matrix4; color?: THREE.Color };
const coating = {
  ceramic: '#e3e8dd', seal: '#3c4946', steel: '#9eaaa7',
  lime: '#b0e941', light: '#edffbc', pipe: '#657873', stem: '#779149', collar: '#394d40', leaf: '#a6cd65',
};

function leaves() {
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  // Five ribbons form a folded blade, including a raised, pale midrib.
  const columns = [-1,-.055,0,.055,1];
  for (let row=0;row<=8;row++) {
    const t=row/8;
    const halfWidth=.23*Math.pow(Math.sin(Math.PI*t),.72)+.002;
    for (let col=0;col<columns.length;col++) {
      const u=columns[col];
      positions.push(u*halfWidth+.036*Math.sin(t*Math.PI*1.5),
        .49*Math.sin(t*2.75)-.045*u*u*Math.sin(Math.PI*t),
        t+.036*(1.-Math.abs(u))*Math.sin(Math.PI*t));
      const shade = col===2 ? 1.25 : col===0 || col===4 ? .78 : .96;
      colors.push(shade,shade,shade*(col===2 ? .78 : 1));
      if(row>0 && col>0) {
        const n=row*5+col;
        indices.push(n-6,n-5,n,n-6,n,n-1);
      }
    }
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createArchitecture() {
  const batches = new Map<Part, Placement[]>();
  const transform = new THREE.Object3D();
  const up = new THREE.Vector3(0,1,0);
  const add = (part: Part, position: Vec, scale: Vec, rotation: Vec = [0,0,0], tint?: string) => {
    transform.position.fromArray(position);
    transform.scale.fromArray(scale);
    transform.rotation.set(...rotation);
    transform.updateMatrix();
    if (!batches.has(part)) batches.set(part, []);
    batches.get(part)!.push({matrix:transform.matrix.clone(), color:tint ? new THREE.Color(tint) : undefined});
  };
  const beam = (start: Vec, end: Vec, width: number, part: Part) => {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
    const direction = b.clone().sub(a);
    const rotation = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up,direction.clone().normalize()));
    add(part, a.lerp(b,.5).toArray(), [width,direction.length(),width], [rotation.x,rotation.y,rotation.z]);
  };
  for (const wall of OUTER_WALLS) {
    const [x,y,z] = wall.position, [w,h,d] = wall.size;
    const longX = w > d;
    if (h > 2) {
      add('seal', [x,y,z], [w,h,d]);
      for (let bay=0; bay<6; bay++) {
        const bx = x-w/2+(bay+.5)*w/6;
        add('ceramic',[bx,y,z+.012],[w/6-.035,h-.08,d+.018]);
        add('steel',[bx,y-.96,z+.13],[w/6-.08,.09,.04]);
        add('lime',[bx,y+1.92,z+.134],[w/6-.10,.12,.04]);
        for (let slot=0; slot<5; slot++) add('seal',[bx+.37,y+.40+slot*.092,z+.139],[.47,.029,.024]);
        add('pipe',[bx-.64,y-.32,z-.22],[.12,3.1,.12]);
        if (bay % 2 === 0) add('light',[bx,y+1.50,z+.29],[.69,.14,.24]);
      }
      continue;
    }
    add('ceramic',[x,y-h*.30,z],[w,h*.40,d]);
    add('steel',[x,y+h*.43,z],[w,h*.14,d]);
    const posts = Math.max(2,Math.ceil(Math.max(w,d)/1.3));
    for (let k=0;k<=posts;k++) {
      const t = k/posts-.5;
      add('seal',[x+(longX ? (w-.12)*t : 0),y,z+(longX ? 0 : (d-.12)*t)],[.09,h-.045,.09]);
    }
  }

  // Exposed suspended pipes and trestles make the route read as the top of a station.
  for (const deck of OUTER_DECKS) {
    const [x,y,z]=deck.position, [w,h,d]=deck.size;
    const foot=y-h/2;
    if (w*d>12) {
      for (const side of [-1,1]) {
        const cx=x+side*w*.34;
        add('steel',[cx,foot-2.3,z],[.3,4.6,.4]);
        beam([cx,foot-2.9,z],[x+side*w*.47,foot-.10,z+d*.32],.13,'lime');
      }
    }
    for (const sign of [-1,1]) {
      add('pipe',[x+sign*w*.26,foot-.18,z],[.16,.16,d*.95]);
    }
  }

  // Open greenhouse ribs leave camera sightlines along the central walkway.
  for (const z of [-11.2,-14.05,-16.90,-19.75]) {
    for (const side of [-1,1]) {
      const x=21.75+side*3.84;
      add('ceramic',[x,7.64,z],[.17,3.6,.22]);
      beam([x,9.42,z],[21.75+side*2.4,10.52,z],.17,'steel');
      beam([x+side*.12,8.27,z],[x+side*.12,9.34,z],.08,'light');
    }
    add('ceramic',[21.75,10.52,z],[4.86,.17,.22]);
  }
  for (const x of [17.91,25.59]) {
    add('pipe',[x,8.86,-15.5],[.13,.14,9.05]);
    add('lime',[x,9.32,-15.5],[.09,.09,9.05]);
  }
  const foliage = ['#85ac53','#9dbd58','#678f49','#527d49','#afc965'];
  for (const [bedIndex, bed] of NURSERY_BEDS.entries()) {
    const [x,y,z]=bed.position, [w,h,d]=bed.size;
    const surface=y+h/2;
    add('seal',[x,y,z],bed.size);
    add('ceramic',[x,y-.06,z],[w+.02,h-.19,d+.02]);
    const outerSide=Math.sign(x-21.75);
    const feedX=x+outerSide*.52;
    for (const side of [-1,1]) add('lime',[x+side*(w/2-.032),surface+.025,z],[.05,.05,d-.024]);
    add('pipe',[feedX,surface+.055,z],[.052,.052,d-.18]);
    add('steel',[feedX,surface+.075,z+d*.43],[.12,.10,.15]);
    add('light',[feedX,surface+.136,z+d*.43],[.035,.018,.055]);
    // Alternating low rosettes and taller branching plants give the canopy a
    // layered profile. The central aisle begins well beyond the tray edges.
    for (let plant=0;plant<6;plant++) {
      const column=plant%2, row=Math.floor(plant/2);
      const cx=x+(column-.5)*.38;
      const cz=z+(row-1)*.84+.14*(column-.5);
      const cy=surface+.055;
      const tall=(row+column+bedIndex)%3===0;
      const height=tall ? 1.03+.16*Math.cos(plant+bedIndex) : .23+.22*column;
      const angle0=plant*2.37+bedIndex*.91;
      add('collar',[cx,surface+.025,cz],[.21,.052,.21]);
      add('pipe',[(cx+feedX)/2,surface+.037,cz],[Math.abs(feedX-cx),.023,.023]);
      const crown: Vec=[cx+.07*Math.cos(angle0),cy+height,cz+.07*Math.sin(angle0)];
      beam([cx,cy,cz],crown,tall ? .030 : .023,'stem');
      if(tall) {
        // Four side branches each carry opposing pairs and a fresh tip.
        for(let branch=0;branch<4;branch++) {
          const angle=angle0+branch*2.40;
          const root:Vec=[cx,cy+height*(.34+.14*branch),cz];
          const reach=.22+.035*Math.sin(angle);
          const tip:Vec=[cx+reach*Math.sin(angle),root[1]+.15,cz+reach*Math.cos(angle)];
          beam(root,tip,.019,'stem');
          for(let pair=0;pair<2;pair++) for(const side of [-1,1]) {
            const t=.45+.45*pair;
            const pos:Vec=[root[0]+(tip[0]-root[0])*t,root[1]+(tip[1]-root[1])*t,root[2]+(tip[2]-root[2])*t];
            const l=.29+.08*Math.cos(pair+angle);
            add('leaf',pos,[l*.84,l,l],[0,angle+side*(.70+.35*pair),side*.22],foliage[(plant+branch+pair)%5]);
          }
          add('leaf',tip,[.19,.26,.24],[0,angle,0],foliage[4]);
        }
      }
      for(let layer=0;layer<2;layer++) for(let blade=0;blade<7;blade++) {
        const angle=angle0+blade*Math.PI*2/7+layer*.59;
        const length=(tall ? .37 : .47) - layer*.12 + .055*Math.cos(3*angle);
        const width=length*(tall ? .69 : 1.21);
        add('leaf',[crown[0],crown[1]+layer*.075,crown[2]],[width,length,length],
          [-.11-layer*.28,angle,.14*Math.sin(angle)],foliage[(plant+blade+layer)%5]);
      }
    }
  }

  // The entrance sign hangs from the greenhouse arch. The two rail signs
  // use short stanchions welded to the existing guard rails.
  for (const side of [-1,1]) {
    add('steel',[21.75+side*1.22,10.22,-11.12],[.095,.57,.15]);
    add('steel',[22.35+side*1.16,6.55,-20.42],[.09,.66,.13]);
    add('steel',[30.95+side*1.16,8.53,-38.69],[.09,.75,.14]);
  }
  // The dish's mount continues below the overlook instead of terminating mid-air.
  add('seal',[30.95,6.0,-42.1],[3.8,9,3.8]);
  add('ceramic',[30.95,8.5,-42.1],[4.1,.37,4.1]);
  for (const side of [-1,1]) beam([30.95+side*1.65,8.65,-42.1],[30.95+side*.43,11.0,-42.1],.44,'steel');
  return batches;
}

function Architecture() {
  const batches = useMemo(createArchitecture, []);
  const resources = useMemo(() => {
    const box = new THREE.BoxGeometry(1,1,1), leaf=leaves(), stem=new THREE.CylinderGeometry(.5,.5,1,7), collar=new THREE.CylinderGeometry(.5,.5,1,12);
    const parts = [...batches].map(([part,placements]) => {
      const material = part==='light' ? new THREE.MeshBasicMaterial({color:coating[part]}) :
        new THREE.MeshStandardMaterial({color:part==='leaf' ? '#ffffff' : coating[part],
          roughness:part==='steel' ? .34 : .62, metalness:part==='steel' || part==='pipe' ? .52 : .10,
          vertexColors:part==='leaf', side:part==='leaf' ? THREE.DoubleSide : THREE.FrontSide});
      const mesh = new THREE.InstancedMesh(part === 'leaf' ? leaf : part === 'stem' ? stem : part === 'collar' ? collar : box, material, placements.length);
      placements.forEach(({matrix,color},i) => { mesh.setMatrixAt(i,matrix); if (color) mesh.setColorAt(i,color); });
      mesh.computeBoundingSphere();
      mesh.castShadow=part!=='light';
      mesh.receiveShadow=true;
      return mesh;
    });
    return {parts,box,leaf,stem,collar};
  },[batches]);
  useEffect(() => () => {
    resources.parts.forEach(mesh=>{mesh.dispose();mesh.material.dispose();});
    resources.box.dispose(); resources.leaf.dispose(); resources.stem.dispose(); resources.collar.dispose();
  },[resources]);
  return <group name="Pressure gallery and hydroponic gardens">
    {resources.parts.map((mesh,i)=><primitive key={i} object={mesh} />)}
  </group>;
}

function SectorSign({id,title,detail,position,width,rotation=0}:{
  id:string;title:string;detail:string;position:Vec;width:number;rotation?:number;
}) {
  const texture = useMemo(() => {
    const canvas=document.createElement('canvas'); canvas.width=1024; canvas.height=320;
    const c=canvas.getContext('2d')!;
    c.fillStyle='#25312c'; c.fillRect(0,0,1024,320);
    c.fillStyle='#bcf05c'; c.fillRect(0,0,16,320);
    c.font='bold 72px sans-serif'; c.fillText(id,44,87);
    c.fillStyle='#ecf4e9'; c.font='bold 95px sans-serif'; c.fillText(title,40,199,950);
    c.fillStyle='#cbe788'; c.fillRect(43,224,930,3); c.font='bold 35px monospace'; c.fillText(detail,44,283);
    const map=new THREE.CanvasTexture(canvas); map.colorSpace=THREE.SRGBColorSpace; map.anisotropy=4; return map;
  },[id,title,detail]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  const height=width*320/1024;
  return <group position={position} rotation-y={rotation}>
    <mesh position-z={-.05}><boxGeometry args={[width+.07,height+.07,.09]}/>
      <meshStandardMaterial color="#85918c" metalness={.56} roughness={.37}/></mesh>
    <mesh><planeGeometry args={[width,height]}/><meshBasicMaterial map={texture} toneMapped={false}/></mesh>
  </group>;
}

function RoutePaint() {
  const ref=useRef<THREE.InstancedMesh>(null);
  const marks = useMemo(() => {
    const points = [
      [7.75,4.2,2.6,1,0], [9.4,4.2,2.6,1,0], [14.4,4.2,2.6,1,0], [19.6,4.2,2.6,1,0],
      [21.75,4.2,1.15,0,-1], [21.75,4.8,-1.05,0,-1], [21.75,5.35,-4.0,0,-1],
      [21.75,5.85,-6.55,0,-1], [21.75,5.85,-12.6,0,-1], [21.75,5.85,-17.8,1,0],
      [24.2,5.85,-18.45,1,0], [28,5.85,-18.45,1,0], [31.35,5.85,-19.35,0,-1],
      [31.35,6.55,-22.2,0,-1], [30.95,7.22,-25.0,0,-1], [30.95,7.85,-28.8,0,-1],
    ];
    return points.flatMap(([x,y,z,dx,dz])=>[-1,1].map(side=>{
      const yaw=Math.atan2(dx,dz);
      const o=new THREE.Object3D();
      o.position.set(x+side*.165*Math.cos(yaw),y+.017,z-side*.165*Math.sin(yaw));
      o.scale.set(.085,.011,.47); o.rotation.y=yaw-side*.79; o.updateMatrix(); return o.matrix;
    }));
  },[]);
  useLayoutEffect(()=>{marks.forEach((matrix,i)=>ref.current!.setMatrixAt(i,matrix)); ref.current!.computeBoundingSphere();},[marks]);
  return <instancedMesh ref={ref} args={[undefined,undefined,marks.length]}>
    <boxGeometry/><meshBasicMaterial color="#b5e849"/></instancedMesh>;
}

function TrackingDish({still}:{still:boolean}) {
  const mount=useRef<THREE.Group>(null);
  const profile=useMemo(()=>Array.from({length:16},(_,i)=>{
    const r=i/15*3.65; return new THREE.Vector2(r,.072*r*r);
  }),[]);
  useFrame((_,dt)=>{if(!still && mount.current) mount.current.rotation.y+=Math.min(dt,.06)*.035;});
  return <group position={[30.95,10.85,-42.1]} ref={mount}>
    <group rotation={[.84,0,.12]}>
      <mesh><latheGeometry args={[profile,60]}/><meshStandardMaterial color="#e6ebe4" roughness={.42}
        metalness={.48} side={THREE.DoubleSide}/></mesh>
      <mesh position-y={.958} rotation-x={Math.PI/2}><torusGeometry args={[3.65,.075,6,60]}/>
        <meshStandardMaterial color="#a6ce53"/></mesh>
      {[0,1,2].map(i=><group key={i} rotation-y={i*Math.PI*2/3}><mesh position={[1.17,1.85,0]} rotation-z={.90}>
        <boxGeometry args={[.065,3.0,.065]}/><meshStandardMaterial color="#83908c"/></mesh></group>)}
      <mesh position-y={2.82}><sphereGeometry args={[.22,12,8]}/><meshStandardMaterial color="#bccf87"/></mesh>
    </group>
  </group>;
}

export function OuterStation({isDeterministicReview=false}:{theme?:'dark'|'light';isDeterministicReview?:boolean}) {
  const reduceMotion=useReducedMotion();
  return <group name="Outer station">
    <Architecture/><RoutePaint/><TrackingDish still={reduceMotion || isDeterministicReview}/>
    <SectorSign id="04  →" title="CONSERVATORY" detail="EAST GALLERY   /   PUMP ACCESS"
      position={[10.85,6.25,1.64]} width={3.58}/>
    <SectorSign id="04" title="GROW HOUSE" detail="WATER RECLAMATION   /   E4" position={[21.75,9.94,-11.01]} width={3.2}/>
    <SectorSign id="05  →" title="OBSERVATORY" detail="INSTRUMENT BRIDGE" position={[22.35,6.76,-20.32]} width={3.46}/>
    <SectorSign id="05" title="TRACKING ARRAY" detail="UPPER OBSERVATION DECK" position={[30.95,8.79,-38.57]} width={3.25}/>
  </group>;
}
