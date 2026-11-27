# Env_00 station geometry

The local Env_00 archive by Jimmys7777 contains 29 floor FBXs, 15 walls, 24 extras and a Mecha_00 interaction-animation file. The separate Unity package includes prefabs and an example scene. The portfolio uses eleven source meshes. The supplied grayscale palette identifies casing, engraved lines, hardware and lamps for the ceramic and lime finish. The package readme permits modified models in games and prohibits redistributing them as a standalone asset collection. Both original archives stay local. [Creator](https://jimmys7777.itch.io/)

| Runtime mesh | Source FBX | Triangles |
| --- | --- | ---: |
| deck | FloorTiles/Single/Tile_1-2 | 92 |
| plain | FloorTiles/Single/Tile_1-0 | 12 |
| inset | Walls/Wall_1-1 | 228 |
| junction | Extras/CableBox_0 | 164 |
| grate | FloorTiles/Single/Tile_2-3 | 150 |
| wall | Walls/Wall_1-3 | 268 |
| bulkhead | Walls/Wall_2_0 | 116 |
| pillar | Extras/Pilar_0A | 144 |
| door | Walls/Wall_OpenDoor | 500 |
| lamp | Extras/Light_2 | 488 |
| cable | Extras/Cable_1 | 176 |

The door module is an open portal frame. The wall and door fronts lie in the XY plane. Each mesh spans one unit per axis, centered on X and Z with its base at Y=0. Floor panels have shallow relief in the original, approximately 0.051 units deep over a four-unit tile. Each GLB node retains its original dimensions in the `sourceSize` metadata. The renderer restores those proportions with a single scale per instance, tiles broad surfaces in squares, and uses plain shoulders for remaining spans. The three stairs use purpose-built steel plates with individual anti-slip ribs.

From the repository root, run `node design/scene/export-station.mjs` with the original `assets/Env_00.zip`, project dependencies, unzip and FFmpeg available. The exporter drops the Unity outline shells, bakes the palette into linear vertex colors, colors the fixture lenses lime, and indexes shared vertices. The result is `public/station/env-00.glb`. The file contains eleven meshes, 2,338 triangles, one shared material and no texture dependencies.

The 196,028-byte export uses eleven instanced kit meshes. Verification compared all 651 authored kit transforms with their source proportions across the launch district and twelve outer platforms. The maximum relative axis-scale difference was below 0.000005%. The flight rendering batch contains fifteen steel treads across the three playable staircases.
