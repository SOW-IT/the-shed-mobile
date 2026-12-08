# verify: scoped, passed

Commit 11be8abf96 on balance/faster-levelling, against origin/main at 92d2dca.

- because plains: shared/plains.ts
- because plains: src/world/plains/PlainsView.tsx

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| native fingerprint | ✔ pass | 4s | unchanged on iOS and Android: over-the-air updates reach current builds |
| ports | ✔ pass | 1s | convex :3272, convexSite :3273, plainsRoom :8795, plainsInspector :9330, web :8193 |
| Playwright Chromium | ✔ pass | 1s |  |
| after: local backend | ✔ pass | 29s | after functions on :3272, Plains room on :8795 |
| after: web | ✔ pass | 104s | route screens not opened (--skip routes); checks passed: plains-others-level-up, plains-quest-maps, plains-own-stats |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| plains-others-level-up | web | after | pass | ✔ | 27s |
| plains-quest-maps | web | after | pass | ✔ | 12s |
| plains-own-stats | web | after | pass | ✔ | 18s |

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
