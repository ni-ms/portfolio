# Full rooftop course

## Implementation

- Aligned all three stairs with their landings using shared geometry and collider dimensions. The Résumé flight now lands at both ends and has a foundation, a real lower landing, and metal handrails.
- Aligned the western and eastern jump decks, gave them load-bearing foundations, and framed the middle decks as a steel service catwalk. Moved the overhanging planter inward after a browser trace showed that it caught the runner during the transfer landing.
- Added Downtown City kit windows and doors, beveled the building volumes, matched concrete at the same texture scale, and simplified the route marks and checkpoints. The closer follow camera keeps compass directions stable and uses a wider view in touch play. The canopy sits off the direct route and the checkpoint prompt sits beneath the HUD.
- Checkpoints unlock when the runner reaches their marker from the right rooftop. Falling to the courtyard returns the runner to the current checkpoint.

## Recordings and performance

- [Full keyboard run](../../../qa/recordings/parkour-full-course-keyboard.webm) and [full touch-emulated run](../../../qa/recordings/parkour-full-course-touch.webm) from the optimized QA build.
- The full production QA runs both held 60 FPS with a 16.8 ms p95 frame interval. The regular production build reduced game transfer after Play by 2.5%. [Benchmark and method](../../../design/verification/parkour-full-course/performance.md)
- Visually inspected both themes, the courtyard transfer, and the new Résumé stair arrival. [Light start](../../../design/verification/parkour-full-course/light-start.jpg) · [Transfer deck](../../../design/verification/parkour-full-course/transfer-deck.jpg) · [Résumé stairs](../../../design/verification/parkour-full-course/resume-stairs.jpg)

## Browser verification

Typecheck, production build, and the 87 active unit tests passed. The unit run used `npm test -- --exclude '**/.agent-runs/**'` to skip archived working copies with missing imports. Both runtime GLBs rebuild byte for byte from the supplied packs.

The 72-case browser matrix ran against Vite on port 3197 with installed Chrome. The initial matrix recorded 34 passes, 37 viewport-specific skips, and one test failure. The mobile run finished the last jump on the Résumé roof and activated its checkpoint before the test’s next waypoint. The landing waypoint was moved into the marked east approach so the retest observes these as two separate events. The corrected full route passed twice on keyboard and twice with touch emulation. Each run checked all nine jumps, the three checkpoint actions, the courtyard and Résumé stair flights, and reset at the last checkpoint. Raw logs and the local test overrides are in `.agent-runs/parkour-full-course/`.

## Next action

For physical-device measurement, start the production preview with `npm run preview -- --host <mac-lan-ip> --port 4194`. Open `http://<mac-lan-ip>:4194/#parkour-game` in a fresh phone browser session and repeat the touch recording route to measure startup and sustained frame pacing.
