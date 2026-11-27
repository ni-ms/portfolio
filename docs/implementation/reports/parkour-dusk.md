# Detailed rooftop city and Qwantani dusk

The foreground and middle-distance blocks use three exterior building models from the provided Downtown City MegaKit. Instancing shares the geometry across placements. The exported kit uses Meshopt and shared 512 px albedo, normal, roughness, metalness, and AO maps. Its glass uses a physically based clearcoat material. The distant block silhouettes and streets use the lightweight city batches.

The supplied Qwantani Dusk 2 panorama lights the scene and fills the camera-centered sky. The exposure-mapped sky keeps the sunset’s color. Warm directional light, cool fill, and longer rooftop shadows separate the materials and forms. The HDRI was sourced at 1K, verified against Poly Haven’s download checksum, and reduced to 512 × 256 in linear light. The initial FFmpeg resize clipped bright pixels to white. The final exporter preserves HDR values above 1 and the overview capture shows the resulting warm highlights. [Qwantani Dusk 2 (Pure Sky)](https://polyhaven.com/a/qwantani_dusk_2_puresky) · [Asset inventory](../../../design/scene/rooftop-assets.md)

The building kit is 2,143,436 bytes and the HDRI is 305,458 bytes. Both are requested after Play. Typecheck, 88 active unit tests and the production build passed. The focused browser matrix passed 15 checks with five viewport-specific skips. It covered the loading boundary, nine jumps, three checkpoints, touch and keyboard input, and sole contact on the visible treads.

[Overview](../../../design/verification/parkour-dusk/city-overview.jpg) · [Dark play](../../../design/verification/parkour-dusk/dark-city.jpg) · [Light play](../../../design/verification/parkour-dusk/light-city.jpg) · [Dusk run](../../../qa/recordings/parkour-dusk.webm)

The final optimized build completed all 21 route stages with both keyboard and emulated touch at 60 FPS on the M4 Mac. The p95 frame interval was 16.7 ms for each run. [Performance evidence](../../../design/verification/parkour-dusk/performance.md)

## Next action

For physical-device verification, serve the production build with `npm run preview -- --host <mac-lan-ip> --port 4214`, then open `http://<mac-lan-ip>:4214/#parkour-game` in a fresh phone browser session. Repeat the touch route and measure Play-to-controls time and sustained frame pacing.
