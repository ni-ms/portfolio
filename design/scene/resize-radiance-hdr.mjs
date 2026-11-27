import { readFile, writeFile } from 'node:fs/promises';
import { FloatType } from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const [source, target] = process.argv.slice(2);
const input = await readFile(source);
const image = new RGBELoader().setDataType(FloatType)
  .parse(input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength));
const width = image.width / 2;
const height = image.height / 2;
if (!Number.isInteger(width) || !Number.isInteger(height) || width < 8 || width > 32767) {
  throw new Error('Expected even Radiance HDR dimensions and a supported scanline width');
}

const chunks = [Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`)];
const channels = Array.from({ length: 4 }, () => new Uint8Array(width));
const samples = [0, 0, 0];

function encodeScanline(values) {
  const encoded = [];
  for (let x = 0; x < values.length;) {
    let count = 1;
    while (count < 127 && values[x + count] === values[x]) count++;
    if (count >= 4) {
      encoded.push(128 + count, values[x]);
      x += count;
    } else {
      const start = x++;
      while (x < values.length && x - start < 128
        && !(values[x] === values[x + 1] && values[x] === values[x + 2] && values[x] === values[x + 3])) x++;
      encoded.push(x - start, ...values.subarray(start, x));
    }
  }
  return Buffer.from(encoded);
}

for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const start = (2 * y * image.width + 2 * x) * 4;
    const below = start + image.width * 4;
    for (let c = 0; c < 3; c++) {
      samples[c] = 0.25 * (image.data[start + c] + image.data[start + 4 + c]
        + image.data[below + c] + image.data[below + 4 + c]);
    }
    const maximum = Math.max(...samples);
    const exponent = maximum > 1e-32 ? Math.floor(Math.log2(maximum)) + 1 : -128;
    const scale = maximum > 1e-32 ? 2 ** (8 - exponent) : 0;
    for (let c = 0; c < 3; c++) channels[c][x] = Math.min(255, Math.floor(samples[c] * scale));
    channels[3][x] = exponent + 128;
  }
  chunks.push(Buffer.from([2, 2, (width >> 8) & 255, width & 255]), ...channels.map(encodeScanline));
}
await writeFile(target, Buffer.concat(chunks));
