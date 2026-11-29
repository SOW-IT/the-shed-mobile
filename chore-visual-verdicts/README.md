# verify: scoped, passed

Commit 6e24acfe17 plus uncommitted changes on chore/visual-verdicts, against origin/main at 9d1ff57.

- because calendar: src/app/calendar-history.tsx

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| native fingerprint | ✔ pass | 7s | unchanged on iOS and Android: over-the-air updates reach current builds |
| lint | ✔ pass | 172s |  |
| unused code (knip) | ✔ pass | 14s |  |
| typecheck | ✔ pass | 54s |  |
| related unit tests | ✔ pass | 4s | 23 passed (23) |
| ports | ✔ pass | 1s | convex :3274, convexSite :3275, web :8194 |
| Playwright Chromium | ✔ pass | 1s |  |
| before: local backend | ✔ pass | 37s | before functions on :3274 |
| before: web | ✔ pass | 222s | 10 screens, 0 broken.; checks passed: small-targets |
| after: local backend | ✔ pass | 29s | after functions on :3274 |
| after: web | ✔ pass | 189s | 10 screens, 0 broken.; checks passed: small-targets |
| visual diff | ✔ pass | 1s | 8 of 10 screens the same; changed where the diff reaches: web admin-calendar_history 0.38%, web out-calendar_history 0.35% |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| small-targets | web | before | pass | ✔ | 60s |
| small-targets | web | after | pass | ✔ | 36s |

Before and after compared pixel by pixel: 8 of 10 screens the same.

| Screen | Verdict | Pixels changed | Diff |
| --- | --- | --- | --- |
| web `admin-calendar_history` | changed (the diff reaches it) | 0.38% | `diff/web/admin-calendar_history.png` |
| web `out-calendar_history` | changed (the diff reaches it) | 0.35% | `diff/web/out-calendar_history.png` |

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
| web `admin-calendar` | <img src="before/web/admin-calendar.png" width="260"> | <img src="after/web/admin-calendar.png" width="260"> |  |
| web `admin-calendar_history` | <img src="before/web/admin-calendar_history.png" width="260"> | <img src="after/web/admin-calendar_history.png" width="260"> | <img src="diff/web/admin-calendar_history.png" width="260"> |
| web `admin-calendar_view_week` | <img src="before/web/admin-calendar_view_week.png" width="260"> | <img src="after/web/admin-calendar_view_week.png" width="260"> |  |
| web `admin-org` | <img src="before/web/admin-org.png" width="260"> | <img src="after/web/admin-org.png" width="260"> |  |
| web `admin-root` | <img src="before/web/admin-root.png" width="260"> | <img src="after/web/admin-root.png" width="260"> |  |
| web `out-calendar` | <img src="before/web/out-calendar.png" width="260"> | <img src="after/web/out-calendar.png" width="260"> |  |
| web `out-calendar_history` | <img src="before/web/out-calendar_history.png" width="260"> | <img src="after/web/out-calendar_history.png" width="260"> | <img src="diff/web/out-calendar_history.png" width="260"> |
| web `out-calendar_view_week` | <img src="before/web/out-calendar_view_week.png" width="260"> | <img src="after/web/out-calendar_view_week.png" width="260"> |  |
| web `out-org` | <img src="before/web/out-org.png" width="260"> | <img src="after/web/out-org.png" width="260"> |  |
| web `out-root` | <img src="before/web/out-root.png" width="260"> | <img src="after/web/out-root.png" width="260"> |  |
