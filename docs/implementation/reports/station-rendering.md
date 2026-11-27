# Station rendering and placement

The game uses Three.js through React Three Fiber, Drei for model loading, and Rapier for physics. I kept this stack. Babylon.js would offer an integrated scene inspector, but porting the camera, assets, controller and physics would still leave the authored placement and HTML HUD to verify. [Babylon.js Inspector](https://doc.babylonjs.com/toolsAndResources/inspectorv2/) · [Three.js material model](https://threejs.org/docs/pages/MeshStandardMaterial.html)

## Validation

- Run `npm run check:assets` for the Khronos checks on both shipped game models. It runs during the Pages build. A warning about the skinned mannequin being nested inside its armature led to a fix in the exporter. Both models now pass with zero errors and warnings. [Khronos glTF Validator](https://github.com/KhronosGroup/glTF-Validator)
- Run `npm run check:station` for generated station placements. The check identified 202 pairs of same-facing coplanar structural faces in different finishes. The revised stairs, hatch details, guardrails and nursery edging pass the check. It also checks for invalid and duplicate transforms. Its coplanar-face test covers axis-aligned structural boxes. It does not model every triangle intersection or camera position.
- Browser checks cover the animated runner, camera and HTML controls. An asset file can pass format validation and still be poorly placed in a particular view.

Next action is owner review of the local Pages preview before publication.

## Visual checks

A geometry-derived sky-visibility texture darkens recessed and enclosed surfaces. A lower sun angle, material-scale normals, and a directional highlight in the reflection map distinguish painted panels from metal fittings. [Same-camera before](../../../design/verification/station-shading/before-dark.jpg) · [After](../../../design/verification/station-shading/after-dark.jpg).

At 360 px wide, the original camera hint overlapped the checkpoint action by 15 px. The HUD now has dedicated space outside the canvas. The chase camera sweeps a sphere sized for the near plane when testing walls. Desktop, phone portrait and phone landscape were checked in Chrome. [Phone before](../../../design/verification/station-hud/before-phone.jpg) · [Phone after](../../../design/verification/station-hud/after-phone.jpg) · [Recording](../../../qa/recordings/station-rendering.webm).

The final keyboard and emulated-touch runs completed all 15 jumps and five checkpoints. The production Pages preview also loaded both game models and rendered the first-person view at 1440 × 900 and 360 × 740. All 90 unit and static checks passed.
