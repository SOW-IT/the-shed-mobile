# verify: scoped, passed

Commit 7e4705e538 on feat/beat-scroll-speed, against origin/main at 3d14869.

- because --only games-beat

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 1s |  |
| native fingerprint | ✔ pass | 9s | unchanged on iOS and Android: over-the-air updates reach current builds |
| ports | ✔ pass | 1s | convex :3270, convexSite :3271, plainsRoom :8794, plainsInspector :9329, metro :8092, maestroDriver :22187 |
| after: local backend | ✔ pass | 112s | after functions on :3270, Plains room on :8794 |
| after: simulator lock | ✔ pass | 0s | free, taken at once |
| after: iOS reset | ✔ pass | 3s |  |
| after: iOS | ✔ pass | 534s | 7 screenshots, every one settled; checks passed: beat; near the 300 s limit: beat 297 s |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| beat | ios | after | pass | ✔ | 297s ⚠ near limit |

Disk given back:

- after: removed 0 bytes of Maestro's temp files (xcodebuild output)

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
| ios `admin-games_beat` | (none) | <img src="after/ios/admin-games_beat.png" width="260"> |  |
| ios `admin-games_beat_autoplay_2000` | (none) | <img src="after/ios/admin-games_beat_autoplay_2000.png" width="260"> |  |
| ios `admin-games_leaderboard_game_beat` | (none) | <img src="after/ios/admin-games_leaderboard_game_beat.png" width="260"> |  |
| ios `admin-org` | (none) | <img src="after/ios/admin-org.png" width="260"> |  |
| ios `admin-root` | (none) | <img src="after/ios/admin-root.png" width="260"> |  |
| ios `out-org` | (none) | <img src="after/ios/out-org.png" width="260"> |  |
| ios `out-root` | (none) | <img src="after/ios/out-root.png" width="260"> |  |
