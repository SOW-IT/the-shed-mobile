# verify: scoped, passed

Commit 855b3ac18b on feat/guest-games, against origin/main at 31b57b2.

- because --only games-guess

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| ports | ✔ pass | 0s | convex :3270, convexSite :3271, plainsRoom :8794, plainsInspector :9329, metro :8092, maestroDriver :22187 |
| after: local backend | ✔ pass | 48s | after functions on :3270, Plains room on :8794 |
| after: simulator lock | ✔ pass | 0s | free, taken at once |
| after: iOS reset | ✔ pass | 2s |  |
| after: iOS | ✔ pass | 132s | 8 screenshots, every one settled; checks passed: guest-games |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| guest-games | ios | after | pass | ✔ | 35s |

Disk given back:

- after: removed 0 bytes of Maestro's temp files (xcodebuild output)

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
| ios `admin-games_guess` | (none) | <img src="after/ios/admin-games_guess.png" width="260"> |  |
| ios `admin-games_guess_preview_got` | (none) | <img src="after/ios/admin-games_guess_preview_got.png" width="260"> |  |
| ios `admin-games_guess_preview_play` | (none) | <img src="after/ios/admin-games_guess_preview_play.png" width="260"> |  |
| ios `admin-games_guess_preview_summary` | (none) | <img src="after/ios/admin-games_guess_preview_summary.png" width="260"> |  |
| ios `admin-org` | (none) | <img src="after/ios/admin-org.png" width="260"> |  |
| ios `admin-root` | (none) | <img src="after/ios/admin-root.png" width="260"> |  |
| ios `out-org` | (none) | <img src="after/ios/out-org.png" width="260"> |  |
| ios `out-root` | (none) | <img src="after/ios/out-root.png" width="260"> |  |
