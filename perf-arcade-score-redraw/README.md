# verify: scoped, passed

Commit 66b50c63c4 on perf/arcade-score-redraw, against origin/main at 60178cb.

- because --only /games/chase

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 2s |  |
| native fingerprint | ✔ pass | 7s | unchanged on iOS and Android: over-the-air updates reach current builds |
| ports | ✔ pass | 1s | convex :3272, convexSite :3273, plainsRoom :8795, plainsInspector :9330, web :8192 |
| Playwright Chromium | ✔ pass | 1s |  |
| before: local backend | ✔ pass | 12s | before functions on :3272, Plains room on :8795 |
| before: web | ✔ pass | 110s | 6 screens, 0 broken. |
| after: local backend | ✔ pass | 12s | after functions on :3272, Plains room on :8795 |
| after: web | ✔ pass | 46s | 6 screens, 0 broken. |
| visual diff | ✔ pass | 0s | 6 of 6 screens the same |

Before and after compared pixel by pixel: 6 of 6 screens the same.

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
| web `admin-games_chase` | <img src="before/web/admin-games_chase.png" width="260"> | <img src="after/web/admin-games_chase.png" width="260"> |  |
| web `admin-org` | <img src="before/web/admin-org.png" width="260"> | <img src="after/web/admin-org.png" width="260"> |  |
| web `admin-root` | <img src="before/web/admin-root.png" width="260"> | <img src="after/web/admin-root.png" width="260"> |  |
| web `out-games_chase` | <img src="before/web/out-games_chase.png" width="260"> | <img src="after/web/out-games_chase.png" width="260"> |  |
| web `out-org` | <img src="before/web/out-org.png" width="260"> | <img src="after/web/out-org.png" width="260"> |  |
| web `out-root` | <img src="before/web/out-root.png" width="260"> | <img src="after/web/out-root.png" width="260"> |  |
