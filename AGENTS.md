# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v58.0.0/ before writing any code.

<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->

## Project

Expo (RN) + Convex; the same TS serves iOS/Android/web. Node 22, npm only.
Commands are in `README.md` / `package.json`. Checks need no backend
(`convex-test` is in-memory): `npx eslint . --max-warnings 0`, `npx knip`,
`npm run typecheck`, `npm run test:coverage`. CI runs the same four with
coverage thresholds, plus `EXPO_OFFLINE=1 npx expo install --check`, the
web sweep, and on PRs the web half of `verify` (not required to merge yet). `npm run lint` (`expo lint`) only covers `src/`, and changing that
script changes the native fingerprint; it moves to the full command with the
next release that needs a store build.

The lint rules and compiler flags encode mistakes that past reviews kept
catching; `docs/agent-retro.md` and the PR that added each rule cite them.
Fix what a rule reports. When a site really is the exception, disable the
rule on that line with a reason after `--`. Hits older than a rule sit in
`eslint-suppressions.json`, which only shrinks: when you fix one, run
`npx eslint . --prune-suppressions` and lower the count in
`scripts/lib/eslintSuppressions.test.mjs`.

Review (CodeRabbit, Greptile, you on someone else's diff) applies
`CODING_STANDARDS.md`: the judgement calls no check can make. Apply its
"Checks that can't pass by accident" to your own new or changed verify
checks before you open the PR: in the Plains PRs #796 to #805, a third of
the review threads were on new checks, each breaking a rule already there.

No formatter runs on this code, and `.prettierignore` turns Prettier off so an
editor's format-on-save can't rewrite a whole file (the music-form merge
reformatted about 20 files it didn't otherwise change). Keep the style of the
file you're editing.

Before working in a feature area, read `CONTEXT-MAP.md` and the glossary for
that context in `docs/context/`, and use its terms in code, copy and PRs.

Submitting a reimbursement request needs a Head for its department, a Finance
Head, and a Budget Manager (Admin → "Other"; picker lists Finance members only).

## Feature workflow

1. **Clarify first** — ask the user about anything unclear (scope, UX, edge
   cases, permissions, data) before implementing. A line that reads two ways
   is unclear: "around 200-300 exp for the 3rd the plains 3 signpost" was
   briefed as one quest when it meant all three, and cost a rework (#798).
   When the user trims one number a formula they approved produced, ask
   whether they mean the formula: #798's 200 to 300 for The Plains 3 cut its
   quest formula's output by 45% and was pinned on that map alone, the
   formula went on to the Beaches, and #806 cut it everywhere the same night.
   Then follow `.claude/skills/create-feature/SKILL.md`.
2. **Verify** — `node scripts/verify.mjs` (the `verify` skill,
   `docs/verification.md`): lint, typecheck and unit tests, then the screens
   of the areas the diff touches, on web, and on the iOS Simulator when an
   area has iOS checks or the diff touches native or touch code. It takes no
   before screenshots unless you pass `--before` (do, for a visible change).
   A core change runs everything by itself; `--full` asks for it. Drive new
   interactions by hand with baguette and Playwright. CI runs the web half
   for every PR (the "Verify web" check), so a web-only plan needs no run on
   this Mac: cite the CI run and look at its screenshots. `--no-web` runs
   the iOS half alone.
3. **Open the PR** per `.claude/skills/create-pr/SKILL.md`, and add a link to a
   Netlify HTML explainer (with before/after screenshots when visible) to the
   PR description.
4. **Shepherd the PR** per `.claude/skills/pr-shepherd/SKILL.md` until CI
   and `verify` are green, and for a big PR (see CodeRabbit reviews below)
   CodeRabbit has reviewed the head with nothing left open, then mark it
   ready. `node scripts/pr-status.mjs <number>` says where it stands.

## Versions and the changelog

PRs never change the version. After each merge, `release-version.yml` gives
`main` its next version (`package.json`, both `package-lock.json` version
lines, `app.json`), turns the merged notes into a `## [x.y.z] - date` section
of `CHANGELOG.md`, and pushes that as `chore(release): x.y.z`. The deploys
(dev and prod Convex, EAS Update, dev web) run from that commit, once per
merge, so phones and the Chat post see the new version.

- Write the PR's notes in a new file, `changelog.d/<branch name, / as ->.md`
  (e.g. `changelog.d/feat-more-eye-shapes.md`), in `CHANGELOG.md`'s voice
  under its headings (`### Added`, `### Removed`, `### Changed`,
  `### Fixed`), with no version heading. A file per PR is what keeps PRs from
  conflicting; never edit `CHANGELOG.md`. A merge with no note gets its title
  as the entry.
- Leave the `package.json`, `package-lock.json` and `app.json` versions
  alone, and keep the version out of the PR title and branch name. The number
  isn't known until the PR merges.
- Patch by default. For a minor or major release (only when the user asks),
  start the note with front matter `---`, `bump: minor` (or `major`), `---`.
  Setting the version by hand in all three files, with its own
  `## [x.y.0] - date` section, still works: a merge that raised the version
  itself keeps it, and any earlier merges it overtook before they were
  numbered (and any notes left in `changelog.d/`) go into its section.
- Two merges close together can share one version. If a release run fails
  (say a `changelog.d` note's front matter is wrong), nothing deploys: fix it
  and rerun the run from Actions; it numbers everything merged since the
  last release.

## CodeRabbit reviews

Automatic CodeRabbit reviews are off. Comment `@coderabbitai review` only
when the PR is **big**:

- more than 300 changed lines in app source or Convex code, not counting
  tests, scripts, docs, config, or pure moves, or
- it touches the Convex schema, data deletion or migration, auth or
  permissions, or push or email notification sending, or
- it touches the release or deploy chain: `release-version.yml`, the Convex
  deploys, the EAS workflows, `deploy-web-dev.yml`, or the scripts they run.
  Two unreviewed deploy PRs needed follow-ups (#616's key check refused the
  real key, fixed in #622; #624 tested every merge twice, fixed in #653).
- it is a revert, or it touches the Plains netcode
  (`src/world/plains/usePlainsRoom.ts`, `shared/plains*.ts`,
  `plains-server/`), whatever its size. These need a review of the head
  itself: a review of an earlier commit doesn't cover them. #805 reverted
  #788 (20 lines in, 232 out), merged 11 minutes after opening with no
  review, and shipped a Mage and Archer push bug that was live from 2.16.15
  (21:46Z) to 2.16.16 (00:10Z), fixed in #807.

Do not request a review on any other PR. A commit that only merges `main`
in cleanly, without conflicts and without `main` changing the same files or
functions as the PR, does not need a new review. Non-big PRs are ready once
CI and `verify` are green and no CodeRabbit threads are left open.

The **Review gate** workflow posts the status `CodeRabbit review (big PRs)`
on every head: `pending` while a big PR has no CodeRabbit or Greptile review
covering it, `success` otherwise. A review covers a later head when the PR
has changed at most 100 diff lines of app, Convex or deploy-chain code since,
none of them in a file of the sensitive areas above: the usual push of review
fixes. More than that, or any change to a sensitive file, needs a new review,
and the status says what changed (#696 took on 628 lines after its last
review and #721 had to turn its Dash renderer off; #716 pushed 67 lines of
`eas-update-legacy.yml` after its review and #742 went back over them). When CodeRabbit's slot is taken, a Greptile
review alone covers a big PR (Daniel, 30 Nov 2026: "if coderabbit is too busy,
just use greptile"). Once Greptile has reviewed the head with its threads
answered, don't wait for CodeRabbit too: the PR merges when CI is green
(Daniel, 7 Dec 2026: "if greptile reviewed, skip coderrabbit and just merge
once ci is green"). Before the gate counted Greptile, #679 was reported BLOCKED
with a clean Greptile review on its head. Don't merge past a pending one:
#590 (608 app lines) and #594 (383) merged with no review while
`pr-status.mjs` said NOT DONE. When
the size rule is wrong for a PR, label it `big` or `not-big` (the same as
`pr-status.mjs --big` / `--not-big`) and say why in the PR.

## Backend and app ship together; old apps keep working

A merge to `main` deploys prod Convex and publishes the update over the air
in one release (`eas-update.yml`): the bundle is exported while Convex
deploys, and published only once that deploy has succeeded. The whole
chain, dev included, waits for the commit to pass `ci` on `main`. If either fails, nothing is published
and phones stay on the last release. So a new
Convex function, schema field or validator value goes in the same PR as the
app code that uses it. (Until 1 Dec 2026 the update went first and the
Convex part had to merge in its own PR first; #643, #649 and #651 broke
that.)

Phones keep an older bundle for days, so a Convex change keeps every
released app working: `CODING_STANDARDS.md`, "Released apps keep working".

## Review retro

The nightly review looks back over the day's merges for what review missed,
per `.claude/skills/review-retro/SKILL.md`: `node scripts/review-retro.mjs
--days 1` lists big PRs merged unreviewed, fix PRs that went back over
another recent PR's lines, and unanswered review threads. `node
scripts/ci-retro.mjs --days 7` is the CI half: runner-minutes by job, the
checks that failed on a commit that also passed them, what reruns cost, and
the files that conflict when `main` is merged into a PR. Patterns become gates (a CI check or lint rule) in one PR. The
first retro (#582 to #666) is how the CodeRabbit section above came about
(#668), with a Backend first check that the joint release has since retired.

## Greptile reviews

Greptile is a second reviewer for big PRs, and it is meant to be manual
only. `.greptile/config.json` sets `"autoReview": []`, and the Greptile
dashboard's own auto-review setting must be off too: the config alone did
not stop a review when #666 opened. A review starts from a PR comment that
mentions `@greptileai` (e.g. `@greptileai review this PR`). Each completed
review spends a credit (`"effort": "base"` is 1; the plan has 150 a cycle,
renewing on the 30th), and a comment that names a higher tier (`plus` is 3,
`apex` is 10) costs more.

- Greptile is asked only for PRs with more than 400 changed app or Convex
  lines (counted as in CodeRabbit reviews above), and for any PR the Review
  gate holds for a review of its head (a revert, the Plains netcode). Once
  Greptile has reviewed the head and its threads are answered, the PR doesn't
  wait for CodeRabbit (Daniel, 7 Dec 2026), unless Daniel names the PR. Ask
  CodeRabbit as well on the largest PRs only when its slot is free: where
  both read a PR (#798, #799), it found five issues Greptile missed.
- When the orchestrator runs the agents, only it asks either reviewer. An
  agent never comments `@greptileai` or `@coderabbitai`: it says it is ready
  for review and waits.
- Greptile reads the config from the PR's branch, so a branch cut from `main`
  before the file existed doesn't have it. Merge `main` in first.
- Treat its threads like CodeRabbit's: fix or answer each, then resolve it.
  `node scripts/pr-status.mjs` counts open Greptile threads as well, but it
  can't tell whether a big PR has had its Greptile review. Check that
  yourself before marking the PR ready.

## Database bandwidth

Database bandwidth (the bytes functions and exports read from the database)
is the Convex usage this app goes over first (3.25 GB on production from 4 to
30 Nov 2026), so:

- Each `npx convex export --prod` reads the whole production database (about
  10.5 MiB, Nov 2026). The weekly `convex-backup.yml` is the only scheduled
  export. Don't export production by hand, or run the `convex-backup` or
  `convex-migrate-rehearse` drills against it, unless asked.
- How to keep a query's reads down: `CODING_STANDARDS.md`, "Convex reads".
  `convex/bandwidthReadCost.test.ts` and `convex/memberReadCost.test.ts` pin
  the busiest ones.

## This Mac

- `.env.local` points at the shared Convex **dev** deployment
  (`successful-lynx-56`). Don't use `CONVEX_AGENT_MODE=anonymous` unless the
  user wants an isolated empty backend — it replaces `.env.local`.
- Metro on `http://localhost:8081` — confirm it serves the **current
  worktree**. Never check anything out in the main clone
  (`~/GitHub/the-shed-mobile`): read `main` with `git show origin/main:<path>`
  or from your own worktree. Worktrees live under `~/GitHub/worktrees/`.
- iOS Simulator app `au.org.sow.theshed`: drive with **baguette** (not `idb`).
- `NETLIFY_AUTH_TOKEN` is in `~/.hermes/.env`.
- Sign-in: Google OAuth, or the dev-only `e2e-auth` bypass when
  `E2E_AUTH_ENABLED` is set (README → Tests). Never enable on prod.
