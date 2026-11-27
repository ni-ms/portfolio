# Env_00 orbital station

The playable course runs from a launch platform through relay and transfer decks to a departure airlock. The last two jumps turn toward an offset docking arm. The three portfolio destinations, keyboard and touch controls, stair collisions, and checkpoint respawns carry over. Tread heights for runner foot placement now come from the same uniform stair dimensions used by the station.

The web build reuses eight meshes from Env_00 across the decks. A single 154 KiB GLB supplies 1,934 source triangles and baked palette colors. The Unity package and FBX source archives stay local. [Source inventory and export instructions](../../../design/scene/station-assets.md)

The materials combine metallic reflections, filtered machining marks, service-floor seams, contact shading and emissive route markings. The procedural sky shades the planet and rings separately. Instanced dock cranes, a docked ferry and a rotating habitat supply parallax behind the course. Reduced motion stops habitat rotation, cloud drift and checkpoint sweeps. The phone sky uses fewer noise samples and the phone scene uses fewer distant solar arrays.

## Review

[Overview](../../../public/images/rooftop-preview/dark.jpg) · [Dark gameplay](../../../design/verification/orbital-station/dark-dock.jpg) · [Light gameplay](../../../design/verification/orbital-station/light-dock.jpg) · [18-second keyboard run](../../../qa/recordings/orbital-station.webm)

All 88 project unit tests passed. Chrome completed the nine jumps and three checkpoints on keyboard and emulated touch. The browser suite checked foot contact on the new treads, on-demand loading, and exit behavior. A production build at the Pages base path loaded only the runner and station models after Play, both over HTTP 200. The game entered and exited without a shader or JavaScript error.

On an Apple M4 in Chrome, the full 21-stage route averaged 60 FPS at 1440 × 900 desktop and at an emulated 390 × 844 phone viewport with device scale 2. The 95th-percentile frame interval was 16.8 ms in both runs. Physical phone performance has not been measured.

Next action is owner review of the local map before publication.
