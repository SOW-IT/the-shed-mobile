### Changed

- Verify runs every step and every check even after one fails, so one run reports everything that's wrong: a lint or knip failure no longer skips typecheck, unit tests and screens, and a failing route screen no longer skips that platform's checks.
- Verify writes `report.json` for each run (commit, plan, steps, each check's runs and timings, verdict) and records check results per run in `~/.cache/theshed-verify/history/`.

### Added

- `node scripts/verify.mjs --repeat <n>` runs each check n times in a row and fails a check that passes only some of them (flaky). `--check <a,b>` narrows a run to some checks, and `--history` prints each check's failure and flake rate.
- `scripts/verify/quarantine.json`: a check listed there with an owner and a reason still runs and is reported but doesn't fail the run.
- Verify names a check whose pass took 80% or more of its 5-minute limit, and says when a check timed out.
