# verify: scoped, passed

Commit 58ef08ac57 on fix/verify-ios-maestro, against origin/main at dfffa70.

- because --only plains

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| native fingerprint | ✔ pass | 4s | unchanged on iOS and Android: over-the-air updates reach current builds |
| ports | ✔ pass | 0s | convex :3270, convexSite :3271, plainsRoom :8794, plainsInspector :9329, metro :8092, maestroDriver :22187 |
| after: local backend | ✔ pass | 30s | after functions on :3270, Plains room on :8794 |
| after: simulator lock | ✔ pass | 0s | free, taken at once |
| after: iOS reset | ✔ pass | 2s |  |
| after: iOS | ✔ pass | 143s | 6 screenshots; still moving after 10 frames: admin-world; checks passed: person-card |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| person-card | ios | after | pass | ✔ | 61s |

Disk given back:

- after: removed 0 bytes of Maestro's temp files (xcodebuild output)
