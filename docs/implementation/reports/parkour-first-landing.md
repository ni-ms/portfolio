# Parkour first landing

## Implementation

The existing Rapier body drives a texture-free Quaternius mannequin with idle, sprint, takeoff, airborne and landing poses. Animation is in place, follows movement speed and contact, and resets with the body. Reduced motion freezes the idle animation. The Downtown City MegaKit stairs fit the existing ramp dimensions. A service unit sits outside the playable path and graphite cornices finish the front and west sides of the first landing. The takeoff bar moved from z 2.65 to z 2.85 after the browser trace showed that a late jump could hit the face of the ledge.

Both GLBs rebuild byte-for-byte from the supplied archives. The two added models total 832,984 bytes. Resizing the dark reflection map from 1024 × 512 to 512 × 256 removed 1,231,666 bytes. See the [runtime asset inventory](../../../design/scene/rooftop-assets.md).

## Evidence

- [Keyboard recording](../../../qa/recordings/parkour-first-landing-keyboard.webm)
- [Touch emulation recording](../../../qa/recordings/parkour-first-landing-touch.webm)
- The keyboard and two-finger Chrome checks observed the runner rise and then settle on the first landing. Holding Jump after landing did not repeat the jump. Keyboard reset and touch reset returned to spawn. The desktop test also walks down and back up the staircase.
- Typecheck and the production build passed. All 87 repository unit tests passed with `npm test -- --exclude '**/.agent-runs/**'`. The unfiltered command also found two archived suites under `.agent-runs` whose imports are missing.

## Browser checks and performance

The game browser suite finished with 33 passes and 35 viewport-specific skips across four viewport sizes. It covered on-demand asset requests, traversal, pointer cancellation, offscreen suspension, focus restoration, and WebGL recovery. The installed Chrome channel ran against the dedicated local dev server using an override under `.agent-runs/parkour-first-landing/`. The production light-theme check rendered with reduced motion enabled and produced no page errors.

Both Chrome profiles held 60 FPS. Median Play-to-controls time was 1.33 s in both profiles. Game entry and asset transfer after Play fell by 3.3%. The full comparison and captures are in [performance evidence](../../../design/verification/parkour-first-landing/performance.md).

## Next action

For a physical-phone check, run `npm run build` and `npm run preview -- --host <mac-lan-ip> --port 4183`. Open `http://<mac-lan-ip>:4183/#parkour-game` in a fresh browser session on the phone. Repeat the first-landing touch run and record the device model, cold Play-to-controls time, sustained frame pacing, and behavior after a few minutes of play.
