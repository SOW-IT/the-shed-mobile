# verify: scoped

- because --only attendance

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| native fingerprint | ✔ pass | 4s | unchanged on iOS and Android: over-the-air updates reach current builds |
| lint | ✔ pass | 199s |  |
| unused code (knip) | ✔ pass | 8s |  |
| typecheck | ✔ pass | 36s |  |
| ports | ✔ pass | 0s | convex :3272, convexSite :3273, web :8193 |
| Playwright Chromium | ✔ pass | 1s |  |
| after: local backend | ✔ pass | 30s | after functions on :3272 |
| after: web | ✔ pass | 137s | 14 screens, 0 broken. Checks passed: small-targets. |

## Screenshots

| Screen | Before | After |
| --- | --- | --- |
| web `admin-attendance` | (none) | <img src="after/web/admin-attendance.png" width="260"> |
| web `admin-attendance_event_eventId` | (none) | <img src="after/web/admin-attendance_event_eventId.png" width="260"> |
| web `admin-attendance_member_member_3A_memberId` | (none) | <img src="after/web/admin-attendance_member_member_3A_memberId.png" width="260"> |
| web `admin-attendance_merges` | (none) | <img src="after/web/admin-attendance_merges.png" width="260"> |
| web `admin-checkin_checkInToken` | (none) | <img src="after/web/admin-checkin_checkInToken.png" width="260"> |
| web `admin-org` | (none) | <img src="after/web/admin-org.png" width="260"> |
| web `admin-root` | (none) | <img src="after/web/admin-root.png" width="260"> |
| web `out-attendance` | (none) | <img src="after/web/out-attendance.png" width="260"> |
| web `out-attendance_event_eventId` | (none) | <img src="after/web/out-attendance_event_eventId.png" width="260"> |
| web `out-attendance_member_member_3A_memberId` | (none) | <img src="after/web/out-attendance_member_member_3A_memberId.png" width="260"> |
| web `out-attendance_merges` | (none) | <img src="after/web/out-attendance_merges.png" width="260"> |
| web `out-checkin_checkInToken` | (none) | <img src="after/web/out-checkin_checkInToken.png" width="260"> |
| web `out-org` | (none) | <img src="after/web/out-org.png" width="260"> |
| web `out-root` | (none) | <img src="after/web/out-root.png" width="260"> |
