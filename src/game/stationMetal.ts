import { Data3DTexture, LinearFilter, MeshStandardMaterial, RedFormat } from 'three';
import { COURSE_BOUNDS } from './courseConfig';
import { NURSERY_BEDS, OUTER_DECKS, OUTER_WALLS } from './outerCourse';

// Sample visibility in a half-metre grid around the solid station. This runs
// once on game load; one trilinear lookup per fragment replaces screen-space AO.
function bakeSkyVisibility() {
  const width = 98, height = 28, depth = 104;
  // Leave an empty seven-cell border so every ray can terminate outside the map.
  const padding = 7, stride = width + 2 * padding;
  const slice = stride * (height + 2 * padding);
  const solid = new Uint8Array(slice * (depth + 2 * padding));
  const light = new Uint8Array(width * height * depth);
  const index = (x:number, y:number, z:number) =>
    x + padding + (y + padding) * stride + (z + padding) * slice;
  const {startRooftop, workRooftop, explorationRooftop, resumeRooftop} = COURSE_BOUNDS;
  const bounds = [startRooftop.mainSlab, startRooftop.lowerLanding, workRooftop.mainSlab,
    explorationRooftop.upperTerrace, explorationRooftop.lowerTerrace, resumeRooftop.mainSlab,
    resumeRooftop.lowerLanding, ...COURSE_BOUNDS.steppingPlatforms, ...COURSE_BOUNDS.serviceFoundations,
    ...NURSERY_BEDS, ...OUTER_WALLS, ...OUTER_DECKS];
  for (const {position:[x,y,z], size:[w,h,d]} of bounds) {
    const loX = Math.max(0, Math.floor((x-w/2+11)*2)), hiX = Math.min(width, Math.ceil((x+w/2+11)*2));
    const loY = Math.max(0, Math.floor((y-h/2+1)*2)), hiY = Math.min(height, Math.ceil((y+h/2+1)*2));
    const loZ = Math.max(0, Math.floor((z-d/2+42)*2)), hiZ = Math.min(depth, Math.ceil((z+d/2+42)*2));
    for(let k=loZ;k<hiZ;k++) for(let j=loY;j<hiY;j++) solid.fill(1,index(loX,j,k),index(hiX,j,k));
  }
  const distances = [1, 2, 4, 7];
  const rays = Array.from({length:12}, (_,i) => {
    const yaw = i * 2.399963, elevation = .13 + (i+.5)/12 * 1.25;
    return distances.map(distance =>
      Math.round(Math.sin(yaw) * Math.cos(elevation) * distance) +
      Math.round(Math.sin(elevation) * distance) * stride +
      Math.round(Math.cos(yaw) * Math.cos(elevation) * distance) * slice);
  });
  let texel = 0;
  for (let z=0; z<depth; z++) for (let y=0; y<height; y++) {
    let cell = index(0,y,z);
    for (let x=0; x<width; x++, cell++, texel++) {
      if (solid[cell]) {
        light[texel] = 48;
        continue;
      }
      let visibility = 1;
      for (const ray of rays) {
        for (let i=0; i<ray.length; i++) {
          if (solid[cell + ray[i]]) {
            visibility -= (1-i*.17)/rays.length;
            break;
          }
        }
      }
      light[texel] = Math.round(255 * visibility);
    }
  }
  const map=new Data3DTexture(light,width,height,depth);
  map.format=RedFormat;
  map.minFilter=map.magFilter=LinearFilter;
  map.needsUpdate=true;
  return map;
}
let skyVisibility: Data3DTexture | undefined;
export function addStationOcclusion(material: MeshStandardMaterial) {
  const existing = material.onBeforeCompile.bind(material);
  // Three keys shader programs by callback text. Preserve the base coating's
  // identity when wrapping both a custom kit shader and stock hardware shaders.
  const program = material.customProgramCacheKey();
  material.customProgramCacheKey = () => program + ':stationSkyVisibility';
  material.onBeforeCompile = (shader,renderer) => {
    existing(shader,renderer);
    shader.uniforms.stationSky = {value: skyVisibility ??= bakeSkyVisibility()};
    shader.vertexShader = 'varying vec3 stationProbe;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vec4 stationPoint = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        stationPoint = instanceMatrix * stationPoint;
      #endif
      vec3 stationNormal = inverseTransformDirection(transformedNormal, viewMatrix);
      stationProbe = ((modelMatrix * stationPoint).xyz + stationNormal * .55 + vec3(11.,1.,42.)) / vec3(49.,14.,52.);
    `);
    shader.fragmentShader = 'uniform highp sampler3D stationSky; varying vec3 stationProbe;\n' +
      shader.fragmentShader.replace('#include <aomap_fragment>', `
        #include <aomap_fragment>
        float skyVisibility = texture(stationSky,stationProbe).r;
        reflectedLight.indirectDiffuse *= mix(.28, 1., skyVisibility);
        reflectedLight.indirectSpecular *= mix(.52, 1., skyVisibility);
      `);
  };
  return material;
}

// Brush marks run along the extrusion. Evaluate in module space so adjacent
// instances can use the same program at different sizes and orientations.
export function stationMetal() {
  const material = new MeshStandardMaterial({vertexColors:true, roughness:0.41, metalness:0.21});
  material.onBeforeCompile = shader => {
    const varyings = 'varying vec3 vModule; varying float vFinish;\n';
    shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vModule = position;
      vFinish = fract(sin(dot(instanceMatrix[3].xyz, vec3(7.31, 23.7, 12.61))) * 4712.41);
    `);
    shader.fragmentShader = varyings + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      // Fade the finer machining detail as its period approaches a pixel.
      float along = vModule.z + vModule.y;
      float groove = sin(along * 490.0 + 2.0 * sin(vModule.x * 34.0));
      groove *= 1.0 - smoothstep(0.002, 0.014, fwidth(along));
      float wear = sin(vModule.x * 12.0 + vFinish * 11.0) * sin(along * 8.0);
      float casing = smoothstep(0.0, 0.24, vModule.y);
      diffuseColor.rgb *= (0.94 + 0.10*vFinish) * (0.91 + 0.09*casing) * (1.0 + 0.045*groove + 0.035*wear);
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      vec3 dpX = dFdx(-vViewPosition), dpY = dFdy(-vViewPosition);
      vec3 tangentX = cross(dpY, normal), tangentY = cross(normal, dpX);
      float area = dot(dpX, tangentX);
      // Perturb the view-space normal from a submillimetre relief height field.
      float relief = groove * .00042 + wear * .00090;
      vec3 gradient = dFdx(relief) * tangentX + dFdy(relief) * tangentY;
      normal = normalize(normal - sign(area) * gradient / max(abs(area), .0000001));
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + groove*0.09 + wear*0.07 + vFinish*0.08, 0.22, 0.78);
    `);
  };
  return material;
}
