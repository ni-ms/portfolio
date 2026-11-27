import { ShaderChunks, StandardMaterial, type AppBase, type ContainerResource, type Texture } from 'playcanvas';

// Adjacent slices of the original half-metre visibility field share a small
// linear-filtered texture. Sample at texel centres to avoid bleeding between slices.
const visibilityCode = `
uniform sampler2D stationVisibility;
vec2 visibilityUv(vec2 pixel, float slice) {
  vec2 tile = vec2(mod(slice, 13.), floor(slice / 13.));
  return (tile * vec2(98.,28.) + pixel + .5) / vec2(1274.,224.);
}
float localSky(vec3 p, vec3 n) {
  vec3 coord = clamp((p + n * .55 + vec3(11.,1.,42.)) * 2. - .5, vec3(0.), vec3(97.,27.,103.));
  float slice = floor(coord.z);
  float a = texture2D(stationVisibility, visibilityUv(coord.xy, slice)).r;
  float b = texture2D(stationVisibility, visibilityUv(coord.xy, min(slice+1.,103.))).r;
  return mix(a, b, fract(coord.z));
}
`;

const machining = `
  float along = vPositionW.z + vPositionW.y;
  float groove = sin(along * 490. + 2. * sin(vPositionW.x * 34.));
  groove *= 1. - smoothstep(.002, .014, fwidth(along));
  float wear = sin(vPositionW.x*12.) * sin(along*8.);
  dAlbedo *= .95 + .035*groove + .025*wear;
`;

const hatchDetail = `
  vec3 n = abs(normalize(cross(dFdx(vPositionW), dFdy(vPositionW))));
  vec2 panel = n.y > .8 ? vPositionW.xz : vec2(n.x > n.z ? vPositionW.z : vPositionW.x, vPositionW.y);
  vec2 uv = fract((panel + vec2(.16,.20)) / .74) * .74 - .37;
  vec2 bevel = abs(uv);
  float edge = max(max(bevel.x,bevel.y), (bevel.x+bevel.y+.04)*.5);
  float aa = max(fwidth(edge), .001);
  float seam = 1.-smoothstep(.004,.004+aa,abs(edge-.342));
  float lip = 1.-smoothstep(.005,.005+aa,abs(edge-.330));
  vec2 corner = abs(uv)-vec2(.281,.283);
  float screw = 1.-smoothstep(.010,.014+aa,length(corner));
  float tool = 1.-smoothstep(.001,.003+aa,abs(corner.x+corner.y));
  float pocket = max(abs(uv.x)-.105, abs(uv.y-.205)-.019);
  dAlbedo *= (1.-.59*seam-.13*lip) * (1.-screw*(.43+.35*tool)) * (1.-.69*(1.-smoothstep(0.,aa,pocket)));
  if(n.y > .8) {
    float band = 1.-smoothstep(.034,.039,abs(mod(vPositionW.x+1.32,1.48)-.14));
    float stripe = smoothstep(.4,.48,fract((vPositionW.z+vPositionW.x)*7.));
    dAlbedo = mix(dAlbedo,mix(vec3(.08,.10,.09),vec3(.58,.87,.15),stripe),band*.88);
  }
`;

export function finishSurfaces(app: AppBase, station: ContainerResource, visibility: Texture) {
  const diffuse = ShaderChunks.get(app.graphicsDevice).get('diffusePS') as string;
  const base = diffuse.replace('void getAlbedo()', 'void getStationBaseColor()');
  for (const asset of station.materials) {
    const material = asset.resource;
    if (!(material instanceof StandardMaterial)) continue;
    const isHatch = material.name === 'MaintenanceHatch';
    if (!isHatch && (!material.name.startsWith('Station ') || !material.useLighting)) continue;
    const detail = isHatch ? hatchDetail : material.name === 'Station deck' ? machining : '';
    const shade = isHatch ? '' : `
      vec3 surfaceNormal = normalize(cross(dFdx(vPositionW),dFdy(vPositionW)));
      dAlbedo *= mix(.55, 1., localSky(vPositionW, surfaceNormal));`;
    material.getShaderChunks().set('diffusePS', base + (isHatch ? '' : visibilityCode) + `
      void getAlbedo() {
        getStationBaseColor();
        ${shade}
        ${detail}
      }`);
    material.shaderChunksVersion = '2.24';
    if (!isHatch) material.setParameter('stationVisibility', visibility);
    material.update();
  }
}
