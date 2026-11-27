import { readFile, writeFile } from 'node:fs/promises';
import { MeshoptEncoder } from 'meshoptimizer';

const extension = 'EXT_meshopt_compression';
const [source, target] = process.argv.slice(2);
const raw = await readFile(source);
const jsonEnd = 20 + raw.readUInt32LE(12);
const document = JSON.parse(raw.toString('utf8', 20, jsonEnd));
const binary = raw.subarray(jsonEnd + 8);
const views = new Map(document.accessors.map(accessor => [accessor.bufferView, accessor]));
await MeshoptEncoder.ready;

const chunks = [];
let offset = 0;
let fallbackLength = 0;
function append(bytes) {
  const start = offset;
  const padding = (4 - bytes.length % 4) % 4;
  chunks.push(bytes, Buffer.alloc(padding));
  offset += bytes.length + padding;
  return start;
}

for (const [index, view] of document.bufferViews.entries()) {
  let bytes = binary.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
  const accessor = views.get(index);
  if (!accessor) {
    view.byteOffset = append(bytes);
    continue;
  }
  const count = accessor.count;
  const stride = view.byteLength / count;
  const mode = accessor.type === 'SCALAR' ? 'TRIANGLES' : 'ATTRIBUTES';
  const filter = mode === 'ATTRIBUTES' ? 'EXPONENTIAL' : 'NONE';
  if (filter === 'EXPONENTIAL') {
    const floats = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
    bytes = MeshoptEncoder.encodeFilterExp(floats, count, stride, 13);
  }
  const encoded = MeshoptEncoder.encodeGltfBuffer(bytes, count, stride, mode);
  view.extensions = { [extension]: { buffer: 0, byteOffset: append(encoded), byteLength: encoded.length,
    byteStride: stride, count, mode, filter } };
  view.buffer = 1;
  view.byteOffset = fallbackLength;
  fallbackLength += Math.ceil(view.byteLength / 4) * 4;
}

document.buffers = [{ byteLength: offset }, { byteLength: fallbackLength, extensions: { [extension]: { fallback: true } } }];
document.extensionsUsed = [extension];
document.extensionsRequired = [extension];
const json = Buffer.from(JSON.stringify(document));
const aligned = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 0x20)]);
const header = Buffer.alloc(20);
header.write('glTF');
header.writeUInt32LE(2, 4);
header.writeUInt32LE(28 + aligned.length + offset, 8);
header.writeUInt32LE(aligned.length, 12);
header.write('JSON', 16);
const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(offset);
binHeader.write('BIN\0', 4);
await writeFile(target, Buffer.concat([header, aligned, binHeader, ...chunks]));
