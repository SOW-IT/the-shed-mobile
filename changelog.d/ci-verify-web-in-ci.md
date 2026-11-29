### Added
- **CI runs the web half of `verify` for every PR.** A new "Verify web (area checks, before and after)" check runs the touched areas' web checks (`scripts/verify/checks/*.web.mjs`) and renders their routes before and after with the visual verdict, split across jobs that run side by side on GitHub's runners. Its summary lists every check and every screen that changed, and the screenshots, diff images and `report.json` are in the run's artifacts. A PR that changes a check runs it three times in a row; one that changes verify itself runs every web check. `main`'s ruleset doesn't require the check yet.
- **`verify.mjs --skip <static,fingerprint,routes,checks>` and `--route-shard <i/n>`**, which the CI jobs use to split one run.

### Changed
- **A web-only verify no longer has to run on the Mac.** When CI's Verify web check passed on the PR's head, cite that run and look at its screenshots. Local runs stay for iOS (`--no-web`) and for debugging a failing check. `node scripts/pr-status.mjs` says where the check stands.
- **The leaderboard's podium is listed as visual noise.** Its characters cheer in a loop, so two renders of the same code differ; `scripts/verify/visual-noise.json` now names `/games/leaderboard` and its Mystic Man tab, and a before and after pass no longer fails an unrelated PR on them.
