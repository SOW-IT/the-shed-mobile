# verify: scoped, passed

Commit fcbf1fbfd6 on feat/stack-game, against origin/main at ec14d43.

- because --only games-stack

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| native fingerprint | ✔ pass | 4s | unchanged on iOS and Android: over-the-air updates reach current builds |
| lint | ✔ pass | 131s |  |
| unused code (knip) | ✔ pass | 7s |  |
| typecheck | ✔ pass | 27s |  |
| ports | ✔ pass | 0s | convex :3270, convexSite :3271, plainsRoom :8794, plainsInspector :9329, metro :8092, maestroDriver :22187 |
| after: local backend | ✔ pass | 32s | after functions on :3270, Plains room on :8794 |
| after: simulator lock | ✔ pass | 0s | free, taken at once |
| after: iOS reset | ✔ pass | 2s |  |
| after: iOS | ✔ pass | 79s | 7 screenshots, every one settled |

Disk given back:

- after: removed 0 bytes of Maestro's temp files (xcodebuild output)

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
| ios `admin-games_leaderboard_game_stack` | (none) | <img src="after/ios/admin-games_leaderboard_game_stack.png" width="260"> |  |
| ios `admin-games_stack` | (none) | <img src="after/ios/admin-games_stack.png" width="260"> |  |
| ios `admin-games_stack_autoplay_40` | (none) | <img src="after/ios/admin-games_stack_autoplay_40.png" width="260"> |  |
| ios `admin-org` | (none) | <img src="after/ios/admin-org.png" width="260"> |  |
| ios `admin-root` | (none) | <img src="after/ios/admin-root.png" width="260"> |  |
| ios `out-org` | (none) | <img src="after/ios/out-org.png" width="260"> |  |
| ios `out-root` | (none) | <img src="after/ios/out-root.png" width="260"> |  |
