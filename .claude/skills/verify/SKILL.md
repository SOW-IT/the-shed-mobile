---
name: verify
description: >-
  Check a branch of The Shed Mobile the way a reviewer would, with one
  command: lint, typecheck and unit tests, then each affected screen on web
  (Playwright) and the iOS Simulator (Maestro) against a throwaway local
  Convex backend, with before and after screenshots. Use before opening or
  updating a PR, after each round of review fixes, or when asked to verify,
  screenshot or smoke-test a change.
---

# Verify a change

`docs/verification.md` is the reference: tiers, feature map, setup and
teardown, artifacts. This skill is the procedure.

## 1. Read the plan

```bash
node scripts/verify.mjs --dry-run
```

It prints the tier (`static`, `scoped`, `full` or `blocked`), the files that
chose it and every step it will run. Read it before running anything.

On a PR branch a `scoped` run is the after pass only, on web, plus iOS when
one of the areas has an iOS check or the diff touches native or touch code;
the plan says which. A `full` run (a core change, `--full`, or on `main`) is
before and after, web and iOS. A core change prints "core change: use
--full" and runs everything by itself.

**CI runs the web half.** On every PR, the check "Verify web (area checks,
before and after)" runs the touched areas' web checks and renders their
routes before and after on GitHub's runners (`docs/verification.md`, "Verify
web in CI"). So:

- plan says **web only**: don't run it here. Push, wait for Verify web to
  pass on the head (`node scripts/pr-status.mjs <number>` names the run),
  download its screenshots (`gh run download <run id> -D .verify/ci`), look
  at them (step 4), and cite the run in the PR.
- plan says **web and iOS**: run the simulator half here with
  `node scripts/verify.mjs --no-web`; the web half is CI's.
- Run the web half here only to debug a failing check, or when you want
  before and after screenshots published for the PR body (`--before
  --publish`).

## 2. If it says `blocked`, fix the map

`blocked` means a changed file matches no rule in
`scripts/verify/feature-map.json`. Classify each listed file. Don't use
`--unattended` to get past it.

| The file… | Put it in |
| --- | --- |
| belongs to a screen or feature the map already has | that area's `files` |
| is a new screen or feature | a new area with its `routes` (seed holes like `{eventId}` come from `scripts/sweep-seed.mjs`) |
| changes navigation, auth, schema, the design system, deps or native config | `core` |
| changes nothing a person sees (docs, tooling, ops scripts, tests) | `static` |
| is billing or plans | an area with `"unitOnly": true` |

Commit the map change with the work, rerun `--dry-run`, and list each map
addition in the PR report. `npx vitest run scripts/lib/verifyPlan.test.mjs`
fails while any tracked file is unmapped, so CI catches a map that fell
behind.

## 3. Run it

```bash
node scripts/verify.mjs --publish
```

- It exits non-zero when any step fails. Every step and every check runs
  even after one fails, so one run lists everything that's wrong. Read
  `summary.md` and the logs under `.verify/artifacts/<branch>/logs/`, fix the
  cause and rerun. A failure in a **before** step is a warning: the base is
  broken there, not this branch. `report.json` beside it is the same run as
  data (commit, plan, each step, each check's runs and timings).
- `--publish` pushes the screenshots to the `verification-artifacts` branch,
  with a `README.md` there showing every pair, and writes `screenshots.md`
  (the same rows, for a PR description) and `screenshots-url.txt` (the link to
  the README). Paste the rows for the screens the change touches and link
  the rest. A PR description can't hold all of them.
- Add `--before` for a visible change, so the PR has before and after
  screenshots of the changed screens.
- Other options: `--only <area|/route>`, `--check <a,b>`, `--repeat <n>`, `--full`, `--before` /
  `--no-before`, `--web` / `--no-web`, `--ios` / `--no-ios`,
  `--device <name>`, `--app <path.app>`. Android never runs.
- A new or changed check must pass `--repeat 3` before you call it
  verified: `node scripts/verify.mjs --only <area> --check <name> --repeat 3`.
  A check that passes some runs and fails others is flaky, and fails the run.
  A rerun that happens to pass proves nothing; don't rerun to get green.
- A check that fails on your PR may not be yours: run it with its neighbours
  on `main` as well before blaming your diff (`docs/verification.md`, "Same
  commit, same verdict").
- A check that fails for a reason outside your PR goes in
  `scripts/verify/quarantine.json` (check, platform, owner, reason, since)
  in a PR of its own, with the owner told. It still runs and is reported,
  but doesn't fail the run. `node scripts/verify.mjs --history` shows each
  check's failure and flake rate over the runs on this Mac.
- Never pass `--unattended` from an interactive session. It exists for CI and
  for runs nobody is watching.

## 4. Look at the screenshots

A passing step means no crash screen, no page error and no red box. It
doesn't mean the screen is right. Open every after screenshot for the areas
the diff touches and compare it with its before. Say in the PR what you
looked at.

For a web half that ran in CI, the after, before and diff images are in the
run's `verify-web-screens-*` artifacts and the checks' own screenshots in
`verify-web-checks-*` (`after/web/checks/`). The check's summary lists the
screens that weren't the same: open those first.

## 5. Report

The PR description needs:

- what changed and why, in plain words;
- the `summary.md` step table (tier, reasons, each step and its result);
- the `screenshots.md` table for every screen the change affects;
- feature-map additions, if any;
- when the web half ran in CI: the link to the Verify web run and its head
  commit, in place of a local web table;
- what wasn't verified (interactions the route flows don't drive, such as
  submitting a form), and how you checked them instead.

## Rules

- Only `node scripts/verify.mjs` starts and stops these processes. Never
  `pkill` by name. Other sessions on this Mac run their own Metro, Convex and
  Maestro. `--clean` stops what an earlier run of this script left behind.
- Ports belong to this repo: Convex 3270/3271, Metro 8092, web 8192, or the
  next free ones when another run has those (the `ports` step says which).
  Daniel's Metro on 8081 is not ours. The simulator is `iPhone 17 Pro`
  when it is booted, else an iPhone simulator already booted; `--device <name>`
  or `VERIFY_DEVICE=<name>` picks one (docs/verification.md, step 5).
- Only the iOS steps go one at a time on this Mac. When another worktree's run
  has the simulator, verify says whose it is and waits its turn by itself.
  Web steps and `--no-ios` runs don't wait. Just start it. Don't wait with
  `pgrep`, `ps | grep` or a loop of your own: two `pgrep -f` waiters once
  matched each other's shell text and waited forever. A lock left by a run
  that was killed outright is taken over once its pid has exited.
- To fix a port, set `VERIFY_CONVEX_PORT`, `VERIFY_CONVEX_SITE_PORT`,
  `VERIFY_METRO_PORT` or `VERIFY_WEB_PORT`.
- The backend is local and seeded fresh every run. Don't point a run at the
  shared dev deployment, and never at prod.
- Don't add `npm run verify`. A change to `package.json` scripts changes the
  native fingerprint and stops over-the-air updates until a store build.
