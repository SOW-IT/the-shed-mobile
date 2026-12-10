# verify: scoped, passed

Commit 3143c888b2 on feat/plains-mountains-art, against origin/main at a3fd737.

- because --only plains

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| native fingerprint | ✔ pass | 4s | unchanged on iOS and Android: over-the-air updates reach current builds |
| lint | ✔ pass | 209s |  |
| unused code (knip) | ✔ pass | 9s |  |
| typecheck | ✔ pass | 36s |  |
| ports | ✔ pass | 1s | convex :3272, convexSite :3273, plainsRoom :8795, plainsInspector :9330, web :8193 |
| Playwright Chromium | ✔ pass | 1s |  |
| before: local backend | ✔ pass | 41s | before functions on :3272, Plains room on :8795 |
| before: web | ✔ pass | 281s | 8 screens, 0 broken, still moving: admin-world.; checks passed: plains-mountains, plains-great-yeti |
| after: local backend | ✔ pass | 35s | after functions on :3272, Plains room on :8795 |
| after: web | ✔ pass | 244s | 8 screens, 0 broken, still moving: admin-world.; checks passed: plains-mountains, plains-great-yeti |
| visual diff | ✔ pass | 0s | 7 of 8 screens the same; changed where the diff reaches: web admin-world 0.11% |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| plains-mountains | web | before | pass | ✔ | 62s |
| plains-great-yeti | web | before | pass | ✔ | 94s |
| plains-mountains | web | after | pass | ✔ | 62s |
| plains-great-yeti | web | after | pass | ✔ | 91s |

Before and after compared pixel by pixel: 7 of 8 screens the same.

| Screen | Verdict | Pixels changed | Diff |
| --- | --- | --- | --- |
| web `admin-world` | changed (the diff reaches it) | 0.11% | `diff/web/admin-world.png` |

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
