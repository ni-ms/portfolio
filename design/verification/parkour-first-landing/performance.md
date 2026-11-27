# First-landing performance

The base build was `bcb5918`. Both production builds ran on Vite preview over localhost in Chrome 157 on a 16 GB Apple M4 MacBook Air with the ANGLE Metal renderer. Each profile used three fresh browser contexts per build. The desktop profile used inline play at 1440 × 900 with DPR 1. The touch profile used expanded play at 390 × 844 with emulated DPR 2. Each trial measured from the Play click until the exit control became visible. A four-second `requestAnimationFrame` sample after a 1.3-second settle included the timed first-gap input sequence.

| Profile | Build | Median Play to controls | Average FPS in each trial | Worst trial p95 frame interval | Intervals over 33.4 ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop | Base | 1,316 ms | 60.0 | 16.7 ms | 0 / 723 |
| Desktop | First landing | 1,330 ms | 60.0 | 16.7 ms | 0 / 723 |
| Touch emulation | Base | 1,371 ms | 60.0 | 16.8 ms | 0 / 723 |
| Touch emulation | First landing | 1,330 ms | 60.0 | 16.8 ms | 0 / 723 |

Chrome reported 3,974,350 encoded bytes for the base game entry and `/rooftop/` assets. The upgrade transferred 3,844,339 bytes, a 3.3% reduction. Local rooftop files dropped from approximately 3.0 MiB to 2.6 MiB. The lower-resolution reflection map offset the two new GLBs.

These samples represent short local runs on one GPU. Physical-phone frame pacing, sustained thermals and public-network startup remain unmeasured. Local raw trials and the script are in `.agent-runs/parkour-first-landing/`.

[Dark first landing](dark-landing.jpg) · [Light starting terrace with reduced motion](light-start.jpg)
