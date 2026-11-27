// Builds only the geometry used by the portfolio game from its owner's local source.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial,
  Scene, Texture, TextureLoader, Vector3,
} from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const root = new URL('../../', import.meta.url);
const archive = fileURLToPath(new URL('assets/Env_00.zip', root));
const read = path => execFileSync('unzip', ['-p', archive, 'Env_00/' + path]);

// The FBXs reference a palette by an editor path. Sample the bundled grayscale
// palette offline and keep the runtime independent of external textures.
globalThis.window = { URL };
TextureLoader.prototype.load = () => new Texture();
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend?.();
  }
};
const palette = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', 'pipe:0', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {
  input: read('TexturePallets/Gray_Value.png'),
});
if (palette.length !== 80 * 48 * 3) throw new Error('Unexpected Env_00 palette dimensions');

const modules = [
  ['deck', 'FloorTiles/Single/Tile_1-2'],
  ['plain', 'FloorTiles/Single/Tile_1-0'],
  ['inset', 'Walls/Wall_1-1', true],
  ['junction', 'Extras/CableBox_0', true],
  ['grate', 'FloorTiles/Single/Tile_2-3'],
  ['wall', 'Walls/Wall_1-3', true],
  ['bulkhead', 'Walls/Wall_2_0', true],
  ['pillar', 'Extras/Pilar_0A'],
  ['door', 'Walls/Wall_OpenDoor', true],
  ['lamp', 'Extras/Light_2'],
  ['cable', 'Extras/Cable_1', true],
];

// Env_00's grayscale palette assigns one flat value per painted part.
function finish(slot, value) {
  if (/lighting/i.test(slot)) return new Color('#d6ff68');
  if (value > .61 && value < .68) return new Color('#dbe1d5');
  if (value > .39 && value < .45) return new Color('#568335');
  if (value > .26 && value < .34) return new Color('#354439');
  return new Color().setRGB(value, value, value).convertSRGBToLinear();
}
const scene = new Scene();
const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.61, metalness: 0.32 });
material.name = 'Station alloy';
for (const [name, source, rotate] of modules) {
  const bytes = read(source + '.fbx');
  const group = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  group.updateMatrixWorld(true);
  const positions = [], normals = [], uvs = [], colors = [];
  group.traverse(object => {
    if (!object.isMesh) return;
    const geometry = object.geometry.clone().applyMatrix4(object.matrixWorld);
    if (rotate) geometry.rotateY(-Math.PI / 2);
    const { position, normal, uv } = geometry.attributes;
    const groups = geometry.groups.length ? geometry.groups : [{ start: 0, count: position.count, materialIndex: 0 }];
    for (const range of groups) {
      const slot = Array.isArray(object.material) ? object.material[range.materialIndex] : object.material;
      // These inverted shells were built for the Unity toon-outline pass.
      if (/outline/i.test(slot.name)) continue;
      for (let i = range.start; i < range.start + range.count; i++) {
        const vertex = geometry.index?.getX(i) ?? i;
        positions.push(position.getX(vertex), position.getY(vertex), position.getZ(vertex));
        normals.push(normal.getX(vertex), normal.getY(vertex), normal.getZ(vertex));
        const u = uv.getX(vertex), v = uv.getY(vertex);
        uvs.push(u, v);
        const x = Math.max(0, Math.min(79, Math.floor(u * 80)));
        const y = Math.max(0, Math.min(47, Math.floor((1 - v) * 48)));
        const value = palette[(y * 80 + x) * 3] / 255;
        const color = finish(slot.name, value);
        colors.push(color.r, color.g, color.b);
      }
    }
  });
  const buffer = new BufferGeometry();
  for (const [attr, data, size] of [['position', positions, 3], ['normal', normals, 3], ['uv', uvs, 2], ['color', colors, 3]]) {
    buffer.setAttribute(attr, new Float32BufferAttribute(data, size));
  }
  const geometry = mergeVertices(buffer);
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  const center = bounds.getCenter(new Vector3()), size = bounds.getSize(new Vector3());
  if (Math.min(size.x, size.y, size.z) <= 0) throw new Error('Degenerate geometry: ' + name);
  geometry.translate(-center.x, -bounds.min.y, -center.z);
  geometry.scale(1 / size.x, 1 / size.y, 1 / size.z);
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  mesh.userData.sourceSize = size.toArray();
  scene.add(mesh);
  console.log(name, geometry.index.count / 3, 'triangles', size.toArray().map(v=>v.toFixed(4)).join(', '));
}
const binary = await new GLTFExporter().parseAsync(scene, { binary: true });
mkdirSync(new URL('public/station/', root), { recursive: true });
writeFileSync(new URL('public/station/env-00.glb', root), new Uint8Array(binary));
