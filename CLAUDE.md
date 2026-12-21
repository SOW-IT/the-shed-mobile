@AGENTS.md

## Merging to `main` is a production release

A PR merged into `main` goes live straight away. Nothing else needs running:

- **Version**: `release-version.yml` gives `main` its next version and moves
  the merged `changelog.d/` notes into `CHANGELOG.md`, as a
  `chore(release): x.y.z` commit. Every deploy below except prod web runs from
  that commit (the merge's own chain is skipped at Convex Deploy (dev), as no
  longer `main`'s tip, and nothing follows a skipped run), and
  the Google Chat "merged" card names the version. PRs never touch the
  version (AGENTS.md).
- **Prod web** (<https://theshed.sow.org.au>): published by Vercel's git
  integration (project `the-shed-web`).
- **Dev Convex** (`successful-lynx-56`, used by the staging app and dev web):
  `convex-deploy-dev.yml`, with the `CONVEX_DEPLOY_KEY_DEV` secret, once
  Release version has finished and the commit has passed `ci` on `main`.
  Nothing below starts before that. Sending a
  branch to the staging app? Run that workflow from the branch too, or the app
  may call functions dev doesn't have.
- **Dev web** (<https://the-shed-web-dev.vercel.app>): `deploy-web-dev.yml`.
- **Prod Convex and phones' JavaScript, together**: `eas-update.yml` starts
  once the dev Convex deploy has finished (whatever its result). It deploys
  prod Convex (`convex-deploy.yml`, `npx convex deploy`) once the commit has
  passed `ci` on `main`, then publishes the over-the-air update only once that
  deploy has succeeded, to builds whose native fingerprint matches. Failed
  tests or a failed deploy publish nothing: phones stay on the last release,
  and Chat says so (README, "CI/CD", for the way past a flake). Then
  it raises the update policy's `latestOta` so phones on older versions that
  ask about over-the-air updates check for it at once; it never sends anyone
  to the store. The store prompt follows the App Store's live version, looked
  up hourly (`appInstalls:checkStoreVersions`); Android's recommended version
  and both minimums are set by hand. Backend and app changes
  ship in one PR; a Convex change must keep released apps working
  (AGENTS.md, "Backend and app ship together").
- **Phones on an older build**: while the repository variable
  `LEGACY_RUNTIME_VERSIONS` names older runtimes, `eas-update-legacy.yml`
  publishes each merge for them as well, after EAS Update and only once its
  compatibility gate passes (README, "Publishing to the older build as
  well"). Empty, it does nothing.

A change to native code waits for a store build. EAS builds
(`eas-production.yml`, `eas-staging.yml`) are started by hand, and skip a
platform whose native fingerprint matches its last store build unless
**force** is ticked. The one exception is `eas-staging-auto.yml`: each night
(04:00 AEDT) it builds and submits staging iOS, only when `main`'s native
fingerprint no longer matches the last staging build, so the staging app keeps
taking over-the-air updates. It never touches production.

The fingerprint also hashes `package.json` → `scripts` and the root
`.gitignore`, so editing either cuts phones off from over-the-air updates
until the next store build. `node scripts/verify.mjs` reports when a branch
changes the fingerprint.

## Every PR is shepherded to green

After opening a PR, follow `.claude/skills/pr-shepherd/SKILL.md`: fix CI at
the root, answer every CodeRabbit comment, wait out its rate limit, rerun
`node scripts/verify.mjs` after each round, then mark the PR ready with a
change report (summary, verification results, before and after
screenshots). Never merge or deploy.
