import { readFile } from 'node:fs/promises';
import { validateBytes } from 'gltf-validator';

for (const file of ['public/station/env-00.glb', 'public/rooftop/runner.glb']) {
  const bytes = await readFile(new URL('../' + file, import.meta.url));
  const { issues } = await validateBytes(bytes, {uri: file});
  console.log(`${file}: ${issues.numErrors} errors, ${issues.numWarnings} warnings`);
  for (const issue of issues.messages.filter(issue => issue.severity <= 1)) {
    console.error(`${issue.pointer}: ${issue.message}`);
  }
  if (issues.numErrors || issues.numWarnings) process.exitCode = 1;
}
