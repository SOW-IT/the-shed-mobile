# THE SHED

Expo (React Native) + Convex app implementing the reimbursement request flow
from [REQUESTS_FLOW.md](https://github.com/SOW-IT/theshed/blob/main/REQUESTS_FLOW.md):

```
[Submit] → HOD → Budget Manager → (Director ≥ $5,000) → Finance Head → Receipt → Payment
```

The repo's domain vocabulary and the decisions behind it live in
[CONTEXT-MAP.md](CONTEXT-MAP.md) and [docs/adr/](docs/adr/). Read those before
changing anything seasonal, the October 1 staff-year rollover in particular
([ADR 0003](docs/adr/0003-october-1-staff-year-rollover.md)).

## What's in it

Each area's rules and vocabulary are in [CONTEXT-MAP.md](CONTEXT-MAP.md) and
`docs/context/`; what changed and when is in [CHANGELOG.md](CHANGELOG.md).

- **Reimbursements** (`convex/requests.ts`, rules in `shared/flow.ts`): submit,
  approve in order (HOD, Budget Manager, Director for $5,000 or more, Finance
  Head), receipt, payment. Steps the submitter would review themselves are
  auto-approved, and submitting is refused while the year is missing an
  approver the request needs. Finance settings at `/finance-settings`.
- **Design requests** and **event requests** (`convex/designRequests.ts`,
  `convex/eventRequests.ts`): asks of Marketing, and an event with its
  Marketing, Risk and Finance forms, each with comments and a timeline.
- **Grievances** (`convex/grievances.ts`): confidential, seen only by the
  submitter and the People and Culture and Compliance teams; emails to the
  submitter reply to whoever is looking after it.
- **Praise List** (`convex/musicRequests.ts`, `/music`): songs requested and
  approved or declined by a Praise Manager, with Spotify search.
- **Attendance** (`convex/attendance*.ts`, rules in `shared/rollcall.ts`): events,
  roll-call, self check-in by QR, members, tags and metadata, merging
  duplicates, an audit log and CSV export. **Insights** builds per-campus
  weekly metrics from it (`docs/weekly-insights.md`,
  `docs/attendance-metrics.md`, `docs/sow-insights.md`).
- **REAP** (`convex/reapGroups.ts`, `convex/studies.ts`, `/reap`): Studies the
  Study team writes, and the groups that read them, joined by invitation or a
  link (`docs/reap-and-member-profiles.md`).
- **Calendar** (`convex/calendar.ts`), mirrored to a shared Google Calendar.
- **Org**: per-year roles, departments and divisions (`staffProfiles`); the
  staff year rolls over on October 1 (ADR 0003). Admins are the Director, the
  always-admin department's team and anyone admins choose (ADR 0018), and can
  act as another role to see the app as it does (ADR 0017). Org chart,
  Teams, Mentoring, Announcements, Churches and an editable Home tab (hidden
  for now behind `HOME_TAB_SHOWN` in `shared/homeContent.ts`).
- **Reminders** (`convex/reminders.ts`): one morning digest per person of
  everything waiting on them, by push and email.
- **Accounts**: Google and Apple sign-in through Convex Auth, delete account
  from Profile, push notifications and the in-app bell.
- **Games** (`src/components/games/`, `convex/gameScores.ts`, rules in
  `shared/games.ts`): fourteen arcade games that work offline and signed out
  (`GAME_IDS`), opened from the offline screen, Games (in the top bar or the
  sidebar signed out), the World's arcade or three taps on the version at the
  foot of Profile, each with a leaderboard, for people signed in, whose top
  three are paid in SOW coins, except in Beat (`shared/coins.ts`,
  [ADR 0020](docs/adr/0020-offline-games-leaderboard-keeps-each-best.md)), plus
  Café Games offline: the Café's table games on one phone, or against the bot,
  and Guess!, a forehead word-guessing party game for a room
  (`src/components/games/GuessGame.tsx`, decks in `src/lib/games/guessDecks.ts`).
  Mini Golf has one generated hole a day and nine-hole and
  eighteen-hole courses
  (`shared/golf`, `src/world/golf`), each with its own board (`convex/golf.ts`).
- **Devotionals** (`src/components/devotionals/`, `convex/devotionals.ts`, rules
  in `shared/devotionals.ts` and `shared/bible.ts`): private daily devotionals
  with one or more passages picked from book, chapter and verse lists (or typed) and
  validated against the Protestant canon, separate notes and prayer
  points, month and week history views, and immediate local saves with online
  sync. Devotional groups share each member's progress at the lower of the
  group's and their own sharing level, with pokes and an 8 pm reminder
  (`convex/devotionalGroups.ts`).
- **Shed World, the Garden** (`/world`, `src/world/`, `convex/world.ts`, rules
  in `shared/world.ts` and `shared/worldPath.ts`): an online world, reached from
  Games, where signed-in people walk around obstacles by tapping, highlight
  interactive objects (Garden notice boards for Calendar and for your
  notifications with notices admins pin up, `convex/worldNotices.ts`; Chapel piano for Praise
  List, Chapel pews to sit on facing the front, which ask about daily devotionals,
  and a lectern you stand behind facing the room, where a second tap opens them
  too, with an open-book presence icon; a Library off the Garden with armchairs
  and a reading table), and chat in bubbles over their heads, 20 to a room. Drawn with plain
  views (no GL), one write per tap, chat kept a week (`CHAT_KEEP_MS`), with high fives,
  emotes, a character editor, mute, block, report and a list view
  ([ADR 0021](docs/adr/0021-shed-world-garden-without-gl.md)). The Café has
  two 4-player Hong Kong mahjong tables (`convex/mahjong.ts`, rules and bots
  in `shared/mahjong/`, the table in `src/world/mahjong/`) played for SOW
  coins, with bots, watching and taking over a bot mid-hand
  ([ADR 0023](docs/adr/0023-hk-mahjong-tables.md)), and one-on-one Café
  table games (`convex/cafeGames.ts`, `shared/cafeGames.ts`). Each person has
  a home to decorate (`convex/worldHome.ts`) and a backyard farm of crops and
  animals (`convex/farm.ts`, `convex/animals.ts`), paid for in SOW coins.
- **Releases**: over-the-air updates (`expo-updates`, applied by restarting
  the app the next time it comes back from the background), an update
  prompt driven by `appUpdatePolicy`: the store prompt follows the version
  the App Store really has live (`storeLive`, looked up hourly from Apple's
  public lookup by `appInstalls:checkStoreVersions`), or on Android, which
  has no dependable lookup, the recommended version set by hand; minimum
  versions and the minimum store build (see "Forcing phones onto a new
  store build") are set by hand; and `latestOta`, which follows each production
  over-the-air update, only makes apps that ask with `ota: true` check for
  that update at once, never offer the store), and app errors
  reported to the
  `appErrors` table.

## Getting started

```bash
npm install
npm install -g eas-cli@27.11.0   # the version CI uses (eas.json cli.version)
npx convex dev        # terminal 1: backend
npm run web           # terminal 2 (or `npm start` for iOS/Android)
```

Bootstrap data (departments, divisions, your admin profile):

```bash
npx convex run admin:seed '{"adminEmail":"you@sow.org.au"}'
```

## One-time auth setup

JWT keys, `SITE_URL`, and Resend keys are already set on the dev deployment.
To enable Google sign-in you still need an OAuth client in the
[Google Cloud console](https://console.cloud.google.com/apis/credentials)
(type *Web application*, authorized redirect URI
`https://<your-deployment>.convex.site/api/auth/callback/google`), then:

```bash
npx convex env set AUTH_GOOGLE_ID <client-id>
npx convex env set AUTH_GOOGLE_SECRET <client-secret>
# optional, defaults to sow.org.au:
npx convex env set AUTH_ALLOWED_DOMAIN sow.org.au
```

For a fresh deployment, regenerate the JWT keys with
`node scripts/generate-auth-keys.mjs` and set `JWT_PRIVATE_KEY` / `JWKS` /
`SITE_URL` (see the script), plus `RESEND_API_KEY` / `RESEND_FROM_EMAIL`.

### Workspace directory sync (optional)

Syncs the sow.org.au member list weekly (Mondays 21:11 UTC, and via the
admin screen's *Sync directory now* button) so admins assign people from a
picker, and copies each staff member's Workspace photo. Setup:

1. In the Google Cloud console, create a **service account** (no roles
   needed), create a JSON key, and enable the **Admin SDK API**.
2. In the Workspace Admin console → *Security → API controls → Domain-wide
   delegation*, add the service account's client ID with scope
   `https://www.googleapis.com/auth/admin.directory.user.readonly`.
3. Set the deployment env vars:

```bash
npx convex env set GOOGLE_SA_CLIENT_EMAIL <sa>@<project>.iam.gserviceaccount.com
npx convex env set GOOGLE_SA_PRIVATE_KEY -- "-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
npx convex env set GOOGLE_ADMIN_IMPERSONATE <a-workspace-admin>@sow.org.au
```

Until configured, the weekly sync no-ops and the admin screen shows
"Never synced." Syncing fills the picker and staff photos. Assigning
roles stays an explicit admin action.

### Shared Google Calendar (optional)

Every attendance event and calendar entry, and each change to them, is
copied to one Google Calendar by the same service account. Nothing comes back
from Google. It needs `GOOGLE_SA_CLIENT_EMAIL` and `GOOGLE_SA_PRIVATE_KEY`
(set up in the Workspace directory sync steps above) and the **Google Calendar
API** enabled in the service account's Google Cloud project. Without the
service-account variables, copying stays off even when `GOOGLE_CALENDAR_ID`
is set, and the commands below fail.

The service account can make the calendar itself, owned by it and readable by
everyone at the domain; the result has its ID and a link for adding it in
Google Calendar:

```bash
npx convex run googleCalendar:createSharedCalendar '{"name": "SOW Events", "domain": "sow.org.au"}'
npx convex env set GOOGLE_CALENDAR_ID <calendarId from the result>
npx convex run googleCalendar:backfill '{"daysBack": 365}'
```

The backfill copies everything that starts from `daysBack` days ago onwards,
a page at a time, and is safe to run again.

Or use an existing calendar: share it with the service account's email with
**Make changes to events** and set its ID (*Settings → Integrate calendar →
Calendar ID*) the same way.

Leave it unset on dev unless dev has its own test calendar: dev's events are
test data.

A person's photo is, in order: the one they uploaded in The SHED, their
Workspace directory photo, the picture Google sent at their last sign-in,
then their initials. The app resizes a picked photo to 512 px before it
uploads it (a JPEG, or a PNG when the picked file is one, so see-through
areas stay see-through until the server puts them on white). An uploaded photo
over 64 KB is shrunk on the server to a 256 px JPEG a moment after upload,
skipping any too big to decode in an
action's memory: JPEGs over 16 million colour samples (about 10 MP for a
typical phone photo, 5 MP for a full-colour one) and PNGs over 10 MP. Phones
keep each photo in the app's cache folder after the first download,
showing the web copy until it lands.
The directory photo outranks the sign-in picture
because Google sends a letter placeholder to anyone who had no photo when
they signed in, and that placeholder only changes when they sign in again. A directory email that matches a previous staff year
is listed under Previously staff rather than as a brand-new person.

### Church map (optional)

The Churches page draws a map of every church with an address. iPhone always
uses Apple Maps, which needs no key: since 2.10.0 the app leaves the Google
Maps SDK for iOS out to keep the download small
([ADR 0013](docs/adr/0013-apple-maps-on-iphone.md)). On the web and Android
the map is Google Maps and is hidden without a key. Create keys in the Google
Cloud console, each restricted to its one API:

| Key | Where it goes | API | Restrict to |
| --- | --- | --- | --- |
| `GOOGLE_MAPS_API_KEY` | `npx convex env set` | Geocoding API | (server key) |
| `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` | Vercel env (web build) | Maps JavaScript API | the web origins |
| `GOOGLE_MAPS_ANDROID_API_KEY` | EAS env (app build) | Maps SDK for Android | package + SHA-1 |

Dev and prod have separate keys: the DEVELOPMENT - The SHED project
(`sowwebsite-50dec`) for the dev deployment, dev web, local runs and
preview/staging builds, and PRODUCTION - The SHED (`theshedsow`) for prod.
In EAS the `development` and `preview` environments hold the dev keys and
`production` the prod ones; the `staging` build profile uses `preview`.

`EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID` (web, optional) replaces Google's demo map
ID. Addresses are looked up when a church is added or moved and again daily
for any older than 25 days (Google lets coordinates be kept for 30). To fill
them in straight after setting the key:

```bash
npx convex run churches:locateAll '{}'
```

## CI/CD

Sixteen workflows, in `.github/workflows/`:

| Workflow | File | Trigger |
| --- | --- | --- |
| Lint, Typecheck & Test | `ci.yml` | every PR, every merge-queue group (`merge_group`, see [Merge queue](#merge-queue)), every push to `main`, and `main` twice a day (05:23 and 17:23 UTC) for the full sweep, which posts to Google Chat when it fails. On `main` each merge is tested once: the merge's own run stops at **Main gate (one run per merge)** and leaves the tests to the run for its `chore(release)` commit, which is the same code with its version and is what deploys (`scripts/lib/mainCiGate.mjs`; a merge that set its own version is tested itself). Each commit's run starts at once, because releases wait for its `ci` job; a push opens no screens (its **Web sweep** check passes with nothing to sweep), as seven jobs of 20 minutes after each merge held a third of the org's machines while pull requests queued. The **`ci`** job, the one the `main` ruleset requires, passes only when three jobs that run side by side did: **Lint**, **Types, unused code and the unit tests without coverage** and **Backend tests with the coverage thresholds, and the simulated games**. Each step runs even after one before it failed, so one run reports them all. The first lints with warnings failing (`eslint . --max-warnings 0`; on a PR that changes nothing `convex/` or `shared/` depend on, without those two). The second runs `tsc`, checks for unused files, exports and dependencies (`knip`), and runs `expo install --check` with `EXPO_OFFLINE=1`, so an Expo package that drifts from the versions the installed `expo` lists fails here rather than in an iOS release build. Offline, the check reads that list from the locked `expo` package instead of Expo's server, so a new Expo patch release can't turn `main` red on its own; patches move with a deliberate `npx expo install --fix`. It also runs the unit tests outside `convex/` and `shared/`. The third runs the rest and the simulated games, and fails when the coverage misses the thresholds in `vitest.config.ts`. On `main` and in the merge queue that is every test; a PR runs those it can change (`scripts/lib/ciUnits.mjs`): all of `convex/` and `shared/`, with coverage, when it changes anything there; the scripts' tests and those that read files, always; and the rest, with the tests tagged `simulation`, which play whole games out, only when it changes something they import. A changed config, lockfile or file at the root runs everything. The **Web sweep** uses `scripts/verify/feature-map.json` (`scripts/sweep-plan.mjs`) to decide which screens a PR can affect: static-only PRs skip Playwright, local Convex and Expo and pass straight away (unless sweep or CI tooling itself changed); feature PRs sweep the smoke routes and the affected area's routes; a merge-queue group sweeps what its PRs change since the `main` it was built on, by the same rules; core or unmapped changes and the twice-daily run on `main` sweep every screen. The plan splits the screens (each route signed out and as a leader, a Head and an admin) across up to six **Sweep screens** jobs, about 60 screens each (`scripts/lib/sweepShards.mjs`, `scripts/sweep.mjs --shard i/n`). Each starts a throwaway local Convex backend, seeds it (`scripts/sweep-backend.sh`, `scripts/sweep-seed.mjs`), serves the web app and opens its screens with Playwright, two at a time, failing on a crash screen, a page error, or a tap target under 44×44 at phone size (allow-list: `scripts/verify/tap-targets-allow.json`, [docs/verification.md](docs/verification.md#tap-targets)), and keeping its screenshots as a run artifact (`web-sweep-<shard>`). Metro's transform cache and the local Convex backend binary are cached between runs. The **Web sweep (affected screens on PRs, every screen on main)** job, also required, passes when every shard did or there was nothing to sweep. On a pull request whose Verify web screen jobs open every route the sweep would, those jobs' after pass opens them as all four roles and stands in for the Sweep screens jobs, and the Web sweep passes when each of their after passes did ([docs/verification.md](docs/verification.md#verify-web-in-ci)). On pull requests, **Verify web (area checks, before and after)** runs the web half of `scripts/verify.mjs` in parallel **Verify shard** jobs: the touched areas' web checks, and their routes rendered on the base and on the PR with a pixel verdict ([docs/verification.md](docs/verification.md#verify-web-in-ci)). A core change runs only a few of the Plains' checks, so `main`'s twice-daily run also runs every web check, and posts to Google Chat when one fails. It isn't a required check yet |
| Review gate | `review-gate.yml` | every PR push or label change, and every review or comment by CodeRabbit or Greptile (nobody else's can change the answer; to run it again, rerun the workflow or toggle a label) → posts the commit status **CodeRabbit review (big PRs)** on the PR's head (`scripts/review-gate.mjs`): `pending` while a big PR (`scripts/lib/coderabbitGate.mjs` holds the rule) has no CodeRabbit or Greptile review covering its head, `success` once one does or when the PR isn't big (a Greptile review counts from its submitted review or the "Last reviewed commit" in its summary comment). The `big` and `not-big` labels override the rule, like `pr-status.mjs --big` / `--not-big`. Required by the `main requires ci` ruleset once that lists it |
| Convex Deploy | `convex-deploy.yml` | called by **EAS Update** for each release (and by hand) → deploys the **prod** backend for the release commit, side by side with the update's bundle; EAS Update publishes only once this has succeeded. It deploys nothing if `main` has moved on while it waited, because the newer release deploys. Prod deploys queue one at a time, by hand or not, so two never race, and a deploy for a commit `main` has moved past stops before joining the queue, so it can't replace the newest release's queued deploy. A failure posts to Google Chat on its own, saying the update was held back and the release is not on phones. `workflow_dispatch` deploys prod **only when run from `main`**. From any other ref it deploys a *preview* named after the branch (`--preview-name`), not prod, and a run by hand never publishes an update |
| Convex Deploy (dev) | `convex-deploy-dev.yml` | once the commit has passed `ci` on `main` (a run by hand doesn't wait), after each Release version run for a push to `main` has succeeded (a failed one deploys nothing until it is rerun; one with no release credential succeeds), first of the deploys, and only for a commit that is still `main`'s tip (the run for a merge that Release version numbered is skipped, so nothing follows it; the run for its `chore(release)` commit deploys) → deploys the same functions and schema to the shared **dev** backend (`successful-lynx-56`), which the staging app, the dev web app and local runs use, so a staging build of `main` never calls a function dev doesn't have. Skips with a notice when `CONVEX_DEPLOY_KEY_DEV` isn't set, and refuses a key that isn't a dev key for `successful-lynx-56`, saying so plainly when the key is incomplete (the whole value starts with `dev:successful-lynx-56\|`). Run by hand from a branch to put that branch's functions on dev (do this before sending a branch to the staging app with EAS Staging); the next merge to `main` puts `main` back. Then deploys the dev Plains room (`plains-deploy.yml`) from the same commit |
| Deploy web (dev) | `deploy-web-dev.yml` | once the commit has passed `ci` on `main`, after each Convex Deploy (dev) run for a merge to `main` has finished (succeeded, failed or with no key; not cancelled or skipped), for a commit that is still `main`'s tip, and by hand → publishes the dev web app to `the-shed-web-dev`, so it never ships ahead of the dev backend |
| Backup Convex to GCS | `convex-backup.yml` | weekly, Sundays at 15:17 UTC (Monday 01:17 AEST / 02:17 AEDT), and by hand. Weekly because each export reads the whole prod database, about 9.5 MB of database bandwidth a run. The campus rows of `attendanceMetricsSnapshots` are rebuilt only on Saturday night, for this run: before starting a backup by hand on another day, run `npx convex run --prod attendanceMetrics:recomputeAll`, or the reports show last Saturday's campus numbers. Database export as a zip, then Convex file storage (receipts, event attachments, avatars) copied incrementally to `storage/files/<sha256>` in the same bucket: each file is downloaded once, on the first run after it exists, and `storage/manifest.json` records what is there and which files Convex has since deleted. After the zip lands, business tables replace the previous snapshot in dataset `convex_production`, then eligible typed views and Looker/Sheets report views replace `convex_warehouse`. A report view is rebuilt only if every table it needs was in that zip; otherwise it is dropped. The BigQuery job then checks the warehouse against the previous run (`scripts/warehouse-checks.mjs`): a core table missing or empty, a table that shrank by more than a fifth, or a report view missing posts "warehouse check needs a look" to Google Chat and fails the step. Logs, locks, presence and rebuilt caches (`SHRINKABLE_TABLES` in `scripts/lib/warehouseChecks.mjs`, e.g. `appErrors` after Clear) may shrink: that posts "Backup OK" naming the table, and the run passes |
| EAS Update | `eas-update.yml` | after each Convex Deploy (dev) run for a merge to `main` has finished, whatever its result (succeeded, failed, with no key or cancelled) unless it was skipped (it stood aside for a newer commit), for that commit if it is still `main`'s tip and no earlier run published it, and by hand → the release. **check**, then **tests** waits until the commit has passed `ci` on `main` (`scripts/deploy-wait-tests.mjs`; if it fails, nothing reaches prod or phones, the run fails and Chat says so). **bundle** exports the JavaScript for the `production` and `staging` channels, as `eas update` would itself (`eas env:exec` + `npx expo export`). Side by side with it, **convex** deploys prod Convex (`convex-deploy.yml`) and **plains** the prod Plains room (`plains-deploy.yml`). **publish** waits for them and publishes the exports over the air (`eas update --skip-bundler`) only when prod Convex and the Plains room deployed this commit; otherwise it publishes nothing and fails, and phones stay on the last release. Only builds whose native fingerprint matches receive it, so a change to native code waits for the next store build. Then checks each production update's runtime against the newest finished production store build, raises `appUpdatePolicy.latestOta` to the published version for each platform whose update reaches its store build (`appInstalls:raiseLatestOta`, never lowers it, never touches `recommended` or `minimum`), writes the result to the job summary and posts it to Google Chat (`scripts/eas-update-report.mjs`); the run fails when an update reaches no store build or the latest over-the-air version couldn't be raised. Merges queue in one concurrency group and runs by hand in another, so a run by hand can't cancel a merge's queued run. A run by hand from `main` deploys and publishes the tip again, so a failed release can be retried; it waits for `ci` too unless **skip_checks** is ticked. A run of Convex Deploy (dev) by hand doesn't start it |
| Plains Deploy | `plains-deploy.yml` | called by Convex Deploy (dev) (`dev`) and EAS Update (`production`), on a push that changes the room to the Plains stack's top branch only (`dev`: the repository variable `PLAINS_DEV_BRANCH`, else `feat/plains-pr8`, so a push to a lower branch of the stack doesn't put its older room under a staging build of the top), and by hand → deploys the Plains map room (`plains-server/`, a Cloudflare Worker with a Durable Object per map copy) with wrangler, then sets its `PLAINS_SERVER_SECRET`. `the-shed-plains-dev` talks to dev Convex, `the-shed-plains` to prod. Needs the `CLOUDFLARE_API_TOKEN` and `PLAINS_SERVER_SECRET` secrets and the `CLOUDFLARE_ACCOUNT_ID` variable; the same secret must be set on each Convex deployment |
| Deploy web | `deploy-web.yml` | after each EAS Update run for `main` that published to phones, and by hand from `main`: deploys the newest release phones have to the production website |
| EAS Update (older builds) | `eas-update-legacy.yml` | after each Release version run for a commit that is still `main`'s tip, beside the release, only while the repository variable `LEGACY_RUNTIME_VERSIONS` names an older build's runtime version; otherwise every job is skipped → publishes the same commit for phones still on that build, once **EAS Update** has published `main`'s own update for it (so never before prod Convex has the commit; it waits up to an hour, then fails, and **Re-run failed jobs** looks again) and a gate has passed: every use of a native package the old build doesn't link goes through `requireOptionalNativeModule` (`scripts/eas-update-legacy.mjs check-imports`), and on a macOS runner this commit's bundle runs on the old commit's native code, built for the simulator once and cached: sign in, Home, the World and every game, all upright (`scripts/legacy-smoke.mjs`). A failed gate skips only the older-build publish. Nothing in the release waits for it, so it never holds the prod backend or the main update back. By hand: other **runtime_versions**, and a **test_channel** that no build listens to (required off `main`). See [Publishing to the older build as well](#publishing-to-the-older-build-as-well) |
| EAS Update (older builds), second try | `eas-update-legacy-retry.yml` | after an EAS Update (older builds) run fails because GitHub had no macOS runner for its smoke run (it cancels such a job after 15 minutes) → runs that run's unfinished jobs again, once, if its commit is still `main`'s tip (`scripts/legacy-retry.mjs`). Any other failure is left alone |
| Convex usage check | `convex-usage.yml` | Sundays 22:00 UTC, Monday morning in Sydney (and by hand; **dry_run** prints the Chat card instead of posting it) → reads the whole team's usage for this billing period (from `CONVEX_BILLING_DAY`, default the 4th), database bytes read and written, and lists the 25 functions that moved the most in the job summary; it does so with `CONVEX_ACCESS_TOKEN`, and production file storage with `CONVEX_DEPLOY_KEY`. Posts to Google Chat when database bandwidth or file storage passes `CONVEX_USAGE_WARN_RATIO` (default 0.7) of the plan (`CONVEX_PLAN_DB_BANDWIDTH_GB` and `CONVEX_PLAN_FILE_STORAGE_GB`, default 1 each; set these repository variables to the team's real plan), or bandwidth is on track to exceed it (`scripts/convex-usage-alert.mjs`). The run fails, with the reason and the secret to add in the job summary, when it can't read usage, or when it finds a warning and `GOOGLE_CHAT_WEBHOOK_URL` isn't set. Convex has no documented team usage API: it reads the dashboard's usage query, and the Deployment API's beta `get_current_usage` (which takes a deploy key) answered 404 on this deployment in Nov 2026 |
| EAS Staging (nightly) | `eas-staging-auto.yml` | daily at 17:00 UTC (04:00 AEDT, 03:00 AEST), and by hand → keeps the staging app able to take over-the-air updates. Runs the fingerprint check for the **staging** profile, **iOS only**, and builds and submits staging iOS (as EAS Staging would) only when `main`'s native fingerprint differs from the last finished staging store build, or there is none to compare with (`scripts/eas-staging-auto.mjs`, `scripts/lib/easStagingAuto.mjs`). Otherwise it exits quietly, since EAS Update already sends every merge to the staging channel. It never builds while a staging iOS build is queued or running, never rebuilds a matching build whose submission didn't finish (it says so in the summary instead), and stops once this calendar month (UTC) has seen 12 iOS builds across every profile, leaving room under Expo's free-plan 15 for production. The summary logs that count. It posts to Google Chat when it builds, when a build fails, when the cap holds a needed build back, and when the check itself breaks. A match posts nothing. Never production, Android or `eas update`. By hand it defaults to **dry run** (decide and report, print the Chat card, never build); **pretend_changed** treats iOS as changed so a dry run walks the build path. A run from another branch never builds |
| EAS Staging | `eas-staging.yml` | **manual only**. Builds and submits the staging app. A platform whose native code hasn't changed since its last store build gets the commit over the air (`eas update`) instead, or is skipped if it already has it |
| EAS Production | `eas-production.yml` | **manual only**. Builds and submits the production app. A platform whose native code hasn't changed since its last store build gets the commit over the air (`eas update`, from `main` only) instead, or is skipped if it already has it. Then posts the result (version, build numbers, commit, links) to Google Chat (`scripts/chat-notify.mjs eas-production`) |
| Release version | `release-version.yml` | every push to `main` (and by hand), one run at a time → when the pushed commit didn't raise the version itself, gives `main` its next version (a patch, or the minor or major a `changelog.d` note asks for with `bump:`) in `package.json`, both `package-lock.json` version lines and `app.json`, turns the merged `changelog.d/*.md` notes (or each merge's title, when it wrote none) into a `## [x.y.z] - date` section of `CHANGELOG.md`, deletes those notes, and pushes `chore(release): x.y.z` (`scripts/release-version.mjs`). A commit that set its own version keeps it; merges it overtook before they were numbered, and notes left in `changelog.d/`, go into its section in the same kind of commit. That push runs it again, which finds nothing to do and starts the deploys for the numbered commit. Then posts each merged pull request with the version it shipped in to Google Chat (`.github/scripts/pr-merged-chat.sh`). Pushes with the `RELEASE_DEPLOY_KEY` deploy key (or `RELEASE_PUSH_TOKEN`), because `GITHUB_TOKEN` can't pass `main`'s required `ci` check and its pushes start no workflows. Without either, it posts the merge and stops with a notice, and the merge deploys with the version it has |

A merge to `main` therefore runs **Release version** → **Convex Deploy
(dev)** → **EAS Update**, each starting when the one before finishes, with
**Deploy web (dev)** also following the dev deploy, and **Deploy web** following EAS
Update. **EAS Update (older builds)** starts beside Convex Deploy (dev) and publishes only once EAS
Update has published the same commit. EAS Update is the release: once the commit has
passed `ci` on `main`, it deploys prod Convex and exports the update side by
side, then publishes the update once the deploy has succeeded, so phones never run code that calls functions prod
doesn't have, and a backend change ships in the same PR as the app code
that uses it (`CODING_STANDARDS.md`, "Released apps keep working").
For a few minutes after the deploy, phones still run the last release
against the new backend (and phones on an older build do for days), which a
Convex change must allow: additive schema, nothing removed or renamed that
released code uses.

Release version runs twice per merge: once for the merge, which pushes the
`chore(release)` commit, and once for that commit. Convex Deploy (dev) is
skipped outright for a run whose commit is no longer `main`'s tip, and nothing
follows a skipped run, so the merge's own chain stops at its first step and
the release commit's chain deploys, once, with the new version in `app.json`.
(It has to be skipped: a later run's own commit is `main`'s tip when it
starts, so a dev run that merely stood aside used to start EAS Update and the
rest a second time for the release commit. Until December 2026 every merge
published twice, deployed prod twice and posted both to Chat.) As a second
guard, EAS Update stops before deploying or publishing a commit an earlier
run already published, and says so in the job summary
(`scripts/deploy-once.mjs`); a run by hand always goes ahead. `node
scripts/deploy-chain-replay.mjs` replays recent merges through the rule
without deploying anything. The staging app and the dev web app get new code
only after dev has its functions, and a dev problem never holds back phones
or prod. Convex Deploy (dev)
waits for `ci` to pass on `main` for the commit, and nothing after it goes out
if it fails: dev, the dev web app, prod and phones stay on the last release.
The production website follows the phones: it deploys once they have the release.
For a flake, choose **Re-run failed jobs** on `ci`'s run (`ci` alone fails again), then the failed job of Convex Deploy (dev), and the
rest follows; until then the dev web app and EAS Update stay held as well.
Otherwise merge the fix. (EAS Update's exports are kept for 3 days: to retry
an older run, rerun all of its jobs, not only the failed ones.) To release anyway, run EAS Update from `main` by hand with
**skip_checks** ticked.
After the push that starts it, the chain is three `workflow_run`
levels (the last is Deploy web), the most GitHub allows. If
EAS Update is cancelled by hand for the newest commit on `main`, run it from
`main` by hand.

An update can't hold more than 1,000 files for one platform, or Expo refuses
to publish it and phones get no release (2.17.350). `ci` fails a pull request
that takes either platform over 975 (`scripts/lib/updateAssets.test.mjs`), and
[assets/README.md](assets/README.md) says how the files are counted and how to
stay under.

Both manual EAS workflows take a **platform** input (`both` / `ios` / `android`,
default `both`) and are never triggered by a PR or a merge. Before building,
they compare the commit's native fingerprint (`eas fingerprint:generate` for
the profile) with the last finished store build for that profile and platform
(`scripts/eas-fingerprint-check.mjs`). A platform needs no store build when
the fingerprints match and that build has a finished store submission, because
phones on that build can take the commit over the air. If the newest
over-the-air update for that fingerprint on the profile's channel was
published from the same commit, the platform is skipped. Otherwise (a run
before EAS Update has finished, or a staging run from another branch) the
workflow runs `eas update` to that channel for it instead of building.
Production only publishes `main`: from another branch it warns and sends
nothing over the air, though any platform that needs a store build still
builds. It also publishes nothing if `main` has moved on since the run
started, since that newer merge's own EAS Update run sends it.
A changed fingerprint, no earlier build, or a build whose submission failed
still builds. The run's summary shows both fingerprints and the reason. Tick
**force** to build anyway, for example to refresh the JavaScript bundled into
the store download.

The **prod web app** deploys once a release, after EAS Update has published to
phones: **Deploy web** (`deploy-web.yml`) asks Vercel to build the newest commit
phones have from git, with the project's own settings (`scripts/deploy-web-release.mjs`).
Vercel doesn't deploy on pushes (`git.deploymentEnabled` in `vercel.json`): each
merge cost two or more of the 100 deployments a day its free plan allows, and on
27 Dec 2026 the site fell behind phones. If it can't, it posts to Google Chat: the next
release tries again, or run **Deploy web** from `main`. When Vercel took a
deployment but didn't say it was live in time, look at it there first.
The dev web app is a build of its own, because the Convex URL is inlined at build
time. A separate backend means a separate build, not a re-pointed domain.

Repository secrets these need: `CONVEX_DEPLOY_KEY` (prod backend deploys and
the GCS backup), `CONVEX_DEPLOY_KEY_DEV` (dev backend deploys; a dev deploy
key for `successful-lynx-56`; paste the whole value, which starts
with `dev:successful-lynx-56|`), `VERCEL_TOKEN` + `VERCEL_PROJECT_ID_DEV` +
`GOOGLE_MAPS_WEB_KEY_DEV` (dev web), `EXPO_TOKEN` (EAS Update and both EAS
builds), `CONVEX_ACCESS_TOKEN` (a Convex team access token from Team Settings → Access Tokens, for the usage check), `RELEASE_DEPLOY_KEY` (the
private half of a deploy key with write access, for Release version's push to
`main`; `main`'s ruleset lets deploy keys past the `ci` check) and
`GOOGLE_CHAT_WEBHOOK_URL` (the incoming webhook of the Google Chat space that
gets merges, releases and alerts: Release version, EAS Update, EAS Production,
the backup checks and the usage check all post there).
Only **Release version**, **Convex Deploy (dev)**, **Deploy web (dev)** and the Chat post degrade
gracefully when their secrets are missing. They skip. Convex Deploy, the backup, EAS Update, the
usage check and both EAS builds have no such guard and will **fail** the run,
which is the right behaviour for a deploy but worth knowing before you add a
workflow to a fork. The backup also
needs the repository *variables*
`GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_BACKUP_SERVICE_ACCOUNT` and
`GCS_BACKUP_BUCKET`. The BigQuery load uses the same identity and defaults to
dataset `convex_production` in `theshedsow` (`australia-southeast1`). Override
with repository variables `BQ_DATASET`, `BQ_WAREHOUSE_DATASET`, `BQ_LOCATION`
and `GCP_PROJECT` if needed. After the JSON snapshot publishes, typed views
are created in `convex_warehouse` (override with `BQ_WAREHOUSE_DATASET`),
then flat Looker/Sheets views (`insights_*`, `staff_assignments`,
`attendance_signins`, `requests_status`, `request_recipients`). Connect
Looker Studio or Connected Sheets to that dataset; pick those views, not the
JSON `document` tables. `request_recipients` has BSB and account numbers.
The BigQuery job reads the zip, so the backup service account needs
`storage.objects.get` on the backup bucket, `roles/bigquery.user` on the
project (jobs and `datasets.create` for staging and, if missing, the
warehouse dataset), and `roles/bigquery.dataEditor` on `convex_production`
**and** on the warehouse dataset (`convex_warehouse`, or whatever
`BQ_WAREHOUSE_DATASET` is set to). A dataset the job itself creates is owned
by the backup SA; a pre-created warehouse dataset still needs that
`dataEditor` grant. Without those grants the zip still uploads and the
BigQuery job fails on its own. A local zip converts
with `node scripts/convex-export-to-bigquery.mjs --zip snapshot.zip --out bq-ndjson`.
Manual fallbacks remain `npx convex deploy -y` and `npm run deploy:web`.

### Merge queue

The workflows are ready for GitHub's merge queue, which isn't switched on
yet. Pull requests no longer touch the version files (Release version numbers
`main` after each merge), so the queue can test each PR on top of the latest
`main`, plus any PRs queued ahead of it, and merge them in order. Nobody has
to merge `main` into a PR first.

**What runs where.** The queue builds each group on a temporary
`gh-readonly-queue/main/...` branch and sends a `merge_group` event. Only
`ci.yml` listens for it, so a group gets both required checks, `ci` and
**Web sweep (affected screens on PRs, every screen on main)**, and nothing
else. The group's web sweep plans against `merge_group.base_sha` (the `main`
it was built on), so it opens the screens its PRs can affect, and skips when
they change none. When the group passes, its PRs land on `main` as one push.
Its release commit runs CI with the full sweep, and that push starts the
deploy chain once:
Release version → Convex Deploy (dev) → EAS Update (which deploys prod
Convex, then publishes), with Deploy web (dev) as before. A queue branch can't start a deploy, because
Release version runs only on a push to `main`, and every later step is a
`workflow_run` limited to `main`. `scripts/lib/mergeQueue.test.mjs` fails
if a workflow change breaks either rule.

**Turning it on** (repository admin, in the browser): Settings → Rules →
Rulesets → **main requires ci** → Add rule → **Require merge queue**:

| Setting | Value | Why |
| --- | --- | --- |
| Merge method | Squash | Matches how PRs merge today: one `Title (#N)` commit each, which the Chat post looks up |
| Build concurrency | 1 | The setting limits groups, not jobs. Each group runs up to 11 jobs at once (lint, static, four test shards and the sweep plan, then `ci` and up to four sweep shards), and GitHub's Free plan runs 20 jobs at once. Two groups can take 22 slots and hold up PR runs. One group leaves about half the runners free, and a release commit then restarts only that group. Use 2 for more throughput if PR runs can wait |
| Only merge non-failing pull requests | Yes | A failing PR never reaches `main`, even inside a group whose last PR passes |
| Minimum group size | 1 | A lone PR merges without waiting |
| Maximum group size | 5 | A ceiling, not a batch size: a group takes up to 5 of the PRs already waiting when it is built, and those land as one push with one version. It never makes a PR wait for others |
| Wait time to meet minimum group size | 5 minutes | Only applies when the minimum is above 1 |
| Status check timeout | 60 minutes | A sweep shard has 25 minutes; this covers a queued runner and one slow shard |

Keep **Require status checks to pass** with the same two checks. The
ruleset's bypass list (deploy keys, *always*) covers the new rule too, so
Release version's `RELEASE_DEPLOY_KEY` push of `chore(release)` still goes
straight to `main`.

**After each merge.** Release version pushes a `chore(release)` commit
straight to `main`, about a minute after the merge. GitHub will probably
rebuild any group that was built on the `main` before that commit, so the
group's PRs run CI again. Raising the maximum group size alone doesn't
prevent that, because with a minimum of 1 a ready PR is grouped and merged
without waiting for the next one. To batch PRs into fewer merges and
releases, raise the minimum group size (say to 3) with a wait time (say 15
minutes). A lone PR then waits up to that long before its group is built.

**For agents and the orchestrator:**

- `gh pr merge <N> --auto` adds a PR to the queue. If its required checks
  are still running, GitHub queues it once they pass; if they have passed, it
  joins the queue straight away. The queue's own merge method applies, so
  `--squash`, `--merge` and `--rebase` make no difference. Agents still never merge; only the orchestrator
  queues PRs.
- PR branches no longer need `main` merged in before they merge (the
  ruleset doesn't require branches to be up to date). The home-made queue
  (`~/agent-ops/merge-queue-*.sh`) and its main-merging helper can retire.
- A group that fails removes the PR that broke it from the queue, and the PRs
  behind it are rebuilt without it. Fix the PR and add it again. A push to a
  queued PR also removes it from the queue.
- `gh pr view <N> --json mergeStateStatus,autoMergeRequest` shows whether
  a PR is waiting on auto-merge, and the PR's page shows its place in the queue.

### Releasing to TestFlight and the App Store

Builds and store submissions are **manual**, driven from GitHub Actions and run
from `main`, except that **EAS Staging (nightly)** builds staging iOS by itself
when `main`'s native code has moved past the staging build (see the table
above). Staging and production are **separate workflows**, not one workflow
with a profile input:

- *Actions → EAS Staging → Run workflow*
- *Actions → EAS Production → Run workflow*

Each takes a single **platform** input: `both` (default), `ios` or `android`.
It builds then submits in one run (EAS performs the submit server-side once the
build finishes).

CI and this Mac use one eas-cli release: `eas.json` `cli.version` names it
exactly (eas-cli refuses to run under any other version), and the EAS
workflows set up the same one with `eas-version`. To move to a new release,
change all four together (`scripts/lib/easCliPin.test.mjs` fails if they
differ) and run `npm install -g eas-cli@<version>` locally.

**Android builds run Gradle gently.** The `preview`, `staging` and
`production` profiles set `android.gradleCommand` to the usual task plus
`--no-parallel --max-workers=2 -Pkotlin.compiler.execution.strategy=in-process`.
Since the native release with Skia (#696), EAS's standard Android builder
(4 vCPUs, 16 GB) ran out of memory: with Gradle's parallel mode it compiled
Skia's and Worklets' C++ for four ABIs at once next to a separate Kotlin
compiler process, and the kernel killed the Gradle daemon (builds 56 and 57,
"Gradle build daemon disappeared unexpectedly"). These flags run one module's
tasks at a time and compile Kotlin inside Gradle's own heap. They live outside
the native fingerprint, so changing or removing them needs no new store build.
To see whether they're still needed, drop them from the `staging` profile and
run a staging Android build without submitting it
(`npx eas build -p android --profile staging`), which runs the same
`:app:bundleRelease` task as production: if it finishes, drop them everywhere. A paid plan's `resourceClass: "large"`
(8 vCPUs, 32 GB, $2 a build instead of $1) would also fix it.

There are two app variants (defined in `app.config.js` + `eas.json`) that
install side-by-side, so testers can keep production while testing staging:

| Profile      | App name           | Icon                        | Bundle id / package          | Convex backend                  |
| ------------ | ------------------ | --------------------------- | ---------------------------- | ------------------------------- |
| `staging`    | The SHED Staging   | dark (cream logo on green)  | `au.org.sow.theshed.staging` | dev (`successful-lynx-56`)      |
| `production` | The SHED           | light (green logo on cream) | `au.org.sow.theshed`         | prod (`giant-bloodhound-191`)   |

**Ship staging first, then production:**

1. **Staging**: run **EAS Staging**. It builds and, when done, submits to the
   *The SHED Staging* app's TestFlight.
2. **Test** on TestFlight against the dev backend.
3. **Production**: run **EAS Production**. It builds and submits to
   *The SHED*'s TestFlight. To put it on the public App
   Store, open App Store Connect, attach the build to an App Store version,
   complete the metadata, and **Submit for Review** (TestFlight is just where
   uploaded builds live; promotion to the App Store is a separate manual step
   there).

> **First staging release only**, otherwise Google sign-in fails in the staging
> app: run `npx eas credentials` for `au.org.sow.theshed.staging`; add the
> staging Convex callback
> `https://successful-lynx-56.ap-southeast-2.convex.site/api/auth/callback/google` to the
> Google OAuth web client; and set the Google auth env vars on the dev/staging
> Convex deployment (`npx convex env set ...`).

### Publishing to the older build as well

After a release that needs a new store build (its native fingerprint
changed), `eas update` publishes only for the new runtime, so phones still on
the older build stop getting updates until they install the new one. For a
couple of weeks, each merge can go to both:

1. **Just before the native release merges**, find today's builds' runtime
   versions (they become the older builds once it merges): on expo.dev, *Builds*, open the
   newest finished production build for each platform (and the staging ones,
   for testers) and copy **Runtime version**, or run
   `eas build:list --build-profile production --status finished --limit 1 --platform ios --json`
   and read `runtime.version` (the same for `android` and `staging`).
2. Set the repository variable **`LEGACY_RUNTIME_VERSIONS`** (*Settings →
   Secrets and variables → Actions → Variables*) to them, separated by
   commas. Until the native release merges they are main's own runtimes and
   are skipped, so setting it early is harmless. From that merge on,
   **EAS Update (older builds)** publishes each merge for them as well, on each build's own channel, after its
   compatibility gate passes. A failed gate skips only those publishes:
   phones on the older build stay on the last update that passed, and the
   run's summary says why.
3. **Two weeks later**, empty the variable. Nothing else changes.

A runtime that is main's own (the new build is out and matches) or that no
EAS build has is skipped with a warning, so a value left in the variable does
no harm. To try it without reaching anyone, run the workflow by hand with a
**test_channel** such as `legacy-test`: no installed build listens to it.

### Forcing phones onto a new store build

A **minimum store build** per platform sends every install on an older store
build to the store with the full-screen "Update The SHED" blocker, whatever
over-the-air version it runs. (`minimum` can't: an update raises the version
an old build reports.) The app knows its build from native values an update
can't change: the iOS build number, and on Android the build's runtime
version looked up in `ANDROID_BUILDS_BY_RUNTIME` (`shared/appLinks.ts`).
Dev, staging and preview builds and the web app never report a build, and a
build the app can't recognise is never blocked. The staging app has no store
to send anyone to and never asks.

- **iOS** waits for the App Store: the minimum is enforced only once the hourly
  lookup shows the version that build shipped with live
  (`IOS_STORE_BUILDS`), so it can be set as soon as the build is submitted.
- The hourly lookup asks Apple for a fresh reply (a changing `t=` parameter:
  Apple serves a cached reply for a URL it has seen, and on 2 Dec 2026 the
  bare URL still answered 2.11.10 after 2.14.90 went live), and it only ever
  raises `storeLive`: an older answer is logged and ignored, so a stale reply
  can't lift the minimum. If a release is pulled from the App Store, set the
  live version back by hand (run without `onlyRaise`, it sets any version):
  `npx convex run --prod appInstalls:recordStoreVersion '{"platform":"ios","version":"2.11.10"}'`.
- **Android** has no lookup, so it's enforced as soon as it's set: set it only
  once the Play release is live for everyone (100% rollout).
- A new store build goes in `IOS_STORE_BUILDS` or `ANDROID_BUILDS_BY_RUNTIME`
  (its runtime) before it can be a minimum; `setUpdatePolicy` refuses one the
  app couldn't recognise.

Run these from a checkout of `main` (they're production commands):

```bash
# How many installs seen in the last 30 days are on each build (build null:
# an app too old to say). The ones below the minimum are the phones it blocks.
npx convex run --prod appInstalls:installsByBuild

# iOS: send everything older than build 66 to the App Store, from when 2.17.374
# is live there (safe to run before then).
npx convex run --prod appInstalls:setUpdatePolicy '{"platform":"ios","minimumBuild":66}'

# Android: send everything older than build 60 to Google Play. Only once 60 is
# live for everyone on Play.
npx convex run --prod appInstalls:setUpdatePolicy '{"platform":"android","minimumBuild":60}'

# Lift it (open phones lose the blocker within seconds).
npx convex run --prod appInstalls:setUpdatePolicy '{"platform":"ios","minimumBuild":null}'
npx convex run --prod appInstalls:setUpdatePolicy '{"platform":"android","minimumBuild":null}'
```

A blocked phone sees "Update The SHED" and "This version of The SHED is no
longer supported. Update in the App Store to keep using it." (Play Store on
Android, or the policy's `message` when one is set), with one button that
opens its store page.

A phone only reports its build once it has an update from this release on
(older bundles send none, and `minimumBuild` can't block them). So an older
build's runtime comes out of `LEGACY_RUNTIME_VERSIONS` only when both hold:
its platform's minimum is enforced, and `installsByBuild` shows that
platform's phones reporting their build (few or no `build: null` rows left).
Taken out sooner, a phone still on a bundle from before this release gets no
more updates and is never blocked.

## Production backend + web hosting

Both deployments run in **Sydney** (`aws-ap-southeast-2`); their URLs carry the
region, e.g. `https://giant-bloodhound-191.ap-southeast-2.convex.cloud`. They
replaced the US deployments `industrious-robin-425` (dev) and
`outgoing-stoat-395` (prod) in 2.0.0. A deployment's region can't change, so
moving one means a new deployment plus a data export/import; usage outside the
US is billed at 1.3x.

Convex has two deployments: **dev** (`successful-lynx-56`, used by local
dev and the `convex dev` watcher) and **prod** (`giant-bloodhound-191`). Push
backend code to prod with:

```bash
npx convex deploy -y
```

Prod env vars are managed with `npx convex env set --prod ...` (JWT keys,
SITE_URL/APP_URL, Resend are set; Google OAuth + directory-sync vars need
`--prod` copies when configured). Re-seed prod with the real admin email via
`npx convex run --prod admin:seed '{"adminEmail":"you@sow.org.au"}'`.
`NIGHTLY_JOBS_PAUSED=true` (for the shared dev deployment) makes the nightly
Insights, attendance metrics and church map crons do nothing. The paused
attendance-metrics run also skips what it schedules: the campus weekly chart,
staff trends, the roll call's member order (roster history) and Admin's
member-pair suggestions. Run them by hand with
`npx convex run attendanceMetrics:recomputeAll` or
`npx convex run weeklyInsights:rebuildAll` when you need fresh numbers.

The same app runs in the browser via react-native-web, hosted at
**<https://theshed.sow.org.au>** (Vercel project `the-shed-web`, served on the
custom domain `theshed.sow.org.au` in the `sow.org.au` DNS zone),
**pointed at the prod deployment**. Mobile production builds (eas.json) use
prod too; local dev, the staging and preview app builds and the dev web
app use the dev deployment. Redeploy the site with:

```bash
npm run deploy:web
```

(`web/vercel.json`, like the root `vercel.json` that Vercel's own build
uses, provides an SPA fallback for the dynamic routes. Missing files under
`/_expo/` and `/assets/` are left out of it so they 404: a tab still running
an older release then gets a clean chunk-load error and reloads, instead of
being handed the HTML page as JavaScript.) When Google sign-in is configured, also set the deployment's
`SITE_URL` to the hosted URL so web OAuth redirects return there:

```bash
npx convex env set SITE_URL https://theshed.sow.org.au
```

A parallel **dev web** runs at **<https://the-shed-web-dev.vercel.app>** (a
separate Vercel project `the-shed-web-dev`), built against the **dev** Convex
deployment (`successful-lynx-56`). Because the Convex URL is inlined at
build time, the dev site is its own build/project rather than a re-pointed
domain. It auto-deploys on every merge to `main` via the
`Deploy web (dev)` GitHub Action, which needs two repo secrets: `VERCEL_TOKEN`
and `VERCEL_PROJECT_ID_DEV` (the `the-shed-web-dev` project id). You can also
build/publish it on demand with:

```bash
VERCEL_PROJECT_ID_DEV=<dev-project-id> VERCEL_TOKEN=<token> npm run deploy:web:dev
```

### Email links and universal links

Every notification email ends with an "Open in THE SHED" link to the hosted
web app (`APP_URL` env var, e.g. `/request/<id>`), so emails work for
everyone immediately. To make those same HTTPS links open the **native app**
when installed (iOS Universal Links / Android App Links, already configured
in app.json via `associatedDomains` and `intentFilters`), Vercel's build
(root `vercel.json`) copies `web/.well-known/apple-app-site-association` and
`web/.well-known/assetlinks.json` into the site. If Play's app-signing key or
the EAS Android keystore changes, add its SHA-256 fingerprint to
`assetlinks.json` (see LAUNCH.md).

## Tests

```bash
npm run test:coverage
```

`convex-test` runs the backend in memory, so the suite needs no deployment.
CI fails below 100% line and function coverage of `convex/` and `shared/`.
The **web sweep** in CI (`scripts/sweep-backend.sh`, `scripts/sweep.mjs`) opens
every screen against a seeded local backend, signed out and as three roles.

`node scripts/verify.mjs` runs the checks and opens the screens a branch
affects ([docs/verification.md](docs/verification.md)). On a PR branch that
means only the areas the diff touches, after the change only, on web, plus
the iOS Simulator when one of those areas has an iOS check or the diff touches
native or touch code; `--before` adds before screenshots from the base. A core
change (theme, navigation shell, shared UI, Convex schema or auth), `--full`
and any run on `main` cover everything: every area, before and after, web and
iOS. `--dry-run` prints the plan. Runs from several worktrees
can go at once: each picks free ports, and only the iOS steps wait for the
one simulator (`--no-ios` runs never wait).

To play The Plains locally, run the map room beside a local Convex backend
(the room has no `package.json` of its own; `npx` fetches wrangler):

```bash
# 1. Give the local Convex a room secret (any long random string).
npx convex env set PLAINS_SERVER_SECRET <secret>
# 2. Start the room against that Convex's HTTP site (its .convex.site URL; the port is the backend's + 1 locally).
cd plains-server && npx wrangler@4.164.0 dev --var CONVEX_SITE_URL:http://127.0.0.1:<site port> --var PLAINS_SERVER_SECRET:<secret>
# 3. Point the app at it.
EXPO_PUBLIC_PLAINS_ROOM_URL=ws://127.0.0.1:8787 npx expo start
```

`wrangler dev` keeps its state in `plains-server/.wrangler/`, which git,
ESLint and knip ignore. In a dev build, `globalThis.plainsLag = true` adds
150 ms (±50) each way to the room's messages, and `globalThis.plainsTrace`
(a function) is handed every frame the field draws, to compare what the
phone drew with what the room sent (`docs/plains/DESIGN.md`, "The phone and
the room in step").

Signed-in testing uses the `e2e-auth` bypass: `src/app/e2e-auth.tsx` handles
`/e2e-auth?email=…&secret=…` in dev builds (or with `EXPO_PUBLIC_E2E=1`), and
the backend accepts it only when `E2E_AUTH_ENABLED` is `true` and the secret
matches `E2E_AUTH_SECRET`. Never set either on prod: `E2E_AUTH_ENABLED` also lets people into Plains maps that aren't open yet (`shutTo` in `convex/environment.ts`).

## Not yet implemented

- The whole-**staff-year** range for the SOW Insights view: supported by the
  shared logic (`STAFF_YEAR_RANGE`) but not precomputed or offered (campuses
  get whole calendar years from their weeklies instead).
