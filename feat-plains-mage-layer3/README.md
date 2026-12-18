# verify: scoped, passed

Commit b593894a86 on feat/plains-mage-layer3, against origin/main at 0e2023c.

- because --only plains

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| native fingerprint | ✔ pass | 4s | unchanged on iOS and Android: over-the-air updates reach current builds |
| lint | ✔ pass | 147s |  |
| unused code (knip) | ✔ pass | 7s |  |
| typecheck | ✔ pass | 29s |  |
| ports | ✔ pass | 0s | convex :3270, convexSite :3271, plainsRoom :8794, plainsInspector :9329, metro :8092, maestroDriver :22187 |
| before: local backend | ✔ pass | 46s | before functions on :3270, Plains room on :8794 |
| before: simulator lock | ✔ pass | 0s | free, taken at once |
| before: iOS reset | ✔ pass | 2s |  |
| before: iOS | ✔ pass | 205s | 6 screenshots; still moving after 10 frames: admin-world; checks passed: plains-skill-tree |
| after: local backend | ✔ pass | 47s | after functions on :3270, Plains room on :8794 |
| after: simulator lock | ✔ pass | 0s | free, taken at once |
| after: iOS reset | ✔ pass | 2s |  |
| after: iOS | ✔ pass | 208s | 6 screenshots; still moving after 10 frames: admin-world; checks passed: plains-skill-tree |
| visual diff | ✔ pass | 2s | 5 of 6 screens the same; changed where the diff reaches: ios admin-world 0.19% |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| plains-skill-tree | ios | before | pass | ✔ | 96s |
| plains-skill-tree | ios | after | pass | ✔ | 97s |

Before and after compared pixel by pixel: 5 of 6 screens the same.

| Screen | Verdict | Pixels changed | Diff |
| --- | --- | --- | --- |
| ios `admin-world` | changed (the diff reaches it) | 0.19% | `diff/ios/admin-world.png` |

Disk given back:

- before: removed 0 bytes of Maestro's temp files (xcodebuild output)
- after: removed 0 bytes of Maestro's temp files (xcodebuild output)

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
| ios `admin-org` | <img src="before/ios/admin-org.png" width="260"> | <img src="after/ios/admin-org.png" width="260"> |  |
| ios `admin-root` | <img src="before/ios/admin-root.png" width="260"> | <img src="after/ios/admin-root.png" width="260"> |  |
| ios `admin-world` | <img src="before/ios/admin-world.png" width="260"> | <img src="after/ios/admin-world.png" width="260"> | <img src="diff/ios/admin-world.png" width="260"> |
| ios `admin-world_sheet_character` | <img src="before/ios/admin-world_sheet_character.png" width="260"> | <img src="after/ios/admin-world_sheet_character.png" width="260"> |  |
| ios `out-org` | <img src="before/ios/out-org.png" width="260"> | <img src="after/ios/out-org.png" width="260"> |  |
| ios `out-root` | <img src="before/ios/out-root.png" width="260"> | <img src="after/ios/out-root.png" width="260"> |  |
