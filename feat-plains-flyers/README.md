# verify: scoped, failed

Commit d150fb860f on feat/plains-flyers, against origin/main at 2406737.

- because plains: shared/plains.ts
- because plains: src/world/plains/MonsterArt.tsx
- because plains: src/world/plains/PlainsView.tsx
- because plains: src/world/plains/flyerLook.ts
- because plains: src/world/plains/monsterPose.ts

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| native fingerprint | ✔ pass | 4s | unchanged on iOS and Android: over-the-air updates reach current builds |
| lint | ✔ pass | 174s |  |
| unused code (knip) | ✘ fail | 9s | npx knip failed, see .verify/artifacts/feat-plains-flyers/logs/knip.log Unused exports (1) flyerLook  src/world/plains/flyerLook.ts:22:14 Configuration hints (3)  |
| typecheck | ✔ pass | 37s |  |
| related unit tests | ✘ fail | 40s |       Tests  3906 passed (3906)    Start at  21:51:29    Duration  36.57s (tests 73%, import 20%, environment 5%, transform 1%, worker 1%)      Isolate  164 workers spawned · ~218ms startup each (spawn + environment, per file)              at least ~4.89s faster with isolate: false — reuses workers across files instead of one per file   |
| ports | ✔ pass | 1s | convex :3274, convexSite :3275, plainsRoom :8796, plainsInspector :9331, web :8193 |
| Playwright Chromium | ✔ pass | 1s |  |
| before: local backend | ✔ pass | 42s | before functions on :3274, Plains room on :8796 |
| before: web | ✔ pass | 406s | 8 screens, 0 broken, still moving: admin-world.; checks passed: plains-highlands, plains-ruins, plains-mountains, plains-great-yeti |
| after: local backend | ✔ pass | 37s | after functions on :3274, Plains room on :8796 |
| after: web | ✔ pass | 398s | 8 screens, 0 broken, still moving: admin-world.; checks passed: plains-highlands, plains-ruins, plains-mountains, plains-great-yeti |
| visual diff | ✔ pass | 0s | 7 of 8 screens the same; changed where the diff reaches: web admin-world 0.14% |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| plains-highlands | web | before | pass | ✔ | 24s |
| plains-ruins | web | before | pass | ✔ | 56s |
| plains-mountains | web | before | pass | ✔ | 67s |
| plains-great-yeti | web | before | pass | ✔ | 128s |
| plains-highlands | web | after | pass | ✔ | 22s |
| plains-ruins | web | after | pass | ✔ | 55s |
| plains-mountains | web | after | pass | ✔ | 70s |
| plains-great-yeti | web | after | pass | ✔ | 131s |

Before and after compared pixel by pixel: 7 of 8 screens the same.

| Screen | Verdict | Pixels changed | Diff |
| --- | --- | --- | --- |
| web `admin-world` | changed (the diff reaches it) | 0.14% | `diff/web/admin-world.png` |

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
| web `admin-org` | <img src="before/web/admin-org.png" width="260"> | <img src="after/web/admin-org.png" width="260"> |  |
| web `admin-root` | <img src="before/web/admin-root.png" width="260"> | <img src="after/web/admin-root.png" width="260"> |  |
| web `admin-world` | <img src="before/web/admin-world.png" width="260"> | <img src="after/web/admin-world.png" width="260"> | <img src="diff/web/admin-world.png" width="260"> |
| web `admin-world_sheet_character` | <img src="before/web/admin-world_sheet_character.png" width="260"> | <img src="after/web/admin-world_sheet_character.png" width="260"> |  |
| web `out-org` | <img src="before/web/out-org.png" width="260"> | <img src="after/web/out-org.png" width="260"> |  |
| web `out-root` | <img src="before/web/out-root.png" width="260"> | <img src="after/web/out-root.png" width="260"> |  |
| web `out-world` | <img src="before/web/out-world.png" width="260"> | <img src="after/web/out-world.png" width="260"> |  |
| web `out-world_sheet_character` | <img src="before/web/out-world_sheet_character.png" width="260"> | <img src="after/web/out-world_sheet_character.png" width="260"> |  |
