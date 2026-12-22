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

## Keep this file short

Most of it was removed on purpose (Daniel, 22 Dec 2026). Add a rule back only
after the mistake it prevents has happened again, in one line that names the
PR. The old text:
`git show 1b9d84425:AGENTS.md` and `git show 1b9d84425:CLAUDE.md`.

## Project

Expo (RN) + Convex; the same TS serves iOS, Android and web. Node 22, npm only.
Commands are in `README.md` and `package.json`; `node scripts/verify.mjs` runs
the checks a diff needs, and `node scripts/pr-status.mjs <number>` says what a PR
still needs. The how-tos are in `.claude/skills/` (create-feature, verify,
create-pr, pr-shepherd). Review standards are in `CODING_STANDARDS.md`, terms in
`CONTEXT-MAP.md`.

## What the code won't tell you

- **A merge to `main` is a production release**: prod web, prod Convex and
  phones. Never merge, deploy or push to `main` yourself.
- Phones keep an old bundle for days, so a Convex change must keep every
  released app working. It ships in the same PR as the app code that uses it.
- PRs never change the version or `CHANGELOG.md`. Notes go in
  `changelog.d/<branch, / as ->.md`.
- Editing `package.json` `scripts` or the root `.gitignore` changes the native
  fingerprint and cuts phones off from updates until a store build.
- Never export or copy production data, and never set `E2E_AUTH_ENABLED` on prod.
- Work in your own worktree under `~/GitHub/worktrees/`, never in the main clone.
- When the orchestrator started you, only it asks CodeRabbit or Greptile for a
  review: say you are ready and wait.
