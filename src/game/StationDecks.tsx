import { AIRLOCK_FRAME, PAD_COLUMNS, COURSE_BOUNDS as course, stairRails, type StairFlight } from './courseConfig';
import { Matrix4, Object3D, Vector3 } from 'three';

export type KitPart = 'deck' | 'plain' | 'inset' | 'junction' | 'grate' | 'wall' | 'bulkhead' | 'pillar' | 'door' | 'lamp' | 'cable';
export type Part = KitPart | 'tread' | 'frame' | 'ceramic' | 'strip' | 'paint' | 'lime' | 'pipe' | 'weld';
export type Vec3 = [number, number, number];
type Slab = {position: Vec3; size: Vec3};
const halfTurn = Math.PI;
const quarterTurn = Math.PI / 2;

export function buildDeckInstances(native: Record<KitPart, Vec3>, outerDecks: Slab[]) {
  const batches = new Map<Part, Matrix4[]>();
  const transform = new Object3D();
  // Both the kit and our unit box use a bottom-center origin.
  function place(part: Part, x: number, y: number, z: number, width: number, height: number, depth: number, yaw = 0, pitch = 0) {
    transform.position.set(x, y, z);
    transform.rotation.set(pitch, yaw, 0, 'YXZ');
    transform.scale.set(width, height, depth);
    transform.updateMatrix();
    const instances = batches.get(part) ?? [];
    instances.push(transform.matrix.clone());
    batches.set(part, instances);
  }

  const up = new Vector3(0,1,0);
  function pipeRun(points: Vec3[], diameter: number) {
    for(let i=1;i<points.length;i++){
      const a=new Vector3(...points[i-1]), v=new Vector3(...points[i]).sub(a);
      const len=v.length();
      transform.position.copy(a);
      transform.scale.set(diameter,len,diameter);
      transform.quaternion.setFromUnitVectors(up,v.normalize());
      transform.updateMatrix();
      const pipes=batches.get('pipe') ?? [];
      pipes.push(transform.matrix.clone());
      batches.set('pipe',pipes);
      const [x,y,z]=points[i];
      place('weld',x,y,z,diameter*1.20,diameter*1.20,diameter*1.20);
    }
  }
  // The compact GLB stores unit bounds and retains each FBX's physical dimensions.
  // Restore its source proportions with one scale before fitting it to a bay.
  function fit(part: KitPart, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) {
    const dims = native[part];
    const scale = Math.min(w / dims[0], h / dims[1], d / dims[2]);
    place(part, x, y, z, dims[0]*scale, dims[1]*scale, dims[2]*scale, yaw);
    return dims[1]*scale;
  }

  function deck({position: [x, y, z], size: [w, h, d]}: Slab, transfer = false) {
    const top = y + h / 2, base = y - h / 2;
    const pitch = Math.min(w, d) / Math.max(1, Math.round(Math.min(w, d) / 1.34));
    const tile = pitch - .016;
    const nx = Math.max(1, Math.floor((w+.0001) / pitch));
    const nz = Math.max(1, Math.floor((d+.0001) / pitch));
    // Plain perimeter shoulders absorb the residual span on rectangular platforms.
    const skin = tile * native.deck[1] / native.deck[0];
    place('ceramic', x, base, z, w, h-skin, d);
    for (let col=0; col<nx; col++) for (let row=0; row<nz; row++) {
      const part = transfer ? 'grate' : (col+row*2)%4===0 ? 'deck' : 'plain';
      const depth = tile * native[part][1] / native[part][0];
      place(part, x+(col+.5-nx/2)*pitch, top-depth, z+(row+.5-nz/2)*pitch, tile, depth, tile);
    }
    for (let face=0; face<4; face++) {
      const yaw = face*quarterTurn, dx = Math.sin(yaw), dz = Math.cos(yaw);
      const length = face%2 ? d : w, radius=(face%2 ? w : d)/2;
      const bays = Math.max(1, Math.round(length/1.38)), width=length/bays;
      const levels = Math.max(1,Math.round((h-.12)/1.56)), height=(h-.14)/levels;
      for (let bay=0; bay<bays; bay++) {
        const offset = length*((bay+.5)/bays-.5);
        const cx=x+dx*radius+dz*offset, cz=z+dz*radius-dx*offset;
        if(h>.6) {
          for(let level=0;level<levels;level++){
            const elevation=base+.035+level*height;
            const useDoor = h>2 && face===0 && bay===Math.floor(bays/2) && level===0;
            const slats = (bay+level+face)%3 !== 2;
            const part = useDoor ? 'door' : slats ? 'wall' : (face+level)%2===0 ? 'inset' : 'bulkhead';
            const count = useDoor ? 1 : Math.max(1,Math.round(width/(height*native[part][0]/native[part][1])));
            // Deep charcoal recesses and individually framed doors give the
            // pressure hull a readable section even in full daylight.
            place('frame',cx+dx*.022,elevation,cz+dz*.022,width-.035,height-.025,.055,yaw);
            for(let column=0;column<count;column++) {
              const span=width/count, along=(column+.5-count/2)*span;
              const factor=Math.min((span-.032)/native[part][0],(height-.05)/native[part][1]);
              const thick=native[part][2]*factor;
              const wx=cx+dx*(.054+thick*.50)+dz*along;
              const wz=cz+dz*(.054+thick*.50)-dx*along;
              // Full-size edge margins have plain ceramic finish.
              place('ceramic',cx+dx*.053+dz*along,elevation+.024,cz+dz*.053-dx*along,
                span-.033,height-.060,.015,yaw);
              fit(part,wx,elevation+(height-native[part][1]*factor)/2,wz,span-.032,height-.05,.35,yaw);
              if(useDoor) {
                const seam=thick+.048;
                place('frame',cx+dx*seam,elevation+.08,cz+dz*seam,span*.68,height*.75,.027,yaw);
                place('lime',cx+dx*(seam+.025),elevation+.40,cz+dz*(seam+.025),
                  .030,height*.36,.012,yaw);
              }
            }
            if (face===0 && !useDoor && (bay+level)%3===0 && height>.85) {
              const front=.20, ventW=width*.76, ventH=height*.49;
              const ventY=elevation+height*.27;
              place('frame',cx,ventY,cz+front,ventW,ventH,.055);
              for (let blade=0;blade<6;blade++) {
                place('ceramic',cx,ventY+(blade+.6)*ventH/6,cz+front+.044,
                  ventW*.94,.041,.055,0,.25);
              }
              place('lime',cx+ventW*.44,ventY+ventH+.06,cz+front,.09,.024,.025);
            }
            // Square access covers get individual conduit drops and service lamps.
            if(!level && bay===0 && face===0 && h>1.4){
              const px=cx-dz*width*.26, pz=cz+dx*width*.26;
              fit('junction',px+dx*.15,elevation+.15,pz+dz*.15,.25,.55,.28,yaw);
              place('lime',px+dx*.22,elevation+.65,pz+dz*.22,.055,Math.max(.08,height-.82),.055,yaw);
              place('frame', px+dx*.20,elevation+.70,pz+dz*.20,.088,.065,.11,yaw);
            }
          }
        }
        place('frame',cx+dx*.018,top-.115,cz+dz*.018,width-.024,.10,.055,yaw);
        place('lime',cx+dx*.054,top-.083,cz+dz*.054,width-.03,.079,.021,yaw);
        if (transfer || bay===0) place('strip',cx+dx*.068,top-.073,cz+dz*.068,width*.16,.019,.008,yaw);
      }
    }
  }
  const { startRooftop: start, workRooftop: work, explorationRooftop: lab, resumeRooftop: dock } = course;
  for (const slab of [start.mainSlab, start.lowerLanding, work.mainSlab, lab.upperTerrace, lab.lowerTerrace, dock.mainSlab, dock.lowerLanding]) deck(slab);
  for (const {position:[x,y,z], size:[w,h,d]} of PAD_COLUMNS) {
    place('frame', x, y-h/2, z, w, h-.12, d);
    place('ceramic', x, y+h/2-.12, z, w+.12, .12, d+.12);
  }
  for (const slab of course.steppingPlatforms) deck(slab, true);
  for (const slab of course.serviceFoundations) deck(slab);
  for (const slab of outerDecks) deck(slab);

  function stairs({position: [x, floor, z], width, run, rise, steps}: StairFlight) {
    place('frame', x, 0, z, width, floor, run);
    for (let i = 0; i < steps; i++) {
      const depth = run / steps;
      const center = z + run / 2 - (i + 0.5) * depth;
      const h = rise * (i + 1) / steps;
      place('frame', x, floor, center, width, h - 0.035, depth);
      // Solid folded-steel treads have no UV image or mesh relief to stretch.
      place('tread', x, floor+h-.035, center, width, .035, depth);
      place('lime', x, floor+h-.028, center+depth/2+.004, width-.024, .018, .008);
      const ribs = Math.max(1,Math.floor(depth/.09));
      for(let rib=0;rib<ribs;rib++) {
        place('frame', x, floor+h, center-depth/2+depth*(rib+.65)/ribs, width-.065,.002,.012);
      }
    }
  }
  for (const flight of [start.stairs, lab.stairs, dock.stairs]) stairs(flight);
  for (const rail of stairRails(dock.stairs)) {
    const [x, y, z] = rail.position;
    place('ceramic', x, y + 0.34, z, 0.072, 0.06, rail.colliderArgs[2] * 2, 0, rail.rotation[0]);
    for (const t of [-0.45, 0, 0.45]) {
      place('frame', x, dock.stairs.position[1] + dock.stairs.rise * (0.5 - t), z + t * dock.stairs.run, 0.06, 0.77, 0.06);
      place('frame', (x + dock.stairs.position[0]) / 2 + Math.sign(x - dock.stairs.position[0]) * dock.stairs.width / 4,
        dock.stairs.position[1] + dock.stairs.rise * (0.5 - t) - .046, z + t * dock.stairs.run, .16, .07, .07);
    }
  }

  for (const barrier of course.balustrades) {
    const [ax, ay, az] = barrier.start, [bx,, bz] = barrier.end;
    const len = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
    const x = (ax + bx) / 2, z = (az + bz) / 2;
    const n = Math.ceil(len / 0.96);
    place('frame', x, ay + 0.32, z, 0.035, 0.08, len, yaw);
    place('ceramic', x, ay + barrier.height - 0.07, z, 0.078, 0.07, len, yaw);
    for (let i = 0; i <= n; i++) {
      place('frame', ax + (bx - ax) * i / n, ay, az + (bz - az) * i / n,
        0.077, barrier.height - 0.045, 0.07, yaw);
    }
  }
  for (const unit of [...work.hvacUnits, ...lab.planters]) {
    const [x,y,z] = unit.position, [w,h,d] = unit.size;
    deck({position:[x,y+h/2,z],size:[w,h,d]}, true);
  }
  for (const obstacle of course.architecturalObstacles) {
    const [x,y,z] = obstacle.position, [w,h,d] = obstacle.size;
    deck({position:[x,y,z],size:[w,h,d]}, true);
  }

  // Two independent feed lines turn around the relay's west corner. Stand-offs
  // hold each line clear of the hatch hardware and below the playable ledge.
  for (const offset of [0,.16]) {
    const z=-1.175+offset*.20;
    pipeRun([[-6.50,1.13+offset,-3.65],[-6.50,1.13+offset,z-.20],
      [-6.37,1.13+offset,z],[-5.55+offset,1.13+offset,z],[-5.47+offset,1.25+offset,z],
      [-5.47+offset,2.75+offset,z],[-5.37+offset,2.86+offset,z],[-4.67,2.86+offset,z]], .065);
    for (const y of [1.50,2.28]) place('frame',-5.47+offset,y,z,.12,.05,.13);
  }
  fit('junction',-4.60,2.53,-1.17,.38,.72,.32);
  fit('lamp',-4.59,3.27,-1.22,.16,.38,.16);
  for (const [i, member] of AIRLOCK_FRAME.entries()) {
    const [x, y, z] = member.position, [w, h, d] = member.size;
    place(i === 2 ? 'ceramic' : 'frame', x, y-h/2, z, w, h, d);
    if (i < 2) {
      fit('lamp', x - w/2 - .05, y + .16, z, .12, .46, .08, -quarterTurn);
      place('strip', x - w/2 - .008, y + .06, z, .014, .43, .046);
    }
  }
  // Relay housings on the far side of Work frame the first high landing.
  for (const x of [-5.45, -4.45]) {
    place('frame', x, work.mainSlab.surfaceY-.45,-5.78,.31,2.08,.34);
    for(const y of [-.40,.12,.64,1.16]) fit('pillar',x,work.mainSlab.surfaceY+y,-5.78,.40,.52,.40,halfTurn);
    place('strip', x, work.mainSlab.surfaceY + 0.52, -5.52, 0.09, 0.76, 0.012);
  }
  return batches;
}
