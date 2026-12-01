# verify: scoped, passed

Commit d1faa1de61 on fix/dash-crash-ios, against origin/main at 825510c.

- because --only games-chase

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| native fingerprint | ✔ pass | 8s | unchanged on iOS and Android: over-the-air updates reach current builds |
| lint | ✔ pass | 190s |  |
| unused code (knip) | ✔ pass | 7s |  |
| typecheck | ✔ pass | 30s |  |
| ports | ✔ pass | 0s | convex :3272, convexSite :3273, metro :8092, maestroDriver :22187 |
| after: local backend | ✔ pass | 36s | after functions on :3272 |
| after: simulator lock | ✔ pass | 0s | free, taken at once |
| after: iOS reset | ✔ pass | 2s |  |
| after: iOS | ✔ pass | 434s | 25 screenshots, every one settled; checks passed: chase |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| chase | ios | after | pass | ✔ | 235s |

Disk given back:

- after: removed 0 bytes of Maestro's temp files (xcodebuild output)

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
| ios `admin-games_chase` | (none) | <img src="after/ios/admin-games_chase.png" width="260"> |  |
| ios `admin-games_chase_preview_caught` | (none) | <img src="after/ios/admin-games_chase_preview_caught.png" width="260"> |  |
| ios `admin-games_chase_preview_chain` | (none) | <img src="after/ios/admin-games_chase_preview_chain.png" width="260"> |  |
| ios `admin-games_chase_preview_clean` | (none) | <img src="after/ios/admin-games_chase_preview_clean.png" width="260"> |  |
| ios `admin-games_chase_preview_corner` | (none) | <img src="after/ios/admin-games_chase_preview_corner.png" width="260"> |  |
| ios `admin-games_chase_preview_dusk` | (none) | <img src="after/ios/admin-games_chase_preview_dusk.png" width="260"> |  |
| ios `admin-games_chase_preview_farm` | (none) | <img src="after/ios/admin-games_chase_preview_farm.png" width="260"> |  |
| ios `admin-games_chase_preview_fast` | (none) | <img src="after/ios/admin-games_chase_preview_fast.png" width="260"> |  |
| ios `admin-games_chase_preview_fell` | (none) | <img src="after/ios/admin-games_chase_preview_fell.png" width="260"> |  |
| ios `admin-games_chase_preview_forest` | (none) | <img src="after/ios/admin-games_chase_preview_forest.png" width="260"> |  |
| ios `admin-games_chase_preview_fork` | (none) | <img src="after/ios/admin-games_chase_preview_fork.png" width="260"> |  |
| ios `admin-games_chase_preview_jump` | (none) | <img src="after/ios/admin-games_chase_preview_jump.png" width="260"> |  |
| ios `admin-games_chase_preview_late` | (none) | <img src="after/ios/admin-games_chase_preview_late.png" width="260"> |  |
| ios `admin-games_chase_preview_missed` | (none) | <img src="after/ios/admin-games_chase_preview_missed.png" width="260"> |  |
| ios `admin-games_chase_preview_night` | (none) | <img src="after/ios/admin-games_chase_preview_night.png" width="260"> |  |
| ios `admin-games_chase_preview_pit` | (none) | <img src="after/ios/admin-games_chase_preview_pit.png" width="260"> |  |
| ios `admin-games_chase_preview_slide` | (none) | <img src="after/ios/admin-games_chase_preview_slide.png" width="260"> |  |
| ios `admin-games_chase_preview_start` | (none) | <img src="after/ios/admin-games_chase_preview_start.png" width="260"> |  |
| ios `admin-games_chase_preview_stumble` | (none) | <img src="after/ios/admin-games_chase_preview_stumble.png" width="260"> |  |
| ios `admin-games_chase_preview_threeway` | (none) | <img src="after/ios/admin-games_chase_preview_threeway.png" width="260"> |  |
| ios `admin-games_chase_preview_turning` | (none) | <img src="after/ios/admin-games_chase_preview_turning.png" width="260"> |  |
| ios `admin-org` | (none) | <img src="after/ios/admin-org.png" width="260"> |  |
| ios `admin-root` | (none) | <img src="after/ios/admin-root.png" width="260"> |  |
| ios `out-org` | (none) | <img src="after/ios/out-org.png" width="260"> |  |
| ios `out-root` | (none) | <img src="after/ios/out-root.png" width="260"> |  |
