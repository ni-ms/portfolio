# Rooftop assets

| Runtime asset | Source | Changes |
| --- | --- | --- |
| `public/rooftop/concrete.jpg` and `concrete-normal.jpg` | [Concrete 011 · ambientCG](https://ambientcg.com/view?id=Concrete011) | Resized the color and OpenGL normal maps to 768 px, then desaturated and reduced the contrast of the color map. The rooftop surfaces use the same material and a 1.4 m texture repeat. |
| `public/rooftop/aircon.glb` | [Exterior Aircon Unit · Poly Haven](https://polyhaven.com/a/exterior_aircon_unit) | Packed the clean 1K glTF variant as a single GLB with 512 px textures. The model is scaled to the existing obstacle dimensions. Both units share geometry and textures. |
| `public/rooftop/sunset.hdr` | [Joburg Central Sunset · Poly Haven](https://polyhaven.com/a/sunset_jhbcentral) | Resized the 1024 × 512 HDR to 512 × 256 for the original city pass. |
| `public/rooftop/qwantani-dusk.hdr` | [Qwantani Dusk 2 (Pure Sky) · Poly Haven](https://polyhaven.com/a/qwantani_dusk_2_puresky) | Resized the 1K Radiance HDR to 512 × 256 for the sky and image-based lighting. The sky retains the panorama’s dusk color through exposure mapping. |
| `public/rooftop/runner.glb` | Quaternius · Universal Animation Library 1 and 2, bundled `UAL1_Standard.glb` and `UAL2_Standard.glb` | Kept one rig, five locomotion clips and the in-place `ClimbUp_1m` clip from the second library. The climb tracks bind by joint name. Removed unused UVs and animation tracks. Recolored the mannequin in concrete and graphite. |
| `public/rooftop/rooftop-kit.glb` | Quaternius · Downtown City MegaKit, bundled glTF exports | Packed `Stairs_Entrance_Concrete`, `Stairs_Rails_Metal`, `Cornice_Metal_Center`, `Prop_ACUnit`, `Metal_FullWindow`, and `Door_2`. Normalized their bounds for placement from the course dimensions and gave the parts texture-free charcoal and concrete materials. |
| `public/rooftop/city-kit.glb` | Quaternius · Downtown City MegaKit, bundled glTF exports | Packed the exterior meshes from `Building_Small_1`, `Building_Medium_2_001`, and `Building_Large_2`. Shares 512 px albedo, normal, and ORM atlases across instances. Geometry uses Meshopt compression. |

Each source is CC0. The Quaternius archives include the license text. [ambientCG license](https://docs.ambientcg.com/license/) · [Poly Haven license](https://polyhaven.com/license)

`src/game/CityContext.tsx` builds the streets, streetlights, and distant blocks. `src/game/CityKitBuildings.tsx` instances the detailed city kit nearer the route. `src/game/CityAtmosphere.tsx` sets the sky and distance haze.

The runtime models and textures load after Play. Rebuild the runner and rooftop props with `python3 design/scene/export-parkour-assets.py`. Rebuild the building pack with `python3 design/scene/export-city-buildings.py` using Node, the installed Meshopt package, and FFmpeg. Recreate the dusk map in linear light with `node design/scene/resize-radiance-hdr.mjs qwantani_dusk_2_puresky_1k.hdr public/rooftop/qwantani-dusk.hdr`.
