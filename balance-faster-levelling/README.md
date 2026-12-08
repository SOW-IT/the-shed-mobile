# verify: scoped, failed

Commit 5ee91e5482 on balance/faster-levelling, against origin/main at 92d2dca.

- because plains: shared/plains.ts

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| native fingerprint | ✔ pass | 4s | unchanged on iOS and Android: over-the-air updates reach current builds |
| ports | ✔ pass | 0s | convex :3270, convexSite :3271, plainsRoom :8794, plainsInspector :9329, web :8192 |
| Playwright Chromium | ✔ pass | 1s |  |
| before: local backend | ✔ pass | 28s | before functions on :3270, Plains room on :8794 |
| before: web | ⚠ warning | 134s | route screens not opened (--skip routes); checks passed: plains-others-level-up, plains-quest-maps; 1 of 3 checks failed: plains-own-stats plains-own-stats: ✘ Error: 5 taps on yourself opened no card (at plains-own-stats.web.mjs:157) |
| after: local backend | ✔ pass | 28s | after functions on :3270, Plains room on :8794 |
| after: web | ✔ pass | 88s | route screens not opened (--skip routes); checks passed: plains-others-level-up, plains-quest-maps, plains-own-stats |
| visual diff | ✔ pass | 0s | 0 of 0 screens the same |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| plains-others-level-up | web | before | pass | ✔ | 54s |
| plains-quest-maps | web | before | pass | ✔ | 11s |
| plains-own-stats | web | before | fail | ✘ | 25s |
| plains-others-level-up | web | after | pass | ✔ | 22s |
| plains-quest-maps | web | after | pass | ✔ | 11s |
| plains-own-stats | web | after | pass | ✔ | 10s |

Why checks failed:

- plains-own-stats: ✘ Error: 5 taps on yourself opened no card (at plains-own-stats.web.mjs:157)

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
