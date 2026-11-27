# Rooftop city polish

## Implementation

- Added city blocks, window bays, crosswalks, curbs, asphalt lanes, and streetlights in three instanced batches. The rooftops play against the street grid with distance haze and an HDR-derived sky in both themes. The existing Poly Haven panorama supplies the cloud luminance and scene reflections. The expanded camera looks across more of the city while staying close to the runner.
- The runner’s leg joints now adjust to the visible tread tops and deck heights. A planted sole can hold its position once the runner slows. The correction blends with the animation clips.
- Repaired the stair physics seam. A descent used to interpret the ramp cap as an uphill face and launched the capsule above the roof in the browser trace. The authored grade now controls stair speed, the physical top face meets both landings, and upward assist tapers as the runner reaches the crest.

## Evidence

- [City and stair demo](../../../qa/recordings/parkour-city-polish.webm)
- [City overview](../../../design/verification/parkour-city-polish/city-overview.jpg) · [Dark expanded play](../../../design/verification/parkour-city-polish/dark-city.jpg) · [Light expanded play](../../../design/verification/parkour-city-polish/light-city.jpg)
- Production build, typecheck, and 88 active unit tests passed. The unit invocation excluded archived working copies under `.agent-runs`.
- The four-viewport browser run passed 35 checks with 40 viewport-specific skips. Its new stair test detected a small remaining bounce at the upper landing. After capping the ascent assist at the crest, the same stair-contact check passed twice. It samples soles against the rendered meshes and rejects a capsule rise above 1.30 m on the start stairs. The final desktop overview, expanded viewport, and soft perimeter check also passed.

## Next action

The production QA keyboard and touch routes completed all 21 stages at 60 FPS with 16.7 ms and 16.8 ms p95 frame intervals respectively. Both completed all nine jumps and three checkpoints without respawning. The next requested refinement is documented in the [dusk handoff](parkour-dusk.md).
