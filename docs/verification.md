# Verifying a change

Daniel confirmed the unmapped-file rule, the platforms and the billing rule
on 2026-11-20. The runtimes below are measured where marked.

One command checks a branch the way a reviewer would. It checks only what the
diff can break, and takes screenshots of every screen it opens (before and
after for full runs or with `--before`):

```bash
node scripts/verify.mjs            # scoped to git diff against origin/main
node scripts/verify.mjs --dry-run  # print the plan and stop
node scripts/verify.mjs --before   # add before screenshots from the base
node scripts/verify.mjs --full     # everything, whatever the diff
node scripts/verify.mjs --only calendar      # one area of the feature map
node scripts/verify.mjs --only world --check mahjong --repeat 5  # one check, five times in a row
node scripts/verify.mjs --history  # each check's failure and flake rate on this Mac
```

The web half also runs on GitHub for every PR ("Verify web in CI" below), so
a web-only plan needs no run on this Mac.

### What a run covers by default

| Where | Before pass | Web | iOS |
| --- | --- | --- | --- |
| a PR branch, `scoped` tier | no (`--before`) | yes | when an area in the plan has an iOS check (`scripts/verify/checks/<name>.ios.yaml`) or the diff touches native or touch code |
| a PR branch, `full` tier (core change, `--full`, unmapped files unattended) | yes | yes | yes |
| `main` (or CI on `main`) | yes | yes | yes |

Native or touch code is a changed file matching the map's `nativeFiles`
(`*.native.tsx`, `*.ios.tsx`, …), or a changed line that uses gesture
handler, `PanResponder`, `onTouch*`, `Platform.OS === "ios"` or haptics
(`touchesNativeCode` in `scripts/lib/verifyPlan.mjs`). `--only /route` takes
its iOS default from the areas that list that route. `--before`/`--no-before`,
`--web`/`--no-web` and `--ios`/`--no-ios` override any default. The plan
prints why it picked each platform, and `plan.json` keeps it under `coverage`.

It exits non-zero if any step fails. Every step runs even after an earlier
one fails, unless it needs what the failed step makes: a lint failure still
runs knip, typecheck, the unit tests and the screens, but a backend that
didn't start skips that phase's screens (the summary lists them as not run). Two kinds of step only warn and never
fail the run: the native fingerprint check (a changed fingerprint, or one
that couldn't be worked out), and the **before** passes on the base (its
local backend, web and iOS). Anything else about the base, such as
checking it out or reading its seed, still fails the run.
A zero exit doesn't mean the fingerprint is unchanged, so read the summary.
The agent skill that drives it is
`.claude/skills/verify/SKILL.md`.

`npm run verify` doesn't exist on purpose. The app's runtime version is its
native fingerprint, and the fingerprint hashes `package.json` → `scripts` and
the root `.gitignore`. Changing either one means phones stop getting
over-the-air updates until the next store build. Add the alias in a release
that already needs a store build.

## How a run is scoped

`scripts/verify/feature-map.json` maps file globs to **areas**. Each area
lists the web routes and iOS routes that show it. The diff (`git diff
--name-only <merge-base>`, plus uncommitted and untracked files) picks one of
three tiers:

| Tier | When | What runs |
| --- | --- | --- |
| **static** | every changed file matches `static` (docs, skills, lint config, CI workflows, tests only) | lint, typecheck, unit tests |
| **scoped** | every code file belongs to an area | lint, typecheck, `vitest related` on the changed files, then each matched area's routes plus the smoke routes, after only, on web (and iOS when an area has iOS checks or the diff touches native or touch code) |
| **full** | any file matches `core` (navigation, auth, schema, design system, deps, native config), or `--full` | lint, typecheck, all unit tests with coverage, every route before and after, on web (four roles) and iOS |

Full runs cover iOS and web; scoped runs cover web, and iOS when the plan
says so. Android never runs unless someone asks for it.

**One game, not every game.** Each arcade game and the Café tables have an
area of their own (`games-hop`, `games-chase`, `games-cafe` and so on) with
`"narrows": ["games"]`: a file in a game's area opens that game's routes and
checks only, instead of the whole `games` area. `games` keeps the hub, the
leaderboard and each game's first screen, and still takes every games file no
game claims (a shared component, a new game's first files). Before this split
`games` had 97 routes and 16 checks, so every games PR opened about 640
screens in 6 shards plus 4 or 5 check jobs, against GitHub's 20 jobs at once.
A new game adds its own area the same way. `main`'s sweep and the nightly run
still open every screen.

**The Plains, not the whole World.** The `plains` area narrows `world` the
same way: a change to `src/world/plains/**`, `shared/plains*.ts`,
`convex/plains*.ts`, `plains-server/**` or the Plains art in
`assets/images/plains/**` runs the Plains checks and the World checks that
go through the Plains (the map, the person card, the fountain, Wilfred's
potions), not all of the World's. The art was core with the rest of
`assets/**` until 8 Dec 2026, so a PR adding a monster's sprites ran every
check in the app; the app's icons, splash, fonts and sounds still are. On
7 Dec, 16 Plains PRs ran 8 or 9 jobs a push for 44 checks (16 to 18 when
they added art), and about half the checks had nothing to do with the
Plains. Run through the new map, the same pushes need a third fewer jobs.
A World change still runs every World check, the Plains ones included.

**A Plains check needs no line in the map.** Both areas carry
`"checkPrefixes": ["plains-"]`: every check file named `plains-*` is theirs,
after the checks each one lists, by name
(`scripts/lib/verifyPlan.mjs`, `withPrefixedChecks`). So a PR that adds
`scripts/verify/checks/plains-<name>.web.mjs` doesn't edit
`feature-map.json`, and a `ci` test fails if one is listed there as well.
Until 15 Dec 2026 each new check was added to both areas' lists, one line of
1,436 and one of 1,952 characters: from 8 to 15 Dec, 28 of the 41 merges
that changed the map changed only those names, and they were why the map
conflicted in 28 of the 67 merges of `main` into a PR that had conflicts
(12 of those merges conflicted nowhere else). The two lists had drifted as
well: `plains-kill-quest` and `plains-skills-hud` were in the World's and
not the Plains', so no Plains PR ran them. A check with another name is
still listed under its area's `checks`.

**Convex's list of functions** (`convex/_generated/api.d.ts`) is static. It is
types only and changes when a Convex file is added, renamed or removed, and
that file is in the diff to decide. The other generated files are core: they
run in the app and on the server.

**A schema that only adds.** `convex/schema.ts` is core, but a change to it
that only adds (a table, an optional field, a union member, an index) is
planned by the Convex files that name the tables it adds to, as if they had
changed: `plainsProfiles` opens the Plains and the profile, not every screen.
The plan loads both schemas and compares them (`scripts/lib/schemaDiff.mjs`).
It still runs everything when:

- a table, field or index is gone or changed, or a new field is required;
- a core file uses the table (`users`, say);
- no file that opens a screen names the table;
- a table only gained an index and nothing else in the diff uses that table;
- the schema's text changed and its tables didn't, or `...authTables` was
  added, removed, moved or used in any other way;
- a schema can't be loaded or holds something that can't be compared (a
  function, say), or, for a run on this Mac, `convex/` or
  `shared/` has uncommitted changes.

The plan's summary says which of these it was. The rest of the diff is
planned as always.

**Convex's schedule** (`convex/crons.ts`) has an area of its own with no
routes, so a change to it alone opens the smoke screens. The backend they open
on refuses a schedule it can't read. Nothing checks that a job runs at the
right time or with the right arguments. A job's own code is another file, and
that file decides what else runs.

**Billing and plans** (RevenueCat, subscriptions): unit tests only. The plan
output says so whenever a billing file is in the diff. The app has no billing
code today. A future billing area goes in the map with `"unitOnly": true`.

**Unmapped files.** A changed file that matches no rule in the map stops the
run before anything starts, and the script lists those files. Whoever is
running it, usually an agent, classifies each one:

- it belongs to an existing area: add the glob to that area;
- it is a new area: add the area with its routes, and its tests if it has any;
- it is core: add it to `core`;
- it changes nothing a person sees: add it to `static`.

The map change goes in the same branch, and the PR report lists it. Then
rerun `verify`, which picks the tier from the updated map. Unattended runs
(`--unattended`, or `CI` set) can't edit the map. They run the full tier and
report the unmapped files, so the map gets fixed afterwards.

**One name to a line, sorted.** Every list in the map keeps one name to a
line, in sorted order: run `node scripts/feature-map-tidy.mjs` after editing
it, and a unit test fails until you do. Two PRs adding to the same area then
add lines in different places and git merges them. After #963, 9 merges of
`main` into a PR from 9 to 16 Dec 2026 still conflicted in the map (8 of them
nowhere else); replayed in this layout, 7 of those 8 merge by themselves,
each to what was resolved by hand.

Before running anything, the script prints the tier, the files that decided
it, and the exact steps.

Whenever screens are opened (the scoped and full tiers), the **smoke** routes
run on web and iOS too: the app launches and the signed-out landing page
(People, while Home is hidden) renders.

CI's **Web sweep** job (`.github/workflows/ci.yml`) uses the same feature map
on pull requests (`scripts/sweep-plan.mjs`): static-only PRs skip Playwright,
local Convex and Expo (unless sweep or CI tooling itself changed), area PRs
sweep smoke plus the matched area's routes across all four roles, and core or
unmapped changes sweep every screen, as does the run on `main` twice a day.
The plan also splits the screens across up to six parallel jobs
(`MAX_SHARDS` in `scripts/lib/sweepShards.mjs`, the same limit as Verify
web's screen jobs). On a full sweep, `node scripts/sweep.mjs --shard 2/6`
opens the same screens as CI's second shard. A scoped PR sweep can use fewer
shards and only some routes: to repeat one of its shards, pass the same
`--routes` and shard total as the job's "Sweep screens" step (the "Plan web
sweep and verify" job's summary lists both).

On most pull requests the sweep's own jobs don't run: Verify web's screen
jobs open the same routes, their after pass as all four roles
(`--all-roles`), and stand in for them, and the Web sweep check passes when each of those jobs' after pass did
(`node scripts/verify-ci.mjs sweep`, see "Verify web in CI"). The sweep's
jobs still run on a PR that changes the sweep's own scripts (it then sweeps
every screen, more than Verify web renders), in the merge queue and in the
twice-daily run on `main`.

### When a screen counts as ready

The sweep gives a screen 15 s to be ready: something drawn, no spinner, and
its words the same for a second (`scripts/lib/sweepSettle.mjs`). Time Metro
spends building a file the screen asked for isn't counted, up to a minute a
screen, and neither is time the page was too busy to answer, up to 45 s: on a
slow runner the World needs 12 s and more just to start. A screen that isn't
ready fails with the reason: the spinner, or the words that last changed.

The World has other people in it, so signed in, its own panels and controls
have to hold still, not its words: the stage with everyone's names, the chat
log, the number of people and the ping are left out (`OTHERS_IN_THE_WORLD`).
It also has to have loaded: your character is in it, and neither "Opening the
Garden…" nor an error stands in the chat log.

### Tap targets

On every screen it opens, the sweep (CI's and verify's) also resizes to
390×844 and measures everything you can tap: links, buttons, form controls,
ARIA widget roles, anything in the tab order, and elements React gave a click
or press handler (`scripts/lib/tapTargets.mjs`). A target under 44×44 fails
the screen, listed as `small tap target: 24×26 button "Notifications"`.
react-native-web ignores `hitSlop`, so on the web the element's own box is the
whole target. Give it a 44pt box (a transparent wrapper with negative margins
keeps the look, as the header's back and bell buttons do), and keep `hitSlop`
for native.

Elements that let clicks through (`pointerEvents: "none"`), hidden ones
(`aria-hidden`, `visibility: hidden`) and a link that wraps a button of the
same size (counted once) aren't measured. Only what is on the screen when it
loads is measured: sheets, menus and panels that open on a tap are not.

A target that has to stay small goes in `scripts/verify/tap-targets-allow.json`
with the reason. Each entry has a `reason` and one of `label` (the exact
accessible label, text or test id) or `pattern` (a regex), and can narrow it
with `routes` (feature-map route templates) and `role`:

```json
[{ "label": "Terms", "routes": ["/"], "role": "a", "reason": "An inline link in a sentence (WCAG 2.5.8 exempts inline targets)." }]
```

A small target found on a screen fails the sweep, so a PR that adds one fails
the Web sweep check.

## Verify web in CI

On every pull request, GitHub's runners run the web half of `verify`, so a
web-only run doesn't have to happen on this Mac. It's the check **"Verify web
(area checks, before and after)"** in `.github/workflows/ci.yml`, next to
`ci` and the Web sweep:

1. **Plan web sweep and verify** (`node scripts/verify-ci.mjs plan`,
   `scripts/lib/verifyCi.mjs`) reads the diff with the same feature map and
   splits the work into jobs. Its summary lists each job and the arguments it
   passes to `verify.mjs`.
2. **Verify shard (…)** jobs run side by side, each one
   `node scripts/verify.mjs --base HEAD^1 --no-ios …` on the PR merged with
   its base, against its own local backend:
   - Every job opens a **build** of the web app (`--built`), made as the live
     site's is, not Metro: about 2.5 s a screen instead of 7 to 9.5 (25 Dec
     2026). A build has no React development warnings; the Web sweep on
     `main` still runs on Metro and fails on them.
   - *screens* jobs render the touched areas' routes **before** (the base)
     **and after**, and judge each pair (see "Visual verdicts"). A core change
     has no before pass: every screen may differ after one, so the pair could
     never fail, and its four roles open side by side. When those
     routes are every route the Web sweep would open (any PR that doesn't
     change the sweep's own scripts), the after pass opens them as all four
     roles (`--all-roles`) and is the PR's sweep: the sweep's own jobs don't
     run. When the seed's own rows changed, any screen may move, so jobs of
     their own (*every screen*) open every route after only and are the
     sweep. The before pass stays signed out and admin, and the after-only
     roles' screens are "new". A route opens 6
     times instead of 8 (2 before, 2 after, 4 in the sweep). The signed-out
     screens open side by side with the signed-in ones, in a browser context
     of their own (`scripts/sweep.mjs`), so a job's length is its signed-in
     screens. The routes are sliced across up to eight jobs of about two and
     a half minutes of those (`--route-shard i/n`), a
     screen landing in the same job whichever roles a pass opens.
   - *checks* jobs run the touched areas' web checks
     (`scripts/verify/checks/<name>.web.mjs`). A job runs two sets of them
     side by side (`--lanes 2`), each set on its own backend, Plains room and
     web server, from one build. The second backend starts from a copy of the
     first's files, so the functions and the seed go in once. They are dealt
     into sets of a little under three minutes, so a job ends in about five (a
     full run fills the cap of eight jobs, with sets of about five and a half
     minutes), the longest first, by each
     check's median time on CI (`CHECK_SECONDS`, refreshed with
     `node scripts/check-seconds.mjs --days 3 --write`). Up to eight jobs:
     GitHub runs 20 of our jobs at once and a full run has about 22, so more
     would queue (21 Dec 2026).
   - A PR that changes a check's own file runs that check three times in a
     row (`--repeat 3`) in jobs of its own, whatever else the diff touches.
   - A PR that changes verify itself (`VERIFY_TOOLING` in
     `scripts/lib/verifyCi.mjs`: `verify.mjs`, the sweep, the seed, `ci.yml`
     and their libraries) runs every web check, and renders the `home` area
     before and after. The seed (`scripts/lib/sweepSeedData.mjs`) counts only
     when it changes something a check already had: a change that only adds
     fighters or wallets, for people no check uses yet, runs the Plains'
     checks and the diff's own. The plan loads both
     seeds and compares what they give (`scripts/lib/seedDiff.mjs`); a row
     changed, or added where everybody sees it (a score, a notice, someone on
     staff), or a seed it can't load, still runs everything.
   - A core change runs every route and every web check but most of the
     Plains': of those it runs the few in `CORE_PLAINS_CHECKS`
     (`scripts/lib/verifyCi.mjs`), which between them open the map, fight, use
     a skill, chat, join a party and change gear. The Plains had 76 of the 151
     checks and over half their time (26 Dec 2026). All of them still run when
     the PR also changes a Plains or World file or verify's own code, changes
     the schema by more than adding, deletes a core or unmapped Convex file, or
     has a file no rule matches. A fault that only one of the
     others shows is found by `main`'s twice-daily run, about 12 hours after
     the merge at most.
   - A diff that opens no screens, changes no check and doesn't touch
     verify's own code runs nothing, and the check passes straight away.
3. **Verify web (area checks, before and after)** merges each job's
   `report.json` (`node scripts/verify-ci.mjs summary`) and passes only when
   every planned job passed. Its job summary lists each job, each check with
   its runs and why it failed, and every screen that wasn't the same.

**Every check runs on `main` twice a day**, at 05:23 and 17:23 UTC beside the full sweep
(`node scripts/verify-ci.mjs plan --every-check`), and a failure posts to
Google Chat, naming the check or screen and why. Only there, a check or screen
that failed gets one more try at the end of its job (`--second-try`,
`sweep.mjs --second-look`), and only when few did: up to three checks of a set,
six screens of a job. What passes then doesn't fail the run or post to chat; it
is a warning on the run's page and is listed as flaky in its summary, with why
it failed the first time. On a pull request a flaky check still fails.

The jobs leave out lint, knip, typecheck and the unit tests (`--skip
static`): the `ci` check runs all of them. The Web sweep still opens the same
routes as all four roles and audits their tap targets.

**Artifacts** (kept 7 days): `verify-web-<job>-attempt-<n>` (`n` is the
run attempt, so a rerun job leaves its own and the summary reads the newest:
under one name, a rerun's passing report and the failed one it replaced
were both in the run, and Verify web read the failed one on 6 of 34 reruns,
8 to 11 Dec 2026) has what a local run leaves
in `.verify/artifacts/<branch>/` (`report.json`, `summary.md`, `plan.json`,
`before/web`, `after/web`, `diff/web`, the checks' screenshots under
`after/web/checks`, and `logs/`), and `verify-web-report` has the merged
`report.json` and `summary.md`.

```bash
node scripts/pr-status.mjs <number>          # says whether Verify web passed on the head, with the run
gh run download <run id> -D .verify/ci       # every job's screenshots, diff images, logs and reports
gh run view <run id>                         # each job's result; the summary is on the run's page
```

**It isn't a required check yet.** `main`'s ruleset still requires only `ci`
and the Web sweep, so a failing Verify web shows red on the PR but doesn't
block the merge queue (it doesn't run there, and on `main` only twice a day). It stays that way
until it has a record: it's new, its before and after pass fails on a screen
that changed where the diff can't reach, and "Still open" below lists screens
that still differ between two renders of the same code. Once it has been
green on unrelated PRs for a couple of weeks, add it to the ruleset. Treat a
red one as a failure all the same: fix the cause, or quarantine a check that
is broken for another reason (`scripts/verify/quarantine.json`).

### When a local run is still needed

| The plan (`node scripts/verify.mjs --dry-run`) says | Do |
| --- | --- |
| web only | Nothing here. Wait for Verify web to pass on the head, open its screenshots, and cite the run in the PR. |
| web and iOS | `node scripts/verify.mjs --no-web` here for the simulator half; the web half is CI's. |
| static | Nothing to open; CI's `ci` check covers it. |

Run the web half locally to debug a failing check (`--only <area> --check
<name>`), or for before and after screenshots to paste into a PR body
(`--before --publish`), not to prove a PR.

### Repeating a CI job locally

Each job's arguments are in the plan job's summary. `--skip` takes any of
`static` (lint, knip, typecheck, unit tests), `fingerprint`, `routes` (the
route screens; the checks still run, without `--built` after one signed-out
screen to let Metro build the bundle) and `checks`. `--skip routes` and `--route-shard` are for
web runs (`--no-ios`): the iOS checks start from the route flow's sign-in.

```bash
node scripts/verify.mjs --no-ios --built --full --no-before --skip static,fingerprint,routes --check mahjong
node scripts/verify.mjs --no-ios --built --before --skip static,checks --route-shard 1/2
```

In CI Metro's cache isn't cleared (`VERIFY_KEEP_METRO_CACHE=1`). A build starts
from the one that `main`'s sweep saves once a day (`WEB_BUILD_CACHE`,
`scripts/ci-web-cache.mjs`), so only files changed since are read again. The
sweep's own is no use to a build, whose files Metro keeps apart. A local run
starts Metro with a cleared cache in a `$TMPDIR` of its own.

## Same commit, same verdict

A check that passes on one run and fails on the next, with nothing changed,
is a broken check. Verify treats it as one:

- `--repeat <n>` runs each check of the after pass n times in a row. A
  check that passes some of them and fails others is **flaky**, and fails
  the run like a failure (`scripts/lib/verifyChecks.mjs`). The runs are
  back to back on purpose: a check that leaves state behind (mahjong once
  left the admin seated, and the World checks after it opened into the
  game) fails its own second run. `--check <a,b>` narrows a run to some of
  the planned areas' checks, so measuring one check stays short. A new or
  changed check passes `--repeat 3` before it counts as verified.
- When a check fails on a PR, find out whose it is before fixing anything.
  Run it together with the checks that share its backend
  (`--check a,b,c --repeat n`) on the branch and on `main`, and compare the
  failure rates: #798's red Verify web came from #800's `plains-player-hp`,
  which failed 10 of 40 runs on `main`. Open the screenshot of the run
  before the failing one, since a check can fail on what the previous run
  left behind. Three passes say little about a check in a live room with
  random monsters: one that fails 1 run in 4 passes three in a row about
  four times in ten, so measure such a check over many runs.
- A pass that takes 80% or more of the 300 s limit is named in the summary
  as near the limit: the next slow run times it out (backyard-chat on iOS
  ran 287 to 294 s on 28 Nov). A check that hits the limit says it timed out.
- CI has no `--history`, so `node scripts/ci-retro.mjs --days 7` reads it
  back from GitHub: each check that failed in a Verify web job, on how many
  branches, and how often the same commit also passed it (a rerun of the job
  went green, or some of its three runs in a row did). From 8 to 15 Dec 2026
  that was 43 checks, 168 failed jobs and 64 reruns, 51 of them green. Read why a check failed
  before calling it a flake: four that month were the game (#899, #915,
  #919, #922).
- `scripts/verify/quarantine.json` lists checks that run and are reported
  but don't fail the run, each with its platform, an owner, a reason and the
  date it went in. There is no rerun-until-green: the only way past a broken
  check is to fix it or quarantine it, by name, in a reviewed PR. A unit
  test fails when an entry names a check that doesn't exist. An entry with
  `"firstRunCounts": true` lets off only the runs after the first: a check
  that can't run twice on one backend (coins-rewin) still fails the job
  when its first run fails, so a real break can't hide behind it (#988).
- Every run writes `report.json` (the commit, whether the tree had
  uncommitted changes, the plan, each step's status and time, each check's
  runs with their timings and failure reasons, and the verdict), and a copy
  of the check results to `~/.cache/theshed-verify/history/`, one file per
  run. `--history` reads them back: per check and platform, how often it
  failed and on how many commits it both passed and failed. Only runs of a
  clean tree count towards that, since the same commit with different
  results is flakiness, not a change.

The inputs are pinned too, so a rerun sees the same screens:

- Every page the sweep and the web checks open reads the clock in
  `Australia/Sydney`, in `en-AU` (`scripts/lib/pinnedBrowser.mjs`), whatever
  the machine is set to. CI runs in UTC and this Mac in Sydney, so the same
  screen used to show different times and dates on each. A lint rule fails
  a `newPage` or `newContext` without `...PINNED`.
- The seed leaves the same backend every time (`scripts/sweep-seed.mjs`,
  "What the seed loads" below). It empties every table first, so seeding a
  backend twice leaves what seeding it once did, and its rows come from one
  instant (`SWEEP_NOW`, else the top of the next hour) with no other clock
  and nothing random (`scripts/lib/sweepSeedData.mjs`; a unit test fails a
  `Date.now()` or `Math.random()` there).
- Verify's and the CI sweep's local backends set `VERIFY_RANDOM_SEED`, and
  mahjong deals from it (`dealRandom` in `convex/mahjong.ts`): the same
  table's hand has the same dice, wall and tiles every run, so the mahjong
  check meets the same claims every time. Nothing else sets it, and without
  it the deal is random as before.
- Fixed waits (`page.waitForTimeout`) in the web checks may only go down.
  `scripts/verify/sleep-budget.json` holds each check's count, and
  `scripts/lib/checkSleeps.test.mjs` fails a check that has more, or fewer
  without its budget lowered. A new check starts at 0: wait for a state (a
  test id showing, `waitForFunction`, a response) instead. Maestro checks
  already wait on state (`extendedWaitUntil`, `waitForAnimationToEnd`).

### What the seed loads

A screen with nothing in it proves little: the devotionals invite sheet
never opened on iOS because there was no group to invite to, and Possible
duplicates was only ever seen empty. The seed gives each of these something
real:

| Screen | What's there |
| --- | --- |
| Devotionals → Groups, `/devotionals/groups/{devotionalGroupId}` | "Sweep morning devotions": the admin owns it, the Head, Abel and Bree are in it from its first day, the leader and Cody are invited (the leader sees the invite card and a notification). A week of devotionals from different books, one day of two passages (`{devotionalMultiDate}`), and nothing today, so today lists who hasn't. |
| Invite Members | Dara, Eli and Fern can be invited; the members and invitees are listed as already there. |
| `/attendance/merges` | Two people on staff who look like a member (the same name; a shortened first name), and two pairs of members of the same name. |
| The World's notice board | Three notices. |
| The admin's backyard | Six plots: lettuce ready to pick, a carrot on its first day, a thirsty tomato, a wilted strawberry. A coop with a hen (an egg laid on the ground) and a chick, a barn with a calf and a grown cow (milk ready). |
| The admin's home | One of each seat (as before). |

Three rules keep it the same on every run:

- **Rows that are plain data go in one import**
  (`bulkRows` in `scripts/lib/sweepSeedData.mjs`); what needs the app's rules
  (an event, a request, a group's id, an invitation) goes through the app's
  own mutations, in a fixed order.
- **Nothing depends on a random id.** The app lists a pair of possible
  duplicates in the order of the two members' ids, so a pair of different
  names would swap sides from one seed to the next. The seeded pairs are two
  members of the same name for that reason.
- **Nothing is watered, fed or logged on the seed's own day**, so what a
  screen shows doesn't turn on the hour the seed ran in. It still turns over
  at midnight in Sydney, like the dates under "Still open".

A check that changes seeded data puts it back before it ends (the invite
check cancels the invitation it sends, the home check restores the room), so
`--repeat` and the checks after it start from the seed.

Each Plains check signs in as its own seeded fighter (a `*_PERSON` constant in
`scripts/lib/sweepSeedData.mjs`), and `sweepSeedData.test.mjs` fails when two
checks share one. That test only sees one branch: two PRs open at once can
each pick the same free person and both pass until the second merges (#800
and #801 both took person 34). Before picking, look at what open PRs add to
`sweepSeedData.mjs` (the `sweepSeedData.mjs` hunk of `gh pr diff <n>`), and
when briefing agents in parallel, give each one its person.

The seed refuses any backend that isn't on this machine
(`scripts/lib/seedTarget.mjs`): it reads the same settings the Convex CLI
would, and stops unless they name a local backend. It can't empty the shared
dev deployment by mistake.

No mahjong table is seeded. A table belongs to a Café room and needs someone
sitting at it; one with only bots is cleared after two minutes
(`ABANDON_MS`). The mahjong check builds its own.

## Visual verdicts

When a run takes before screenshots (`--before`, full runs, `main`), a
`visual diff` step compares each before screenshot with its after, pixel by
pixel (`scripts/lib/imageDiff.mjs`). A pixel counts as changed when its
colour moved by more than 0.1 in YIQ space, the measure pixelmatch uses, so
encoder noise and anti-aliasing don't count. A screen counts as changed when
more than 0.1% of its pixels did. `scripts/lib/visualVerdict.mjs` then judges
each pair:

| Verdict | When | Fails the run |
| --- | --- | --- |
| same | 0.1% of pixels or fewer changed | no |
| changed | more, on a screen of an area the diff touches, or any screen for a core change | no: open its diff image and say in the PR that it's what you meant |
| unexpected | more, on a screen of no area the diff touches | yes |
| noisy | more, on a route listed in `scripts/verify/visual-noise.json` with why (one that shows the time) | no |
| new, gone | the screen is only after, or only before | no |

Each changed screen gets `diff/<platform>/<screen>.png`, the after screen
faded with every changed pixel in red. `report.json` lists every pair under
`screens`, `summary.md` lists those that weren't the same, and `--publish`
adds the diff images as a fourth column.

The baseline is the merge base, rendered fresh in the same run from the same
seed and the same frozen status bar. Nobody can edit it to make a diff pass,
and it moves only when `main` does. A route goes in `visual-noise.json` only
when two renders of the same code differ (measured, not guessed), and a unit
test fails an entry for a route the map doesn't have.

## Setup and teardown

Everything a run starts lives under `.verify/`, which ignores itself
(`.verify/.gitignore` is `*`). The run:

1. Clears whatever a crashed earlier run left behind. It kills the PIDs
   recorded in `.verify/pids/` and nothing else. Daniel's Metro on 8081 is
   never touched. Then it runs lint, knip, typecheck and unit tests, which
   share nothing with other worktrees.
   Before the first screen step it reserves its ports (see "Runs at the same
   time" below). It takes the simulator lock only for each phase's iOS steps.
2. Starts a fresh local Convex backend from the binary the Convex CLI caches
   (`~/.cache/convex/binaries`), on ports 3270/3271 or the next free ones, with its database in
   `.verify/run/<before|after>/convex/`. It doesn't read `.env.local`, so the shared
   dev deployment is never used. The Convex CLI writes the local backend's URLs
   into `.env.local` when it pushes, so verify puts that file back as it was.
3. Pushes the functions, sets JWT keys and `E2E_AUTH_*`, and seeds the sweep
   data (`scripts/sweep-seed.mjs`, "What the seed loads" above). Everything
   is seeded around the top of the next hour, the same instant for both
   phases, so times read the same in before and after and in a rerun within
   the hour. It also sets `PLAINS_SERVER_SECRET` and starts the Plains map
   room (`plains-server/`, `npx wrangler@4.164.0 dev`, so the first run
   fetches wrangler) on 8794 or the next free port, pointed at the local
   backend's site, with its state in the same work folder.
4. Serves the web app on 8192 and Metro for iOS on 8092 (or the next free
   ports), both pointed at the local backend and the local Plains room. Both Expo servers get a
   `$TMPDIR` of their own for the checkout (`theshed-verify-tmp-<hash>`), because
   Metro caches there and `--clear` empties the whole folder.
5. Picks the simulator: the one `--device <name>` or `VERIFY_DEVICE` names;
   else `iPhone 17 Pro` when it is booted; else an iPhone simulator that is
   already booted (so a run doesn't boot a second one on this Mac); else
   `iPhone 17 Pro`. It logs which and why
   (`scripts/lib/simulatorPick.mjs`). Boots it and waits until it can launch
   apps. Then it terminates the app, empties its data
   container, marks the dev menu as already seen, and opens the app in the
   dev client against Metro. Before that it approves the app's two link
   schemes, as tapping Open on iOS's "Open in “The SHED”?" alert would: a
   new simulator asks it before its first link of each, and nothing opens
   until someone answers (`scripts/lib/iosSchemeApproval.mjs`). The flow
   signs out first, which clears the session the app keeps in the keychain.
   The simulator keychain is not reset: `simctl keychain reset` left the
   simulator unable to launch apps.
6. Runs the routes: Playwright (`scripts/sweep.mjs --routes`) on web and, on
   iOS, a Maestro flow generated from the same routes
   (`.verify/run/<before|after>/ios-flow.yaml`). iOS signs in as the admin through
   the `e2e-auth` deep link. Then the matched areas' checks run
   (`scripts/verify/checks/<name>.web.mjs` and `<name>.ios.yaml`). A failing
   check doesn't stop the rest: every check runs, and the step names each
   one that failed (`scripts/lib/verifyChecks.mjs`). The checks run even
   when a route screen failed, and a failing web step doesn't stop iOS.
   On iOS each check starts upright (the device turned to landscape and
   back), and after a check fails, or the route pass did, the app is
   stopped and opened again from Metro, signed in, on the Games list
   (`scripts/lib/iosRelaunch.mjs`). It signs in once the app has loaded and
   checks on the Org screen that it worked; if it didn't, the next check is
   reported as not run. A failure used to leave the app on its
   screen, and every check after it failed too (16 of 22 in one of #696's
   full passes). A check that passes leaves the app as it is.

   A screenshot waits until the screen has stopped moving: it keeps taking
   frames until two in a row are identical, up to ten
   (`scripts/lib/stableFrames.mjs`). On iOS, after a frame that differs from
   the one before, the flow waits up to two seconds before the next, so a
   screen that is still loading gets about 20 seconds. Metro starts with a
   cleared cache, so a lazy screen is built the first time it opens: World's
   code takes about 10 seconds, and without the wait its spinner was judged
   as still moving. A still screen settles on its second frame and doesn't
   wait. A still frame identical to the screen
   before counts only after five frames, because under load the app can sit
   on the old screen before it starts to move to the new one. On iOS the Maestro flow asks verify
   after each frame whether that screen has settled. The simulator's status
   bar reads 9:41 with full signal and battery for the whole run and goes
   back to normal afterwards. A screen still moving after ten frames, like
   one with a spinner, is kept as it was and named in the step's detail.
7. Stops everything it started and frees the ports, even when a step fails.
   After each iOS phase, still holding the simulator lock, it empties the
   XCTest attachments testmanagerd keeps for every Maestro run
   (`tmp/Attachments` in the simulator container whose metadata identifier is
   `com.apple.testmanagerd`, `scripts/lib/simAttachments.mjs`). Nothing reads
   them, and they had grown to 23 GB by 28 Nov 2026. Maestro's own output in
   `.verify/run/<phase>/maestro` is kept.

Before Maestro starts, the run stops any Maestro (and its `xcodebuild`
driver) that a run which has since gone left on the same simulator: launchd
has adopted it, so nothing owns it, but it stays attached and makes the next
run's screenshots hang or its Maestro quit with no output. The run holds the
simulator lock at that point, so such a process is always stale
(`scripts/lib/strayMaestro.mjs`). One was found on 24 Nov 2026, attached for
about five hours.

Flows give `takeScreenshot` a relative path under `verify-shots/` (a check
writes `"${OUT}/check-<name>-<step>"`; verify sets `OUT=verify-shots`), and
each run of a flow gets its own `--test-output-dir` under
`.verify/run/<phase>/maestro/`. Maestro 2.12 refuses an absolute path, or
any path outside its run's folder, and writes the file to
`<dir>/<timestamp>/<flow>/takeScreenshot/`; 2.6.1 (CI's, in
`eas-update-legacy.yml`) writes it to `<dir>/screenshots/`. verify finds
the `verify-shots/` folder either way and moves the screenshots into the
phase's artifacts (`scripts/lib/maestroShots.mjs`).

Every `maestro test` runs with `--no-reinstall-driver` and the run's own
`--driver-host-port` (`VERIFY_MAESTRO_DRIVER_PORT`, from 22187 up), so the
phase's flow, its checks and their repeats share one Maestro driver, and the
phase stops it once at the end (`scripts/lib/maestroDriver.mjs`). Stopping a driver turns
the simulator's Automation Mode off, and about one time in 40 that crashes
the simulator's SpringBoard inside Apple's XCTAutomationSupport, which macOS
shows as "SpringBoard quit unexpectedly". All 19 SpringBoard crash reports
from 27 to 30 Nov 2026 came within a second of a driver stopping, out of 832
stops; when each `maestro test` stopped its own driver, a run stopped one
per flow. The driver isn't kept between runs because Xcode screen-records
its whole session into testmanagerd's attachments, about 6 MB a minute.

### Runs at the same time

Several worktrees and tmux sessions on this Mac can run verify at once.
The simulator is the one thing they can't share, so only the iOS steps go
one at a time. Web and static runs (`--no-ios`, or a branch with no screens)
never wait for the simulator.

**The simulator lock** is `~/.cache/theshed-verify/verify.lock`, a file
holding the holder's pid, process start time, branch and worktree
(`scripts/lib/verifyLock.mjs`). A run takes it just before a phase's iOS
reset and gives it back as soon as that phase's iOS steps end, pass or fail
(`scripts/lib/verifyPhase.mjs`). Before and after are separate phases, so
another run's iOS steps may go in between; each phase resets the app first.

- A run that finds the lock held prints who holds it and waits, polling
  every two seconds, then carries on by itself. `--dry-run` prints whether
  the lock is free. Don't write a waiter of your own. A `pgrep -f` waiter
  matches other sessions' waiter shells by their text, and two of them once
  waited for each other forever.
- The lock is created complete in one step (written aside, then
  hard-linked into place), so two runs starting at the same moment can't
  both get it.
- It is given back when the run ends, fails, crashes, or gets Ctrl-C,
  SIGTERM or SIGHUP (a closed terminal or tmux window).
- A run killed outright (`kill -9`) leaves the lock behind. The next run
  takes it over once the holder's pid has exited, or belongs to a process
  that started later. A takeover first creates a `verify.lock.takeover`
  guard, so two runs taking over the same stale lock can't remove each
  other's new one.
- `--no-ios`, static runs, `--dry-run`, `--clean` and `--publish-only` take no
  lock.

**Ports** are picked per run (`scripts/lib/verifyPorts.mjs`). For each of
Convex (3270), the Convex site (3271), the Plains room (8794) and its
inspector (9329), web (8192) and, with iOS, Metro (8092),
the run takes the first port from the default up that nothing listens on and
no live run has reserved. A reservation is a lock file per port in
`~/.cache/theshed-verify/ports/`, taken like the simulator lock and given back
the same way, so a port stays this run's between its before and after
phases. 8081 and ports Node's `fetch` refuses are never picked. The `ports`
step lists what it got. To fix a port, set `VERIFY_CONVEX_PORT`,
`VERIFY_CONVEX_SITE_PORT`, `VERIFY_PLAINS_ROOM_PORT`,
`VERIFY_PLAINS_INSPECTOR_PORT`, `VERIFY_METRO_PORT` or `VERIFY_WEB_PORT`
(with `_2` after them for the second set of `--lanes 2`); the run
fails if another run has reserved it.

Everything else a run writes is per worktree: `.verify/` (pids, work folders,
artifacts), the base tree and the Expo `$TMPDIR` under `$TMPDIR` named after
the checkout. Running two verifies in the same worktree at once isn't
supported.

On this Mac, agents wrap every run in `~/agent-ops/verify-lock.sh`, which
queues iOS runs one at a time and web runs two at a time (memory is tight).

For **before** screenshots it does the same against the merge base. That
tree comes from `git archive` into a folder under `$TMPDIR` named after the
checkout (`theshed-verify-base-<hash>`), with `node_modules` symlinked, and gets its own fresh backend. Scoped runs on a PR branch skip it unless you
pass `--before`; full runs take it unless you pass `--no-before`.

## Artifacts

```
.verify/artifacts/<branch>/
  plan.json                    base, merge base, changed files, tier, reasons, routes
  summary.md                   each step and check and its result
  report.json                  the same run as data: commit, plan, steps, checks and their runs, verdict
  before/web/<role>-<route>.png
  after/web/<role>-<route>.png
  before/ios/<out|admin>-<route>.png
  after/ios/<out|admin>-<route>.png
  logs/                        before-* and after-* logs: convex, web, sweep, metro, maestro
```

`node scripts/verify.mjs --publish` copies the screenshots to the
`verification-artifacts` branch under `<branch>/`, with a `README.md` there
that shows every pair, so a PR can show them without adding images to
`main`. It also writes `screenshots.md`, the same table with image links that
work in a PR description. Paste the rows for the screens the change touches;
all of them together overflow GitHub's limit on a PR description.
`--publish-only` publishes the last finished run again without rerunning it.

## Filling in a form

Route flows open screens; they don't type into them. To drive a form by hand,
find each input by its test id. Every `Field` gets one from its label, or
from its accessibility label when it shows none: `field-` plus the label in
kebab case, without "(optional)". A `LabelledField` uses its visible label,
not the ", required" its accessibility label adds. "Title" is
`field-title` and "Phone (optional)" is `field-phone`. A caller that passes
its own `testID` keeps it (`announcement-title`, `checkin-name`).

On iOS, in a Maestro flow:

```yaml
- tapOn:
    id: field-title
- inputText: Practice moved to 7pm
```

On web, with Playwright: `page.getByTestId("field-title").fill("…")`. When
two fields on one screen share a label, as the link rows on Edit Home do,
Maestro takes `index:` and Playwright `.nth()`.

## Requirements on this Mac

- Maestro at `~/.maestro/bin` and a Java 17 or later. The script finds Java
  itself (`scripts/lib/javaHome.mjs`): `JAVA_HOME` when it has a `bin/java`,
  then `/usr/libexec/java_home -v 21` and `-v 17+`, then sdkman
  (`~/.sdkman/candidates/java`, 21 first), then Homebrew's `openjdk@21`,
  `openjdk` and `openjdk@17`, and fails naming what it tried. It logs the
  one it uses. If Maestro or Java is missing, the iOS half can't
  run: say so to the user and in the PR as a blocker, and drive the
  simulator by hand (baguette) for what the iOS half would have shown. Web
  checks don't stand in for it: on 6 and 7 Dec 2026 Java was missing all
  day, "the web checks cover them" was the answer, and nine Plains PRs with
  touch HUD and netcode changes shipped with no iOS run.
- A dev-client build of `au.org.sow.theshed` on the simulator. If its native
  code is older than the branch, build one locally with
  `npx expo run:ios --no-bundler`. It goes to the gitignored `ios/`. Never use
  EAS for this.
- Another screen size (`--device`, e.g. an iPhone SE or a Pro Max): make a
  simulator of that type with `xcrun simctl create` and boot it once, outside
  a run but inside the simulator lock (its first boot launches nothing for
  minutes, and #884's run gave up on it). To install the dev client yourself,
  run `xcrun simctl install` while it is still booted, once `xcrun simctl
  bootstatus <udid> -b` has returned (a shut-down simulator refuses it), then
  shut it down. Or leave the install to `--app`, which boots the simulator
  first. Then pass `--device <its name>`.
- Playwright's Chromium (`npx playwright install chromium`).

## Expected runtime (estimates, to be measured)

| Tier | Before + after | After only |
| --- | --- | --- |
| static | 3 to 4 min | same |
| scoped, one area | 8 to 12 min | 5 to 7 min |
| full | 25 to 35 min | 15 to 20 min |

## Still open

- Before and after pairs of an unchanged screen still differ where the
  server writes the time (an attendance sign-in, a request's submission),
  the app shows a time relative to now ("7m ago") or the calendar draws its
  line for the current time, and on screens that never stop moving, such as
  the pending step's spinner on a request. Both phases seed at
  the same round hour, but the backend stamps writes with the real clock and
  the phases run minutes apart.

- iOS signs in as admin only, while web runs all four roles.
- The scoped tier runs `vitest related`, not the whole suite.
