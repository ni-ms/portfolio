# Rooftop course performance

Both regular production builds ran on localhost in Chrome 157 on a 16 GB Apple M4 MacBook Air with the ANGLE Metal renderer. Each build used three fresh browser contexts per viewport. Timing starts at the Play click and ends when the exit control appears. A four-second `requestAnimationFrame` sample after a 1.3-second settle included a keyboard or two-finger first-gap input sequence.

| Profile | First-landing build median Play to controls | Full-course build median Play to controls | Full-course build FPS | Worst full-course build p95 interval |
| --- | ---: | ---: | ---: | ---: |
| 1440 × 900 desktop, DPR 1 | 1,340 ms | 1,321 ms | 60.0 | 16.7 ms |
| 390 × 844 touch emulation, DPR 2 | 1,328 ms | 1,330 ms | 60.0 | 16.8 ms |

The game entry and rooftop assets fell from 3,844,339 to 3,747,307 encoded bytes after Play, a 2.5% reduction. The dark-theme comparison observed zero intervals over 33.4 ms in 1,446 samples per build.

A separate optimized QA build measured the nine-jump route and both checked stair flights. Both runs reached all three checkpoints in order without respawning. Frame sampling ran alongside the same keyboard and touch input used for the verification suite.

| Complete route | Sample length | FPS | p95 interval | Intervals over 33.4 ms |
| --- | ---: | ---: | ---: | ---: |
| Desktop expanded | 14.93 s | 60.0 | 16.8 ms | 0 / 896 |
| Touch emulation | 16.85 s | 60.0 | 16.8 ms | 0 / 1,011 |

The results cover one computer and short local runs. Physical-phone frame pacing, sustained thermals, and public-network loading remain unmeasured. Raw trial logs are under `.agent-runs/parkour-full-course/`.
