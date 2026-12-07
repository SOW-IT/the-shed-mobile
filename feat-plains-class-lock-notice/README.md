# verify: scoped, passed

Commit 2e5a7bb425 on feat/plains-class-lock-notice, against origin/main at f6b0a2f.

- because world: convex/plains.ts
- because world: shared/plainsClassNotice.ts
- because world: shared/plainsGear.ts
- because world: src/world/WorldScreen.tsx
- because world: src/world/plains/ClassNotice.tsx
- because world: src/world/plains/FieldsBag.tsx
- because world: src/world/plains/PlainsView.tsx
- because world: src/world/plains/WilfredShop.tsx
- because world: src/world/plains/hudLayout.ts

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| ports | ✔ pass | 0s | convex :9460, convexSite :9461, plainsRoom :9462, plainsInspector :9463, web :9464 |
| Playwright Chromium | ✔ pass | 0s |  |
| after: local backend | ✔ pass | 34s | after functions on :9460, Plains room on :9462 |
| after: web | ✔ pass | 97s | route screens not opened (--skip routes); checks passed: plains-class-notice |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| plains-class-notice | web | after | pass | ✔ | 14s |

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
