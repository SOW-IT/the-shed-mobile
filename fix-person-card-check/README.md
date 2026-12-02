# verify: full, passed

Commit bf5ffc0ed1 on fix/person-card-check, against origin/main at fb285c5.

- because --full

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| ports | ✔ pass | 0s | convex :3272, convexSite :3273, web :8192 |
| Playwright Chromium | ✔ pass | 1s |  |
| after: local backend | ✔ pass | 29s | after functions on :3272 |
| after: web | ✔ pass | 126s | route screens not opened (--skip routes); checks passed: person-card |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| person-card | web | after | pass | ✔ | 20s |

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
