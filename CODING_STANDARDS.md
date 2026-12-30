# Coding standards

For **review**: CodeRabbit, Greptile, and whoever reads a diff. Each rule is a
judgement call that no lint rule, type or test can make. Mechanical rules are
checks (`eslint.config.js`, `tsconfig.json`, the tests under `scripts/lib/`),
and don't belong here. `docs/agent-retro.md` says which review threads each
rule comes from.

## Released apps keep working

A merge deploys prod Convex and phones' JavaScript together, but phones keep
an older bundle for days. A Convex change keeps every released app working:

- Schema changes are additive: a new optional field or table, never a
  removed or retyped field while released code reads or writes it.
- A public function, an argument, or a validator value (`v.literal`) that
  released app code uses stays until no supported build calls it. Stop the
  app using it first; remove it in a later release.

## A new table says what account deletion does with it

Deleting an account (`wipe` in `convex/account.ts`) goes table by table, so a
table added later is left out unless its PR adds it. Four were, and kept a
deleted person's email until #1039 and #1042: `plainsProfiles`, `guessDecks`,
`guessDeckReports` and `worldReports`.

- `convex/accountTables.test.ts` has one line per table. A new table doesn't
  typecheck without one. (#1067 merged while the check was being written, and
  its two tables were the first it caught.)
- A table that holds a person's email, name or user id is `wiped` in the same
  PR, with a test in `convex/account.test.ts`, or its line says what `stays`
  or how it `leaves`. Review asks about every new `stays`.

## Convex reads

- A read that grows with a table goes through an index. A `.take(n)` before a
  filter drops rows the filter wanted, unless `n` is known to cover them
  (#730).
- A lookup for every row of a list costs an index probe per row, even when it
  finds nothing: one range read over the table is cheaper. Database
  bandwidth is the Convex limit this app reaches first.
- A page cursor or a count says nothing about rows the reader can't see
  (#682).

## Checks that can't pass by accident

A verify check is a test of the app, so it fails when the feature is broken
and passes on a slow runner. Most review threads on this repo were about
checks:

- Wait for the state you assert (a testID, `waitForFunction`, a response),
  not for time, and check that the state belongs to the step you're on: a
  board from the previous step can satisfy the wait (#704).
- Measure time from the event itself, not from the start of the check: set-up
  can take seconds (#732, #692).
- Pin what varies: the clock (`page.clock`, `pauseClock`), a random deal, the
  starting position. A check that passes on some deals tests some deals (#680).
- A check in a live room (the Plains) starts on the map it tests and stays
  off portal pads unless portals are the feature: monsters push players, and
  a player who stands on a pad is moved to another map. Park every extra
  player well away from the pads. Don't assert on what another player or a
  monster can change, such as where a monster stands or the pixels behind a
  see-through card; compare those with `imageDiff`'s tolerance (#802's check
  walked three portals and flaked; #800's watcher idled by the Garden portal
  and snails knocked it through, failing #798).
- Assert what a step's label claims. A step called "skia" checks that Skia
  drew it (#704).

## Scripts that gate a deploy fail closed

A CI or deploy script that can't read its input stops; it never takes empty
output as "nothing to do" (#708: an empty `gh api` reply let older phones
take an update after a failed prod deploy). A GitHub list call pages to the
end (#725).

## Ratchets go down

`sleep-budget.json`, `eslint-suppressions.json` and its ceilings in
`scripts/lib/eslintSuppressions.test.mjs`, `tap-targets-allow.json`,
`visual-noise.json`, `quarantine.json`, `test-only-exports.json` and the numbers
in `copiedFunctions.test.mjs` only shrink. A PR that raises one
says why in its body, and review refuses it otherwise (#701 gave a new check
a fixed-wait budget of 4).

## Casts and disables

- `x as T` from `any` or `unknown` is where the code stops checking: it sits
  where the value enters (a JSON body, a native module, a DOM node), with the
  value's real type.
- An `eslint-disable` or `@ts-expect-error` says why the rule is wrong for
  this line, in words a reviewer can check. "Needed" or "types" is not a
  reason.

## Words match the diff

A changelog note, a glossary entry in `docs/context/` or a README step says
what the change does and no more (#723, #703, #678). Rules a definition
leaves out are rules the next change breaks.

## Screens

- A control is at least 44x44pt to touch, or `small-targets` lists why not
  (#714, #683).
- Values on one line don't hang off a separator. Lint catches the middle dot
  and the bullet; a pipe, dash or slash doing the same job is the same habit.
  Lay the values out: a line or a column each, a label and its value, an
  icon beside a number, or leave out the one nobody needs (Daniel, 30 Nov
  2026: it reads as machine-made).
