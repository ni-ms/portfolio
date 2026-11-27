import { readFile } from 'node:fs/promises';
import { validateBytes } from 'gltf-validator';

for (const file of ['public/station/env-00.glb', 'public/station/playcanvas-station.glb', 'public/rooftop/runner.glb']) {
  const bytes = await readFile(new URL('../' + file, import.meta.url));
  if (file.endsWith('/runner.glb')) {
    const jsonLength = bytes.readUInt32LE(12);
    const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
    for (const node of gltf.nodes.filter(node => node.skin !== undefined)) {
      if (gltf.meshes[node.mesh].primitives.length !== 1) {
        throw new Error('Each skinned runner node needs one primitive to release its PlayCanvas skin reference on exit.');
      }
    }
  }
  const { issues } = await validateBytes(bytes, {uri: file});
  console.log(`${file}: ${issues.numErrors} errors, ${issues.numWarnings} warnings`);
  for (const issue of issues.messages.filter(issue => issue.severity <= 1)) {
    console.error(`${issue.pointer}: ${issue.message}`);
  }
  if (issues.numErrors || issues.numWarnings) process.exitCode = 1;
}
