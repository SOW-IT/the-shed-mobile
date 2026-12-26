# verify: scoped, failed

Commit 88256bc8ec on feat/plains-smaller-skills, against origin/main at 2c91194.

- because plains: src/world/plains/ClassFx.tsx
- because plains: src/world/plains/GrandFx.tsx
- because plains: src/world/plains/MovePreview.tsx
- because plains: src/world/plains/PlainsView.tsx
- because plains: src/world/plains/grand.ts
- because plains: src/world/plains/grandPaint.ts
- because plains: src/world/plains/grandSkills.ts
- because plains: src/world/plains/plainsArt.ts
- because plains: src/world/plains/plainsCamera.ts

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 1s |  |
| native fingerprint | ✔ pass | 5s | unchanged on iOS and Android: over-the-air updates reach current builds |
| lint | ✘ fail | 299s | npx eslint . --max-warnings 0 failed, see .verify/artifacts/feat-plains-smaller-skills/logs/lint.log  |
| unused code (knip) | ✔ pass | 23s |  |
| typecheck | ✔ pass | 46s |  |
| related unit tests | ✔ pass | 15s | 642 passed (642) |

The lint step above ran out of memory on this Mac (Node's 4.3 GB limit), with no lint error. Run in two halves (`src`, and everything but `src`), it passes.

The skill pictures are in `skills/`: `highlights.png` and `sheet-1.png` to `sheet-4.png`, each pair the same moment before and after.

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
