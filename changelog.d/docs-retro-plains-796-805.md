### Changed
- The Review gate asks for a review of the PR's own head, whatever its size, when the PR is a revert or touches the Plains netcode (`usePlainsRoom.ts`, `shared/plains*.ts`, `plains-server/`). A review of an earlier commit no longer covers it. No app or Convex code changed.
- Agent docs carry the retro on the Plains PRs #796 to #805 (`docs/retros/2026-12-07-plains-prs-796-805.md`), and `scripts/plains-perf.mjs` measures the Plains room, hit timing, web and simulator CPU.
