---
name: review-retro
description: >-
  Look back over recently merged PRs of The Shed Mobile for what their
  reviews missed: big PRs that merged with no CodeRabbit review, fix PRs that
  went back over another recent PR's code, PRs that shipped a Convex function
  or value in the same PR as the app code using it, and review threads nobody
  answered. Then turn any pattern into a gate (CI check, lint rule or
  CODING_STANDARDS.md rule) in one PR. Use in the nightly review, or when asked for a review
  retro, a post-merge retro, or "what did the reviews miss".
---

# Review retro

The first one (30 Nov 2026, #582 to #666) produced #668: the Backend first
check (retired on 1 Dec 2026, when the release started publishing the update
only after prod Convex deployed), the `CodeRabbit review (big PRs)` status,
and deploy-chain PRs counting as big. The second (5 Dec 2026, #667 to #767)
found 15 of 34 big PRs merged on a pending status, 11 of them on an
unreviewed push of review fixes, so the gate now passes a small one and the
script lists the rest. The third (8 Dec 2026, #768 to #831) found three PRs
merged on a red Verify web, one of them (#824) red on its own stale check,
which then failed three later runs; a `ci` test now ties that check's numbers
to `shared/`, and the script lists merges over a failed check. The one of 25
Dec 2026 (#1035 to #1089) found account deletion had missed four tables added
over a month, each in a reviewed PR; `convex/accountTables.test.ts` now makes
every table say what deletion does with it. Each later run checks whether
those gates held and looks for the next gap.

## 1. Gather the data

```bash
node scripts/review-retro.mjs --days 1 --out "${TMPDIR:-/tmp}/review-retro.md" --json "${TMPDIR:-/tmp}/review-retro.json"
```

Keep the output out of the checkout: nothing ignores it there, and editing
`.gitignore` changes the native fingerprint (CLAUDE.md).

Nightly, `--days 1` covers the last day's merges (about a minute). For a
longer look use `--since YYYY-MM-DD` (five days, about 90 PRs, takes about 6
minutes). It needs `gh` signed in as an account that can read the repo, and
`origin/main` (it fetches it). For each PR merged since then it reports:

- **Big PRs with no CodeRabbit or Greptile review**: big by the `pr-shepherd` skill's rule
  (`scripts/lib/coderabbitGate.mjs`), with no review, no "Review finished",
  and no "No actionable comments".
- **Big PRs merged with changes no review covers**: the gate's own rule
  (`scripts/lib/coderabbitCoverage.mjs`) run on each merged head, with the
  `CodeRabbit review (big PRs)` status that head had when it merged. Only
  reviews made by the merge count, so one that came later doesn't hide a
  row. A row
  is a PR that changed more than a small push of review fixes after its
  last review, or changed a sensitive file, or was never reviewed. PRs that
  merged on a pending status but pass today's rule are listed under the
  table. Reviews of a stacked PR that was merged into the branch (#704 into
  #696, the Plains stack into #767) sit on that other PR and aren't seen:
  check those by hand.
- **Merged with a check failed or still running**: each check's latest run
  on the merged head that had started by the merge. `ci` and the web sweep
  are required, so a row is usually Verify web. Open the failing shard's log
  and say whose the failure was: the PR's own check (#817, #824), or one red
  on `main` for everyone (#823 on #824's leftover).
- **Escape candidates**: for each fix or follow-up PR, the lines its merge
  removed or changed, `git blame`d back to the merged PR that wrote them, kept
  when that PR is in the window. Each row says whether the origin was
  reviewed, and flags an origin that was big and unreviewed.
- **Review threads with no reply**: CodeRabbit or Greptile inline findings
  with no answer.

The report also counts the reviews a Fable or agy sub-agent posted from the
owner's account ("## Fable review", "**Fable code review**", "**agy
review**"), which the review gate doesn't: the first summary line that names
them, and a column in the first table. Like every review in the report, they
count only if posted by the time the PR merged: a big PR with "none" there
merged with no review of any kind on it (one may have landed after, as on
#840).

### The CI half

```bash
node scripts/ci-retro.mjs --days 7 --out "${TMPDIR:-/tmp}/ci-retro.md" --json "${TMPDIR:-/tmp}/ci-retro.json"
```

About 10 minutes for a busy week (1,003 runs on 23 to 30 Dec 2026). For the runs of "Lint,
Typecheck & Test" since then it reports:

- **Runner-minutes** by job, on PRs and on `main`, and how many PR runs
  went red, were cancelled by a newer push, or were rerun, with the minutes
  from the first red to the last verdict.
- **Checks that failed**, one row a check: failures, on how many branches,
  and "both verdicts", the failures where the same commit also passed the
  check. A check in bold has both verdicts on three or more branches: it
  gets a fix job, or a line in `scripts/verify/quarantine.json`, before the
  next retro. Read its "most often" reason first: `plains-party`'s timeouts
  were a snail's bump taking a player back through a gate (#915).
- **A green run's slowest job**, by kind: what to split or speed up next.
  When it is "Verify web: checks", run `node scripts/check-seconds.mjs --days 2
  --write` (about 5 minutes) and put the new table in the PR: on 30 Dec 2026 it
  was five days old, and the slowest job ran 80 to 120 s past the rest.
- **Merges of `main` into a PR**: how many were clean (nothing made them
  necessary) and which files the others conflicted in. A file near the top
  that every PR appends to is a list to break up (the Plains check names in
  `feature-map.json`, 33 of 67 conflicting merges on 8 to 15 Dec 2026).

The first run (15 Dec 2026, 8 to 15 Dec) is the baseline in #963's
description.

## 2. Read every candidate before calling it an escape

The script finds candidates, not verdicts. Open each fix PR's description
(`gh pr view <n> --json body`) and its origin, then put it in one bucket:

| Bucket | What it looks like | What it says about review |
| --- | --- | --- |
| Review missed it | Origin reviewed, and the bug is visible in the diff (a race, a wrong guard, a missing case) | A reviewer prompt or a lint rule could catch the next one |
| Unreviewed | Origin wasn't reviewed (big, or a script/config PR) | A gate, not a better reviewer |
| Only running the app shows it | Visual, device, timing or data bugs found by the iOS sweep, nightly verify or a person | Not a review gap. Check the sweep or verify would catch it again |
| Known and deferred | The fix cites a review finding left for a follow-up (#613, #618) | Fine, if the follow-up landed |
| Rule caught old code | A new sweep or lint rule flagged code that predates it (the 44pt PRs after #642) | Not an escape |
| Across two PRs | Each PR is fine alone, broken together: deploy order, merges that don't compile (#573 + #576) | No single-PR review can see it. Needs a check |

Big fix PRs often blame a lot of lines to a feature they extend (#607 over
#592): that is a follow-up, not an escape, unless its description says
something was broken.

## 3. Check what reached users

For a suspected escape in production, read prod
`appErrors`. Rows are deduplicated, so filter on `lastAt`:

```bash
CONVEX_DEPLOYMENT=dev:successful-lynx-56 npx convex data appErrors --prod --limit 500 --order desc --format jsonLines
```

Look for "Could not find public function" or validator errors near the
merge. Admin → System → App errors can be cleared and `purgeOld` deletes
rows after 30 days, so an empty result proves little. Say so.

For each unanswered thread, check the current code on `main` to see whether
the finding still applies.

## 4. Act on patterns, not single bugs

- A bucket with one bug: list it in the summary, and fix it only if it's
  still live.
- A pattern (two or more of the same shape, or one that can lose data):
  make it a gate. A mechanical mistake (a pattern, a banned API, a file's
  place) gets a CI check or lint rule that fails the next PR; only a
  judgement call gets a rule in `CODING_STANDARDS.md`, which review reads.
  Neither goes in AGENTS.md (docs/agent-retro.md). Run the new check over the window's merges (the
  `--json` file has every merge sha) and report what it would have caught and
  that it passes the PRs that did it right.
- Don't redo a gate that exists. If an existing gate was bypassed (a
  `CodeRabbit review (big PRs)` status left pending at merge), report who merged past it and
  when, and leave the decision to Daniel.

Open one PR for the gates, per `create-pr`. Its description starts with a
**How this was found** section: the window, the command, the numbers
(merges, reviewed, findings, unanswered), each finding with the PRs that
prove it, and which bucket each candidate went in. That section is what lets
the next run compare.

When nothing needs a gate, post nothing: the nightly summary gets one line
with the counts and "no new gaps".
