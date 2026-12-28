# verify: scoped, passed

Commit b0723a2455 on perf/garden-dash-shapes, against origin/main at 1bd7f6c.

- because --only games-chase

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 1s |  |
| ports | ✔ pass | 1s | convex :3272, convexSite :3273, plainsRoom :8795, plainsInspector :9330, web :8192 |
| Playwright Chromium | ✔ pass | 0s |  |
| before: local backend | ✔ pass | 12s | before functions on :3272, Plains room on :8795 |
| before: web | ✔ pass | 347s | 54 screens, 0 broken.; checks passed: chase |
| after: local backend | ✔ pass | 12s | after functions on :3272, Plains room on :8795 |
| after: web | ✔ pass | 331s | 54 screens, 0 broken.; checks passed: chase |
| visual diff | ✔ pass | 1s | 54 of 54 screens the same |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| chase | web | before | pass | ✔ | 155s |
| chase | web | after | pass | ✔ | 157s |

Before and after compared pixel by pixel: 54 of 54 screens the same.

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
| web `admin-games_chase` | <img src="before/web/admin-games_chase.png" width="260"> | <img src="after/web/admin-games_chase.png" width="260"> |  |
| web `admin-games_chase_preview_caught` | <img src="before/web/admin-games_chase_preview_caught.png" width="260"> | <img src="after/web/admin-games_chase_preview_caught.png" width="260"> |  |
| web `admin-games_chase_preview_chain` | <img src="before/web/admin-games_chase_preview_chain.png" width="260"> | <img src="after/web/admin-games_chase_preview_chain.png" width="260"> |  |
| web `admin-games_chase_preview_clean` | <img src="before/web/admin-games_chase_preview_clean.png" width="260"> | <img src="after/web/admin-games_chase_preview_clean.png" width="260"> |  |
| web `admin-games_chase_preview_corner` | <img src="before/web/admin-games_chase_preview_corner.png" width="260"> | <img src="after/web/admin-games_chase_preview_corner.png" width="260"> |  |
| web `admin-games_chase_preview_dusk` | <img src="before/web/admin-games_chase_preview_dusk.png" width="260"> | <img src="after/web/admin-games_chase_preview_dusk.png" width="260"> |  |
| web `admin-games_chase_preview_farm` | <img src="before/web/admin-games_chase_preview_farm.png" width="260"> | <img src="after/web/admin-games_chase_preview_farm.png" width="260"> |  |
| web `admin-games_chase_preview_fast` | <img src="before/web/admin-games_chase_preview_fast.png" width="260"> | <img src="after/web/admin-games_chase_preview_fast.png" width="260"> |  |
| web `admin-games_chase_preview_fell` | <img src="before/web/admin-games_chase_preview_fell.png" width="260"> | <img src="after/web/admin-games_chase_preview_fell.png" width="260"> |  |
| web `admin-games_chase_preview_fence` | <img src="before/web/admin-games_chase_preview_fence.png" width="260"> | <img src="after/web/admin-games_chase_preview_fence.png" width="260"> |  |
| web `admin-games_chase_preview_fence_night` | <img src="before/web/admin-games_chase_preview_fence_night.png" width="260"> | <img src="after/web/admin-games_chase_preview_fence_night.png" width="260"> |  |
| web `admin-games_chase_preview_forest` | <img src="before/web/admin-games_chase_preview_forest.png" width="260"> | <img src="after/web/admin-games_chase_preview_forest.png" width="260"> |  |
| web `admin-games_chase_preview_fork` | <img src="before/web/admin-games_chase_preview_fork.png" width="260"> | <img src="after/web/admin-games_chase_preview_fork.png" width="260"> |  |
| web `admin-games_chase_preview_jump` | <img src="before/web/admin-games_chase_preview_jump.png" width="260"> | <img src="after/web/admin-games_chase_preview_jump.png" width="260"> |  |
| web `admin-games_chase_preview_late` | <img src="before/web/admin-games_chase_preview_late.png" width="260"> | <img src="after/web/admin-games_chase_preview_late.png" width="260"> |  |
| web `admin-games_chase_preview_missed` | <img src="before/web/admin-games_chase_preview_missed.png" width="260"> | <img src="after/web/admin-games_chase_preview_missed.png" width="260"> |  |
| web `admin-games_chase_preview_night` | <img src="before/web/admin-games_chase_preview_night.png" width="260"> | <img src="after/web/admin-games_chase_preview_night.png" width="260"> |  |
| web `admin-games_chase_preview_overhead` | <img src="before/web/admin-games_chase_preview_overhead.png" width="260"> | <img src="after/web/admin-games_chase_preview_overhead.png" width="260"> |  |
| web `admin-games_chase_preview_overhead_night` | <img src="before/web/admin-games_chase_preview_overhead_night.png" width="260"> | <img src="after/web/admin-games_chase_preview_overhead_night.png" width="260"> |  |
| web `admin-games_chase_preview_pit` | <img src="before/web/admin-games_chase_preview_pit.png" width="260"> | <img src="after/web/admin-games_chase_preview_pit.png" width="260"> |  |
| web `admin-games_chase_preview_slide` | <img src="before/web/admin-games_chase_preview_slide.png" width="260"> | <img src="after/web/admin-games_chase_preview_slide.png" width="260"> |  |
| web `admin-games_chase_preview_start` | <img src="before/web/admin-games_chase_preview_start.png" width="260"> | <img src="after/web/admin-games_chase_preview_start.png" width="260"> |  |
| web `admin-games_chase_preview_stumble` | <img src="before/web/admin-games_chase_preview_stumble.png" width="260"> | <img src="after/web/admin-games_chase_preview_stumble.png" width="260"> |  |
| web `admin-games_chase_preview_threeway` | <img src="before/web/admin-games_chase_preview_threeway.png" width="260"> | <img src="after/web/admin-games_chase_preview_threeway.png" width="260"> |  |
| web `admin-games_chase_preview_turning` | <img src="before/web/admin-games_chase_preview_turning.png" width="260"> | <img src="after/web/admin-games_chase_preview_turning.png" width="260"> |  |
| web `admin-org` | <img src="before/web/admin-org.png" width="260"> | <img src="after/web/admin-org.png" width="260"> |  |
| web `admin-root` | <img src="before/web/admin-root.png" width="260"> | <img src="after/web/admin-root.png" width="260"> |  |
| web `out-games_chase` | <img src="before/web/out-games_chase.png" width="260"> | <img src="after/web/out-games_chase.png" width="260"> |  |
| web `out-games_chase_preview_caught` | <img src="before/web/out-games_chase_preview_caught.png" width="260"> | <img src="after/web/out-games_chase_preview_caught.png" width="260"> |  |
| web `out-games_chase_preview_chain` | <img src="before/web/out-games_chase_preview_chain.png" width="260"> | <img src="after/web/out-games_chase_preview_chain.png" width="260"> |  |
| web `out-games_chase_preview_clean` | <img src="before/web/out-games_chase_preview_clean.png" width="260"> | <img src="after/web/out-games_chase_preview_clean.png" width="260"> |  |
| web `out-games_chase_preview_corner` | <img src="before/web/out-games_chase_preview_corner.png" width="260"> | <img src="after/web/out-games_chase_preview_corner.png" width="260"> |  |
| web `out-games_chase_preview_dusk` | <img src="before/web/out-games_chase_preview_dusk.png" width="260"> | <img src="after/web/out-games_chase_preview_dusk.png" width="260"> |  |
| web `out-games_chase_preview_farm` | <img src="before/web/out-games_chase_preview_farm.png" width="260"> | <img src="after/web/out-games_chase_preview_farm.png" width="260"> |  |
| web `out-games_chase_preview_fast` | <img src="before/web/out-games_chase_preview_fast.png" width="260"> | <img src="after/web/out-games_chase_preview_fast.png" width="260"> |  |
| web `out-games_chase_preview_fell` | <img src="before/web/out-games_chase_preview_fell.png" width="260"> | <img src="after/web/out-games_chase_preview_fell.png" width="260"> |  |
| web `out-games_chase_preview_fence` | <img src="before/web/out-games_chase_preview_fence.png" width="260"> | <img src="after/web/out-games_chase_preview_fence.png" width="260"> |  |
| web `out-games_chase_preview_fence_night` | <img src="before/web/out-games_chase_preview_fence_night.png" width="260"> | <img src="after/web/out-games_chase_preview_fence_night.png" width="260"> |  |
| web `out-games_chase_preview_forest` | <img src="before/web/out-games_chase_preview_forest.png" width="260"> | <img src="after/web/out-games_chase_preview_forest.png" width="260"> |  |
| web `out-games_chase_preview_fork` | <img src="before/web/out-games_chase_preview_fork.png" width="260"> | <img src="after/web/out-games_chase_preview_fork.png" width="260"> |  |
| web `out-games_chase_preview_jump` | <img src="before/web/out-games_chase_preview_jump.png" width="260"> | <img src="after/web/out-games_chase_preview_jump.png" width="260"> |  |
| web `out-games_chase_preview_late` | <img src="before/web/out-games_chase_preview_late.png" width="260"> | <img src="after/web/out-games_chase_preview_late.png" width="260"> |  |
| web `out-games_chase_preview_missed` | <img src="before/web/out-games_chase_preview_missed.png" width="260"> | <img src="after/web/out-games_chase_preview_missed.png" width="260"> |  |
| web `out-games_chase_preview_night` | <img src="before/web/out-games_chase_preview_night.png" width="260"> | <img src="after/web/out-games_chase_preview_night.png" width="260"> |  |
| web `out-games_chase_preview_overhead` | <img src="before/web/out-games_chase_preview_overhead.png" width="260"> | <img src="after/web/out-games_chase_preview_overhead.png" width="260"> |  |
| web `out-games_chase_preview_overhead_night` | <img src="before/web/out-games_chase_preview_overhead_night.png" width="260"> | <img src="after/web/out-games_chase_preview_overhead_night.png" width="260"> |  |
| web `out-games_chase_preview_pit` | <img src="before/web/out-games_chase_preview_pit.png" width="260"> | <img src="after/web/out-games_chase_preview_pit.png" width="260"> |  |
| web `out-games_chase_preview_slide` | <img src="before/web/out-games_chase_preview_slide.png" width="260"> | <img src="after/web/out-games_chase_preview_slide.png" width="260"> |  |
| web `out-games_chase_preview_start` | <img src="before/web/out-games_chase_preview_start.png" width="260"> | <img src="after/web/out-games_chase_preview_start.png" width="260"> |  |
| web `out-games_chase_preview_stumble` | <img src="before/web/out-games_chase_preview_stumble.png" width="260"> | <img src="after/web/out-games_chase_preview_stumble.png" width="260"> |  |
| web `out-games_chase_preview_threeway` | <img src="before/web/out-games_chase_preview_threeway.png" width="260"> | <img src="after/web/out-games_chase_preview_threeway.png" width="260"> |  |
| web `out-games_chase_preview_turning` | <img src="before/web/out-games_chase_preview_turning.png" width="260"> | <img src="after/web/out-games_chase_preview_turning.png" width="260"> |  |
| web `out-org` | <img src="before/web/out-org.png" width="260"> | <img src="after/web/out-org.png" width="260"> |  |
| web `out-root` | <img src="before/web/out-root.png" width="260"> | <img src="after/web/out-root.png" width="260"> |  |
