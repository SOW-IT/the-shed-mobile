# The Plains: design (grill round 1, handed off)

A MapleStory-style part of the World: a portal from the Garden leads to The Plains, where you walk with a joystick, fight snails, earn EXP and level up. This file holds everything worked out so far, so another agent can pick it up. No app code has been written.

Decisions with lasting weight: [ADR 0024](../adr/0024-plains-live-map-on-durable-objects.md). Terms: [World glossary](../context/world.md), "The Plains" section.

## Daniel's words

**3 Dec 2026, 4:20pm** (the ask):

> i want a new subagent to work on a new feature in the app where if i go through a portal (replace The Beach) with The Plains
> and from then it will be like a Maplestory (experience to level up and get skills), default sword max level 10 for now
> Wilfred Teh above the notice board in the garden sells armour/weapons (some weapons only allowed to be equipped by certain classes that are chosen at level 5)
> He also buys spoils from monsters
> The Plains have green snails and The Plains 2 have red snails + blue etc. similar to maplestory
> and after the plains 3 it will be the forest 1 where you will see mushrooms and slimes more that are harder
>
> From the plains make the device landscape and show a joystick on the bottom left where the user can walk around (they can also tap like currently) and on the bottom right a basic attack button (skills will be later that can be equipped in the slots around the basic attack
>
> the map for the plains and forest are bigger so the player will be mostly centered as they walk around and move the camera around as they go to different parts of the map
> new enemies spawn and run towards the player, and when they are killed new ones spawn
> show a health bar at the bottom middle and experience as well
> and place to drink potions (red and blue)
>
> when a player dies they respawn in the garden with half their exp of the current level

He asked for it to be grilled first with Matt Pocock's `/grill-with-docs`.

**4:25pm:** "try not to overload convex with this"

**4:32pm:** "is there another game-focused db/multiplayer be store we can use? and store only the milestones/etc on convex?"

**4:34pm:** "use cloudflare durable objects"

**4:37pm:** "actually can you create a draft pr with all the context so another agent can work on it?" (this PR)

## Facts looked up in the code (3 Dec 2026, at 2.14.123)

- **The portal.** Places and pads are `PLACES` and `PORTALS` in `shared/world.ts`. The Garden's gate pad (`{ to: "beach", x: 0, z: -10 }`) goes to The Beach, and the Beach's pad leads back. The Beach has towels (`SEATS`), a sea (`inWater`) and a kickable ball (`shared/ball.ts`, a `beach` table in `convex/schema.ts`). Older apps travel there through `world.travel` / `canTravel`, so the server has to keep accepting it.
- **Every place shares the Garden's floor and fixed camera** (`WALK_BOUNDS`, `src/world/camera.ts`; ADR 0021). The scenes are plain React Native views with no GL. A bigger map with a following camera is new work.
- **Wilfred Teh already has a look**: `WILFRED` in `shared/world.ts` (id `npc:wilfred`: side-swept black hair, square glasses, royal blue flannel, khaki trousers, orange shoes). Garden Dash draws him as a chaser (`src/world/chaseFigurePose.ts`). He isn't in the World yet.
- **The boards.** `OBSTACLES` in `shared/world.ts` has two boards at the back of the Garden. On the left, `notices` (-3.0, -6.0) is the **Notice board**: admins' notices and your notifications. On the right, `noticeboard` (3.0, -6.0) is the **Calendar board** (`src/world/Garden.tsx` labels it that). "Above the notice board" most likely means behind the left one.
- **Landscape already works over the air**: `useLandscape(on)` in `src/components/games/landscape.ts` (iOS). It asks for the native module through `requireOptionalNativeModule`, so a build without `expo-screen-orientation` draws the game turned instead. Android stays portrait, and a browser tab can't be turned.
- **Installed and usable**: `react-native-gesture-handler` ~3.3 (Pan/Tap gestures used in `src/components/AttendanceRow.tsx`) and `react-native-reanimated` 4.7.1, enough for a joystick and attack button. `@shopify/react-native-skia` is installed, but only newer builds have its native module (`hasSkia()` in `src/lib/skia.ts`), so anything drawn with Skia needs a views fallback (as `ChaseSkiaStage` / `ChaseStage` do).
- **Coins and the Bag exist**: SOW coins live on `worldWallets`, with every change in `coinLedger`. They're earned from top-3 game leaderboard places (at most 30 a person per board) and spent at Sijin's furniture shop and the farm shop. The **Bag** holds seeds, feed and harvest. Nothing RPG-like exists: no levels, EXP, HP, monsters, weapons or armour.
- **Convex Auth issues one-hour RS256 tokens** and serves the public keys at `<CONVEX_SITE_URL>/.well-known/jwks.json`, so a Cloudflare worker can check a player's existing sign-in token with no new login.
- **The Garden's write budget** is about 15 document writes a minute for a typical player (`docs/context/world.md`, "Write budget"). Database bandwidth is the Convex limit this app reaches first (AGENTS.md).

## Decided so far

- **The live map runs on Cloudflare Durable Objects** (4:34pm). One room per map copy: monsters, hits, everyone's positions and other players. Phones talk to it over a plain WebSocket, so no native module is needed. **Convex keeps only milestones**: EXP, level, items, gold, deaths. ADR 0024.
- **Keep Convex light** (4:25pm). Combat, spawning, monster movement, HP and the camera never cost a Convex call per hit, step or tick (Q10 and Q14 hold the budget).

## Round 1: questions and recommendations

"Yes" to a question accepts its ➡️ recommendation.

❓ **Q1** - **First PR's size**: The whole ask is too big for one PR you can test. Shall the first (staging) PR be:
the gate pad goes to **The Plains** (one map) · landscape with a **joystick** bottom-left (tap-to-walk still works) and an **attack button** bottom-right (empty skill slots drawn around it) · a bigger map with the **camera following you** · **green snails** spawning, walking at you, dying, and new ones spawning · **HP and EXP bars** bottom-middle · **levelling up** (to 10) · **dying → back in the Garden** with the EXP penalty · everyone uses the **starter sword**.
And later PRs, in this order: (2) Wilfred Teh by the notice board, coins/spoils, buying weapons and armour, selling spoils · (3) red and blue potions and the potion slots · (4) The Plains 2 and 3 (red and blue snails…) · (5) classes at level 5 and class-only weapons · (6) Forest 1 (mushrooms, slimes) · (7) skills in the slots.

➡️ Yes, that split. (Potion slots drawn empty in PR 1 so the layout is set.)

_Status: open: Daniel hasn\'t answered._

---

❓ **Q2** - **Alone or together in the Plains?**
(a) **Alone**: the Plains are yours only, your snails are your own; in the World's people list you show as "In The Plains". About **2 to 3 Convex calls a minute** per player (see Q10).
(b) **See other people** walking in the same Plains, each phone with its own snails. Joystick walking has to be sent about twice a second: about **120 writes a minute per player**, and each one is pushed to everyone else in the room (10 players ≈ 1,200 writes and ~11,000 row pushes a minute). That is 40 to 50 times the Garden's typical player (about 15 writes a minute).
(c) **Shared snails**: everyone fights the same monsters, like real MapleStory. The server has to move the monsters several times a second and record every hit: roughly **300+ writes a minute per room just for monsters, plus about 60 a minute per player for hits**, all pushed to everyone. By far the most Convex use and work.

_Status: decided 4:34pm._ ✅ **Decided 4:34pm**: shared maps on Cloudflare Durable Objects ("use cloudflare durable objects"), so (c): everyone in a map sees each other and fights the same snails, and none of that touches Convex. Recorded in `docs/adr/0024-plains-live-map-on-durable-objects.md`. Whether the *first* PR is already shared is Q12.

---

❓ **Q3** - **What happens to The Beach?** "Replace The Beach" — shall the gate pad go to The Plains and The Beach (with its ball) be gone from the app, while the server still lets older apps that haven't updated go to the Beach until they do?

➡️ Yes: the Beach is gone for updated apps; old apps keep working.

_Status: open: Daniel hasn\'t answered._

---

❓ **Q4** - **The look of the Plains**: MapleStory is side-on with jumping and platforms. Shall the Plains instead be drawn like the Garden (looking down at an angle, same characters, walk in any direction, tap to walk), just bigger with the camera following you?

➡️ Yes, Garden-style from above, no jumping. (Side-on would mean a new kind of drawing and new characters.)

_Status: open: Daniel hasn\'t answered._

---

❓ **Q5** - **Where your level is kept**: Shall level, EXP (and later items) be saved on the server against your account, so it follows you to another phone or the web, saved at moments (level up, dying, leaving the map, and at most once a minute while playing) rather than every hit or kill?

➡️ Yes, saved in Convex at those moments, batched (one write carries all the kills and EXP since the last one). With Durable Objects the **map room** writes them, not the phone (Q14); Convex still refuses impossible jumps.

_Status: open: Daniel hasn\'t answered._

---

❓ **Q6** - **"Default sword max level 10"**: Does this mean everyone starts with the same basic sword, and **you** can level up to **level 10** for now (classes come at 5)? Not a sword that itself has levels.

➡️ Yes: one starter sword for everyone, player level capped at 10 for now.

_Status: open: Daniel hasn\'t answered._

---

❓ **Q7** - **Dying**: "half their exp of the current level" — shall dying take away half the EXP you've built up **towards the next level** (you never drop a level; at 0 EXP you lose nothing), and you come back in the Garden with full HP?

➡️ Yes.

_Status: open: Daniel hasn\'t answered._

---

❓ **Q8** - **Money for Wilfred** (decided now because it shapes what's saved; built in PR 2): Shall the Plains use **SOW coins** (the same ones as the farm, furniture and games), or its own money only for weapons, armour and potions?
(a) SOW coins: one wallet, spoils can pay for furniture too. Grinding snails would then out-earn the games (top-3 leaderboard pays at most 30 coins a game).
(b) Its own money (e.g. "gold"), separate from coins.

➡️ (b) Its own money, so the furniture and farm economy doesn't change.

_Status: open: Daniel hasn\'t answered._

---

❓ **Q9** - **On the web** (a browser can't turn sideways): shall the web show the same landscape layout in the window, with the on-screen joystick and attack button for touch, and on a keyboard arrow keys/WASD to walk and space to attack?

➡️ Yes. And iPad the same as iPhone, sideways.

_Status: open: Daniel hasn\'t answered._

---

❓ **Q10** - **Keeping Convex light** (your 4:25pm "try not to overload convex with this"): Shall this be the rule for the Plains, now and in the later PRs?
- **On the phone only, never a Convex call:** walking, the joystick, the camera, snails spawning, moving and chasing, every hit, HP, kills.
- **Written to Convex only at milestones:** entering and leaving the Plains, a level up, dying, an EXP checkpoint (at most once a minute, carrying everything since the last), and later each shop buy or sell and each equip.
- **Read:** one small query for your own Plains profile (level, EXP, later gear and gold), one row, which only changes when you save. No live data per monster or per person.

Rough cost for one player in the Plains, if the first PR is solo on the phone (Q12 a); with the room, Q14 has it lower:
| | Calls a minute |
| --- | ---: |
| EXP checkpoint | at most 1 |
| Level up (early levels, a few minutes apart) | under 1 on average |
| The World's existing idle heartbeat while you're away in the Plains | about 1.3 (already there today) |
| Entering / leaving, dying | a single write each, once per trip |
| **Total** | **about 2 to 3**, against about 11 for a typical Garden player |

The server also refuses a checkpoint that claims more EXP than the map could give in the time since the last one, so a cheat can't skip levels, without the server watching each fight.

➡️ Yes, that rule and that budget. A test pins it like the Garden's write budget test does.

_Status: open: Daniel hasn\'t answered._

---

❓ **Q11** - **A separate game server for shared maps?** (your 4:32pm question). This only matters if you want shared Plains (Q2 b or c); with Q2 (a) nothing new is needed. The split would be: the **game server** runs the live map (walking, snails, hits) for everyone in it, and **Convex keeps only the milestones** (EXP, level, items, gold, deaths), written by the game server, not the phone, so a phone can't fake them.

Compared at our size (tens of people at once at most). Every one of them has a plain JavaScript/WebSocket client, so none needs a native module or a store build:

| | Cost at our size | Running it | Server can check fights (anti-cheat) | Status |
| --- | --- | --- | --- | --- |
| **Cloudflare Durable Objects + PartyServer** | Probably **$0** on the free plan; **$5/month** Workers Paid covers it with lots to spare (1M requests + 400k GB-s a month). An empty map sleeps and costs nothing | Nothing to run or patch; deploys like a website | Yes: the map's code is TypeScript, and can share `shared/` code with the app | Cloudflare-owned since 2024, actively developed |
| **Colyseus** (self-host on Fly.io, or Colyseus Cloud) | Cloud **$15/month** per location (no free tier); a small Fly.io machine is a few $/month | A server that's always on, to update and watch | Yes: built for authoritative rooms, TypeScript | Open source (MIT), active |
| **Nakama** (Heroic Labs) | Self-host free but needs its own database too; Heroic Cloud is priced per CPU (about **$6.67/CPU/day**, i.e. ~$200+/month), with support plans from $2,000/month | The most to run: server + database | Yes (TypeScript runtime) | Active, aimed at studios |
| **Photon Realtime** | Free 20 at once is **development / non-commercial only**; 500 at once is **$95/month** | Nothing to run | **No**: it only relays messages between phones, so each phone decides its own fights | Active, aimed at Unity |

What you'd set up for the recommended one (I won't create any account): a Cloudflare account, a Cloudflare API token saved as a GitHub secret for deploys, and one shared secret set in both Cloudflare and Convex so only the game server can write milestones. It also adds a second backend to the release chain (a deploy step after Convex's).

_Status: decided 4:34pm._ ✅ **Decided 4:34pm: Cloudflare Durable Objects.** The questions that follow from it are Q12 to Q14.

Prices looked up 3 Dec 2026 from the vendors' pricing pages and recent write-ups (Cloudflare's own pricing page wasn't fetched; some third-party figures disagree); check them again before signing up.

---

❓ **Q12** - **Does the first staging PR already use Durable Objects?**
(a) **Solo first, then the room.** PR 1 is everything in Q1, with the snails and fights running on the phone. The game rules (snail moves, hits, EXP, spawning) are written once as plain TypeScript in `shared/`, so PR 2 moves that same code into the Durable Object room and adds other players. PR 1 saves EXP straight to Convex, capped per minute. You can test how it feels on staging today, without waiting on a Cloudflare account.
(b) **Room from day one.** PR 1 waits until you've set up Cloudflare (Q13). It's bigger, and it changes the deploy chain, so it needs a CodeRabbit/Greptile review. You test on staging only once the dev worker is deployed.

➡️ (a). It isn't blocked on you, and it gets you testing the joystick, the camera and the snails soonest. Nothing is thrown away, because the room runs the same `shared/` code. One catch: PR 1 would merge to main, so phones would briefly write their own EXP until PR 2 (capped, and the Plains are new, so little is at stake). If you'd rather never have that, keep PR 1 as a draft on staging until PR 2 is ready and merge them together.

_Status: open: Daniel hasn\'t answered._

---

❓ **Q13** - **What you'd set up for Cloudflare** (I create nothing). Shall it be:
1. A **Cloudflare account** on **Workers Paid ($5/month)**. The free plan's 100,000 requests a day could run out on a busy evening, and Paid includes 1M requests and 400,000 GB-s a month.
2. An **API token** with permission "Edit Cloudflare Workers", saved as the GitHub secret **`CLOUDFLARE_API_TOKEN`**, and your account id as the GitHub variable **`CLOUDFLARE_ACCOUNT_ID`**.
3. One random secret, which you make and paste in three places: the GitHub secret **`PLAINS_SERVER_SECRET`**, and the Convex env var **`PLAINS_SERVER_SECRET`** on both dev and prod (`npx convex env set`, or the dashboard). It's how Convex knows a milestone came from the room.
4. **Two workers, deployed only by CI**, never from this Mac: `the-shed-plains-dev` (talks to dev Convex, used by staging) and `the-shed-plains` (prod Convex). A new workflow, `plains-deploy.yml`, runs `wrangler deploy` with those secrets: dev after the dev Convex deploy, prod inside the release chain before the over-the-air update is published, so phones never get an app that needs a room that isn't there. The worker lives in its own folder (`plains-server/`, its own `package.json`), so the app's `package.json` and its native fingerprint don't change.

➡️ Yes, that setup. Needed only for PR 2 if Q12 is (a).

_Status: open: Daniel hasn\'t answered._

---

❓ **Q14** - **How the room trusts players, and how kills become EXP.** Shall it work like this:
- **Joining:** the phone opens the room's WebSocket with the Convex sign-in token it already has. The room checks it against Convex's public keys (`<convex site>/.well-known/jwks.json`, which Convex Auth already serves) once, on connect. There's no extra Convex call and no new login. Tokens last an hour, so the phone reconnects with a fresh one when it's refreshed.
- **Playing:** the phone sends only inputs (joystick direction, "attack"). The room moves everyone and the snails, decides hits from where it says people are, and enforces attack speed and reach. A phone can't claim a kill.
- **EXP:** the room adds up each player's kills and sends Convex one signed batch: on level up, on death, on leaving, and at most once a minute. It goes to a Convex HTTP endpoint checked with `PLAINS_SERVER_SECRET`, with a batch number so a resend is counted once. Convex also refuses more EXP than the map could give in that time, in case the secret ever leaks.
- **Cost:** for Convex, about 1 to 2 writes a minute per player plus the one profile query. That's less than Q10, because the phone writes nothing. For Cloudflare, a busy evening (10 people, 6 hours) is about 3M requests and 80,000 GB-s a month: inside Workers Paid's included amounts, so **about $5/month in total**.

➡️ Yes.

_Status: open: Daniel hasn\'t answered._

## Next agent: start here

1. **Get the open questions answered first.** Q1 and Q3 to Q10 and Q12 to Q14 are open: Daniel hadn't answered when this was handed off. Send them to Daniel through the orchestrator (write the round to a file and say `GRILL ROUND <N> READY: <file>`). Don't build on a recommendation he hasn't accepted. Q12 (solo first, or the room from day one) and Q13 (his Cloudflare setup) decide what PR 1 is.
2. **Then the next round.** These follow from the answers: combat numbers (snail HP, damage, EXP curve to level 10, attack reach and speed, spawn count and rate); map size and layout; what the HUD shows and where (the brief puts HP/EXP bottom middle, joystick bottom left, attack bottom right with skill slots around it, potion slots); what "In The Plains" looks like to people in the Garden; where Wilfred stands; gold's name. Keep `docs/context/world.md` ("The Plains") and `docs/adr/` up to date as terms and decisions settle (Matt Pocock's grilling and domain-modeling skills).
3. **The PR split (Q1, as recommended; Daniel decides):**
   1. Portal to The Plains (replacing the Beach for updated apps) · landscape · joystick + tap to walk · attack button with empty skill and potion slots · bigger map, camera follows · green snails spawn, chase you, die, respawn · HP and EXP bars · levelling to 10 · death → Garden, losing half the EXP towards the next level · starter sword. If Q12 is (a), the game rules live in `shared/` as plain TypeScript so the Durable Object room can run the same code.
   2. The Durable Object room (if Q12 is (a)): shared maps, the room writes milestones to Convex, the `plains-deploy.yml` workflow.
   3. Wilfred Teh by the notice board, gold, buying weapons and armour, selling spoils.
   4. Red and blue potions in their slots.
   5. The Plains 2 and 3 (red and blue snails…).
   6. Classes at level 5 and class-only weapons.
   7. Forest 1 (mushrooms, slimes).
   8. Skills in the slots.
4. **Hard rules, whatever is decided:**
   - Schema changes are additive only (list them in the PR). Nothing an older app calls is removed or renamed; older apps can still reach the Beach.
   - iOS and web only, no Android work.
   - No new native dependency, and no `runtimeVersion` change: it must ship over the air. Use `useLandscape`, gesture-handler and reanimated; if something truly needs a native module, stop and say so.
   - Combat never calls Convex: no call per hit, step, tick or kill. Convex gets milestones only, batched.
   - Every Plains PR is staging-first: open it as a draft, say `STAGING READY: <what to try>`, and it's reviewed only after Daniel has tested it on staging.
   - No agent creates a Cloudflare account, API token, secret or worker. Daniel does (Q13). The worker deploys only from CI (`plains-deploy.yml`), never from a Mac.
   - Seeded test names only in screenshots. `changelog.d/` note per PR, never a version bump.
   - Read `AGENTS.md`, `CONTEXT-MAP.md`, `docs/context/world.md` and the world ADRs (0021, 0024) before starting.

## Sources (prices looked up 3 Dec 2026)

- Cloudflare Durable Objects: [flarecalc.com](https://flarecalc.com/calculators/durable-objects/), [agentdeals.dev](https://agentdeals.dev/vendor/cloudflare-durable-objects); PartyKit: [blog.cloudflare.com](https://blog.cloudflare.com/cloudflare-acquires-partykit), [PartyServer](https://github.com/threepointone/partyserver)
- Colyseus: [colyseus.io/pricing](https://colyseus.io/pricing/)
- Nakama: [crux.supercraft.host](https://crux.supercraft.host/blog/nakama-open-source-vs-managed-backend/)
- Photon: [photonengine.com/realtime/pricing](https://www.photonengine.com/realtime/pricing), [doc.photonengine.com](https://doc.photonengine.com/photon/current/pricing)
