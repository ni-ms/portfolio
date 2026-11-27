# PlayCanvas station

The local baseline commit is `0107dbe`. Before the renderer changed, Qlty found 16 issues and subsequently reported zero on an uncached full-repository scan. The fixes pinned five workflow actions, upgraded the Vitest dependency tree, and revised the offline asset exporters. The exporter rebuilds reproduced the original GLBs byte for byte.

The production game loads PlayCanvas and Rapier after Play. React owns the HUD and accessible controls. Rapier advances at 60 fixed steps per simulated second, and both the chase camera and animated runner sample the interpolated player transform. The station GLB batches repeated panels, rails, stair treads and foliage using GPU instancing. The runner and dispatch operator share the same mesh and animation assets. The sky and lighting probe are precomputed. A capped pixel budget and adaptive render scale reduce render-target allocation on large or high-density screens. Leaving the scene cancels outstanding downloads, stops rendering, frees the Rapier world and releases the WebGL context.

## Verification

The new [recording](../../../qa/recordings/playcanvas-station.webm) shows the normal Home entry, keyboard movement and jump, camera switch, theme and exit. Captures cover [desktop dark](../../../design/verification/playcanvas/play-dark.jpg), [desktop light](../../../design/verification/playcanvas/play-light.jpg) and [emulated phone](../../../design/verification/playcanvas/play-phone.jpg).

The desktop and emulated phone completed all 15 jumps and five checkpoints. Targeted browser checks cover actual animated sole contact with rendered stair treads, three consecutive mantles, first-person rotation, third-person camera collision, and interpolation. Cancelling a pending station download releases the context and allows a second game to start. A separate production preview under `/portfolio/` loaded all five runtime assets, completed play/exit, and opened the projects route directly. TypeScript, all 93 unit tests, the production build, the three GLB validators and an uncached Qlty scan passed.

The four-viewport matrix ran 216 cases. It passed 152, skipped 61 viewport-specific cases and initially failed three. Two desktop tests timed out during preview startup, and the touch driver overcorrected sideways on the fourth jump. The fixture now waits for the runner and first frame, and keeps the already-aligned axis neutral on straight jumps. The original contact, camera, landing and checkpoint assertions passed in targeted reruns. The revised full-route driver passed once on desktop and twice consecutively on the emulated phone.

## Production measurements

Four play/exit cycles were sampled on an Apple M4 with Chrome 158 in headless mode, at a 1440 × 900 viewport. Each cycle measured 120 animation-frame intervals in expanded play with reduced motion. Chrome garbage collection preceded each memory sample. MB below means one million bytes. The [raw samples](../../../design/verification/playcanvas/resources.json) include every cycle. Reproduce against a local production preview with `QA_BASE_URL=http://127.0.0.1:4173 node qa/measure-game.mjs`.

| Measurement | Baseline | PlayCanvas |
| --- | ---: | ---: |
| JS heap during play, fourth cycle | 21.47 MB | 18.07 MB |
| JS heap after exit, fourth cycle | 16.50 MB | 13.77 MB |
| Browser backing storage during play, fourth cycle | 7.58 MB | 8.50 MB |
| Browser backing storage after exit, fourth cycle | 6.29 MB | 3.95 MB |
| Frame interval, median / 95th percentile | 33.3 / 33.4 ms | 33.3 / 33.4 ms |
| Mounted canvases after each exit | 0 | 0 |
| Lazy game JavaScript, gzip | 1.158 MB | 1.169 MB |

PlayCanvas reported 41.84 MB of tracked GPU resources on desktop and 29.25 MB at a 390 × 844 emulated phone viewport. The phone render buffer was 487 × 756 at the 1.25 pixel-ratio cap. These counters cover engine-managed textures and buffers.

The fixed-step physics clock runs independently of display refresh. This Chrome session presented about 30 frames per second for both engines. Hardware phone frame rate and total system memory were outside this measurement.

Heap snapshots exposed a PlayCanvas reference-counting issue for skinned nodes with multiple material primitives. The runner exporter now gives each material its own skinned node while sharing the skeleton and binary mesh buffers. After the fix, the first and fourth exits retained zero cached skins and the same number of graphics devices and scene entities. The asset check enforces this mesh layout.

## Editable scene

Run `node design/scene/playcanvas-bake.mjs` to rebuild the 1.45 MB station GLB from the current source. Its 35 GPU batches contain 4,643 placements. The authoring stage uses Three.js. The production game imports PlayCanvas, React and Rapier. Run `python3 design/scene/playcanvas-lighting.py` to regenerate the panorama and probe, and `python3 design/scene/export-parkour-assets.py` to rebuild the runner from its source archives.
