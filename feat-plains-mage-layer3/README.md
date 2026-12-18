# verify: scoped, failed

Commit b593894a86 on feat/plains-mage-layer3, against origin/main at 0e2023c.

- because --only plains

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| native fingerprint | ✔ pass | 4s | unchanged on iOS and Android: over-the-air updates reach current builds |
| lint | ✔ pass | 233s |  |
| unused code (knip) | ✔ pass | 8s |  |
| typecheck | ✔ pass | 33s |  |
| ports | ✔ pass | 1s | convex :3272, convexSite :3273, plainsRoom :8795, plainsInspector :9330, web :8193 |
| Playwright Chromium | ✔ pass | 1s |  |
| before: local backend | ✔ pass | 57s | before functions on :3272, Plains room on :8795 |
| before: web | ⚠ warning | 369s | 8 screens, 0 broken, still moving: admin-world.; checks passed: plains-skill-tree; 1 of 2 checks failed: plains-mage-layer3 plains-mage-layer3: ✘ the Claw Mage's tripleclaw leads to clawbarrage at rank 2 (got "null") ✘ the Claw Mage's warp leads to singularity at rank 2 (got "null") ✘ the Claw Mage's guardianlight leads to lifeward at rank 2 (got "null") ✘ the Claw Mage's fireball leads to pyroblast, off their path (got "null") ✘ the Claw Mage's novastep leads to shockstep, off their path (got "null") ✘ the Claw Mage's sanctuary leads to hallowedground, off their path (got "null") |
| after: local backend | ✔ pass | 49s | after functions on :3272, Plains room on :8795 |
| after: web | ✔ pass | 222s | 8 screens, 0 broken, still moving: admin-world.; checks passed: plains-mage-layer3, plains-skill-tree |
| visual diff | ✔ pass | 0s | 7 of 8 screens the same; changed where the diff reaches: web admin-world 0.19% |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| plains-mage-layer3 | web | before | fail | ✘ | 134s |
| plains-skill-tree | web | before | pass | ✔ | 64s |
| plains-mage-layer3 | web | after | pass | ✔ | 34s |
| plains-skill-tree | web | after | pass | ✔ | 63s |

Why checks failed:

- plains-mage-layer3: ✘ the Claw Mage's tripleclaw leads to clawbarrage at rank 2 (got "null") ✘ the Claw Mage's warp leads to singularity at rank 2 (got "null") ✘ the Claw Mage's guardianlight leads to lifeward at rank 2 (got "null") ✘ the Claw Mage's fireball leads to pyroblast, off their path (got "null") ✘ the Claw Mage's novastep leads to shockstep, off their path (got "null") ✘ the Claw Mage's sanctuary leads to hallowedground, off their path (got "null")

Before and after compared pixel by pixel: 7 of 8 screens the same.

| Screen | Verdict | Pixels changed | Diff |
| --- | --- | --- | --- |
| web `admin-world` | changed (the diff reaches it) | 0.19% | `diff/web/admin-world.png` |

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
