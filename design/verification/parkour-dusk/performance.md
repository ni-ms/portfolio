# Dusk course frame pacing

The optimized local Vite build ran in Chrome 157 on an Apple M4 MacBook Air using ANGLE Metal. One run per profile followed all nine jumps, all three checkpoints, and the courtyard and Résumé stair descents and ascents. Frame intervals were collected with `requestAnimationFrame` during each complete run.

| Profile | Duration | Average frame rate | p95 interval | Intervals over 33.4 ms |
| --- | ---: | ---: | ---: | ---: |
| 1440 × 900 desktop keyboard, DPR 1 | 13.63 s | 60.0 FPS | 16.7 ms | 0 / 818 |
| 390 × 844 touch emulation, DPR 2 | 15.92 s | 60.0 FPS | 16.7 ms | 0 / 955 |

The compressed building kit is 2.04 MiB and the resized HDRI is 298 KiB. Browser tests verified that both requests occur after Play. Physical-phone performance and public-network startup remain unmeasured. The local raw log is `.agent-runs/parkour-dusk/performance-final.log`.
