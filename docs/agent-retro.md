# Agent retro: the repo as a whole (2 Dec 2026)

A retro of the agents' work on this repo, following Matt Pocock's `retro`
skill (`mattpocock/skills`, `skills/engineering/retro`). It changes the
**environment**, not the code: each candidate below is something in the repo
that let a mistake through, and the fix that stops the next one.

Words are the [AI coding dictionary](https://www.aihero.dev/ai-coding-dictionary)'s:
an **automated check** is deterministic (lint, types, tests, a CI job) and
the agent can correct itself from its output; **automated review** (CodeRabbit,
Greptile) and **human review** form judgements. Mechanical mistakes get an
automated check; judgement calls go to `CODING_STANDARDS.md`, which review
reads. `AGENTS.md` and `CLAUDE.md` load into every session, so they hold
**context pointers**, not rules.

## Dictionary entries behind the changes

- [Automated check](https://www.aihero.dev/ai-coding-dictionary/automated-check):
  deterministic, pass or fail, and the agent corrects itself from the
  output. Hence lint rules and compiler flags rather than sentences, and
  `pauseClock`: a check that throws on a busy runner is a flaky check, "a
  broken check, not a non-check".
- [AX](https://www.aihero.dev/ai-coding-dictionary/ax): strict types, fast
  checks, lean steering files. Hence the compiler flags, and `AGENTS.md`
  losing what a check or `CODING_STANDARDS.md` now holds.
- [Automated review](https://www.aihero.dev/ai-coding-dictionary/automated-review)
  and [human review](https://www.aihero.dev/ai-coding-dictionary/human-review):
  judgement belongs to the reviewer, who has a fresh context window. Hence
  `CODING_STANDARDS.md`, wired into CodeRabbit and Greptile.
- [AGENTS.md](https://www.aihero.dev/ai-coding-dictionary/agents-md),
  [context pointer](https://www.aihero.dev/ai-coding-dictionary/context-pointer)
  and [progressive disclosure](https://www.aihero.dev/ai-coding-dictionary/progressive-disclosure):
  what loads every session is paid for every turn. Hence pointers in place of
  rules, and follow-up 2.
- [Primary source](https://www.aihero.dev/ai-coding-dictionary/primary-source):
  the evidence is the review threads and CI results, not summaries of them.

The dictionary asks writers to avoid "feedback loop" and "backpressure",
which lump checks in with review, so this doc doesn't use them. It has no
entry for "guardrail" or "steering file"; those words are the retro skill's.

## Sources

- **Review threads**: the 77 threads CodeRabbit (47) and Greptile (30) left
  on the last 60 merged PRs (#676 to #737). A thread the author had to fix is
  a mistake that got past the author's own checks.
- **CI**: 185 failed `Lint, Typecheck & Test` runs on PR branches (Jun to Dec
  2026), by failing step.
- **Session logs** of agents in `~/GitHub/worktrees/*` (286 sessions),
  sampled with `grep` for error kinds only: TypeScript error codes and the
  lint rules and messages that fired.
- **The repo**: `eslint.config.js`, `tsconfig.json`, `ci.yml`, the ratchets
  in `scripts/verify/`, `AGENTS.md`, `CLAUDE.md`, and a probe run of 45
  stricter `typescript-eslint` rules and 10 compiler flags against today's
  code.

## What already existed

The repo was already well guarded. CI runs lint (warnings fail), typecheck,
knip, the unit tests with coverage thresholds, Expo's version check and the
web verify on every PR. Lint already had, as errors: `no-floating-promises`,
`no-misused-promises`, `react-hooks/exhaustive-deps`, `no-unused-vars`,
`react/no-array-index-key`, a ban on `as never`, eight repo-specific
`no-restricted-syntax` rules, the Convex plugin, `copy/no-dot-separator`, and
the eslint-comments rules that make every `eslint-disable` name its rules
and give a reason. Those custom rules fire often in the sessions (the theme
colour rule alone about 230 times), which is them working: each failure is an
agent correcting itself before review. Fixed waits in web checks had a
shrink-only budget (`scripts/verify/sleep-budget.json`).

What was missing is below.

## Candidates, most severe first

| # | Category | Evidence | Fix | Kind |
|---|----------|----------|-----|------|
| 1 | Automated checks | `any` reached app and Convex code with nothing to stop it: 4 explicit `any`, and 78 places in app, `shared/` and `convex/` (260 in tests) where an `any` from `require()` of an image, `res.json()`, `JSON.parse`, a Google Maps global or an untyped native module flowed on unchecked, including the Google sign-in profile in `convex/auth.ts`. TS7006/TS7031 (implicit `any`) are among the ten commonest compiler errors in the sessions. Daniel named it. | `no-explicit-any` and the five `no-unsafe-*` rules as errors. App, `shared/` and `convex/` fixed with real types; test files' existing hits in the ESLint suppressions baseline. | Deterministic |
| 2 | Automated checks | `as never` was banned but its twin `as unknown as` was not: 30 double casts (27 in `src/`), most of them the same four web-only escapes (a web style, a DOM node from a ref, a measurable ref, an optimistic id) written out again in each file. Non-null `!`: 1,849 (160 outside tests). 117 type assertions that change nothing. | Ban `as unknown as` everywhere; the web-only escapes become named helpers in `src/lib/webOnly.ts` (`webStyle`, `domNode`, `webMatrix3d`). `no-non-null-assertion` on, existing ones in the baseline. `no-unnecessary-type-assertion` on (autofixed). | Deterministic |
| 3 | Automated checks | Verify checks were the biggest kind of thread: 22 threads on 15 PRs about a web or iOS check that could pass or fail for the wrong reason (#679, #680 x2, #692 x2, #700, #704 x2, #709, #711 x2, #716 x2, #732, #733). One is a fixed pattern: `page.clock.pauseAt(Date.now() + n)` throws "Cannot fast-forward to the past" on a slow runner (#711); Slicer's check got a retry, six other checks still had the bare call. | A shared `pauseClock(page, ms)` in `scripts/lib/pageClock.mjs`, and a lint rule that sends every `clock.pauseAt` in a check through it. The rest are judgement (wait for the state you assert, measure from the event, pin randomness): `CODING_STANDARDS.md`. | Deterministic + judgement |
| 4 | Coding standards | A ratchet the same PR can raise is not a ratchet: #701 gave a new check a fixed-wait budget of 4 (CodeRabbit caught it), #714 gave a new check 1. The new ESLint baseline has the same weakness. | Standard: a PR that raises `sleep-budget.json`, `eslint-suppressions.json` or any other baseline says why in its body; review refuses it otherwise. | Judgement |
| 5 | Coding standards | CI and deploy scripts that fail open: 10 threads on 5 PRs (#693 x2, #703 x2, #708 x4, #716, #725). #708's empty `gh api` reply let older phones get an update after a failed prod deploy; both reviewers found it. | Standard: a gate that can't read its input stops (fails closed); a GitHub list call pages to the end. | Judgement |
| 6 | Automated checks | Compiler flags that cost little today were off: `noImplicitOverride` (3 errors), `noImplicitReturns` (2), `noUnusedParameters` (6), `noFallthroughCasesInSwitch`, `noUnusedLocals`, `allowUnreachableCode: false`, `allowUnusedLabels: false` (0 each). | Turned on, the 11 errors fixed. | Deterministic |
| 7 | Automated checks | Rules the code already passes, or nearly, that guard what review keeps catching by hand: `switch-exhaustiveness-check` (0), `ban-ts-comment` (0; the two `@ts-expect-error` already give reasons), `await-thenable` (3), `only-throw-error` (1), `prefer-promise-reject-errors` (0), `use-unknown-in-catch-callback-variable` (12), `no-base-to-string` (8), `no-misused-spread` (5), `restrict-template-expressions` (1). A zero kept by a rule stays zero. | On as errors; the hits fixed. | Deterministic |
| 8 | Coding standards | Convex reads that grow with the table: #730 (`take(10)` before a filter dropped a reply), #733 (an unindexed scan of every install), #682 (a page cursor gave away a hidden row's time). 81 unindexed `db.query(...)` reads exist today; most are small tables, so a rule would need 81 judgements. `bandwidthReadCost.test.ts` pins the busiest. | Standard for review: read through an index, filter after the limit only when the limit covers the filter. Lint left for later. | Judgement |
| 9 | Coding standards | Copy that claims more than the diff does: #723 and #703 (changelog notes), #678 x3 (glossary definitions that dropped a rule), #718, #733 (README steps). | Standard: each claim in a changelog note or doc matches the diff. | Judgement |
| 10 | Global AGENTS.md | `AGENTS.md` (219 lines) and `CLAUDE.md` (60) load into every session. About half is reference only some sessions need (the CodeRabbit and Greptile rules, which only the orchestrator acts on; the release chain; database bandwidth), and one line is a no-op ("Nothing checks the second rule yet; review does."). | Move the situational sections behind context pointers in `docs/`; the review rules go to `CODING_STANDARDS.md`. | Steering cleanup |
| 11 | Coding standards | Tap targets under 44pt: #714, #683. The `small-targets` web check exists but covers only the screens it lists (`tap-targets-allow.json`). | Standard: a new control is 44x44pt or its check lists it. | Judgement |
| 12 | Automated checks (later) | Scripts are plain `.mjs` with no type checking: #681's `rmSync(undefined)` in a test's cleanup is a type error a checker would have caught. | Next step: `checkJs` for `scripts/`, after counting what it finds. | Deterministic, later |

The other 34 threads were logic bugs in a feature (a nap timer that never
re-arms, a request that races a second tap). Those are what automated review
is for; no check stands in for them.

## What this PR built

It lands in two PRs, because CodeRabbit reviews at most 100 files: #739 has
the rules, the baseline and these docs for `convex/`, `shared/` and
`scripts/`; the next PR stacked on it fixes `src/`, turns the compiler flags
on and widens the rules to `src/`. The counts below are for both together.

Every check below runs in the commands CI already runs (`npx eslint .
--max-warnings 0`, `npx tsc --noEmit`, `npx vitest run`), so a local run and
CI agree.

- **Lint, as errors** (`eslint.config.js`): `no-explicit-any`, the five
  `no-unsafe-*`, `no-non-null-assertion`, `no-unnecessary-type-assertion`,
  `ban-ts-comment` (`@ts-expect-error` only with a reason of 10 or more
  characters), `switch-exhaustiveness-check`, `await-thenable`,
  `only-throw-error`, `prefer-promise-reject-errors`,
  `use-unknown-in-catch-callback-variable`, `no-base-to-string`,
  `no-misused-spread` (strings allowed: this code spreads them on purpose, to
  count characters), `restrict-template-expressions`; `as unknown as` banned
  next to the existing `as never`; `clock.pauseAt` in scripts goes through
  `pauseClock` (`scripts/lib/pageClock.mjs`).
- **Compiler flags** (`tsconfig.json`): `noImplicitOverride`,
  `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`,
  `noUnusedParameters`, `allowUnreachableCode: false`,
  `allowUnusedLabels: false`.
- **A baseline that only shrinks**: `eslint-suppressions.json` holds the
  non-null `!` (1,787; 142 of them outside tests) and the test files'
  `no-unsafe-*` hits (255). ESLint fails a file that gains one and fails
  while an entry is stale; `scripts/lib/eslintSuppressions.test.mjs` fails
  if a rule is added to the file or a total rises.
- **Review reads `CODING_STANDARDS.md`**: `.coderabbit.yaml`
  (`knowledge_base.code_guidelines`) and `.greptile/config.json`
  (`instructions`) point at it.

| In `src/`, `shared/`, `convex/` | Before | After |
|---|---|---|
| Explicit `any` (lint) | 2 | 0 |
| `no-unsafe-*` outside tests | 78 | 0 |
| `no-unsafe-*` in tests | 260 | 255, baselined |
| `as unknown as` | 30 | 6, each with a disable and a reason |
| Non-null `!` | 1,849 | 1,787, baselined |
| Type assertions that change nothing | 117 | 0 |
| `@ts-ignore` | 0 | 0, banned |
| `@ts-expect-error` | 2 | 3, each with a reason |
| `eslint-disable` lines | 115 | 126: the 11 new ones are the 6 casts above, 4 in `convex/auth.ts` keeping `String()` on sign-in credentials, and one rethrow |

Two real type gaps came out of the fixes. `ChurchMap.tsx` called the Google
Maps API with no types at all: the `google` namespace never loaded, so
every call was `any` (now `/// <reference types="google.maps" />`, with
`@types/google.maps` listed). And the roll call's optimistic sign-in rows
don't match the row type (no `kind`, `null` ids): see follow-ups.

## Follow-ups

1. The roll call's optimistic rows (`src/app/attendance/event/[eventId].tsx`)
   should be built as real rows, with `kind`; today one cast covers them.
   Giving them `kind` changes what the screen does with them, so it is its
   own PR.
2. Move the CodeRabbit, Greptile and release-chain sections out of
   `AGENTS.md` and `CLAUDE.md` into `docs/`, behind pointers. A dozen
   scripts, skills and one test quote those sections by name, so it is its
   own PR.
3. The flags and rules in "Next steps" below.

## Considered and not built

- **A pre-commit hook.** CI already runs every check, and the agents run
  `node scripts/verify.mjs` before pushing. Lint and Typecheck failed 11 times
  each in 185 failed PR runs, against 55 for Verify web and 45 for the old
  backend tests, so the local lint and typecheck aren't where the time goes.
  Adding one through `package.json` → `scripts` would also change the native
  fingerprint.
- **Rules that would mostly restyle the code**: `strict-boolean-expressions`
  (1,762 hits), `no-confusing-void-expression` (1,318),
  `consistent-type-imports` (235), `prefer-nullish-coalescing` (98). No
  thread traces to any of them.

## Next steps, with today's counts

| Flag or rule | Errors today (all / outside tests) |
|---|---|
| `noUncheckedIndexedAccess` | 3,534 / 1,479 |
| `exactOptionalPropertyTypes` | 743 / 610 |
| `noPropertyAccessFromIndexSignature` | 130 / 80 |
| `@typescript-eslint/no-unnecessary-condition` | 260 / 218 |
| `@typescript-eslint/no-deprecated` | 64 / 64 |
| `checkJs` for `scripts/` | not counted yet |
| Unindexed Convex reads (lint) | 81 sites |
