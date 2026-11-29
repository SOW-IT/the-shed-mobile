### Changed

- `node scripts/verify.mjs` on a PR branch now checks only the areas the diff touches, takes no before screenshots, and runs the iOS Simulator only when one of those areas has an iOS check or the diff touches native or touch code. `--before`, `--web` and `--ios` add what the plan left out. A core change (theme, navigation shell, shared UI, Convex schema or auth), `--full` and any run on `main` still check everything, before and after, on web and iOS.
