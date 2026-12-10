# verify: scoped, passed

Commit 2cadd32db1 on feat/plains-flyers, against origin/main at 4aca779.

- because plains: shared/plains.ts
- because plains: src/world/plains/MonsterArt.tsx
- because plains: src/world/plains/PlainsView.tsx
- because plains: src/world/plains/flyerLook.ts
- because plains: src/world/plains/monsterPose.ts

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| ports | ✔ pass | 0s | convex :3272, convexSite :3273, plainsRoom :8795, plainsInspector :9330, web :8193 |
| Playwright Chromium | ✔ pass | 1s |  |
| after: local backend | ✔ pass | 31s | after functions on :3272, Plains room on :8795 |
| after: web | ✔ pass | 154s | route screens not opened (--skip routes); checks passed: plains-flyers |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| plains-flyers | web | after | pass | ✔ | 77s |

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
