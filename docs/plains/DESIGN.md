# The Plains: design (grilled, PR 1 ready to build)

A MapleStory-style part of the World: a portal from the Garden leads to The Plains, where you walk with a joystick, fight snails, earn EXP and level up. This file holds everything worked out so far, so another agent can pick it up. No app code has been written.

Decisions with lasting weight: [ADR 0024](../adr/0024-plains-live-map-on-durable-objects.md), [ADR 0025](../adr/0025-plains-newest-visit-wins.md). Terms: [World glossary](../context/world.md), "The Plains" section.

## Daniel's words

When Daniel reverses a rule, write the current rule first, in the present
tense, and move the old quote to a dated history line under it, so an agent
skimming the file doesn't take a superseded quote as the rule. A revert keeps
the measurements behind the decision it undoes, so the next call is cheap. A
PR that changes a choice he has already reversed (knockback timing went
room first, phone first in #788, room first again in #805) says so in its
body.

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

- **The live map runs on Cloudflare Durable Objects** (4:34pm). One room per map copy: monsters, hits, everyone's positions and other players. Phones talk to it over a plain WebSocket, so no native module is needed. **Convex keeps only milestones**: EXP, level, items, spoils, coins, deaths. ADR 0024.
- **Round 2 (3 Dec, evening)**: every round 1 question is answered (statuses below), plus Q15 to Q18. The money is **SOW coins**, not gold (Q8). There's **no minimum level** for a map (Q18).
- **Keep Convex light** (4:25pm). Combat, spawning, monster movement, HP and the camera never cost a Convex call per hit, step or tick (Q10 and Q14 hold the budget).

## Round 1: questions and recommendations

"Yes" to a question accepts its ➡️ recommendation.

❓ **Q1** - **First PR's size**: The whole ask is too big for one PR you can test. Shall the first (staging) PR be:
the gate pad goes to **The Plains** (one map) · landscape with a **joystick** bottom-left (tap-to-walk still works) and an **attack button** bottom-right (empty skill slots drawn around it) · a bigger map with the **camera following you** · **green snails** spawning, walking at you, dying, and new ones spawning · **HP and EXP bars** bottom-middle · **levelling up** (to 10) · **dying → back in the Garden** with the EXP penalty · everyone uses the **starter sword**.
And later PRs, in this order: (2) Wilfred Teh by the notice board, coins/spoils, buying weapons and armour, selling spoils · (3) red and blue potions and the potion slots · (4) The Plains 2 and 3 (red and blue snails…) · (5) classes at level 5 and class-only weapons · (6) Forest 1 (mushrooms, slimes) · (7) skills in the slots.

➡️ Yes, that split. (Potion slots drawn empty in PR 1 so the layout is set.)

_Status:_ ✅ **Yes** (Daniel, 3 Dec, round 2): that split.

---

❓ **Q2** - **Alone or together in the Plains?**
(a) **Alone**: the Plains are yours only, your snails are your own; in the World's people list you show as "In The Plains". About **2 to 3 Convex calls a minute** per player (see Q10).
(b) **See other people** walking in the same Plains, each phone with its own snails. Joystick walking has to be sent about twice a second: about **120 writes a minute per player**, and each one is pushed to everyone else in the room (10 players ≈ 1,200 writes and ~11,000 row pushes a minute). That is 40 to 50 times the Garden's typical player (about 15 writes a minute).
(c) **Shared snails**: everyone fights the same monsters, like real MapleStory. The server has to move the monsters several times a second and record every hit: roughly **300+ writes a minute per room just for monsters, plus about 60 a minute per player for hits**, all pushed to everyone. By far the most Convex use and work.

_Status: decided 4:34pm._ ✅ **Decided 4:34pm**: shared maps on Cloudflare Durable Objects ("use cloudflare durable objects"), so (c): everyone in a map sees each other and fights the same snails, and none of that touches Convex. Recorded in `docs/adr/0024-plains-live-map-on-durable-objects.md`. Whether the *first* PR is already shared is Q12.

---

❓ **Q3** - **What happens to The Beach?** "Replace The Beach" — shall the gate pad go to The Plains and The Beach (with its ball) be gone from the app, while the server still lets older apps that haven't updated go to the Beach until they do?

➡️ Yes: the Beach is gone for updated apps; old apps keep working.

_Status:_ ✅ **Yes** (round 2).

---

❓ **Q4** - **The look of the Plains**: MapleStory is side-on with jumping and platforms. Shall the Plains instead be drawn like the Garden (looking down at an angle, same characters, walk in any direction, tap to walk), just bigger with the camera following you?

➡️ Yes, Garden-style from above, no jumping. (Side-on would mean a new kind of drawing and new characters.)

_Status:_ ✅ **Garden-style** (round 2): "existing garden-style".

---

❓ **Q5** - **Where your level is kept**: Shall level, EXP (and later items) be saved on the server against your account, so it follows you to another phone or the web, saved at moments (level up, dying, leaving the map, and at most once a minute while playing) rather than every hit or kill?

➡️ Yes, saved in Convex at those moments, batched (one write carries all the kills and EXP since the last one). With Durable Objects the **map room** writes them, not the phone (Q14); Convex still refuses impossible jumps.

_Status:_ ✅ **Yes** (round 2).

---

❓ **Q6** - **"Default sword max level 10"**: Does this mean everyone starts with the same basic sword, and **you** can level up to **level 10** for now (classes come at 5)? Not a sword that itself has levels.

➡️ Yes: one starter sword for everyone, player level capped at 10 for now.

_Status:_ ✅ **Yes** (round 2).

---

❓ **Q7** - **Dying**: "half their exp of the current level" — shall dying take away half the EXP you've built up **towards the next level** (you never drop a level; at 0 EXP you lose nothing), and you come back in the Garden with full HP?

➡️ Yes.

_Status:_ ✅ **Yes** (round 2).

---

❓ **Q8** - **Money for Wilfred** (decided now because it shapes what's saved; built in PR 2): Shall the Plains use **SOW coins** (the same ones as the farm, furniture and games), or its own money only for weapons, armour and potions?
(a) SOW coins: one wallet, spoils can pay for furniture too. Grinding snails would then out-earn the games (top-3 leaderboard pays at most 30 coins a game).
(b) Its own money (e.g. "gold"), separate from coins.

➡️ (b) Its own money, so the furniture and farm economy doesn't change.

_Status:_ ✅ **SOW coins, not gold** (round 2), against the recommendation: "sow coins, but spoils are 1 shell for 1 coin and snails don't drop it that much (make it rare so farming doesn't seem as bad)". Each spoil sells to Wilfred for 1 coin, and drops are rare. The drop rate is Q20.

---

❓ **Q9** - **On the web** (a browser can't turn sideways): shall the web show the same landscape layout in the window, with the on-screen joystick and attack button for touch, and on a keyboard arrow keys/WASD to walk and space to attack?

➡️ Yes. And iPad the same as iPhone, sideways.

_Status:_ ✅ **Yes** (round 2).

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

_Status:_ ✅ **Yes** (round 2).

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

_Status:_ ✅ **(a)** (round 2): PR 1 runs the fights on the phone with the rules in `shared/`, stays a staging draft, and merges together with PR 2 (the room), so phones never write their own EXP on main.

---

❓ **Q13** - **What you'd set up for Cloudflare** (I create nothing). Shall it be:
1. A **Cloudflare account** on **Workers Paid ($5/month)**. The free plan's 100,000 requests a day could run out on a busy evening, and Paid includes 1M requests and 400,000 GB-s a month.
2. An **API token** with permission "Edit Cloudflare Workers", saved as the GitHub secret **`CLOUDFLARE_API_TOKEN`**, and your account id as the GitHub variable **`CLOUDFLARE_ACCOUNT_ID`**.
3. One random secret, which you make and paste in three places: the GitHub secret **`PLAINS_SERVER_SECRET`**, and the Convex env var **`PLAINS_SERVER_SECRET`** on both dev and prod (`npx convex env set`, or the dashboard). It's how Convex knows a milestone came from the room.
4. **Two workers, deployed only by CI**, never from this Mac: `the-shed-plains-dev` (talks to dev Convex, used by staging) and `the-shed-plains` (prod Convex). A new workflow, `plains-deploy.yml`, runs `wrangler deploy` with those secrets: dev after the dev Convex deploy, prod inside the release chain before the over-the-air update is published, so phones never get an app that needs a room that isn't there. The worker lives in its own folder (`plains-server/`). As built it has no `package.json`: CI and local runs fetch a pinned wrangler with `npx wrangler@4.164.0`, and the room's code is plain TypeScript from `shared/`, so the app's `package.json` and its native fingerprint don't change. Running it locally: README, "Tests".

➡️ Yes, that setup. Needed only for PR 2 if Q12 is (a).

_Status:_ ✅ **Yes** (round 2), with a question: is the free tier generous? Answered in round 3, Q19.

---

❓ **Q14** - **How the room trusts players, and how kills become EXP.** Shall it work like this:
- **Joining:** the phone opens the room's WebSocket with the Convex sign-in token it already has. The room checks it against Convex's public keys (`<convex site>/.well-known/jwks.json`, which Convex Auth already serves) once, on connect. There's no extra Convex call and no new login. Tokens last an hour, so the phone reconnects with a fresh one when it's refreshed.
- **Playing:** the phone sends only inputs (joystick direction, "attack"). The room moves everyone and the snails, decides hits from where it says people are, and enforces attack speed and reach. A phone can't claim a kill.
- **EXP:** the room adds up each player's kills and sends Convex one signed batch: on level up, on death, on leaving, and at most once a minute. It goes to a Convex HTTP endpoint checked with `PLAINS_SERVER_SECRET`, with a batch number so a resend is counted once. Convex also refuses more EXP than the map could give in that time, in case the secret ever leaks.
- **Cost:** for Convex, about 1 to 2 writes a minute per player plus the one profile query. That's less than Q10, because the phone writes nothing. For Cloudflare, a busy evening (10 people, 6 hours) is about 3M requests and 80,000 GB-s a month: inside Workers Paid's included amounts, so **about $5/month in total**.

➡️ Yes.

_Status:_ ✅ **Yes** (round 2).

## Round 2: new questions and answers

Round 2 (3 Dec 2026, evening) asked round 1's open questions again, plus these four. Daniel's answers are quoted.

❓ **Q15** - **What's a "map"?** The World glossary defines a Place and says not to call it a map or a level, but the brief says "The Plains 2" and "Forest 1". Proposed: a **Field** is The Plains or The Forest; a **Map** is one numbered part of a Field, and each Map is its own Place; **Level** is only a person's level.

✅ **Yes**, and: "user should be able to view a maplestory style map for plaints and forest and show where the player is on (garden should just be one spot in the map)". That map is Q23.

---

❓ **Q16** - **People per map room**: 20, like the World's Room (`ROOM_CAP`), then a new copy. People you poke or follow join your copy if there's space.

✅ **Yes**.

---

❓ **Q17** - **Chat and presence in the Plains**: (a) each map room also has a matching Convex Room for chat lines and Here now, or (b) no chat in the Plains.

✅ **(a)**.

---

❓ **Q18** - **Moving between maps**: a portal at the far edge of each map to the next, a portal back at the entrance, and a minimum level per map.

✅ Portals yes, **no minimum level**: "just make it hard for lower levels to kill harder mobs and let them do a lot more damange (show the recommended level on the portal)". The numbers are Q22.

## Round 3: questions and answers

❓ **Q19** - **Cloudflare: Free or Paid?** (Daniel asked if the free tier is generous.) From Cloudflare's Durable Objects pricing page (fetched 3 Dec 2026):

| | Workers Free | Workers Paid ($5/month) |
| --- | --- | --- |
| Requests | 100,000 a day | 1M a month, then $0.15 per million |
| Time a room is awake | 13,000 GB-s a day | 400,000 GB-s a month, then $12.50 per million |
| SQLite rows written | 100,000 a day | 50M a month |
| When you go over | that kind of call fails with an error until 00:00 UTC (11am Sydney) | billed |

Incoming WebSocket messages count 20 to a request, so 100,000 requests is 2M messages a day. A room is billed at 128 MB, so 13,000 GB-s is about 28 hours of rooms awake a day. A busy evening (10 people, 6 hours, about two rooms awake, the phone sending input only when the stick or attack changes, about 2 a second) is about 430,000 messages, or 22,000 requests, and about 2,700 GB-s. That's about a fifth of the free day. The risk is that going over doesn't bill you, it breaks the Plains until 11am the next day.

➡️ Start on **Free**, with an alert at 50% of the daily requests, and move to Paid if an evening gets close. Nothing in the setup changes between them.

_Status:_ ✅ **Yes** (round 3): Free, with an alert at 50% of the daily requests.

---

❓ **Q20** - **Spoils**: Every monster has one spoil (green snail: Green snail shell; red snail: Red snail shell; and so on). Each sells to Wilfred for 1 coin. Spoils go straight into your **Bag** when the monster dies (nothing to pick up off the ground), and you sell them in the Garden. Drop rate: **1 kill in 25**. A green snail takes about 5 seconds to kill, so that's about 30 coins an hour of fighting. A chicken coop is 50 coins and an egg sells for 7.

➡️ Yes: 1 in 25 for every monster, 1 coin each, straight into the Bag, no daily cap.

_Status:_ ✅ **Changed** (round 3): "the drop should be percentage-based, with around 10 coins for an hour of fighting". Each monster has its own drop chance, set so an hour of fighting at that map's recommended level gives about 10 coins. Straight into the Bag, 1 coin each, no daily cap. Numbers in Q32.

---

❓ **Q21** - **Who gets the kill** when several people hit the same snail? EXP is shared by how much damage each did. The spoil, if one drops, goes to whoever did the most damage.

➡️ Yes.

_Status:_ ✅ **Yes** (round 3), and: "show the spoil going to that person animated". Q34 has the animation.

---

❓ **Q22** - **Harder monsters for lower levels** (Q18): every monster has a level, shown over it. For each level a monster is above you, you deal 10% less damage (never below 20%) and it hits you 15% harder. Each portal shows its map's recommended levels: **The Plains 1: Lv. 1-3 · The Plains 2: Lv. 3-6 · The Plains 3: Lv. 6-9 · Forest 1: Lv. 9+**.

➡️ Yes, those numbers.

_Status:_ ✅ **Yes** (round 3).

---

❓ **Q23** - **The World map** (Q15): a MapleStory-style overview showing the Garden as one spot, the Plains maps and the Forest maps, joined by their portals, each with its recommended levels and a "you are here" marker. It opens from a map button on the Plains HUD and from the Garden. In PR 1 it shows the Garden and The Plains 1; later maps appear as they ship. A **minimap** in the top-left corner of each map shows you, other people, monsters as dots and the portals.

➡️ Yes: World map in PR 1, minimap in PR 1. Name: **World map** (the overview) and **Minimap** (the corner one).

_Status:_ ✅ **Yes** (round 3).

---

❓ **Q24** - **How long to level 10**: this sets the EXP curve and the EXP per snail.

➡️ About **3 hours of fighting** in total, roughly an hour per Plains map. In PR 1, with only green snails, it takes longer (about 5 hours), which is fine until The Plains 2 ships.

_Status:_ ✅ **Yes** (round 3).

---

❓ **Q25** - **Healing before potions** (potions come in PR 4): HP comes back slowly when you haven't been hit for 5 seconds (about 1 HP every 2 seconds), and fully on a level up.

➡️ Yes. Removed in PR 4 (Q58).

_Status:_ ✅ **Yes** (round 3), and: "make sure to remove the auto-healing when potions are implemented". The potions PR removes it.

---

❓ **Q26** - **Snails**: "new enemies spawn and run towards the player". Shall every snail chase whoever is nearest from the moment it spawns, or wander and chase once you come within about 4 steps or hit it? How many: 6 per map plus 2 per person in it, at most 20, each replaced 4 seconds after it dies, at a spot away from everyone.

➡️ Wander, then chase when you're close or hit it, so you aren't buried in snails on entering. 6 + 2 per person, at most 20, 4-second respawn.

_Status:_ ✅ **Changed** (round 3): "they wander and only chase when you hit them". Getting close isn't enough. Count and respawn as recommended. What happens when you walk into one is Q30.

---

❓ **Q27** - **Map size**: The Plains 1 is about 3 Garden-widths across and 2 deep, with the camera following you and stopping at the edges.

➡️ Yes.

_Status:_ ✅ **Yes** (round 3).

---

❓ **Q28** - **The sword in the Garden**: is the starter sword drawn on your character only in the Plains and Forest, or everywhere in the World?

➡️ Only in the Plains and Forest. The Garden stays as it is.

_Status:_ ✅ **Yes** (round 3).

---

❓ **Q29** - **Where you show to others**: the People list and profile say which map you're in ("In The Plains 2"), and you can be poked there. A poke takes the other person to your map room, if it has space.

➡️ Yes.

_Status:_ ✅ **Yes** (round 3).

## Round 4: questions and answers

❓ **Q30** - **Walking into a snail**: snails only chase once hit (Q26). Does bumping into a wandering one hurt you, and does that make it chase?

➡️ Bumping costs you its touch damage and pushes you back a step, but it doesn't make the snail chase. Only your hits do.

_Status:_ ✅ **Changed** (round 4): "bumping into a snail does damage and pushes you back and your attack cancels". Touch damage, a step of knockback, and the swing in progress is cancelled. Bumping still doesn't make the snail chase.

_Status:_ ✅ **Changed again** (Daniel, 3 Dec, trying PR 1 on web): "your attack still finishes even if you get hit but because it pushes you back, your attack might not land by the time it finishes swinging." The swing is no longer cancelled; the knockback can carry you out of reach. Stunned snails still bump. Also from that session:
- While swinging you can't move, but the joystick still turns you.
- Double-tapping a snail locks on: you face it whichever way you walk, until it dies or is more than 8 steps away.
- Auto-lock (a switch in the field's settings, on by default) locks on to the snail you hit. A locked snail has a pulsing yellow ring.
- The default sword is a bit slower: 800 ms a swing, landing at 350 ms. Your arm raises it beside your head and chops, and a white arc traces the blade's tip where the swing started, out to its real reach.
- Snails chase at 0.65 of your walking speed, so you can get away.
- A snail's touch does 8 to 10 damage. Knockback slides you back over 200 ms instead of jumping.
- The portal home needs you to stand on it for 1.5 s, with a bar under it; a hit resets the timer.
  - *12 Dec 2026:* only if you moved onto it yourself. A monster's push (touch, charge, stomp) never starts the timer on any gate (`shoved`, `standOnPortal`), as arriving puts you 1.7 from one and a bump slid people back through it. Steering through the push, or any step after it, counts as moving yourself. The room decides; phones need no change.
  - *12 Dec 2026:* the room judges the gate on the spot it tells phones (a hundredth of a unit, `spot2`), since a phone travels only if that spot is on the gate too. On the exact spot, about 1 in 250 of a gate's area was on it for the room and off it for the phone: the bar filled and started over for as long as you stood there.
- Leaving any other way (the top-right button: back to the Garden or out of the World) asks first and costs 10% of the EXP gained since the last save. Walk through the portal to keep it all.
- New snails fade in over a second and can't be hit or touch you until they have. A beaten snail stays where it fell with a sad face and fades out, with "+N EXP" above it and in a feed on the right.
- The minimap shows the whole field (a smaller one is a setting); pressing it opens the World map. The chat log sits at the top middle.
- Clients draw positions between the 50 ms steps, so movement looks smooth whatever the step rate.
- The field has life: swaying grass and flowers, butterflies, cloud shadows and a passing flock of birds.

---

❓ **Q31** - **When a snail stops chasing**: it chases whoever hit it last. If that person is more than 8 steps away for 5 seconds, leaves the map or dies, it goes back to wandering with its HP as it was.

➡️ Yes.

_Status:_ ✅ **Yes** (round 4).

---

❓ **Q32** - **The numbers for PR 1**, worked from Q20, Q22 and Q24:

| | |
| --- | --- |
| Your HP | 50 at level 1, +10 a level |
| Starter sword | 6-9 damage (+1 a level), one swing every 0.8 s while attack is held, hits the nearest monster in front within 1.5 steps, one monster per swing |
| Green snail | level 1, 24 HP, touch damage 8-10, 2 EXP, wanders at half your walking speed, chases at 0.65 of your walking speed |
| Spoil drop | Green snail shell, **1.5%** a kill. About 600 kills an hour, so about 9 coins an hour |
| EXP to the next level | 50, 130, 240, 380, 550, 750, 980, 1,240, 1,530 (5,850 to reach 10). About 5 hours on green snails alone; later maps' monsters give more |

➡️ Yes. Tuned on staging after you've played it.

_Status:_ ✅ **Yes** (round 4), tuned on staging.

---

❓ **Q33** - **The HUD**:
- **Bottom left:** the joystick.
- **Bottom right:** the attack button, with 4 empty skill slots in an arc around it and 2 empty potion slots beside it.
- **Bottom middle:** "Lv. 3" with the HP bar (red) over the EXP bar (yellow), each with its numbers.
- **Top left:** the Minimap.
- **Top right:** the World map button and a Leave button.

Leave asks first (it cost EXP until 4 Dec, when Daniel asked that leaving lose nothing), while the portal needs you to stand on it; Q30's second change has both.

➡️ Yes.

_Status:_ ✅ **Yes** (round 4).

---

❓ **Q34** - **The spoil animation** (Q21): the shell pops out of the snail, arcs over to the person who gets it, then shrinks into a small Bag icon by their HP bar, with "+1 Green snail shell" over their head. Everyone in the map room sees it fly to that person.

➡️ Yes.

_Status:_ ✅ **Yes** (round 4).

---

❓ **Q35** - **Dying**: you fall over, and a card says "You were defeated. You lost 65 EXP." with one button, Back to the Garden. Others see you fall and fade away. Snails chasing you go back to wandering.

➡️ Yes.

_Status:_ ✅ **Yes** (round 4).

---

❓ **Q36** - **MP and blue potions**: blue potions restore MP, but nothing uses MP until skills (PR 8). Should PR 1 already show an MP bar?

➡️ No. The MP bar arrives with skills. PR 4 adds both potion slots, but the blue potion is only sold once skills exist, so nobody buys something useless.

_Status:_ ✅ **Yes** (round 4).

---

❓ **Q37** - **Where Wilfred stands** (PR 3): "above the notice board" most likely means just behind the left board, the Notice board (-3.0, -6.0). The Calendar board on the right is the other option.

➡️ Behind the Notice board, facing the Garden, with "Wilfred Teh · Weapons & armour" over him.

_Status:_ ✅ **Yes, simpler** (round 4): "just \"Wilfred Teh\" with a sword icon or something is fine". The label is his name with a sword icon.

## Look and feel (3 Dec 2026)

Gemini 4 Neon (through agy) generated art in three directions: Garden classic (flat shapes, dark teal outlines, the Garden's palette), Storybook (gouache) and Bright arcade (cel-shaded). Daniel picked **Garden classic for the field and the green snail**: "it closely aligns with current assets". Three HUD drafts on that art (Garden cards, Signposts, Clear view) are on the design canvas: https://claude.ai/code/artifact/8e2f7092-3744-4e87-bb20-69ef2bab3975. Daniel picked **HUD draft 3, Clear view**. The art Gemini made is in [`art/`](./art/): `field-plains-1.jpg`, `green-snail.png`, `green-snail-dying.png`, `green-snail-shell.png` and `portal.png` (transparent PNGs). Use them as reference, or ship them if a picture field fits the World's views-only drawing (ADR 0021).

Clear view, as drawn:
- **Top left:** a round Minimap, 84 pt, with a light rim. It shows you (yellow), others (white), monsters (red) and portals (blue), with the map's name beside it.
- **Top right:** two 44 pt round buttons, World map and Leave, on see-through dark teal.
- **The joystick floats** (Daniel, 3 Dec): it isn't drawn until you touch the bottom-left quarter of the screen (left half, lower half, outside the HUD buttons). Where your finger lands becomes the centre of a see-through ring with a light knob. It follows your drag, and it disappears when you lift your finger. A quick tap there with no drag still walks you to that spot (tap to walk, Q1).
- **Bottom middle:** "Lv. 3" and "55 / 70" over a thin HP bar (red), with a thinner EXP bar (yellow) under it. No panel behind them.
- **Bottom right:** an 82 pt terracotta attack button. 4 skill rings arc above and left of it, and 2 potion rings stand to its left, all empty in PR 1.
- **Over monsters:** "Lv. 1" and a 4 pt HP bar. Damage numbers are white with a soft shadow. Labels like "+1 Green snail shell" and names float as shadowed text, with no pill.

## Quests and the signpost (3 Dec 2026, PR 2)

Daniel asked for these while PR 2 was being built: "Show a sign post next to the portal which shows a pop up of instructions on how to play and the first quest which you can accept, killing 12 snails to get 3 gold", and "show the quests as a button on the top right next to the exit button and also show progress on the right side when you kill a mob".

- **The signpost** stands right of The Plains 1's portal in the Garden. Tapping it walks you there and opens a card: how to play (move, swing, lock on, portal versus other exits, skills on Q, E, R and F coming) and the quests.
- **The Garden's portal to The Plains** is now the same portal art as the one inside The Plains, instead of a Garden pad.
- **First quest, Snail trouble:** beat 12 green snails, paid **3 SOW coins** once (gold is SOW coins, Q8). Accepting it is a tap on the card (`plains.acceptQuest`). Kills count from the room's saved milestones, so progress moves when a batch saves; the phone adds the kills not saved yet so the count moves on each kill.
- **In The Plains:** a Quests button sits left of Leave and opens the same quest list. For 6 seconds after each of your kills, a panel on the right shows each accepted quest's count ("7 / 12 snails", then "Done! +3 coins").
- **Schema (additive):** `plainsProfiles.quests` (optional record of `{ kills, acceptedAt, doneAt? }`) and the `coinLedger` kind `"quest"`.
- **HUD:** the minimap sits 8 pt from the left edge, and the chat log shows 5 lines, up to 520 pt wide (Daniel: "map can go to the very left (small padding) and make the chat log bigger"). On iOS the attack button keeps half its old gap from the right edge (Daniel: "not the very edge, slight padding (half of what it used to be)"); on web the four skill rings show their keys, Q, E, R and F, and light up when pressed. The keys do nothing else until skills arrive (PR 8).

## Swing direction and prediction (3 Dec 2026, PR 2)

- **The sword swings where you face** (Daniel: "if I am facing north, I want the sword to swing in the north direction"). Facing roughly east or west keeps the side-on chop. Facing north, south or a diagonal, the sword winds back and sweeps a 150 degree arc centred on your facing on screen, and the trail follows it. The aim is fixed when the swing starts, like the trail's anchor.
- **Your own fighter is predicted on the phone** (Daniel: "optimistically render on the client so it's not janky when the server takes a little longer to respond"). The stick moves and turns you at once with the same `walkStep` the room runs, and the drawn position eases toward where the room has you plus about 150 ms of walking, snapping back only when it is more than 1.5 units off. A swing starts when you press, repeats while you hold, and the room's copy of the same swing isn't played again. Monsters, others, damage and EXP still come only from the room.
- **The Plains stay landscape on iOS** through reconnects. The lock used to drop whenever the World connection blinked.

## Staging feedback round 1 (3 Dec 2026, PR 2)

- **Sideways like Swoop and Mystic Man** (Daniel: "like swoop/mystic man, force landscape on phone"). Daniel's staging iPhone stayed portrait. The staging build (2.14.90, from the #696 branch) does allow landscape, so this is JS: `PlainsView` now uses `useSideways` and `<Sideways>`, the arcade's own pair. iOS is asked for landscape, and whenever the window is still upright (the phone hasn't turned, iOS refused, or a phone browser) The Plains are drawn a quarter turn round. Gesture Handler on web measures touches against the turned box's on-screen rectangle, so `PlainsView` turns them back (`x = touch.y`, `y = height - touch.x`); on iOS UIKit already gives them in the turned view's own frame.
- **Smooth snails and players** (Daniel: "the snails are moving jarringly", "smooth the players movement on client as well"). The room broadcasts every 100 ms. The client keeps a second of snapshots stamped with the room's time and draws snails and other players `BEHIND_MS` (100 ms, one broadcast) in the past, blending the two snapshots around that moment; past the newest it carries on along the last movement for at most 100 ms, then holds. The old code blended from the previous snapshot to the latest starting when each arrived, so every early or late packet jumped. The room's clock is the quickest update seen (`serverAhead`), slipping 1 ms per update so it follows drift. Your own fighter isn't delayed: it follows the newest position plus the stick prediction above.
- **Hits register on the client first** (Daniel: "health can go down based on the server, but the hits should register from the client first then go to the server"). When your local swing reaches `HIT_AT_MS`, the client picks the target with the room's own rule (`pickSwingTarget`, now shared) among the snails it draws, and that snail flashes and is knocked back at once. The room's `hit` event confirms it and its push takes over; HP, the damage number, kills and EXP still come only from the room. A hit with no confirmation within 700 ms fades back over 150 ms.
- **Portal to The Plains: smaller to look at, bigger to step on** (Daniel: "currently i have to directly stand in the middle of the portal"). The art is 2.2 units wide (was 3) and the pad's own `radius` is 1.4 (pads default to `PORTAL_RADIUS`, 0.75), used by `portalAt` on the server and the Garden.

## Staging feedback round 2 (4 Dec 2026, PR 2)

- **Still laggy and janky** (Daniel: "the sync between client server is still really laggy and janky"). Measured on web with a Playwright probe that walks for 4 s and records each frame's drawn positions, with and without 80 ms latency plus up to 120 ms random jitter on the room's socket. Before: your walking speed swung between 1.3 and 7.1 units/s (it should be 2.2) in a 100 ms sawtooth, you drifted while standing still, and snails hit 7.9 units/s (p99 2.5) when an update was late. Causes: your fighter was pulled toward the newest room position plus a fixed 150 ms lead, which jumps with every update; the room's clock estimate jumped when a quicker update arrived; and 100 ms of delay was less than the jitter. Now: your fighter moves only from your own input (`moveOwn`), and each room update is compared with where you were one measured round trip earlier (`ping`/`pong`, median of the last 5); the difference is worked off at 5/s, and over 1.5 units snaps. The clock and the delay glide at most 8% of elapsed time toward their estimates (`glide`), and the delay is one broadcast plus the 95th percentile of the last 50 updates' lateness plus 20 ms, capped at 400 (`behindFor`). After, with the same jitter: walking 2.06 to 2.66, standing still 0, snails p99 1.22.
- **Open everywhere** (Daniel, 4 Dec 6:46pm: "open on 2.15.0", "when it merges everything should be available, no need to build extra logic to close it and hide it"). Until 2.15.0 The Plains merged closed in production behind `plainsOpenOn`; that gate and everything it hid are gone, so The Plains is there on every deployment.

## Staging feedback round 3 (4 Dec 2026, PR 2)

- **Corpse over the player** (Daniel: "when the snail fades after dying it show over the player even if the player is in front"). The fading corpse was drawn in the effects layer over the whole scene; it is now a `CorpseView` in the scene's depth-sorted list, by its z.
- **Lock-on faces the snail, on the client** (Daniel: "lock in should be client-side always facing the mob"). A double tap's lock shows at once (`lockRef`, until the room agrees or 1 s passes), and while locked your drawn heading points at the snail as drawn, whatever the stick says.
- **Minimap fades over you or a snail** (Daniel: "the map should fade and show the mob behind it"). When your feet, middle or head, or any snail's, project inside the minimap's box (plus 6 px, and its title), it drops to 30% opacity.
- **Smaller, slower snails** (Daniel: "a little bit smaller and a tiny bit slower"). Art 0.8 units wide (was 0.95); wander 0.42 and chase 0.58 of walking speed (were 0.5 and 0.65).

## Netcode round 4 (4 Dec 2026, PR 2)

Daniel on update fa086477: snails hit him on the room before they reached him on screen, and his hits' knockback was late, short and janky. The fix follows the usual toolkit (Valve's lag compensation; Gambetta's prediction, reconciliation and interpolation).

- **Touches the phone saw.** A client that says `touch: true` in its hello reports bumps itself (`{t:"touch", monster}`) the frame its drawn snail reaches its drawn self, and predicts the push and the damage number. The room accepts a report when that snail came within `TOUCH_RANGE + 0.35` of you anywhere in the last `rewind + 300` ms of its trail, and never hurts such a fighter on its own unless a snail has stayed on them for `TOUCH_TRUST_MS` (1 s), so a client that never reports still gets hurt. Older apps don't send the flag and keep the room's own bumps.
- **Predicted hits.** At the swing frame the phone picks its target from what it draws, starts the room's own push (`knockFor` with a 70 ms `HIT_STOP_MS`, `slideStep`), flashes it and shows the damage, which is now a hash of fighter, snail and HP (`swordRoll`, `touchRoll`) so both sides work out the same number. The snail ignores the room's position until the room's acknowledging hit has been drawn through interpolation, then blends any gap over 150 ms. A `miss` event, a hit on another snail, or no answer within a round trip plus 300 ms takes the guess back the same way. A predicted killing blow hides the snail and drops its corpse at once.
- **Lag compensation.** Each fighter sends `rewind` (its round trip plus how far behind it draws, capped at 600 ms) with inputs, pings and touches. The room keeps a 1 s trail of every position and picks swing targets from where that fighter saw the snails.
- **Snails near you** keep the ordinary interpolation delay: with touches judged on the phone and swings rewound, the delay no longer costs a hit or a bump, and extrapolating a chasing snail overshoots.
- **Bad network on purpose.** In a dev build `globalThis.plainsLag = true` delays every room message both ways by 150 ms give or take 50, with a 300 ms spike 4% of the time, keeping order. Measured that way on web: every bump was reported at a drawn distance of 0.7 or less, no hurt came from the room alone, and a struck snail held for the hit-stop and slid the full 0.5 by about 300 ms, before the room's answer arrived (320 to 700 ms).

## Netcode round 5 (4 Dec 2026, stacked on #764)

Daniel: "analyse why there may be lag and latency that makes the combat feel janky". Measured first, then fixed in four rounds. The tools: a bot that speaks the room's protocol with added lag, and a headless browser that plays the web build and times what is drawn.

**What was measured, before.** The dev room answers from Cloudflare's Sydney edge in about 25 ms from Sydney, so the wire is not the problem. The delays were built in:

- **The room started a swing when the press arrived and landed it 350 ms after that.** The phone plays the knockback at its own hit frame, but the damage number, the HP drop and a death wait for the room (Daniel, 4 Dec), so they trailed the knockback by a whole round trip plus up to a tick: 50 ms with no lag, about 125 ms at a 100 ms round trip, about 240 ms at 235 ms.
- **Held swings drifted.** The room swings every 800 ms exactly. The phone started each next swing on the first frame after the last one ended, so it slipped up to a frame per swing and the predicted hit walked away from the room's.
- **A snail's HP bar dropped after its number.** The number shows when the event arrives; the bar came from the interpolated snapshots, 100 ms or more behind.
- **Every frame rebuilt the whole field.** About 590 elements, 300 of them grass, flowers and trees, went through React 60 times a second, on screen or not: 3.6 ms of script a frame in a production web build on an M-series Mac, which is most of a phone's 16.7 ms.

**What server-run action games do about it**, and what fits here:

- *Client prediction and reconciliation* (your own movement) and *entity interpolation* (everyone else): already in rounds 2 to 4.
- *Lag compensation* (rewinding targets to what the attacker saw): already in round 4 (`rewind`).
- *Hiding the round trip inside the windup*: the animation starts at once on the client, and the server resolves the hit early by the measured latency, so the authoritative result is back by the frame the animation lands. This is how games keep damage server-only without the "hit, beat, number" gap. New in this round.
- *Presenting results on the animation's frame*: a result that comes back early is held until the hit frame. New in this round.
- *Delta snapshots and a higher send rate*: not done. See "Left for later".

**As built.**

- **Swing lead.** The phone sends `lead` (its median round trip plus 60 ms, `leadFor`) with attack, skill and ping messages. The room keeps it per fighter, capped at `MAX_LEAD_MS` (300), and lands a swing at `HIT_AT_MS - lead` and a Heavy attack at `HEAVY_HIT_MS - lead`. Nothing else moves: `swingAt`, the 800 ms beat, the movement lock and cooldowns are unchanged, so attack speed is the same and a phone that lies about its lead only gets its numbers sooner. Targets are picked from where the phone drew them at its hit frame, which is `rewind - lead` back (`ledRewind`). Other players see your hit land up to `lead` before your sword reaches, the usual cost of favouring the attacker. Old apps send no lead and old rooms ignore it.
- **Early answers wait for the hit frame.** `splitEarly` takes your own sword or Heavy hit (or miss), the kill it caused and what the kill gave you out of a message when that swing has not landed on the phone yet; the draw loop shows them on the frame it lands (`holdOver`), or after 150 ms whatever happens. Nothing is held when an older swing is still waiting for its answer.
- **The beat.** `nextLocalSwing` starts a held swing where the last one ended (within 100 ms), not on the frame that noticed.
- **HP with the number.** A `hit` event carries `left`, the snail's HP after it; the phone shows that until the snapshots catch up.
- **Cheaper frames.** The camera object is kept while you stand still. Plants sway 10 times a second, staggered so about ten update each frame, and their art is memoised apart from their position. A tree's art is memoised apart from its fade. Plants, trees and monsters off screen are not rendered (`inView`).

**After.**

| Result against the phone's hit frame | Before | After |
| --- | --- | --- |
| Bot, no added lag | +50 ms (13 to 83) | +20 ms (-6 to 45) |
| Bot, 100 ms round trip | +125 ms | 77 ms early, held to the frame |
| Bot, 250 to 290 ms round trip | +238 ms | 30 ms early, held to the frame |
| Web, number on screen, no lag | +46 ms (p95 84) | +28 ms (p95 33), about two frames |
| Web, number on screen, `plainsLag` (about 300 ms round trip, over the cap) | +377 ms | +127 ms |

Script per frame, dev web build: 7.6 ms to 5.5 ms standing and swinging, 8.0 to 5.5 walking.

**Left for later.**

- The lead lands on the room's 50 ms grid, so within one hold the answer sits at a fixed offset anywhere from 100 ms early to 45 ms late. Starting the swing at the press's arrival time, not the next tick, would remove it.
- A bump still shows its number a round trip after the push: the phone reports the touch, so there is no windup to hide it in.
- The field still re-rendered through React every frame. Done next, in "The field out of the per-frame render" below.
- State is sent whole 10 times a second (about 12 KB/s alone, more with people). A WebSocket is ordered, so sending only what changed is safe and would pay for 20 a second, halving how far behind snails are drawn.

## The field out of the per-frame render (4 Dec 2026, stacked on #765)

After round 5 the draw loop still called `setView` 60 times a second on the hook `PlainsField` used, so every frame React re-rendered the whole screen: the HUD, every button's gesture, the minimap, and about 320 elements of field. What a frame costs is close to how many elements it rebuilds, so the fix is to rebuild fewer.

**As built.**

- **Frames are a store, not state.** `usePlainsRoom` returns `frames` (`frames.ts`): the draw loop sets the latest `FieldView`, and each part of the screen takes what it needs with `useFrame(frames, pick, same)`, re-rendering only when its pick changes. The HP and EXP bars, the bag, the potion slot and the level re-render when their number changes; a skill's cooldown pie 20 times a second while it runs; the minimap and its dots 10 times a second; the quest tracker 4 times a second while it shows. `PlainsField` itself no longer renders per frame, and touches read the camera from the latest frame when they arrive (`camNow`).
- **One world layer that slides.** Everything standing on the field is drawn inside one `View` (`plains-world`) with a camera that never moves (`originCamera`: the world's origin at the layer's corner), and the layer is translated by where the real camera puts the origin. Walking changes one transform. The field art, portals, the signpost, trees and plants keep the same props frame after frame, so their `memo` holds and they are not rebuilt.
- **Depth by `zIndex`.** Things used to be sorted by `z` into one list every frame. Each now carries `zIndex: depthOf(z)` (hundredths of a tile), so plants can live in six memoised groups and still be drawn between the snails and people they stand among. Ties keep the old order: portals, signpost, trees, plants, corpses, snails, others, you.
- **Plants in six groups.** Each group sways 10 times a second, a sixth of a step apart, so a frame rebuilds one group. Which plants exist is decided by a `Sight` box that only changes when the camera crosses a two-tile cell (`sightCell`, `sightAround`, `inSight`), not by a per-frame cull.
- **Moving things are a wrapper and its art.** A snail or a person is a wrapper translated to their feet each frame, around art drawn at the origin (`MonsterArt`, `FighterArt`). A snail's art re-renders at most 30 times a second, and not at all standing still. A person's art runs on `artClock`: the real time while they walk, swing, cast, charge, flash or fall, and one fixed "settled" time otherwise, so someone standing still is not rebuilt at all. Your own swings and walking animate on every frame. With four or five others on the map their poses are redrawn about 30 times a second, and with six or more about 15 (Daniel, 26 Dec 2026), a turn included (`crowdPose`, `samePose`). Where they stand still moves on every frame. Someone well off the screen isn't drawn at all.
- **Slower ambient art.** Cloud shadows update 20 times a second, butterflies (now in the world layer), birds, the signpost's bobbing mark and the lock ring 30 times.
- A tree's fade is worked out in the scene and handed to the tree as a number, so a tree re-renders only when its fade changes.
- The swoosh follows the swinger instead of staying where the swing began. Swinging locks movement, so it only differs when a push lands mid-swing.

**Repeatable renderer comparison.** The E2E field plays the same walk and fight on each build. It uses the game’s field renderer with scripted positions and hit times. After three seconds of warmup it measures two six-second laps. The fight adds 16 moving monsters, 15 swings and a lock that moves every three swings. It excludes room traffic, input handling and the live HUD. Keep the fixture and driver identical on both builds.

- On a production E2E web export, run `node scripts/plains-perf.mjs crowd --dir <export> --cpu 12 --runs 3 --out <folder>`. The browser runs at 844 × 390 with a 2× device scale. The CPU slowdown stresses JS and does not model a specific phone.
- With the iPhone 17 Pro simulator already running the checkout through Metro, use `node scripts/plains-perf.mjs ios-crowd --udid <id> --runs 3 --out <folder>` under the simulator lock. Keep the build mode and settings the same. The process samples include development overhead. Peak sampled RSS is the largest once-a-second resident size, not GPU memory or the iOS memory footprint.
- Compare the median and range of each scene’s FPS and 95th percentile frame interval in `crowd.json`. These are intervals between JS animation callbacks. They do not count GPU draws or prove how often the display presented a frame. Inspect the screenshots for the ring and arrow.
- For a separate live-room check use `web --person beginner --shots --motion no-preference` on the stack below. It walks across the map and steers round obstacles. Discard samples marked `valid: false`. The first entry may include a cold room start. Compare it separately from later entries. Avoid `--profile` for timings because the sampler adds overhead.

**Measured** on a production web export, headless Chrome on this Mac, script time per frame, mean of three runs each (dev builds are no guide here: React's development build captures a stack for every element, which hid most of the gain). `node scripts/plains-perf.mjs stack --port <first> --web` starts a throwaway local backend, room and production export, and `node scripts/plains-perf.mjs web --base <url>` measures it (the retro of 7 Dec 2026 first measured the dev build and read no gain where there was one).

| | Before (#765) | After |
| --- | --- | --- |
| Standing still | 3.04 ms | 1.58 ms |
| Standing and swinging | 3.00 ms | 2.13 ms |
| Walking | 2.98 ms | 1.86 ms |

On the iOS Simulator (iPhone 17, dev client) the field draws the same: walking, attacking, depth order, tree fade and the minimap were checked by eye. Frame times were not measured there.

**Left for later.**

- A swing still rebuilds the whole avatar on every frame, because the arm follows the sword hand through `Avatar`'s `doing`, and the swoosh is 32 views. That is what keeps "swinging" above the other two rows. Making it cheaper means changing `Person.tsx`, which the Garden shares.
- `FieldStage` still renders once a frame to move the wrappers. Driving those transforms from the draw loop through Reanimated shared values would take React out of a quiet frame altogether.

## A cheaper swing: the body stays put, the arm moves

After #766 the swing was the one thing that still rebuilt a whole person on every frame. This section is what was built for it, and what was measured.

**Why a swing rebuilt everything.** `FighterArt` hands the avatar (`src/world/Person.tsx`) a `doing` of kind `hold` with the sword hand's place and a `lean`, and both change on every frame of a swing. The avatar is one function that pushes about 126 parts into a list, and `at(x, y)` adds `lean * min(1, y)` to every point, so a lean moved every part above the feet. The lunge was added to `figure.foot.x`, which moved the rest. The swoosh was 32 views with new positions each frame.

**What changed.**

- **The avatar comes in layers.** `drawAvatar` in `Person.tsx` is the old `AvatarView` body, returning its parts and where the arm slots fall (`cuts`). `avatarLayers(props)` slices them into `behind`, `backArm`, `torso`, `frontArm`, `head` and `overArm`, in draw order. `Avatar` still renders every part in one go, so the Garden and every other room get the same elements as before. `AvatarLayer` is a memoised view of one layer.
- **A hold draws the body once.** `HoldAvatar` in `PlainsView.tsx` renders `behind`, `torso` and `head` through `AvatarLayer` with a constant upright `doing` (`STILL_HOLD`, lean 0), so their props do not change during a swing and React skips them. Only the three arm layers are worked out each frame with the real `doing`.
- **The lean is a transform.** `lean.ts` turns a lean into a shear pivoted at the feet for the body (`bodyLean`, a `matrix` transform: `x' = x + slope * (pivot - y)`) and a `translateX` for the head (`headLean`). That is the same picture as `lean * min(1, y)`: `lean.test.ts` checks the shear against the avatar's own point formula. The arms are drawn at their real leant points, outside the wrappers, so they meet the shoulder.
- **The lunge is a transform.** `FighterArt` moves the avatar, sword and name with one `translateX` instead of shifting `figure.foot`.
- **The swoosh only fades.** Its 32 segments are memoised (`SwooshSegment`) with fixed places for the swing; the fade is one opacity on their parent. The sword's art is memoised too (`SwordArt`), under a wrapper that carries its turn.
- **Android keeps the old path** (`SPLIT_HOLD`). Its quads are drawn through `flatQuad` and a shear there is unchecked, so a swing on Android still rebuilds the avatar as before.

**What is slightly different.** A shear is exact for points, but a round part under it (a shoulder ellipse, a capsule end) is skewed a little rather than slid. It is small enough that the before and after frames match by eye. Hair that hangs below the neck moves with the head rather than tapering with the body.

**Measured** (production web export, script time per frame from Chrome's `Performance.getMetrics`, desktop Chrome, runs alternating between the two builds). The plan hoped for 1.7 ms while swinging. It got part of the way, and the gain is smaller than the probe's run to run spread of about 0.3 ms, so read these as "a little cheaper", not as a precise figure.

| | #766 | this change |
| --- | --- | --- |
| swinging, 6 runs | 1.92 ms (1.34 to 2.14) | 1.78 ms (1.56 to 1.97) |
| standing still, 6 runs | 1.38 ms (1.09 to 1.67) | 1.58 ms (1.33 to 1.70) |
| swinging, CPU slowed 4x, 3 runs | 4.28 ms (4.00 to 4.63) | 3.81 ms (2.89 to 4.38) |
| standing still, CPU slowed 4x, 3 runs | 2.60 ms | 2.75 ms |

Standing still runs the same code in both builds, so its 0.2 ms gap is the noise floor. A swing still costs more than standing still after this change. A CPU profile by component shows no avatar work near the top in either build, so what is left of a swing's cost is somewhere else (the snail's reaction, the hit effects, the HUD) and has not been tracked down.

**Checked.** Contact sheets of a swing at ten moments, facing each of the four ways, before and after: lean, arm, sword and swoosh match and the arm stays on the shoulder. Not checked on an Android device, which is why Android keeps the old path.

## PR 3: Wilfred

Grilled 3 Dec 2026, from rounds 5 on, against the code on `feat/plains-pr2` (PR 2, #750). Already settled before this: Wilfred stands behind the Notice board labelled "Wilfred Teh" with a sword icon (Q37), spoils sell for 1 SOW coin each from the same wallet as the farm, furniture and games (Q8), drops pay about 10 coins an hour of fighting (Q20), class-only weapons wait for PR 6 and potions for PR 4 (Q25).

### Facts looked up in the code (3 Dec 2026, `feat/plains-pr2`)

- **No gear exists.** `swordDamage(level)` in `shared/plains.ts` is 6-9 (+1 a level), with `SWING_MS` 800, `HIT_AT_MS` 350 and `SWORD_REACH` 1.5 as constants. There's no defence: a snail's touch is 8-10 against 50 HP (+10 a level).
- **Spoils aren't in the Bag.** They're `plainsProfiles.spoils` (a record of counts). The Garden's Bag is `worldFarms` (seeds, crops, feed, goods, name tags) and never shows them; the Plains HUD shows only a count.
- **The room reads progress once, when you join a map**: `/plains/join` (`convex/plainsServer.ts`) runs `plains.joinFor`, which returns name, look, level, EXP, batch and spoils. The client never sends stats.
- **Coins**: everyone started with 100 (`START_COINS`); since Dec 2026 a new wallet starts with 150, and every older wallet was given 50 more. Furniture costs 10 to 150, a coop 50, a barn 80. The fields pay about 10 an hour, so about 50 coins by level 10, plus 3 for Snail trouble. Game podiums pay up to 30 a board.
- **Josh's farm shop** (`convex/farm.ts` `sell`, `src/world/Shop.tsx`) sells one stack or Sell all, has no buyback, and refuses anyone not in the Garden (`atFarmShop`). Shop tabs per keeper are in `src/world/shopTabs.ts`.

### Round 5

"Yes" to a question accepts its ➡️ recommendation.

❓ **Q38** - **The catalogue's shape**: (a) swords only, (b) swords plus two armour pieces, a **Helmet** and **Body armour**, (c) the full MapleStory set (hat, top, bottom, shoes, gloves, shield). Tiers follow the maps' recommended levels (Lv. 1-3, 3-6, 6-9, 9+). Other weapon types wait for classes (PR 6).

➡️ (b): a sword at Lv. 3, 6 and 9 on top of the free Starter sword, and a helmet and body armour at Lv. 1, 3, 6 and 9. 3 swords and 8 armour pieces.

_Status:_ ✅ **(b)** (round 5).

---

❓ **Q39** - **What prices are anchored to**: priced to what fighting at that level earns (about 10 to 40 coins), or like furniture (50 to 150), so game coins matter in the Plains too?

➡️ Like furniture: field coins alone (about 50 by level 10) buy the first tier or two, and the top tier is a goal that game coins help reach. Numbers in round 6.

_Status:_ ✅ **Yes** (round 5), then **changed by Q48** (round 6): swords cost 20 / 40 / 60, so prices sit at the fields' scale.

---

❓ **Q40** - **Where spoils and gear are kept**: the Bag gets a **Fields** tab listing your spoils and the gear you own, with what you wear marked Equipped. Owned gear is kept on the Plains profile beside the spoils, not in the farm's row.

➡️ Yes, and the glossary's Bag covers spoils and gear.

_Status:_ ✅ **Yes** (round 5).

---

❓ **Q41** - **Where you can change gear**: (a) only at Wilfred's, (b) from the Bag anywhere except inside a map, (c) anywhere, mid-fight included.

➡️ (b). The room reads your gear when you join a map, so it stays fixed for that visit. In the Plains the HUD shows what you wear, read-only.

_Status:_ ✅ **(b)** (round 5).

---

❓ **Q42** - **What the room trusts**: gear stats live in one table in `shared/`, keyed by item id. When you join, the room gets your equipped item ids from Convex in the `joinFor` call it already makes and works the stats out itself. The phone never sends stats or item ids to the room.

➡️ Yes.

_Status:_ ✅ **Yes** (round 5).

---

❓ **Q43** - **Selling to Wilfred**: spoils one stack at a time or Sell all, 1 coin each. Gear sells back for half its price; what you wear can't be sold. No buyback list.

➡️ Yes.

_Status:_ ✅ **Yes** (round 5).

---

❓ **Q44** - **Losing gear**: can gear be lost or wear out, for example when you die?

➡️ No. Dying only costs EXP (Q7).

_Status:_ ✅ **No** (round 5): "no". Read as gear is never lost; confirmed in round 6 (Q53).

---

❓ **Q45** - **Quests and the signpost**: (a) leave them, (b) a new quest that sends you to Wilfred, (c) a line in the signpost's How to play about Wilfred.

➡️ (c) only: "Sell spoils and buy gear from Wilfred Teh, behind the Notice board." No new quest in PR 3.

_Status:_ ✅ **(c)** (round 5).

### Round 6

❓ **Q46** - **Names and slots**:

| Lv. | Sword | Helmet | Body armour |
| --- | --- | --- | --- |
| 1 | Starter sword (free) | Leather cap | Padded tunic |
| 3 | Bronze sword | Bronze helmet | Bronze mail |
| 6 | Iron sword | Iron helmet | Iron mail |
| 9 | Steel sword | Steel helmet | Steel plate |

The Starter sword is always yours, can't be sold, and the sword slot is never empty. Helmet and body armour can be left empty.

➡️ Yes.

_Status:_ ✅ **Yes, plus** (round 6): "yes, snails can rarely drop a sword". The drop's details are Q55.

---

❓ **Q47** - **Stats**: swords differ only in damage; swing speed (0.8 s) and reach (1.5) stay the same for every sword until classes (PR 6), so older apps' swing animation and predicted hits stay right. The +1 damage a level stays on top. Damage: Starter 6-9, Bronze 9-12, Iron 13-17, Steel 18-23. Armour gives **Defence**, taken off each hit you take, never below 1: helmet 1 / 2 / 3 / 5 and body armour 2 / 3 / 5 / 6 at Lv. 1 / 3 / 6 / 9. A full Lv. 1 set turns a green snail's 8-10 into 5-7. The Plains 2 and 3 monsters get their numbers in PR 5 with these in mind. **5 Dec 2026** (Daniel: "where's the armour for higher lvls?"): three more tiers carry the curve on to the level cap (30), spaced to match the class weapons, sold on Wilfred's Armour tab. Mithril (Lv. 15): helmet 7 defence for 50 coins, plate 9 for 65. Gilded (Lv. 20): helmet 9 for 70, plate 11 for 90. Runed (Lv. 30): helmet 11 for 100, plate 13 for 130. Each has its own tier colour on the fighter (pale blue mithril, gold gilded, violet runed). No class armour yet. Older apps don't know these ids, so they draw no armour for them (`gearSeen`), while the room still applies the defence. **8 Dec 2026** (Daniel: "update armour to not just increase 1 or 2, but a bit more as mobs deal more damage"): Defence follows the monsters' damage, so a full set cuts a steady share of an on-level monster's average touch: 33% at Lv. 1 and 39% to 42% from Lv. 3 to 30 (the Lv. 30 set against the Lv. 26 bull), where it was 31% to 38% and fell behind as monsters grew. Set totals 3 / 5 / 8 / 11 / 16 / 20 / 24 (was 2 / 4 / 7 / 10 / 13 / 16 / 19). Was helmet 1 / 2 / 3 / 4 / 5 / 6 / 7 and body 1 / 2 / 4 / 6 / 8 / 10 / 12. No set brings a move (throw, lunge, dive, charge, stomp) down to 1 at its own level: the closest is the Runed set against the monkey's throw, 30 down to 6.

➡️ Yes, tuned on staging.

_Status:_ ✅ **Yes** (round 6).

---

❓ **Q48** - **Prices** (furniture scale, Q39): sword free / 50 / 90 / 150, helmet 15 / 30 / 55 / 90, body armour 25 / 45 / 80 / 130 at Lv. 1 / 3 / 6 / 9.

➡️ Yes.

_Status:_ ✅ **Changed** (round 6): "lvl 3 sword is 20, and lvl 6 is 40, lvl 9 is 60, lvl 3 helmet and body armour can be cheaper as well". Swords are 20 / 40 / 60, so prices sit at the fields' scale rather than furniture's (Q39 moves with it). The armour table is redone in Q56.

---

❓ **Q49** - **Level requirements**: buy any piece any time, equip only at its level ("Lv. 6 to equip", Equip greyed out until then).

➡️ Yes.

_Status:_ ✅ **Yes** (round 6).

---

❓ **Q50** - **How gear looks**: drawn only in the Plains and Forest (Q28). The blade's colour shows the tier (bronze, grey iron, bright steel with a gold guard). The helmet replaces your hat in a map. Body armour is a tinted vest over your shirt. Everyone in the map room sees your gear: the room sends each fighter's item ids when they join, not every tick.

➡️ Yes.

_Status:_ ✅ **Yes** (round 6).

---

❓ **Q51** - **Wilfred's shop**: tapping Wilfred opens the same shop panel as Josh's, with tabs **Swords**, **Armour** and **Sell**. An item card shows its picture, name, "Lv. 6", its stat ("Damage 13-17" or "Defence 3") with ▲ or ▼ against what you wear, its price and Buy. Once owned the button becomes **Equip**, or **Equipped**. Sell lists spoil stacks (one at a time, or Sell all) and then gear you own but don't wear, each "Sell for N". He trades only while you're in the Garden.

➡️ Yes.

_Status:_ ✅ **Yes** (round 6).

---

❓ **Q52** - **Your gear inside the Plains**: the HUD's bag counter opens a read-only card of the Fields tab: spoils, what you wear and your stats.

➡️ Yes.

_Status:_ ✅ **Yes** (round 6).

---

❓ **Q53** - **Older apps**: apps from before PR 3 show no Wilfred, no Fields tab and no gear. The room still applies your equipped gear's stats (it reads them from Convex), while an old app draws everyone with the Starter sword and no armour.

➡️ Yes, acceptable.

_Status:_ ✅ **Yes** (round 6).

---

❓ **Q54** - **Confirming Q44**: gear is never lost or worn out; dying costs only EXP.

➡️ Yes.

_Status:_ ✅ **Confirmed** (round 6): "gear is never lost, dying only costs exp".

### Round 7

❓ **Q55** - **Sword drops** (Q46: "snails can rarely drop a sword"): a green snail drops a **Bronze sword** (the tier above its map; PR 5 sets drops for The Plains 2 and 3) on 1 kill in 3,000, about once every 5 hours of fighting. Resold for 10, that adds about 2 coins an hour to Q20's 10. It goes to whoever did the most damage, flies to them like a spoil with a gold "+1 Bronze sword", and everyone in the map room sees it. A second one is just a spare that sells for 10. Convex refuses a save claiming more swords than its kills could give, as it caps spoils.

➡️ Yes.

_Status:_ ✅ **Yes** (round 7).

---

❓ **Q56** - **Armour prices** (after Q48):

| | Lv. 1 | Lv. 3 | Lv. 6 | Lv. 9 |
| --- | --- | --- | --- | --- |
| Sword | free | 20 | 40 | 60 |
| Helmet | 10 | 15 | 25 | 35 |
| Body armour | 15 | 20 | 30 | 45 |

A Lv. 1 set is 25 (about 2.5 hours of snails), Lv. 3 is 55, the full Lv. 9 set 140. Everyone's starting 150 coins buys Lv. 3 gear on day one; it equips at level 3 (Q49).

➡️ Yes.

_Status:_ ✅ **Yes** (round 7).

### PR 3 in one place (settled 3 Dec 2026)

Build from this; the statuses above say why.

- **Wilfred Teh** stands behind the Notice board (-3.0, -6.0), facing the Garden, labelled "Wilfred Teh" with a sword icon. Tapping him opens the shop panel Josh uses, with tabs **Swords**, **Armour** and **Sell**. He trades only while you're in the Garden.
- **Catalogue** (stats tuned on staging):

| Lv. | Sword (damage, price) | Helmet (Defence, price) | Body armour (Defence, price) |
| --- | --- | --- | --- |
| 1 | Starter sword, 6-9, free | Leather cap, 1, 10 | Padded tunic, 2, 15 |
| 3 | Bronze sword, 9-12, 20 | Bronze helmet, 2, 15 | Bronze mail, 3, 20 |
| 6 | Iron sword, 13-17, 40 | Iron helmet, 3, 25 | Iron mail, 5, 30 |
| 9 | Steel sword, 18-23, 60 | Steel helmet, 5, 35 | Steel plate, 6, 45 |

- **Stats**: sword damage plus 1 a level, as now. Every sword swings in 0.8 s with reach 1.5. Defence comes off each hit taken, never below 1.
- **Buying and equipping**: buy anything any time; Equip only at the piece's level ("Lv. 6 to equip"). The Starter sword is always owned, can't be sold, and the sword slot is never empty; helmet and body armour may be empty. Gear is changed from the Bag anywhere except inside a map, and is never lost.
- **Selling**: spoils at 1 coin each, one stack or Sell all. Gear you don't wear sells for half its price. No buyback.
- **Sword drops**: a green snail drops a Bronze sword on 1 kill in 3,000, to the top damage dealer, with the spoil's flight and a gold "+1 Bronze sword".
- **The Bag** gets a **Fields** tab: spoils, owned gear, what's Equipped. Owned gear is stored on the Plains profile beside spoils.
- **In the Plains**: the HUD's bag counter opens the Fields tab read-only, with your stats. Gear is drawn only in maps: the blade's colour shows its tier, the helmet replaces your hat, body armour is a tinted vest. Everyone in the room sees your gear.
- **The room** gets your equipped item ids from Convex at admission (`joinFor`) and works out the stats from a table in `shared/`. The phone never sends stats or items.
- **Older apps** show no Wilfred, Fields tab or gear and draw everyone with the Starter sword; the room still applies their real gear.
- **Signpost**: How to play gains "Sell spoils and buy gear from Wilfred Teh, behind the Notice board." No new quest.

## PR 4: Potions and the fountain

### Round 8 (asked 4 Dec 2026)

❓ **Q57** - **Red potion**: Wilfred gets a 4th tab, Potions. Drink by tapping the red slot, 0.5 s between drinks, and you keep walking. The room reads your potion count at `joinFor` and reports potions drunk inside the normal batched milestone saves; drinking never calls Convex.

_Status:_ ✅ **Daniel's answer (4 Dec 2026)**: a red potion heals 30 HP. Wilfred sells them only in packs of 5, 1 SOW coin a pack, and you carry at most 100. Pack size and the limit are constants (`POTION_PACK`, `POTION_CARRY_MAX`).

---

❓ **Q58** - **No more slow healing**: remove Q25's auto-regen.

_Status:_ ✅ **Daniel's answer (4 Dec 2026)**: no healing in a map except potions, and none for leaving or entering a map either. The HP you leave a map with is saved on your Plains profile and you come back into the next map with it. Still full HP on a level up and on respawning after death. The HP goes in the normal batched milestone save, never per hit. Replaces Q25.

---

❓ **Q59** - **Blue potion**.

_Status:_ ✅ **Daniel's answer (4 Dec 2026)**: MP is postponed indefinitely. Wilfred doesn't sell blue potions. Q72 below replaces "draw it locked".

---

❓ **Q67** - **Healing outside a map**.

_Status:_ ✅ **Daniel's answer (4 Dec 2026)**: the Garden's centre table becomes a fountain. Standing within about 2.5 units of it heals your Plains HP by 4 every 10 s, up to your most. It is the only healing outside a map. Older apps still see the old prop, so the change is additive. The heal is credited without a Convex write every 10 s: Convex stores when you started resting and settles the HP when you walk off, leave the world or go into a map.

_Built as:_ the birdbath at (0, -2.4), the centre of the courtyard, is drawn as a fountain on updated apps. Its obstacle and id are unchanged, so older apps keep the birdbath and the chair table at (2.4, 4.85) keeps its seats. Building on the birdbath is the orchestrator's reading of "the Garden's centre table"; the picnic table stays a seat. Daniel to confirm on staging.

---

❓ **Q72** - **The blue slot**.

_Status:_ ✅ **Daniel's answer (4 Dec 2026)**: hide it completely. Only the red slot shows until MP exists.

---

❓ **Spoil prices**.

_Status:_ ✅ **Daniel's answer (4 Dec 2026)**: every shell spoil sells for 2 coins, the green snail shell included, from one shared table (`SPOILS` in `shared/plains.ts`, which also names each spoil). Gear still sells back at half its price.

### PR 4 as built

- **Rules** live in `shared/plainsPotions.ts` (catalogue, pack size, carry limit, drink gap) and `shared/plains.ts` (`askDrink`, the `drink` step in each tick, the `drink` field event). A drink at full HP, while dead, with none left, or inside the gap does nothing, so no potion is wasted. Only HP potions can be drunk until MP exists.
- **The room** takes `{ t: "drink", potion }`, starts each fighter with the potions and HP `joinFor` gives, tells the phone the potions in `welcome`, and adds potions drunk to `Pending.potions`. Potions alone make a batch worth saving, but only at the minute checkpoint or on leaving; they never force an early save. Every claim carries the fighter's HP while alive (`Claim.hp`), and leaving sends one more claim only when the HP moved since the last one.
- **Convex** (all additive): `plainsProfiles.potions`, `plainsProfiles.hp` (missing means full) and `plainsProfiles.restSince`, plus the `coinLedger` kind `potion-buy`. `buyPotions(potion, packs)` needs you in the Garden like Wilfred's other trades. A milestone's `potions` are taken off what you hold, never below none; its `hp` is kept (whole, at least 1, forgotten when full), and a death forgets it so you respawn full.
- **The fountain** (`shared/plainsFountain.ts`, `convex/plainsRest.ts`): `world.move` and `world.sit` start a rest when the walk ends within 2.5 of the fountain (1.6 since 4 Dec) and your HP is below your most (`restSince` is when you arrive). Walking off, `travel` out of the Garden and leaving the world settle the HP and clear `restSince`. Walking about inside the circle writes nothing. `joinFor` settles lazily too. Updated apps draw the HP over the fountain while you rest, and the Bag shows `HP 28 / 50` when you aren't full.
- **The phone** shows the count left on the red slot, takes a potion off it and fills the HP bar as soon as you tap, and lets the room's `drink` event settle both (or puts them back after 1 s with no answer). Everyone in the map sees a green heal number over the drinker. Older apps ignore the new event kind, the `welcome` field and the new profile fields.

## Daniel's answers, rounds 8 to 10 (4 Dec 2026)

Rounds 8 to 10 were asked on 4 Dec 2026. Round 8 was first built on its recommendations while Daniel slept (Q57 to Q66 above and in the brief); his answers below replace those recommendations, and a later round wins over an earlier one.

### Round 8 (Q57 to Q66)

- **Q57 Red potion:** ✅ **Changed**: heals **30 HP**, and **1 coin buys 5**. Changed again on 6 Dec 2026: 1 coin buys 10 ("Potions: cheaper reds, greater and mega as built").
- **Q58 No slow healing:** ✅ **Yes, but** no healing on leaving or entering a map. Your HP is saved as you leave. HP is still full on a level up and on respawning in the Garden.
- **Q59 Blue potion:** ✅ **Yes**, then **hidden** (Q72).
- **Q60 The Plains 2 and 3:** ✅ **Yes**, and **shell spoils sell for 2 coins**. Plains 2: Blue snail Lv. 3, 45 HP, touch 11-13, 4 EXP; Red snail Lv. 5, 70 HP, touch 15-18, 7 EXP. Plains 3: Red snail and Stump Lv. 7, 110 HP, touch 20-24, 12 EXP, slow. Sword drops 1 in 3,000: Iron from Plains 2, Steel from Plains 3. Edge portals show recommended levels; no minimum level (Q18). The World map gains the new maps.
- **Q61 Art:** ✅ **Yes**: Garden classic through agy, recolours as the fallback.
- **Q62 and Q63 Classes:** ⏸ **Postponed**, with MP. Swords only. When classes come, the choice is permanent and at Lv. 10 (Q74).
- **Q64 Level cap:** first "don't raise it, make Forest 1 really hard", then **raised to Lv. 15** (Q74).
- **Q65 Forest monsters:** ✅ **Yes**, but slimes **don't split**, they just bounce.
- **Q66 Skills:** ✅ **Changed**: Beginners get two skills, a Heavy attack (a bigger, slower swing for about 150% damage) and a Dash. Pierce joined them in round 9 (Q70).
- **PR order:** 4 Potions, 5 The Plains 2 and 3, 6 Forest 1, 7 Skills, 8 Convex batch allocator.

### Round 9

- **Quests:** every map gets a one-time quest, like Snail trouble, with a **signpost near the portal into that map** and a **"!" above it until you accept**. The Garden signpost gets the "!" too. Quests replace the Forest rewards idea.
- **Q67:** the Garden's centre table becomes a **fountain**; standing near it heals 4 HP per 10 s (PR 4).
- **Q68:** potions in **packs of 5 only**, carry up to 100. Changed on 6 Dec 2026: each potion has its own pack, 10 red, 4 greater or 2 mega, always 1 coin ("Potions: cheaper reds, greater and mega as built").
- **Q69:** gear still sells back at half.
- **Q70 Heavy attack:** 3 skill levels, 120/130/140% damage, cooldown 8/7/6 s, knockback 150% of a swing, a bigger slower swing that hits several monsters. **Dash:** 3 units with a fading cool-blue trail, cooldown 10/8/6 s. **Pierce:** a charged single-target lunge with knockback, 140/160/180% damage, cooldown 12/11/10 s.
- **Q71 Skill points:** 1 a level (a Lv. 1 player has 1). Spent in a Skills screen with a confirmation each time. Every beginner skill is maxed at Lv. 9; Lv. 10 to 15's 6 points wait for jobs.
- **Q72:** hide the blue potion slot.
- **Q73:** standing on a portal to a map above your level shows a red line: "Your level is too low for this area".
- **Q74:** level cap **Lv. 15**; jobs from Lv. 10 later, using the unassigned points. **Raised to Lv. 30 on 5 Dec 2026** (Daniel: "lvl cap is now 30"): `MAX_LEVEL` is 30 and the EXP curve carries on unchanged (80 × 1.44^(level − 1)): Lv. 15 to 16 takes 13,188 EXP, 19 to 20 takes 56,704, and 29 to 30 takes 2,173,901, about 7.08 million from 15 to 30. Class points keep growing one a level (23 at Lv. 30), so rank 10 skills come into reach. The Lv. 20 and 30 class weapons equip at their level. Older apps clamp a level above 15 to 15 in their own Bag and show a full EXP bar; the room and Convex use the real level. **The curve was replaced** from Lv. 10 by #787 and below Lv. 10 by the levelling review: see "The levelling review as built".
- **PR order:** 4 Potions and the fountain; 5 The Plains 2 and 3, their quests and the "!" signposts; 6 Forest 1, the Lv. 15 cap, the low-level warning and its quest; 7 Skills and skill points; 8 Convex batch allocator.

### Round 10 (final)

- **Q75 Follow-up quests:** ✅ every map, The Plains 1 included, gets a follow-up that opens once you finish its first quest: **twice the kills for 3x the coins**. Snail trouble's follow-up is 24 green snails for 9 coins.
- **Quest EXP:** **10%** of the EXP bar at the map's lowest recommended level for the first quest, **20%** for the follow-up.
- **Q76:** once you accept, the "!" turns **grey** until the quest is done; the next quest's "!" is then **gold** again.
- **Q77 Pierce:** hold 0.6 s, release to lunge 4 units the way the stick points (or you face), stopping at the first snail hit. Releasing early cancels with no cooldown. You can be hit during it.
- **Q78:** the Skills screen is its own window, opened from a Skills button on the HUD, in maps and the Garden. Learned skills fill the slots in the order learned.
- **Q79 EXP curve:** a smooth exponential from Lv. 1, about `round(100 * 1.44^(L-1))`, keeping the total to Lv. 10 near today's 5,850. HP +10 a level. Forest 1's portal shows "Lv. 10-15". PR 6, with the cap raise.
- **Level ups:** a **burst of light around the player** and **"Level up!" with the new level**, which **everyone in the room sees**. PR 5.
- **PR split:** 4 Potions and the fountain; 5 The Plains 2 and 3, quests and follow-ups for every map so far, "!" signposts, quest EXP and the level-up animation; 6 Forest 1, the Lv. 15 cap, the new EXP curve, the low-level warning and Forest quests; 7 the Skills window, skill points, Heavy attack, Dash and Pierce; 8 the Convex batch allocator.

## PR 5: The Plains 2 and 3 as built

- **Maps** (`PLAINS` in `shared/plains.ts`): every map is the same size, with its own field art. The Plains 1's far corner (top right) has a portal to The Plains 2, whose near corner leads back and whose far corner leads to The Plains 3. Map portals show the map's name and recommended level ("Lv. 3-6"). You come out beside the portal you came through (`arrivalSpot`; the phone says where it came from in `hello`, and an old room ignores it and uses the map's start).
- **Monsters** (Q60): The Plains 2 spawns two blue snails for each red one; The Plains 3 two stumps for each red snail. Stumps wander at 0.3 and chase at 0.42 of walking speed (snails 0.42 and 0.58).
- **Spoils**: Blue snail shell, Red snail shell and Tree branch (the stump's) sell for **2 coins**, like the Green snail shell (PR 4's answer). Drop chances aim at about 10 coins an hour at each map's level: blue 1.25%, red 1.6%, stump 2%.
- **Sword drops** belong to the map, not the monster: 1 in 3,000 kills gives a Bronze sword in The Plains 1, Iron in 2 and Steel in 3, so a red snail drops Iron in The Plains 2 and Steel in 3. Convex keeps only the map's own sword.
- **Quests**: one first quest and one follow-up per map (`QUESTS`):

| Map | First quest | Follow-up |
| --- | --- | --- |
| The Plains 1 | Snail trouble: 12 green snails, 3 coins, 8 EXP | More snail trouble: 24 green snails, 9 coins, 16 EXP |
| The Plains 2 | Feeling blue: 12 blue snails, 4 coins, 17 EXP | Still feeling blue: 24 blue snails, 12 coins, 33 EXP |
| The Plains 3 | Stumped: 10 stumps, 5 coins, 50 EXP | Still stumped: 20 stumps, 15 coins, 99 EXP |

  EXP is worked out from `expToNext`; the numbers above are with the 4 Dec curve below (`questExp`; with PR 6's they were 10/20, 21/41 and 62/124, and with PR 5's 5/10, 24/48 and 75/150). Quests count kills of their own monster only, saved in the quest's own map (`questsAfterKills` skips other maps' quests, and the phone adds unsaved kills only to this map's quests): the room sends `killsBy` (kills by monster) in each milestone, Convex caps it at the kills it accepted and at monsters that live in that map, and a claim without it (an older room) counts only in a map with one kind of monster. A follow-up can only be accepted once its first quest is done (`acceptQuest` refuses with "Finish Snail trouble first.").
- **Quest EXP** is added in Convex when the batch that finishes the quest is saved. The room already sets your level and EXP from each save; when that save raises your level, the room fills your HP and sends a `level` event, so a quest's level up bursts like any other.
- **Signposts** (replaced on 4 Dec, below): The Garden's signpost holds The Plains 1's quests. Inside a map, a signpost stands left of the portal into the next map, for that map's quests: in The Plains 1 for The Plains 2, in The Plains 2 for The Plains 3. Tapping one opens the quest card for its map. Over each: a **gold "!"** while a quest there can be accepted, **grey** while one is accepted and not done, and nothing once both are done (`questMark`). The HUD's Quests button lists every map's open quests by map; a follow-up appears once it opens.
- **Level up**: a burst of light (a glow, a ring and rays, with a beam up through the player) and "Level up! Lv. N" over the player who levelled, drawn for everyone in the map room from the room's `level` event.
- **World map**: the Garden, then The Plains 1, 2 and 3 in a zigzag with their recommended levels. **Minimap**: each map's own art and portals.
- **Schema** (additive): none. `plainsProfiles.quests` is a record, so new quest ids need no change. The milestone gains an optional `killsBy` (validator and HTTP body).
- **Art**: Gemini 4 Neon through agy made the blue and red snails, the stump, their dying poses and spoils, and the two fields, in Garden classic (`art/`, copied to `assets/images/plains/`).

## PR 6: The Forest 1 and the Lv. 15 cap as built

Built from Daniel's answers, rounds 8 to 10 (4 Dec 2026, above), which replace the round 8 recommendations for this PR:

- **Q64 and Q74, level cap:** ✅ **Daniel's answer (4 Dec 2026)**: first "don't raise the cap, make Forest 1 really hard", then **raise it to Lv. 15** (round 9). Jobs come later, from Lv. 10. `MAX_LEVEL` is 15.
- **Q79, EXP curve:** ✅ **Daniel's answer (4 Dec 2026)**: a smooth exponential from Lv. 1, `expToNext(L) = round(100 * 1.44^(L-1))`, kept as given: 100, 144, 207, 299, 430, 619, 892, 1,284, 1,849 (5,824 to reach Lv. 10, against the old curve's 5,850), then 2,662, 3,834, 5,521, 7,950 and 11,448 to Lv. 15 (37,239 in all). Pinned in `shared/plains.test.ts`. HP is still 50 plus 10 a level. **Lowered by 20% the same day**: see "Daniel's feedback after PR 8". **Superseded below Lv. 10 by the levelling review (6 Dec 2026)**: see "The levelling review as built".
- **Q65, Forest monsters:** ✅ **Daniel's answer (4 Dec 2026)**: slimes **don't split**, they just bounce. Mushroom Lv. 13, 220 HP, touch 28-33, hops at you. Slime Lv. 15, 300 HP, touch 34-40, bounces.
- **Q73, low-level warning:** ✅ **Daniel's answer (4 Dec 2026)**: standing on a portal to a map whose lowest recommended level is above yours shows a red line above it: "Your level is too low for this area" (`tooLowFor`). Nothing is locked (Q18). **Replaced on 5 Dec 2026** (Daniel: "only being able to tp to places your level or under"): a map is now shut to anyone below its lowest recommended level (`levelToEnter`). Convex's `world.travel` refuses the trip ("Reach Lv. 10 to go to The Forest 1."), the room never counts down on that map's portal and refuses a World map teleport to it (`why: "level"`), and the World map marks it with a lock and its level. Someone already in such a map stays in it. The line on the portal reads "Reach Lv. 3 to go through"; older apps keep their old line, and the room and Convex refuse them the same way.
- **Forest 1's portal** shows "Lv. 10-15" (Q79). No new sword drop: postponed.
- **Quests** (round 9 and Q75): Into the woods, 10 mushrooms and 5 slimes for 20 coins; Deeper into the woods, 20 and 10 for 60. Quest EXP is 10% and 20% of the Lv. 10 bar: 213 and 426 (266 and 532 before the 4 Dec curve).

What was built:

- **The map** (`forest1`, "The Forest 1", the first map of The Forest): reached through The Plains 3's far corner portal, which shows "Lv. 10-15"; its near corner leads back. Two mushrooms spawn for each slime. On the World map, The Forest is its own field (a darker spot on its own ground) after The Plains 3. `PLAINS_MAPS` and the World's `PLACES` gain `forest1`, so `parseRoomPath` (and so the worker, which checks every room path with it) accepts `/rooms/forest1/<copy>` with no change to `plains-server`. Older apps see it as the Garden, as they do the other maps.
- **Retuned on 5 Dec 2026** (Daniel: "the gap between lv 7 stump and lv 11 mushroom is too much"): each monster is now two levels above the last, as the snails and the stump were. Mushroom Lv. 13 → **9**, 220 → **160** HP, touch 28-33 → **24-28**, 18 → **15** EXP. Slime Lv. 15 → **11**, 300 → **230** HP, touch 34-40 → **29-34**, 30 → **22** EXP. The Forest 1 still opens at Lv. 10 and its quests are unchanged. At Lv. 10 a mushroom takes full hits and a slime 90%, hitting 15% harder; at the damage an hour assumed below, a level from 10 to 15 takes 20 minutes to an hour. Older apps draw the old level and full HP over the room's real numbers until they update. The two lines below are the 4 Dec numbers.
- **How hard it is:** the level rules do most of it. A Lv. 10 player deals 70% to a mushroom and 50% to a slime, and takes 45% and 75% more: a slime's touch is 60 to 70 before armour, against 140 HP.
- **EXP per kill**, tuned for about an hour a level from 10 to 15: mushroom **18**, slime **30** (22 a kill on average). The estimate assumes about 200 kills an hour at Lv. 10 with a Steel sword, rising by about 40 an hour a level as the level penalty falls and the sword's damage grows: about 35 minutes for Lv. 10, an hour for Lv. 12, 1.5 hours for Lv. 14, about 5 hours from 10 to 15. Tune on staging. Convex caps a forest claim at 30 EXP a kill and 20 kills a minute.
- **Spoils**: Mushroom cap (2% a kill) and Slime gel (2.5%), 2 coins each, about 10 coins an hour as on the other maps.
- **Gaits** (`gaitPace`, `gaitLift`): a mushroom moves only while in the air, in 0.9 s hops (0.55 of each in the air at 1/0.55 of its speed, so it covers the same ground on average); a slime glides and bounces in place with a squash. The room runs the hop, so everyone sees the same; the bounce is drawn on each phone from the same clock.
- **Quests with two kinds of monster**: a quest's goal is now kills by kind (`goal`), and `plainsProfiles.quests[id]` keeps an optional `killsBy` for a two-kind quest (additive schema). A one-kind quest's saved state is unchanged. The quest card and the HUD tracker show "7 / 10 mushrooms, 2 / 5 slimes".
- **Signpost**: The Plains 3 gets one beside its far portal, for the forest quests, with the gold or grey "!".
- **Saved EXP past the new bar** (players who levelled on the old curve: Lv. 3 to 7 can hold more than the new bar): it **carries over**. `settledProgress` levels them up on read (`mine`, `joinFor`, the Bag, equipping) and the next save writes it; a carried-over level joins with full HP, like any level up. Lv. 10 players, who sat at 0 EXP, now carry on to Lv. 15.
- **Art**: Gemini 4 Neon through agy made the forest field, the mushroom, the slime, their dying poses and the two spoils, in Garden classic (`art/`, copied to `assets/images/plains/`).

## PR 7: Skills as built

Built from Daniel's answers in rounds 9 and 10 (4 Dec 2026, above), which replace round 8's Q66 recommendation:

- **Q66, Beginner skills:** ✅ **Daniel's answer (4 Dec 2026)**: Beginners get skills of their own: a Heavy attack and a Dash, then Pierce (round 9). MP is postponed with classes, so skills cost nothing but their cooldown.
- **Q70, the three skills:** ✅ **Daniel's answer (4 Dec 2026, round 9)**: three skill levels each. Heavy attack: 120/130/140% damage, cooldown 8/7/6 s, knockback 150% of a swing, a bigger, slower swing that hits several monsters. Dash: 3 units with a fading cool-blue trail, cooldown 10/8/6 s. Pierce: a charged single-target lunge with knockback, 140/160/180% damage, cooldown 12/11/10 s.
- **Q71, skill points:** ✅ **Daniel's answer (4 Dec 2026, round 9)**: 1 a level, so a Lv. 1 player has 1. Learning a skill makes it skill Lv. 1; raising it adds one. A confirmation dialog each time. Every beginner skill is maxed at Lv. 9 (3 skills x 3); the 6 points from Lv. 10 to 15 stay unassigned for jobs.
- **Q77, Pierce:** ✅ **Daniel's answer (4 Dec 2026, round 10)**: hold 0.6 s, release to lunge 4 units the way the stick points (or you face), stopping at the first snail hit. Releasing early cancels with no cooldown spent. You can be hit during it.
- **Q78, the Skills window:** ✅ **Daniel's answer (4 Dec 2026, round 10)**: its own window, not a Bag tab, opened from a Skills button on the HUD, in maps and in the Garden. Learned skills fill the slots in the order learned.
- **Dash and safety:** a dash doesn't make you invulnerable (asked with PR 7's brief, 4 Dec 2026).

What was built:

- **Skill points** (`shared/plainsSkills.ts`): `skillPoints(level) = level`, spent as a list of `{ id, level }` in the order learned (`plainsProfiles.skills`, additive and optional). `plains.learnSkill` checks a point is free and the skill is below Lv. 3, then writes the list once: a milestone, never per hit. `plains.mine` and `joinFor` return it.
- **The Skills window** (`SkillsCard.tsx`): the unassigned count (and "N points saved for jobs" once all three are maxed), each skill's level, what it does, its numbers now and at the next level, and Learn or Raise. Every spend opens a confirmation dialog first. A Skills button sits on the Plains HUD (with Settings, Quests and Leave) and on the Garden's top bar while the fields are open, with a badge counting points to spend.
- **Slots**: the first four skills learned fill the rings by the sword button in that order (`slotsOf`); on the web the rings are Q, E, R and F. Each ring shows its skill and a cooldown sweep; since 6 Dec 2026 it fades while cooling and lights up when ready, with no seconds left ("Skill rings fade and light up as built").
- **Heavy attack**: a 1.2 s swing that lands at 0.525 s (the same share of the swing as a basic one), reaching 2.3 units in a wide arc (anything not more than about 105 degrees off where you face), hitting every monster in it. Knockback 0.75, 150% of a swing's 0.5. You stand still while it swings. The swoosh is longer, thicker and amber.
- **Dash**: 3 units in 0.2 s, as a push, the way the stick points or you face, with a cool-blue trail of fading afterimages.
- **Pierce**: hold the ring (or key); a ring at your feet fills over 0.6 s and pulses when charged, and you stand still meanwhile. Let go to lunge up to 4 units in 0.26 s, stopping 0.55 short of the first monster within 0.6 of the line, which is hit and knocked back 1.2 when you arrive. Let go early and nothing is spent.
- **Netcode**: the phone sends `{ t: "skill", skill, phase, aim, rewind }` (`cast` for Heavy attack and Dash, `charge`, `release` and `cancel` for Pierce). The room is authoritative: it reads your skills at join (and again on `{ t: "skills" }` after you learn one in a map, at most every 2 s), and refuses a skill you haven't learned, one still cooling down (with 250 ms of slack for clocks), a release before 0.45 s of charge, or a phase that doesn't fit, with a `fizzle` event. A cast asked while a swing hasn't landed, or another skill is still going, waits up to 0.4 s, then fizzles. Targets are picked from where that phone saw the monsters (`rewind`, as for swings), and damage is the shared hash roll (`skillRoll`), so the phone's guess matches. The phone predicts the whole cast: the motion (as a push on its own fighter), the trail, the hits, the damage numbers, the knockback and a killing blow, and takes them back on a `fizzle` or when no confirmation comes. Others see your cast from the room's `cast` event and your fighter's `cast` and `charging` fields. Old rooms and apps ignore all of it.
- **Aiming**: a held stick or arrow keys aim every skill. With nothing held, Heavy attack and Pierce aim at your locked monster if it's within lock range (`skillAim`), and Dash goes the way you face.
- **Combat still never calls Convex**: casting, cooldowns and hits live in the room. Only learning a skill writes to Convex.

## PR 8: the Convex batch allocator as built

The problem, raised by Greptile and CodeRabbit on #750 ("Different rooms lose saved progress"): each room numbered its milestone batches from the `batch` it read at `joinFor`, and Convex kept one high-water `batch` per profile. One account in two rooms at once (two copies of a map, two maps, two devices, a reconnect racing a stale room) made both rooms send batch N+1, and Convex counted the second as a resend: its EXP, kills, spoils and quest progress were dropped while the room reported it saved.

What was built (decision and trade-offs in [ADR 0025](../adr/0025-plains-newest-visit-wins.md)):

- **Convex numbers each admission.** The room's join now calls `/plains/admit` (`plains.admitFor`, a mutation), which runs the same checks as `joinFor` and adds a **visit** to the profile: `plainsProfiles.visits`, the newest 8 as `{ visit, batch, map, at }` (additive schema). One write per admission, none in combat.
- **Saves are keyed by visit.** A room counts batches from 1 within its visit and sends `visit` with each milestone. Convex keeps a high-water batch per visit, so a resend still counts once and two rooms can never collide. A visit Convex no longer keeps (8 newer admissions) is refused, which the room reads as rejected; nothing else changes.
- **The newest admission wins, once it has saved.** A visit is overtaken when a newer visit has saved at least one batch, so an admission that never plays (a phone that hung up mid-join, a room that turned out full) can't push anyone out. A save from an overtaken visit is still applied, once, so the kills it carries aren't lost, but its HP isn't kept (the newer room owns your HP), and the reply says `replaced`. The older room then saves anything pending and closes the phone's socket with `replaced`, which every released app already shows as "You're in The Plains 1 on another device or tab." An older room that never saves again keeps the person standing there until they leave; that costs nothing, because its saves can't collide.
- **Rejoin in the same room**: a parked claim from the last visit is resent under its own visit, before anything from the new one; the HP and potions it carries are applied on rejoin only if Convex hasn't saved it yet (`savedUpTo`, from the `visits` that `admitFor` returns), and HP restored that way is saved again under the new visit when you leave.
- **Inside one room**: a full room turns you away before asking Convex to admit you, and when two admissions of one person land out of order, the older visit is the one turned away (`replaced`).
- **Rollout**: `/plains/join` and `joinFor` are unchanged, and a milestone without `visit` is still checked against the profile's `batch`, so a room deployed before this keeps working (with the old collision) until the worker is redeployed, which restarts every room. A new worker on an older Convex gets 404 from `/plains/admit`, falls back to `/plains/join`, and sends no visit. Phones need nothing new.
- **Tests**: `convex/plainsCopies.test.ts` runs two real `PlainsRoom`s against `convex-test` as one account: both copies' first batch counts (the same rooms on `joinFor` lose one kill), and the older copy is told it was replaced after its save lands.

## Daniel's feedback after PR 8 (4 Dec 2026, on #764)

From playing the staging build, as built in #764:

- **EXP curve, 20% easier**: "a bit easier (maybe overall 20% easier) to level up but still exponential". `expToNext(L) = round(80 * 1.44^(L-1))` (**superseded** below Lv. 10 by the levelling review, 6 Dec 2026: see "The levelling review as built"):

  | Level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | EXP to the next | 80 | 115 | 166 | 239 | 344 | 495 | 713 | 1,027 | 1,479 | 2,130 | 3,067 | 4,416 | 6,360 | 9,158 |

  4,658 EXP to reach Lv. 10 (was 5,824) and 29,789 to Lv. 15 (was 37,239). Everyone keeps the EXP they have: `settledProgress` carries saved EXP past the new, lower bar into the next levels, so nobody's level goes down. Forest 1 levels take about three quarters of an hour each at the design's kill rate.
- **No damage guesses on the phone**: "only show the number and health reduction when the server calculates the dmg, but show the knockback on the client first". A hit's knockback and flash play at once; its number, the HP bar's drop and a death show only when the room's event for it arrives. The phone never shows a snail dead that the room didn't kill. *Changed 5 Dec ("The phone and the room in step", below): the knockback and flash now wait for the room's word too, which normally comes by the impact frame. Put back to the phone first on 6 Dec (#788), then **back to the room's word on 7 Dec** (Daniel: "revert 2.16.5 again, show on server first").*
- **Swings aim from where the phone showed you**: the room rewound the snails by your lag but aimed from its own copy of you, which trails the phone under lag, so it missed snails the phone saw in reach. An attack now carries the phone's place and heading; the room aims from there when it is within `AIM_SLACK` (1.5) of its own copy, and from its copy otherwise. The dev room logs every swing it doesn't land, and why (`LOG_REFUSED_HITS`, `npx wrangler tail`).
- **Quests**: each map's signpost stands near where you arrive and holds that map's own quests (not the next map's). The Garden's signpost is How to play only, and `acceptQuest` refuses a quest unless you are in its map.
- **The Garden**: Wilfred stands higher, top-left (-3.0, -8.6), and the notices board sits below the fountain's paving in the middle (0, 1.3), clear of the portal labels and name tags.
- **Fountain**: resting heals with a green aura round your feet (no screen flash) and a rising "+N" over you, only inside the basin's area (`FOUNTAIN_REACH` 1.6, the room decides). A faint ring on the ground marks it and brightens while you rest. The heal per 10 s is 12% of your most HP, at least 8 (`healPerTick`): Lv. 1 8 (was a flat 4), Lv. 5 11, Lv. 10 17, Lv. 15 23.
- **Potions and skills while walking**: the potion slot, like the attack button and skill rings, works while a finger is on the joystick.

Second round (4 Dec, items 9 to 20):

- **Pierce aim**: while you charge Pierce, a flat, see-through arrow on the ground (under you, only on your screen) points where you aim. It grows with the charge to the dash's full 4 tiles, then stops and brightens.
- **Potions**: drinking shows a red ring and rising sparks on whoever drank, seen by everyone in the map.
- **Wilfred asks first** for anything from 10 coins (`CONFIRM_FROM_COINS`): all the gear and 50 potions for 10 coins, not a 1-coin 5-pack. The dialog shows the item, its price and your coins after, with Buy and Cancel.
- **Portal labels** show only while their portal is on screen; nothing is pinned to the edges.
- **Fading**: the minimap, the chat log and the trees fade gradually as you (or a snail) come near, to 25% right under (trees 35%), from 1.5 tiles away, eased over a quarter of a second.
- **Trees**: seven trees stand in every field map (`TREES`). Only the trunk is solid (`TREE_TRUNK` 0.45): `inBounds` pushes anything inside a trunk to its edge, for players, knockback, wandering snails and spawns alike, so the room and the phone's prediction agree. A walk into a trunk stops at its edge, and a walk past slides round it (tested at 150 ms of lag). They stand clear of portals, arrivals and signposts.
- **Landscape**: the field keeps the landscape lock while you're in it. The lock never changes while the app is in the background (the field can unmount there and would turn it upright), and it is applied again on return, then once more 600 ms later, since iOS can ignore a turn asked for as the app comes back. So the keyboard and chat open landscape after a trip to the home screen (tested twice on the Simulator).
- **Teleport from the World map**: tapping a place (the Garden or a map) asks "Teleport to …?", with the recommended level when you're below it. Yes saves you and goes. Within 6 s of a snail hurting you (`TELEPORT_CALM_MS`), the map says "You're being attacked: you can't teleport right now" instead; the room refuses too, whatever the phone asks. The minimap opens the map rather than teleporting, and a place means a whole map, not a spot within one.
- **Leaving costs no EXP**: by the portal, the map, the menu or the app going to the background, you keep every EXP, kill and spoil since the last save. (Leaving by the menu used to cost a tenth of the unsaved EXP.) A death still costs its share.

## The phone and the room in step (5 Dec 2026)

Daniel, 5 Dec: "There is still sometimes a part where the hits don't register, and then after a while the snail just runs to you really fast and hits you and regains some health back. How do we combat that difference in the client and server?"

Reproduced against the dev room (`plains1`) with a script on the app's own protocol and with the web app behind a socket that can be held or dropped, then fixed. Three causes, each with a room test that fails before and passes after (`shared/plainsRoom.test.ts`, "the phone and the room stay in step"):

- **Quick taps the room never saw.** The room swung only if `attack` was down at one of its 50 ms steps. A tap whose press and release arrived inside one step did nothing in the room, while the phone played the swing, the knockback and the flash. On the dev room, 20 of 30 taps held 10 ms were lost, 5 of 30 at 40 ms, none from 60 ms. Now a press is kept (`PRESS_KEEP_MS` 250, and 150 ms more in the room) until a swing starts for it, in the room (`steer`, `pressedAt`) and on the phone (`nextLocalSwing`'s `press`) alike. A press that sat in a stalled link (more than `STALE_PRESS_MS` 800 later than usual) isn't kept.
- **A stalled link the phone didn't notice.** When messages stopped, the phone kept drawing the last state and kept "hitting" (knockback and flash with no number), the room went on (a snail chasing and hurting you), and when the backlog came the phone ran every snail through the missed seconds: snails drawn at over 8 units a second (their top speed is 1.3). Now:
  - after 600 ms without a state (`STALL_MS`, six missed) the field says "Reconnecting…", dims the snails, stops them, sends no swing, starts no skill and reports no bump;
  - when the room is heard again the backlog isn't drawn: the field waits for a state in step and starts again from it (`afterStall`), so snails reappear where they are instead of racing there;
  - the room stops a fighter it hasn't heard from for 2 s (`AWAY_MS`, phones ping every second), and bumps don't hurt it until it is heard again, so a dead spot doesn't walk you on or get you killed blind;
  - after 5 s with nothing (`LINK_QUIET_MS`, was 8 s) the phone drops the socket at once and rejoins.
- **A rejoin got a new field.** When the last phone's socket dropped, the room threw its field away; the rejoin made new snails on full HP under the same ids 1 to 8, and put you back at the gate. That was the snail that "regains some health back": no snail heals in the room (no rule heals one; a snail that gives up the chase keeps its HP). Now a socket that drops without a leave keeps the field going and your place for 30 s (`KEEP_LOST_MS`); a phone that reconnects says `back: true` and stands where it stood, among the same snails with the same HP. Leaving on purpose (portal, menu, background) still forgets you at once, and an empty room still sleeps after those 30 s.
- **Hits are shown on the room's word.** A swing's knockback and flash used to play at the phone's own impact frame, and were taken back if the room disagreed, so a swing the room never made looked like a hit. Now they play when the room's hit arrives. The room lands a swing early by your lag (`lead`), so the word is normally here by the impact frame: on the dev room, 9 of 9 swings reacted on the impact frame itself. Over 300 ms of round trip (`MAX_LEAD_MS`) the hit shows that much later. Heavy attack and Pierce are the same. #788 (2.16.5) made the phone knock back first again on 6 Dec; that was reverted on 7 Dec 2026 (Daniel: "revert 2.16.5 again, show on server first"), so every class's swing, Heavy attack, arrow and Pierce wait for the room's hit again. The room keeps `basicTargets` for picking a basic attack's targets.
  - *History, 6 Dec 2026 (#788, since reverted):* phone-first knockback was measured with `plainsLag` (150 ms ±50 of lag each way, 4% of messages 300 ms later still) on the web app against a local room, 2 minutes per class. With #786's arrow and Pierce timing, 1 guess in 272 was taken back with lag and 0 in 363 without. Wrong guesses weren't clustered at the edge of reach. Rerun that harness before flipping this choice again.
- **Ruled out**: the room's tick falling behind (3,800 states over about 6 minutes on the dev room, never more than 100 ms apart), and lost taps being refused (a refused swing still sends a `miss`; a lost tap sent nothing at all: the room never started it).

Measured with the web app, before (main's code) and after (this branch), each against the same room code run locally (the dev room only takes `main`), with a 3 s stall in both directions:

| | Before | After |
| --- | --- | --- |
| Quick taps (25 and 45 ms) that became swings in the room | 4 of 7 | 10 of 10 |
| Swings drawn as hits during the stall (the room counted none) | 3 | 0 |
| Frames with a snail drawn moving over 8 units a second | 12 | 1 |
| A hurt snail's HP across a dropped socket and rejoin | 18, then 24 | 16, then 16 |
| Where you stand after that rejoin | moved 5.9 (the gate) | moved 0.01 |

The old room on the dev deployment, with the app's own protocol: 10 ms taps 10 of 30 swung, 40 ms taps 25 of 30; after a 3 s stall the snail had moved 3.6 units on the phone and hurt the player once; a rejoin brought all 8 snails back on 24 HP.

## Signpost quest claims, locked-kill facing and bigger skill rings (5 Dec 2026)

Decisions settled with Daniel on 5 Dec 2026, as built:

- **Quests are claimed at the quest's own signpost.** Reaching a quest's kill goal no longer pays out inside `saveMilestone`. Kills cap at the goal and the quest stays ready (no `doneAt`, waiting across leaving the map and logging out) until you stand within `SIGNPOST_REACH` (2 tiles) of that map's signpost and claim it. The client sends `{ t: "claim", quest }` to the map room; the room checks signpost reach, map ownership and readiness (flushing pending kills first so a freshly finished quest claims at once), then calls Convex's signed `/plains/claim` (`plains.claimQuestFor`), which re-checks readiness and `doneAt === undefined` idempotently, pays `awardQuest` coins and `gainExp` EXP, sets `doneAt` and refills saved HP on a level up. The room updates the live fighter's level, EXP and HP and broadcasts any level-up event. Follow-up quests (`after`) unlock only once the earlier quest is claimed (`doneAt`). On claim, gold "+N coins" (with `GoldCoin`) and "+N EXP" rise over your fighter, with any level-up burst playing after. `QuestCard` shows "Ready, return to the signpost" away from the signpost, a "Claim" button at it, and "Claimed" once paid; the signpost shows a bouncing "?" (`questMark` `"ready"`) while any quest on that map is ready, and the gold "!" again once the next quest opens (Daniel, 5 Dec).
- **Forest quest coins (Daniel, 5 Dec):** "Into the woods", "Deeper into the woods" and "Lost in the woods" pay 20, 25 and 30 SOW coins (were 20, 60 and 120), so no quest pays more than 30.
- **Mixed quests (Daniel, 5 Dec: "not just one mob, but 20 of this and 20 of another"):** in The Plains 2 and 3 each map's first quest stays one monster and the two follow-ups ask for both of the map's monsters: Still feeling blue 20 blue + 10 red snails, Deep blue 30 + 20, Still stumped 20 stumps + 10 red snails, Stumped for good 25 + 20. The Plains 1 stays green snails only (its one monster). A quest saved before it mixed keeps its count for its first monster, capped at that goal. New maps follow the same shape: about 15 of one, then about 20 + 20, then 30 + 30.
- **Auto-lock facing holds through the swing after a kill.** When a locked monster dies mid-swing (basic sword swing, Heavy attack or Pierce), the fighter keeps facing where that target was until the animation ends, even if the stick is held another way, and turns to the movement or stick heading once the animation finishes. Movement itself is never delayed. Both the phone (`nextAttackFacing` in `predict.ts` and `usePlainsRoom.ts`) and the room (`facingHold` in `shared/plains.ts`) apply the same rule so other players see the same swing.
- **Skill circles 25% bigger.** The four HUD skill rings grow from 40 pt to 50 pt (`SKILL_RING_SIZE`, 54 pt touch box, 22 pt icons, 50 pt cooldown pie) and `SKILL_RINGS` is re-spaced in `hudLayout.ts` so the rings stay clear of each other, the attack button, the potion slot and the Bag on both narrow (667x375) and wide (932x430) landscape phones.

## Class system PR 2: class data as built (5 Dec 2026)

Data layer only (shared rules, Convex and the map room); no NPC dialog, class quests, class skills, new art or HUD changes yet, so players see no change until later PRs open job quests. Decisions settled with Daniel on 5 Dec 2026:

- **Classes (`shared/plainsJobs.ts`):** `Job` is `"mage" | "archer" | "rogue" | "warrior"`, with `JOBS` holding each job's name, granting NPC (Archer: Josh Kim `npc:josh`, Rogue: Wilfred Teh `npc:wilfred`, Warrior: Josh Quek `npc:joshq`, Mage: Sijin Yang `npc:sijin`), weapon kind (bow, dagger, greatsword, staff) and stat multipliers. Choosing a job requires Lv. 10 (`JOB_MIN_LEVEL`).
- **Class stats in the shared sim (`shared/plains.ts`, `predict.ts`, `usePlainsRoom.ts`, `PlainsView.tsx`):**
  - `maxHp(level, job?)` multiplies the base HP by 1.25 (warrior), 0.8 (mage), 0.85 (archer and rogue) or 1 (beginner), rounded to a whole number, and is used everywhere HP is computed (sim, Convex joining, saves, `hpToKeep`, fountain `hpNow`/`restAt`, and client bars).
  - Rogue gets a 15% chance of a x1.5 critical hit on basic swings and skill hits, decided by a deterministic hash (`isCrit`, using `crit:<prefix>:<fighter>:<monster>:<hp>`) so phone and room agree, emitting an optional `crit: true` flag on the `hit` event.
  - Rogue swings 20% faster (`swingMs` and `hitAtMs` scale `JOB_BASICS.rogue` by 1/1.2, rounded to ms; 1/1.3 before 8 Dec 2026) and walks 15% faster (`walkSpeed`, `walkStep`, `moveOwn`).
- **Skill points (`shared/plainsSkills.ts`, `shared/plainsJobs.ts`, `SkillsCard.tsx`):** beginner skill points come only from levels 1 to 10 (`beginnerPoints(level) = min(10, max(1, floor(level)))`, replacing `skillPoints`). Class skill points are separate (`jobPoints(level) = level >= 10 ? 3 + (level - 10) : 0`) and never spendable on beginner skills; staying a beginner banks them (taking a class at Lv. 18 gives 11 points at once). Class skill ranks are stored separately in `plainsProfiles.jobSkills`, validated by `learnedJobSkillsOf` so only skills belonging to the profile's class survive. `SkillsCard` reads "N points saved for jobs" from `jobPointsLeft`.
- **Profile storage (additive schema):** `plainsProfiles` gains optional `job`, `jobSkills` and `jobSince`, returned by `plains.mine`, `plains.fighterCard`, `joinFor`/`admitFor` (`Joined`), stored on the room fighter and carried in `SentFighter` (via `Profile` and `withProfiles`) so other players see your class.
- **Job assignment and reset (`convex/plains.ts`, `shared/plainsRoom.ts`):** internal mutation `plains.setJobFor({ email, job })` requires Lv. 10+ and no existing job, sets `job`, `jobSince` and empty `jobSkills`. Public mutation `plains.resetJob` requires standing at Wilfred (`atWilfred`), having a job and 200 SOW coins (`JOB_RESET_COINS`), keeps level and EXP, clears `job`, `jobSkills` and `jobSince`, unequips any class-restricted gear back to the Bag (falling back to the Starter sword / empty armour slots per `equippedFor`), clamps saved HP to the beginner cap and writes a `coinLedger` row with kind `"job-reset"`. A live map room picks up job changes on `{ t: "skills" }` (`relearn` -> `setJob`), updating stats and gear and clamping HP to the new cap.
- **Class-restricted gear (`shared/plainsGear.ts`):** `GearSpec` gains an optional `job` field and `canEquip(id, level, job?)` refuses items for another class; `gearSeen` still keeps known slot items regardless of job so the room and other clients draw them. No class weapons are in `GEAR` yet (tests use `setTestGear`).
- **Deploy safety:** all new fields are optional, rooms accept `Joined` without `job`, and a fixed beginner fight replay verifies byte-identical positions, stats and events against the pre-change sim.

## Class system PR 3: class NPCs, class quest and the Giant Snail as built (5 Dec 2026)

Builds on PR 2's data layer so players at Lv. 10+ can take the class quest, fight the Giant Snail in The Plains 3, choose a class, equip Lv. 10 class weapons and show class badges in the World and The Plains. Settled decisions (Daniel, 5 Dec 2026):

- **Josh Quek in the Café (`shared/world.ts`, `src/world/Garden.tsx`, `src/world/WorldScreen.tsx`):** `JOSH_QUEK` (`npc:joshq`) stands in `"cafe"` at `(3.5, -9.7)` (heading `-0.35`), at the right end of the counter across from Sijin Yang, clear of the counter, tables and pathing grid, with a matching `"joshq"` obstacle in `PLACE_OBSTACLES.cafe`. Tappable like Sijin; opens a shop panel containing only the Class tab (`SHOP_TABS.joshq`, `KEEPERS.joshq`).
- **Class quest and NPC marks (`shared/plainsJobs.ts`, `convex/plains.ts`, `src/world/plains/ClassTab.tsx`, `src/world/Shop.tsx`):**
  - All four class NPCs (Josh Kim / Archer and Wilfred Teh / Rogue in the Garden; Josh Quek / Warrior and Sijin Yang / Mage in the Café) gain a "Class" tab in `SHOP_TABS`.
  - Below Lv. 10, the Class tab describes the class and says "Come back at Lv. 10", with no mark over the NPC.
  - At Lv. 10+ with no class, `classNpcMark` shows a gold `"!"` over unaccepted NPCs, grey `"!"` over accepted NPCs awaiting a kill, and bouncing gold `"?"` over every NPC whose copy was accepted before a Giant Snail kill (or over all four NPCs after a class reset).
  - `plains.acceptClassQuest({ job })` checks server-side location (`atJobNpc`, covering both Garden and Café), Lv. 10+ and no existing class, and records `accepted[job]` on `plainsProfiles.classQuest`. Players may accept copies from any or all four NPCs.
  - `plains.chooseClass({ job, appVersion })` enforces the app version gate (`CLASS_MIN_APP_VERSION = "2.16.0"`, refusing older or missing versions with `"Update the app to choose a class"`), location (`atJobNpc`), Lv. 10+, no existing class, and either a completed quest (`doneAt`) or a Giant Snail kill at or after `accepted[job]`. First-time completion applies `setJobFor` logic, pays `round(expToNext(10) / 2)` (1,065) EXP and 25 SOW coins (`coinLedger` kind `"quest"`, item `"class-quest"`), grants that class's Lv. 10 weapon, clears all other NPCs' copies and sets `doneAt`.
  - With a class, the Class tab shows the player's current class; at Wilfred, it also offers "Reset class (200 coins)" with confirmation calling `plains.resetJob`. Reset keeps `classQuest.doneAt`, so any trainer's Class tab offers "Become a <Class>" straight away without paying the first-time quest rewards again.
- **Giant Snail (`shared/plains.ts`, `shared/plainsRoom.ts`, `src/world/plains/plainsArt.ts`, `PlainsView.tsx`, `usePlainsRoom.ts`, `fieldEffects.ts`):**
  - Monster kind `"giant-snail"`, exclusive to `plains3` (`PLAINS.plains3.boss`), Lv. 10, 840 HP (12x red snail), touch 22-27, 15 EXP, slow wander/chase, red snail shell spoil (20% chance).
  - At most one alive per `plains3` room; the first spawn comes 1 to 2 minutes after the room opens (`BOSS_FIRST_MIN_MS` to `BOSS_FIRST_MAX_MS`; Daniel, 5 Dec: "make it spawn 1-2 minutes after instead after room opens"), and each respawn 3 to 5 minutes after a death (`BOSS_RESPAWN_MIN_MS` to `BOSS_RESPAWN_MAX_MS`). An emptied room forgets its timer (`halt`), so the next arrival waits 1 to 2 minutes again. It spawns at a random spot clear of portals (`spawnSpot`), emitting a `boss` event with banner `"Something big stirs in The Plains 3..."` drawn for 5 s (`BANNER_MS`).
  - Slow telegraphed stomp: when chasing within `STOMP_TRIGGER_RANGE` (2.6) off cooldown (`STOMP_COOLDOWN_MS` 5.5 s), sets `stompAt`, holds position for `STOMP_WINDUP_MS` (1.2 s) while clients render an expanding red telegraph ellipse of `STOMP_RADIUS` (2.4), then lands for 34-42 base damage and 1.4 knockback against any living fighter still inside.
  - Credit: everyone who damaged it and is still in the map, alive or dead, receives EXP share and a `kill` entry (`killsBy["giant-snail"]`, `killedAt["giant-snail"]`), flushed immediately by `saveDue` and recorded on `plainsProfiles.classQuest.killedAt` in `saveMilestone` (boss kills are counted first in `killsByOf` so the per-minute cap cannot drop them). Players who already left the map get no credit.
  - Drops: deterministic 1 in 50 roll via `hashShare` (`bossDropFor`) for either `steel-helmet` or `steel-plate`, accepted by `acceptClaim` on `plains3`. *Changed 8 Dec: 1 in 10 ("Monsters drop gear around their level", below).*
  - Art copied to `docs/plains/art/` and `assets/images/plains/` (`giant-snail.png`, `giant-snail-dying.png`, 512x490) and drawn at width 1.9 units with a gold-rimmed minimap dot.
- **Lv. 10 class weapons (`shared/plainsGear.ts`, `WilfredShop.tsx`, `FieldsBag.tsx`):** `apprentice-bow` (archer), `apprentice-dagger` (rogue), `apprentice-greatsword` (warrior) and `apprentice-staff` (mage) in slot `"sword"`, damage 24-30, Lv. 10, price 80, tier 3 (drawn with existing sword art until the weapon-art branch ships). Sold by Wilfred and equippable only by matching class.
- **Class badges (`src/world/plains/JobBadge.tsx`, `Person.tsx`, `Garden.tsx`, `PlainsView.tsx`, `FighterCard.tsx`, `convex/world.ts`):** colour-coded initial badge (`M`, `A`, `R`, `W`) shown beside names in The Plains (others, yourself when classed, HUD bar and FighterCard) and in the World (via optional `worldMembers.job` populated on join and synced on class pick/reset, returned on `world.roster` with zero extra reads).
- **Schema and old-phone safety:** additive optional fields only (`plainsProfiles.classQuest`, `worldMembers.job`, `SeenMonster.stompAt`, new `FieldEvent` variants); phones send `appVersion` in the room `hello` handshake (a missing version counts as old), and a per-connection filter in `shared/plainsRoom.ts` checks `supports(version, capability)` against the version table next to `MONSTERS` in `shared/plains.ts` to drop unsupported monsters (`"giant-snail"`) and events referencing them (`hit`, `kill`, `boss`, `stomp`, plus `lockedOn` and `cast.target` references) from state sent to older phones. Older apps are also blocked from choosing a class by `CLASS_MIN_APP_VERSION`.

## Class system PR 4: class skills, basic attacks and class weapons as built (5 Dec 2026)

Decisions settled with Daniel on 5 Dec 2026, as built:

- **Beginner skills stop once classed.** With a job, Heavy attack, Dash and Pierce fizzle in the room (`castLevelOf` gives them level 0) and the slots hold class skills in the order learned (`jobSlotsOf`, up to the 4 rings). With no job nothing changes; the beginner replay test is byte-identical.
- **One table** (`shared/plainsJobs.ts`, `JOB_SKILL_TABLE` and `JOB_BASICS`) holds every number. A rank-scaled value is `[rank 1, change a rank]`, so rank r is `rank1 + step * (r - 1)`. No MP: cooldowns only.
- **Class points** buy ranks: `plains.learnJobSkill({ skill })` refuses an unknown skill, no class, another class's skill, rank 10, or no points left, and writes `plainsProfiles.jobSkills` once. Lv. 15 gives 8 points and Lv. 30 gives 23 (cap 30 since 5 Dec), so rank 10 comes into reach. The room hears it on `{ t: "skills" }` like beginner skills; `welcome` and `skills` carry `jobSkills` for a classed player.
- **The Skills card** shows the class's three skills, ranks out of 10, class points unassigned and the basic attack's name when classed; the HUD and Garden badges count class points.

Basic attacks (replace the sword swing; damage is the weapon roll, crit for Rogue as in PR 2):

| Class | Basic attack | Swing | Lands at | Reach | Damage | Targets |
| --- | --- | --- | --- | --- | --- | --- |
| Mage | Arcane Claw | 1200 ms (800, then 1050, then 1400 in the second 7 Dec round) | 450 ms | 4.5 | 116% (85%, then 100%, then 135%) | locked monster if in reach, else the closest in reach, any direction |
| Archer | Arrow | 1500 ms (1000, then 1300, then 1700 in the second 7 Dec round) | 650 ms | 5.5 | 115% (90%, then 100%, then 130%) | as Arcane Claw |
| Rogue | Stab | 720 / 1.2 = 600 ms (715 / 1.3 = 550 before 8 Dec 2026) | 261 ms (241) | 1.5 | 100%, 15% crits for 150% | as the sword swing |
| Warrior | Greatsword arc | 1100 ms | 500 ms | 2 | 150% | every monster in a wide arc in front |

Class skills (rank 1 to rank 10; "x2" is two hits; cooldowns are the table's times 1.3, rounded to 0.1 s, since 7 Dec 2026, with the old ones in brackets):

| Skill | Class | Kind | Cooldown | Numbers |
| --- | --- | --- | --- | --- |
| Twin Claw | Mage | cast | 7.8 s to 5.5 s (6 to 4.2) | x2 at 200 and 420 ms, 100% to 145% each (75% to 102% before 8 Dec 2026), reach 4.5 (the Mage's basic reach); fizzles with no target; the second claw goes to another monster in reach if the first killed its target |
| Blink | Mage | cast (escape) | 10.4 s to 6.9 s (8 to 5.3) | 2.56 to 3.40 units the way the stick points or you face, in 50 ms (3.65 to 4.85 until 20 Dec 2026, when Blink and its upgrades went 30% less far: `MAGE_BLINK_SHORTER`) |
| Group Heal | Mage | charge | 19.5 s to 13.7 s (15 to 10.5) | full at 1.5 s, least hold 0.3 s; radius 1.2 growing to 2.5..3.4, heal 40% growing to 25..52 HP for you and twice that, 50..104 HP, for every other living player inside (since 7 Dec 2026, was 20..47 for everyone); never monsters |
| Double Shot | Archer | cast | 7.8 s to 5.5 s (6 to 4.2) | x2 at 250 and 450 ms, 130% to 134.5% each (70% to 88% before 8 Dec 2026), reach 5.5 (the Archer's basic reach); fizzles with no target; the second arrow goes to another monster in reach if the first killed its target |
| Roll Shot | Archer | cast (escape) | 10.4 s to 6.9 s (8 to 5.3) | rolls 2.5 units away from the target (or from where you aim) in 500 ms, arrow at 200 ms for 90% to 117%, reach 5.5 |
| Arrow Rain | Archer | charge | 18.2 s to 12.4 s (14 to 9.5) | full at 1.5 s, least 0.3 s; 2 volleys growing to 6, every 400 ms from 300 ms, radius 1.6 to 2.05, 40% to 54% a volley, at reach 5.5: the lock (clamped to reach), else the stick (its tilt sets the distance, 1 to 5.5), else facing at full reach (`aimedGroundSpot`, `rainSpot` for older phones) |
| Twin Stab | Rogue | charge | 10.4 s to 6.9 s (8 to 5.3) | charge 0.35 s (full needed), lunge up to 3 units in 200 ms to the first monster, x2 (on arrival and 150 ms later), 90% to 135% each, bumps don't hurt during the lunge; the second stab goes to another monster on the blade's arc if the first killed its target |
| Dodge | Rogue | cast (escape) | 3 s to 2 s (2.31 to 1.54) | 1.8 units sideways (left of facing, or the stick) in 150 ms, untouchable 400 to 490 ms |
| Fan of Knives | Rogue | cast | 11.7 s to 8.2 s (9 to 6.3) | every monster within 2.2 to 3.1 units at 150 ms, 80% to 125% |
| Cleave | Warrior | charge | 13 s to 9.5 s (10 to 7.3) | full at 1.2 s, least 0.3 s; reach 1.8 growing to 2.8..3.52 in the Heavy attack's arc, damage 60% growing to 220%..310%, lands 150 ms after release |
| Charge | Warrior | cast | 11.7 s to 8.2 s (9 to 6.3) | rush up to 2.5 units in 500 ms (was 1.2 in 400 ms until 11 Dec 2026), stopping at the first monster; it and others within 1.2 of the stop take 150% to 240%, knocked back 1.6, and are stunned 1.5 s to 2 s (a boss half that); nothing hurts or knocks the Warrior back from the press until 250 ms after the rush stops |
| Iron Wall | Warrior | cast | 26 s to 20.2 s (20 to 15.5) | 30% to 39% less damage taken (never below 1) for 6 s to 8.7 s |

**Damage and reach balance (6 Dec 2026).** Daniel: "for archer and mage, they should do less dmg per second than warrior (since they are ranged), and their range shouldn't be as big as it is (maybe a bit lower than current) and rogue should do the most dmg per second, after considering all the skills as well (and critical hits)". Each basic attack now has a damage share (`JOB_BASICS[job].share`, the weapon roll times it), and the Mage's and Archer's reaches came down (Mage 5 to 4.5, Archer 6.5 to 5.5). Twin Claw, Double Shot, Roll Shot and Arrow Rain take their reach from their class's basic (`reach: [JOB_BASICS.<job>.reach, 0]`), so no ranged skill outreaches its basic, and Arrow Rain's spot (`rainSpot`) and the line shots use the same number. Swing, cast and cooldown timings are unchanged.

**Ranged pacing (7 Dec 2026).** Daniel: "for mage and archer, attack slower and make the knockback and stun less so the mobs can still slowly move forward dispite being attacked", and on damage, "still keep similar overall damage from before (maybe a bit weaker". Before this, every hit stunned a monster for 800 ms (`HIT_STUN_MS`) and a Mage swung every 800 ms, so one Mage held a monster in place forever and pushed it back 0.3 a hit; an Archer did nearly the same. A second round the same day slowed them again, scaled every push by damage and level, and lengthened cooldowns: see "Slower ranged basics, damage-scaled knockback, longer cooldowns" below. The first round:

- **Slower basics, harder hits.** Arcane Claw every 1050 ms (31% slower, lands at 450 ms), Arrow every 1300 ms (30% slower, looses at 650 ms), each for 100% of the weapon roll instead of 85% and 90%. The client's swing, its animations (`classPoses`, the bow draw), its arrow timing and the other players' swings all read `swingMs`/`hitAtMs`, so they follow.
- **Lighter hits.** A ranged basic knocks back 0.15 (was 0.3) and stuns for 600 ms (Mage) or 750 ms (Archer) instead of 800. Twin Claw and Double Shot knock back 0.1 a hit (0.3) and Roll Shot 0.15 (0.3), and stun 300 ms; an Arrow Rain volley knocks back 0.1 (0.15) and stuns 200 ms, since one lands every 400 ms. The numbers sit in `JOB_BASICS` (`knockback`, `stunMs`) and the skill rows (`knockback`, `stunMs`); a hit with none stuns for `HIT_STUN_MS`, so the Warrior, the Rogue and a beginner are unchanged. A hit never shortens a longer stun already running (`stunUntil` keeps the later end), so a Mage's light claw can't cut short a Warrior's stun.
- **The rule, tested** (`plainsJobSkills.test.ts`): one Mage or Archer attacking a green snail, a stump or a horned mushroom from just inside reach for 6 s lets it close at 25% to 40% of its chase speed with the basic alone, and at 15% to 60% with every damaging skill at rank 1 or rank 10 (Arrow Rain's 1.5 s charge is time without arrows). A Warrior or Rogue still holds it where it is.
- **Damage a second** comes out 5% to 10% under what it was (`sustainedDps`): Mage 1.206 to 1.107 at rank 1, 1.275 to 1.177 at rank 5, 1.396 to 1.302 at rank 10; Archer 1.142 to 1.049, 1.256 to 1.168, 1.460 to 1.383. Rogue > Warrior > Archer and Mage by 15% still holds.
- **Skill presses wait out the longer wind-up.** A skill asked while a swing hasn't landed waits (`castWaitMs`): 0.4 s as before, but a Mage's or Archer's wait is its wind-up plus 0.1 s (550 ms, 750 ms), on the phone (`freshAsks`) and in the room, so a press at the start of a slower swing still casts when the swing lands instead of fizzling.
- **Older apps (2.16.x)** keep their old numbers: they start a local swing every 800 or 1000 ms and guess a 0.3 knockback, while the room swings every 1050 or 1300 ms and knocks back 0.15. A local swing the room didn't make shows a swing and a short shove that slides back to where the room has the monster when no answer comes; every number, HP drop and kill still comes from the room, and the room waits the longer time for their skill presses. Nothing is refused or dropped.

`sustainedDps(job, rank)` in `shared/plainsJobs.ts` is the yardstick, in average weapon rolls a second against one monster: every damaging skill used as soon as it's ready, charge skills held to full (the hold counts toward the cycle), every hit of a skill counted (Twin Stab's two stabs, Twin Claw's and Double Shot's two, Arrow Rain's 6 volleys on one spot), basic swings filling the time no skill is held or cast, and the Rogue's crits (15% for 150%) on everything. `shared/plainsJobSkills.test.ts` holds the order at ranks 1, 5 and 10 with a 15% margin:

| Class | Rank 1 before | Rank 1 | Rank 5 before | Rank 5 | Rank 10 before | Rank 10 |
| --- | --- | --- | --- | --- | --- | --- |
| Rogue | 2.02 | 2.02 | 2.12 | 2.12 | 2.30 | 2.30 |
| Warrior | 0.99 | 1.46 | 1.05 | 1.57 | 1.15 | 1.75 |
| Archer | 1.28 | 1.14 | 1.48 | 1.26 | 1.85 | 1.46 |
| Mage | 1.43 | 1.21 | 1.53 | 1.28 | 1.71 | 1.40 |

Old phones (2.16) keep their own copy of the tables. The room decides every hit and sends every damage number, so those are right; the Skills card shows the old percentages, and a Twin Claw or Double Shot at a monster between the new and old reach starts on the phone and then fizzles (Twin Claw, which resets its cooldown on the phone) or flies along the heading (Double Shot), and a basic attack there shows as a miss.

Choices the brief didn't fix (5 Dec 2026):

- Twin Claw and Double Shot with nothing in reach fizzle without spending the cooldown; Roll Shot still rolls.
- Charge skills root you while held (as Pierce). Twin Claw, Double Shot and Cleave root you for their short cast; the others don't.
- Hits from ranged attacks carry `from` (the shooter's spot) so phones draw the claw or arrow; Arrow Rain's spot is `spot` on the cast event, not `to`, so older phones don't draw it as a dash trail.
- Iron Wall and Dodge state are on the room fighter (`wall`, `safe`); others see the wall from `wallUntil` and a charge's skill from `charged` on the state message (both optional, left out for beginners).
- Ranks scale damage, heal, area, Dodge's window and Iron Wall's cut and time; distances (Roll Shot, Twin Stab, Charge, Dodge) don't, except Blink.
- The phone predicts a class skill's cooldown, charge and movement (Blink, Dodge, Roll Shot, Twin Stab, Charge) with the same shared `jobMotion`; damage, heals and areas show on the room's word.
- Twin Stab's second stab checks its 1.5 reach from where the lunge ends (`pushEnd(f, f.push)`), so a phone leading by 250 to 300 ms, whose follow-up the room lands mid-lunge, still gets both stabs.
- The phone keeps Dodge's bump-proof window in its own `safeUntil` (from `dodgeSafeMs`, cleared on a Dodge fizzle and on disconnect), not on the local cast, which is cleared after 200 ms or replaced by the next cast.
- Area effects stay on screen for `zoneLasts` (an Arrow Rain's volley plus its fade), not the 1.6 s other effects get.

Old phones (rebased onto PR 3's `supports(version, capability)`): capability `"class-skills"` is known since 2.16.0 (`CLASS_MIN_APP_VERSION`). For an older or missing `appVersion` the per-connection filter (`filterStateFor` in `shared/plainsRoom.ts`) shows a classed fighter's basic attack as a plain swing and hit (no `from`), drops class casts and fizzles (so no Arrow Rain `spot`), drops `heal` events, strips class skill ids from hits, drops `charged` and `wallUntil` and clears `cast` and `charging` for class skills on fighters, and leaves `jobSkills` out of the welcome and skills messages.

Class weapons (`shared/plainsGear.ts`, Wilfred's sword list sells them; rare drops later): Lv. 20 Hunter bow, Shadow dagger, Knight greatsword, Sage staff (damage 33-40 since 8 Dec 2026, was 30-37; 120 coins); Lv. 30 Ranger bow, Phantom dagger, Champion greatsword, Archmage staff (44-52 since 8 Dec 2026, was 38-46; 180 coins), after steel (18-23, 60) and PR 3's Lv. 10 apprentice weapons (24-30, 80), so the list reads apprentice, then Lv. 20, then Lv. 30. The avatar draws any equipped weapon by its kind (`weaponKindOf`: the gear's `job`, then `JOBS[job].weapon`), never by id, so the apprentice weapons draw as a bow, dagger, greatsword or staff too. **5 Dec 2026** (Daniel: "why do all the weapons look the same?"): every weapon now has a look of its own (`weaponLook` in `src/world/plains/gearLook.ts`), in hand and as its thumbnail in the shop, the Bag and the fighter card: its kind's shape (sword, dagger, greatsword, staff, bow), then colours, a gem on the guard (the staff's orb) and a size per tier. A class's Lv. 10 weapon is plain, its Lv. 20 one bigger with a gem and trim, and its Lv. 30 one bigger again with a glow. Swords grow a little by tier. Looks only: the room and Convex never read them. Every class weapon carries `job`, so PR 3's `"class-weapons"` filter shows the Lv. 20 and Lv. 30 ones to phones older than 2.16.0 as the starter sword too, and Arrow Rain, like every other attack, passes over a monster kind the archer's phone can't draw (`unseen`).

VFX (`ClassFx.tsx`, Views only): claw swipes and arrow streaks on ranged hits, the heal circle and the cleave wedge on the ground while holding, a heal ring, an arrow-rain zone with falling arrows, a fan of knives, the cleave arc, an Iron Wall glow, Blink, Dodge, Roll Shot, Twin Stab and Charge trails, and a crit drawn bigger and gold with a spark. Icons are Ionicons (`skillIcons.ts`).

## The HUD editor as built (5 Dec 2026)

Decisions settled with Daniel on 5 Dec 2026, stacked on #776:

- **Where**: an Edit HUD button in a map's Settings card opens the editor over the live HUD (`HudEditor.tsx`). The field keeps running behind a dim scrim that takes every touch, the web keys do nothing while it's open, and the stick and attack are let go as it opens, so you can't attack or walk while editing.
- **What moves**: the four skill slots and the potion slot. The attack button (drawn dashed in the editor) and the joystick stay where they are.
- **Limits** (`hudLayout.ts`): a slot stays in the right half of the screen, below the top-right buttons (`HUD_TOP_CLEAR` 72 pt) and inside the safe area (the same right edge the attack button uses, `rightEdge - ATTACK_EDGE`, and the bottom inset), snapped to a 16 pt grid (`HUD_GRID`). It never overlaps another slot or the attack button (4 pt apart, `HUD_GAP`, the gap the default layout keeps); a drop that would is moved to the nearest free grid cell (`placeSpot`), and with no free cell left the slot stays where it was. Reset to default brings back today's layout (`defaultSpots`, the `SKILL_RINGS` and potion spots of #776, including the potion lifting on narrow phones) and the learn order.
- **Choosing skills**: the editor's tray shows your learned skills and an empty chip. Drag one onto a slot, or tap it then tap a slot. Dropping a skill already in another slot swaps the two (`assignSlot`); the empty chip clears a slot. Unlearned skills aren't in the tray, and the server drops them too.
- **Saved per account**, once, on Done (`plains.saveHud`); Cancel discards. `plainsProfiles.hud` (additive, optional): `{ slots: (SkillId | null)[], spots?: { skills: { right, bottom }[4], potion: { right, bottom } } }`. A spot is the ring's distance in points from the screen's right and bottom edges. `saveHud` refuses more than four slots and positions that aren't finite (or not four skill spots), drops unlearned and repeated skills, and clamps each position to 0 to 4096. On load, `fitSpots` snaps and clamps the saved spots to this screen and nudges any that now overlap, so a layout saved on a tablet is valid on a phone; if a slot can't fit at all the whole layout falls back to the default. A layout left at the default saves no `spots`, so each device keeps its own default.
- **Which skill each slot fires** (`slotsFor` in `shared/plainsHud.ts`): the saved `slots` when there are any, else today's learn order (`slotsOf`), so nothing changes for players who never open the editor. The battle HUD, the web keys (Q, E, R, F follow the slot) and the Skills window's slot labels all use it. A skill learned after a layout was saved goes into the first empty slot (`slotsAfterLearning`, in `learnSkill`), so a new skill doesn't disappear.
- **The room**: casts are sent by skill id, not slot, and the room only checks the skill is learned, so the phone and the room can't disagree about what a slot fires. The room still learns the assignment the way skill changes reach it: `joinFor` returns `hud`, and Done sends `{ t: "skills" }` (relearn), after which the room replies with `skills` and the `slots` it worked out; `welcome` carries `slots` too. Old apps ignore `slots`; old rooms ignore `hud`.
- **Old apps** keep working: the field is optional, `mine` adds `hud` only when saved, and an app without the editor goes on using the learn order.
- **Tests**: `hudLayout.test.ts` (the default equals today's at 667x375 and 932x430, snapping, the right half and safe area, nudging off another slot and the attack button, refusing with no free cell, re-fitting a wide layout on a narrow phone), `shared/plainsHud.test.ts`, `convex/plains.test.ts` ("the HUD editor's saveHud") and a room test that a saved assignment changes which skill slot 1 fires.

## Skill feel as built (6 Dec 2026, `feat/plains-skill-feel`)

Daniel's notes on 6 Dec 2026, as built. A patch: no version gate, and 2.16 phones keep working.

- **Aiming while you charge**: a charge's preview (the Cleave wedge, the Twin Stab and Pierce lines, the Arrow Rain spot) follows the stick while it's pushed past 0.15, as `skillAim` does, else your lock, else your facing (`chargeAim` in `usePlainsRoom.ts`, on `skills.aim`). Arrow Rain's spot follows the same order (below). Before, the preview always pointed the way you faced.
- **Arrow Rain's spot**: `rainSpot` in `shared/plains.ts`, the same in the room and on the phone, for the preview and the volley alike: while the stick is pushed past 0.15 (`stickPushed`), the stick's direction at full reach (the Archer's basic reach, 5.5); else your locked monster if it's in reach; else your facing at full reach. The spot is clamped to the map's edge only, never pushed out of a tree trunk. The phone says the stick was pushed with an optional `steered: true` on the release; a phone that doesn't send it (2.16) gets the lock first, as before. The closest-monster fallback and the 4-units-ahead spot (`RAIN_AHEAD`) are gone. Only the caster sees a ground circle while holding (`RainCharge` in `ClassFx.tsx`), growing with the hold to the volley's radius.
- **Arrows with no target**: the Archer's basic attack, Double Shot and Roll Shot no longer fizzle or vanish with nothing in reach. They fly along your facing (or the cast's heading) to full reach. Double Shot's and Roll Shot's arrows hit the first monster on a narrow line (0.45 units either side, `lineTarget`) no farther than their reach; a basic attack already finds anything in reach in any direction, so with no target there's nothing on its line. The room sends a missed basic as `miss` with optional `from` and `to`, and a class shot that hits nothing as a new event `{ kind: "shot", fighter, skill, from, to }`. `filterStateFor` drops `shot` and strips `from`/`to` from `miss` for phones older than 2.16.0; 2.16 phones ignore the unknown `shot` kind and the extra fields on `miss`, so they see a plain miss. Twin Claw still fizzles with no target.
- **Blink is instant**: it sets your spot at once (`teleportEnd`, no push), through trees and rocks but never past the map's edge. A ring where you were and a ring where you land (`BlinkRings`), no trail.
- **Blink crosses walls** (Daniel, 23 Dec 2026), and so do Warp, Nova Step, Singularity and Shock Step: `blinkEnd`, the same in the room and on the phone. You land your full distance off, over any wall, rock or water, if that is ground you could walk to (`canWalk`). If it is inside a wall, on the far side when that is no more than `BLINK_PAST` (0.6) further, else on the ground between two walls if there is some, else as far as the near side goes. If the phone drew you on one side of a wall and the room has you on the other, you jump to the room's spot on its first word after the blink (`heardOwn`), however late that comes; once it has answered and 1.5 s have passed, errors ease as any other does. Walls stay shut to it (`wallsStopBlinks`) on the maps whose boss can't leave its hall or its rails: The Ruins 3, The Mountains 3, The Caverns 4 and The Metro 4. Everywhere else what chases you walks round (`wayRound`), and a hawk with rock in its way flies round before it strafes. Tests: `shared/plainsBlinkWalls.test.ts`.
- **New movement numbers**: Dash 2.5 units in 300 ms (was 3 in 200 ms); Roll Shot 2.5 units in 500 ms with its arrow at 200 ms (was 300 ms, arrow at 120 ms); Charge 1.2 units in 400 ms (was up to 3.5 in 250 ms), with a red-orange aura and a slipstream trail. The Rogue's stab cycle is 550 ms, landing at 241 ms (was 615 and 269), from `JOB_BASICS.rogue` at 715/313 over the 1.3 Rogue speed.
- **Trails at your back**: Dash, Pierce, Roll Shot, Twin Stab and Charge trails follow behind the body as it moves (`wakeOf` in `trailWake.ts`) rather than being laid down along the whole path at once. Pierce's trail is at most 1.4 units long.
- **One beat per class** (`classPoses.ts`, `motionOf`): the bow is held by its middle grip and only the string draws, over about the first 60% of a shot, looses at the hit and recovers with a small kick (`bowDraw`); Double Shot draws twice, Roll Shot once mid-roll, Arrow Rain raises the bow to the sky and draws with the hold. The staff dips down and back, then rises forward and up, with the claw at the peak (Arcane Claw and Twin Claw share it). The Rogue's stab coils and drives straight out, twice for Twin Stab. Cleave's release is a foot stomp: the body drops and squashes for a moment at the hit (`stompDrop`, `stompSquash`), dust puffs out around the feet (`StompDust`), and a ground shockwave ring with a dark outer edge spreads under the greatsword arc, so it reads over the pale road. Only the sword and the greatsword swing; there's no sword arc for a bow, staff or dagger.
- **Arrows land when they arrive**: the room still decides the hit when the arrow leaves the bow, but the phone holds an arrow's hit, its kill and what the kill gave you for the arrow's flight (`ARROW_FLIGHT_MS`, 160 ms, `splitFlights` in `earlyHits.ts`), so the number, the knockback and the death fade play as it lands. Basic arrows, Double Shot and Roll Shot; a Mage's claw doesn't travel, so it lands at once. The bow doesn't hit-stop when its arrow lands. Your own Pierce, Twin Stab and Charge hits wait the same way for your lunge to arrive (`lungeUntil`), so the first stab's number doesn't show while you're still mid-lunge.
- **Where an arrow starts**: at the bow's tip as drawn at the loose (`bowTipReach` in `ClassFx.tsx`, from the shooter's hand in the loosed bow pose, their body size and their bow's size; lowered into the kneel for Roll Shot), not the middle of the body. Arrows are drawn in the world layer at a depth: shot away from the camera, just behind the shooter, so the arrow passes behind their head; shot toward it, in front of everything it passes.
- **Other players on the playout clock**: other fighters were placed where the room was `shownBehind` ago but animated on the room's clock, so their bow loosed before their fighter caught up and their arrow (sent when the room lands it, up to the shooter's lead early) left before the string. Now their swing, cast, charge, guard, wall and portal moments are moved by the same playout delay (`drawnLater` in `smooth.ts`, in 10 ms steps so a gliding delay doesn't redraw everyone each frame), their trails and zones start on it too, and each of their arrows and claws waits for that fighter's drawn loose (`timeShots` in `shotTiming.ts`: the swing or cast plus its hit time, never before the room's hit nor more than `MAX_LEAD_MS` after it), with its damage number, kill and spoils held until it lands. Your own shots are unchanged.
- **Twin Claw crosses**: a claw is three curved slashes drawn in across the target's centre (`ClawShot`); Twin Claw's second claw is mirrored, so it crosses the first. Which claw of a cast a hit is comes from `timeShots`' count per caster and cast.
- **Skills are small, and one size whatever they hit** (Daniel, 25 to 27 Dec 2026: the claws "cover like double the monster's height"; "they should be the same size despite the monster size, smaller for all in general"). What a skill draws on one monster, or round its caster, goes through `smaller` (`grandPaint.ts`) at a fixed share of its old size (`SHARES` and `arrowShare` in `grandSkills.ts`), and a lunge's cuts are drawn just ahead of where the fighter stops, so they show on a small monster. A skill with an area goes through `inArea`: its light, pillars and thrown bits are smaller and the bits stop at its edge, while its rings and marks still end exactly where the hit does. Nothing asks how big the monster is. Looks only.
- **Arrow Rain's circle reads on the road**: its growing ring and the faint full-size ring have a dark outer edge (`rainShade`), as Cleave's shockwave does (`shockEdge`). Every ground ring is a circle squashed by the camera's tilt, so it reads as an ellipse on the ground rather than a flat-sided pill.
- **Roll Shot rolls**: the body tucks and turns one backward somersault over the first 190 ms, comes up on a knee for the arrow at 200 ms, stays down a beat (120 ms) and stands by the end (`rollOf`), with a dust puff where the roll starts and where it ends.
- **Twin Stab follows its real lunge**: the room sends a lunge's own time with the cast (`cast.moveMs`, Twin Stab and Charge; older rooms leave it out and the phone uses the full time), so a short lunge stabs when it arrives, not as if it had gone the whole 3 units.
- **Animation drafts**: keyframes were drafted with agy (Gemini) and kept outside the repo; the shockwave, the Charge aura, the Blink rings, the Arrow Rain circle and the bow string came from it.
- **Web check**: `plains-class-hud` seeds a classed Archer (`CLASSED_PERSON` in `sweepSeedData.mjs`), checks the Skills card lists Double Shot, Roll Shot and Arrow Rain and no Heavy attack, then opens the HUD editor from the Plains settings card (Settings, Edit HUD) and checks there's no chip band or chips and the first two rings hold Double Shot and Roll Shot (each ring's label names its skill).

## Round 11: the world past The Forest 1 (6 Dec 2026)

Daniel's brief (6 Dec 2026): "finish forest 2 and 3 on the same trajectory of levels, with horned mushrooms and blue slime that are harder, and monkeys and snakes for harder areas … forest should be 9-12, 12-15 and 15-18. beach branches off plains 3 and there are 2 beaches, just lv 13-14 and lvl 15-16 and there are crabs, pigs, pigs with ribbons, and lobsters. highlands 1-3 is next … bulls, hawks, boars and deer … 18-21, 21-24 and 24-27. ruins 1-3 … branches off highlands but it is locked for now and don't implement any monsters or assets, just a portal that isn't able to go through. it starts from lvl 23-26 for 1, then 26-29 and 29-32. implement these by pr (beaches would be 1 pr) highlands would be another. make it feel more like the levelling system of maplestory, every level is harder and longer than previous but not by a crazy amount." Then, asked in two rounds the same day:

- **Q80, map levels:** ✅ The Plains 1 to 3 stay 1-3, 3-6, 6-9. **The Forest 1 becomes 9-12** (was 10-15), The Forest 2 12-15, The Forest 3 15-18. The Beach 1 is 13-14 and The Beach 2 15-16, reached from The Plains 3. The Highlands 1 to 3 are 18-21, 21-24 and 24-27, after The Forest 3. The Ruins 1 to 3 (23-26, 26-29, 29-32) are locked for now: a portal that doesn't take you, no monsters or art.
- **Q81, the pace:** ✅ **Daniel's answer: +6% a level.** Lv. 1 to 10 stay as they are (`80 * 1.44^(L-1)`, about 20 minutes for Lv. 10 to 11 on the right map). From Lv. 10 each level takes about 6% longer than the one before: about 27 minutes at Lv. 15, 36 at Lv. 20, 48 at Lv. 25 and an hour at Lv. 29, about 12 hours from Lv. 10 to 30. The bar grows faster than that and each map's monsters give more EXP, as MapleStory's do. Options offered: +6%, +10% (recommended, about 19 hours) and +14% (about 30 hours). Lv. 1 to 10 changed after all in the levelling review (same day): see "The levelling review as built".
- **Q82, which monsters where:** ✅ **Two kinds a map**, the harder one two levels above the easier, both inside the map's range: The Forest 2, horned mushroom 12 and blue slime 14; The Forest 3, monkey 16 and snake 18; The Beach 1, crab 13 and pig 14; The Beach 2, ribboned pig 15 and lobster 16; The Highlands 1, deer 19 and boar 21; The Highlands 2, boar 21 and hawk 23; The Highlands 3, hawk 23 and bull 26.
- **Q83, special moves:** ✅ **Daniel's answer: a few special moves**, and all four offered: the **bull charges** (stops, paws the ground, rushes about 5 units in a straight line, a big hit and knockback), the **hawk dives** (circles out of reach, dives at you, and can only be hit while low just after a dive), the **monkey throws** (keeps a few steps away and throws a coconut you can walk out of the way of, for less than its touch) and the **snake lunges** (coils, then strikes 2 units forward fast, short range and high damage). Everything else walks at you with its own gait.
- **Q84, the warning:** ✅ **A 0.6 s wind-up and a red mark on the ground** where the move will land or run. Walk or Dash out of it to dodge.
- **Q85, the Ruins' portal:** ✅ **In The Highlands 2** (21-24), so the Ruins at 23-26 pick up at its top end.
- **Q86, merging:** ✅ The agent merges each map PR itself once CI is green, CodeRabbit has nothing open and verify passes, then tells Daniel.
- **Q87, #774's knockback:** ✅ Daniel: "it now waits for the room, which goes against your 4 Dec rule to show it on the client first. revert". Put back in its own PR first.
- **Taken without asking** (say if not): ids `forest2`, `forest3`, `beach1`, `beach2`, `highlands1` to `highlands3` ("The Beach 1" is a field map, separate from the old Garden-side Beach older apps still reach); The Plains 3 gets a third portal for The Beach 1; every new map gets a first quest, a follow-up and a signpost as the others did, and each monster a 2-coin spoil; art is Garden classic through agy; schema changes are additive only.
- **The PR split:** (1) the #774 revert; (2) The Forest 2 and 3, the +6% curve, the move system with the monkey and the snake; (3) the two Beaches; (4) The Highlands with the bull and the hawk, and the Ruins' shut portal.

## The Forest 2 and 3 as built (6 Dec 2026, round 11's PR 2)

- **Maps** (`PLAINS`): The Forest 1 is now **Lv. 9-12** (was 10-15) and gains a far portal to The Forest 2 (Lv. 12-15), whose far portal leads to The Forest 3 (Lv. 15-18). Each opens at its lowest level (`levelToEnter`), as since #785. Two of the easier monster spawn for each harder one, 20 kills a minute at most, no sword drop. Older apps see both as the Garden (`OLD_APPS_SEE`), so they never meet the new monsters.
- **The EXP curve** (Q81, `expToNext`): Lv. 1 to 10 unchanged (`80 * 1.44^(L-1)`); from Lv. 10 the bar is `2,130 * 1.12^(L-10)`: 2,130, 2,386, 2,672, 2,992, 3,352, 3,754 at Lv. 15, 6,615 at Lv. 20, 11,659 at Lv. 25, 18,345 at Lv. 29 (153,473 from Lv. 10 to 30; it was 7.08 million on the 1.44 curve). Saved EXP past the new, smaller bars from Lv. 11 carries over on read (`settledProgress`), so a few players go up a level or more; nobody goes down. Quest EXP follows the bar at the map's lowest level, so The Forest 1's quests now give a share of the Lv. 9 bar (148 and 296, were 213 and 426). The Lv. 10 to 30 bars are still these; Lv. 1 to 9 and every monster's EXP (the table below included) changed in the levelling review: see "The levelling review as built".
- **Monsters** (Q82), two levels apart as before, tuned with a model of a classed player's basic attacks (1 s a swing, 3 s walking a kill) so each level from 10 takes a little longer than the last, about 18 minutes at Lv. 10 to 28 at Lv. 18:

| Monster | Map | Level | HP | Touch | EXP | Gait | Move | Spoil (2 coins) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Horned mushroom | Forest 2 | 12 | 250 | 33-38 | 23 | hop | none | Mushroom horn, 2% |
| Blue slime | Forest 2 | 14 | 310 | 37-43 | 28 | bounce | none | Blue slime gel, 2.5% |
| Monkey | Forest 3 | 16 | 370 (350 until 8 Dec 2026) | 40-46 | 34 | leap | throws a coconut | Banana, 2.5% |
| Snake | Forest 3 | 18 | 420 | 43-49 | 40 | slither | lunges | Snake skin, 2.5% |

- **Special moves** (Q83, Q84; `MoveSpec` on a monster, `Move` on it while it makes one): in chase and in range (`triggerRange`) with its cooldown done, a monster stops and winds up for 0.6 s (`MOVE_WINDUP_MS`), then the move flies for `flightMs`; whoever is in the mark when it lands is hit (`inMoveMark`), through the same guards as the stomp (bump guard, Pierce, a safe window). The **monkey** throws at where you stood (4.2 units, a ring 0.85 wide, 550 ms flight, 30-35 before armour, every 3.8 s) and keeps 2.6 units away while it cools down (`keepAway`). The **snake** lunges 2 units at you along a lane 0.55 wide in 220 ms (52-60, every 4.5 s, a bigger knockback), and ends where the lunge does. Mid-move a monster takes hits but isn't stunned or knocked back (as the Giant Snail while it stomps) and its body doesn't hurt on touch. The room sends the move with the monster (`SeenMonster.move`) and a `landed` event; the phone draws the mark (`MoveMark`: it fills as the wind-up runs), the coconut in an arc (`MoveShot`), a crouch-and-shake wind-up on the monster, and the stomp's wave where it lands. An older app's room filter drops `landed` with the monster, like `stomp`.
- **Quests** (three a signpost): The Forest 2: Horns and goo (10 horned mushrooms, 5 blue slimes, 25 coins), More horns and goo (20 and 10, 30), The dark woods (32 and 16, 35). The Forest 3: Monkey business (10 monkeys, 5 snakes, 30), Snakes in the grass (20 and 10, 35), King of the jungle (32 and 16, 40).
- **The World map**: the board is now as wide as the world (520 at this PR) and scrolls sideways in a window as wide as the screen allows (`mapWindowWidth`), opening on where you are; it's no longer shrunk to fit. Roads are listed (`ROADS`) rather than drawn between neighbours in order, so a branch can hang off the main road (the Beach, next PR).
- **Art**: Garden classic through agy: the four monsters and their defeated poses, the coconut, the four spoils and the two fields (`docs/plains/art/`, copied to `assets/images/plains/`).
- **Hand-tested on web** (6 Dec 2026, a private local Convex and room, a Lv. 17 warrior in Mithril): standing in the mark, a coconut took 17 to 20 HP and a lunge 47 to 56; walking sideways for about half a second once the mark showed dodged both, every time. The ring showed for about 0.9 to 1.15 s before the coconut landed and the lane for about 0.8 s, against 0.25 to 0.4 s to walk out of either, so the moves stay as specified. Tuned from what the screenshots showed: the coconut is drawn 0.5 units wide (was 0.38, smaller than the coconuts painted in the field), and its arc now grows with the throw (0.4 + 0.25 a unit, at most 1.3) and comes down to the ground at the mark (it used to climb 2.2 units on a short throw and end 0.9 units above the ring). On the World map the spots sit further apart (the board is 208 high, was 190), so "You are here" no longer covers The Forest 2's level line or the region's name. The board, 520 wide, fits on every landscape phone, so it scrolls only once later maps widen it.
- **Art, finished the same day**: Gemini's quota ran out before the defeated monkey, the defeated snake and the snake skin; they shipped in the first push as stand-ins and were redrawn through agy once it reset, in the same style. The Blue slime gel is the Slime gel recoloured to the blue slime's colours, and stays.
- **After CodeRabbit's review**: a snake's lunge stops at the first tree trunk in its way (`reachPastTrees`) instead of running through it, and the mark ends there too; the phone keeps a move from the earlier of two room updates when the later one no longer has it, so the mark and the coconut last until the shown landing; your strike doesn't knock a monster back on the phone while it makes a move, since the room doesn't; and a lunge's lane is drawn as wide as the ground it hits whichever way it runs (`laneOnScreen`; a lane running down the screen was drawn 38% too thin).
- **Schema**: none. Map ids are strings in the schema already; `killsBy` and `quests` are records.

## Potions: cheaper reds, greater and mega as built (6 Dec 2026, `feat/plains-potions`)

Daniel, 6 Dec 2026: "change the price of potion to 10 for 1 coin ... also add a greater potion which heals 75 which is 4 for 1 coin, and mega potion which heals for 150 is 2 for 1 coin". Grill round 2 (Q99): "you can choose which one from the bag, it looks different". The plan was `docs/plains/plans/potions.md` on #790.

| Potion | Heals | Pack (1 coin) | HP a coin | Bottle |
| --- | --- | --- | --- | --- |
| Red | 30 HP | 10 (was 5) | 300 | red `#E0514F`, round bulb |
| Greater | 75 HP | 4 | 300 | orange `#F08A2C`, taller bulb |
| Mega | 150 HP | 2 | 300 | cream white `#F6F1E4`, bigger bulb, gold cork and a gold band round the neck |

- **Packs** (`POTIONS[id].pack`, `PACK_PRICE`): a pack always costs 1 coin, so coins stay whole everywhere. Wilfred's Potions tab has a row per potion with "Buy one pack" and "Buy 5 packs" (red 10 and 50, greater 4 and 20, mega 2 and 10); 5 coins is under the 10-coin confirm, so neither asks first. No level requirement, still 100 of each kind at most, and one 0.5 s gap between drinks whatever the kind.
- **The potion slot drinks the potion you chose**: tap a potion in the Bag to put it in the slot ("In slot" on its chip). The choice is saved per account (`plainsProfiles.potionSlot`, `plains.choosePotion`) and is red until you choose. The slot shows that potion's bottle and count; when it runs out the slot shows it empty, dimmed at 0, and never switches by itself. The room is only ever told the id drunk, as before.
- **The drink aura** takes the colour of what was drunk: red, orange, or white with a gold ring.
- **Older apps**: their slot drinks red, their Bag and shop list only red, and Convex now gives them 10 a pack, so their "Buy 5" brings 10 and "Buy 50" brings 100 for 10 coins (refused unless they hold none). Their toast reads the real count from the reply. Someone else's greater or mega drink shows as a heal number and a red aura on an older phone.
- **Web check**: `wilfred-potions` signs in as a seeded player holding all three (`POTION_PERSON` in `sweepSeedData.mjs`), checks the three shop rows and their buttons, then in The Plains 1 puts mega, greater and red in the slot from the Bag and reads the slot each time.
- **Schema**: one optional string, `plainsProfiles.potionSlot`. `buyPotions` keeps its arguments and reply.

## Skill rings fade and light up as built (6 Dec 2026, `feat/plains-skill-ready`)

Daniel, 6 Dec 2026: "for the skills, don't add numbers in the middle that show the cooldown but just make an animation when it becomes ready, it lights up and becomes faded when on cooldown". Plan in #791; Q100 took every recommendation. App only: no room, Convex or schema change.

- **While cooling**: no number. The icon fades to 35% (`COOLING_ICON_OPACITY` in `skillReady.ts`) over 120 ms and the ring's border dulls to `colours.well`, as the potion slot's does. The dark sweep stays (`CooldownPie`, now without `seconds`), drawn under the faded icon, so you can still see how long is left. The web key pill stays at full strength.
- **When ready**: a 450 ms flash (`flashAt`, `ReadyFlash.tsx`), on the UI thread:

| Time | Icon | Ring border | Halo |
| --- | --- | --- | --- |
| 0 ms | opacity 0.35 to 1, scale 1.18 | a 2.5 pt light gold border (`skillReady`, `#FFE08A`) laid over the ring | a ring the size of the skill ring, light gold, opacity 0.9 |
| 0 to 150 ms | holds at 1.18 | gold | grows to 1.15x |
| 150 to 450 ms | eases back to 1 | the gold fades out, leaving the ring's own 1.5 pt `colours.ring` border | grows to 1.45x and fades out |

- **When it flashes**: only when a slot goes from cooling to ready (`flashes`). Not on joining, not when the HUD editor changes the slot's skill, not for an empty slot. A fizzle refund flashes (the skill really is ready again); a reconnect doesn't (`skills.rejoins` in `usePlainsRoom.ts` goes up where the cooldowns are cleared). Every slot and every skill, Beginner or class.
- **Quieter motion**: the World's Motion setting (`useBatterySaver`: "saver", or "auto" with the system's Reduce Motion) drops the pop and the halo. The fade happens at once, and the border turns gold for 300 ms (`STILL_FLASH_MS`) and back.
- **Screen readers**: the ring reads "Dash, ready" or "Dash, cooling down"; an empty slot is still "Empty skill slot". No announcement when a skill comes back, and the ring isn't marked disabled while cooling.
- **The potion slot**: its icon fades to 35% during the 0.5 s drink gap as well as its border dulling. No flash.
- **No haptic** (Q100).
- **Web check**: `plains-skill-ready` takes the classed Archer into The Plains 1, presses Q (Double Shot) and checks the ring reads "Double Shot, cooling down" with its icon at 35%, the sweep and no digits, then waits for "Double Shot, ready" with the halo showing and the icon back at full strength, and for the halo and gold border to settle. A second page with Reduce Motion checks the icon fades at once, then that the ring turns gold with no halo when ready. The flash's and the fade's timers pass `ReduceMotion.Never`, or Reanimated would skip them under the system setting: the still flash would never light up, and a player who chose full motion would see the fade jump. Casting again during a flash cuts it short, so the new cooldown shows only the fade.

## The levelling review as built (6 Dec 2026)

Daniel's brief (6 Dec 2026): "review the levelling system. levelling up should become harder per level (assuming
they are hunting mobs around their level), a bit harder than previous level but not out of hand. increase exp
received by mobs that are higher level according to this increase as well". The plan, the model, every table and the
alternatives are in `docs/plains/plans/levelling-review.md`; built in #789.

- **The bar** (`expToNext`): below Lv. 10 it counts down from 2,130, 1.29 times a level and 1.71 times on the first
  level of a new map (Lv. 3, 6, 9): 92, 119, 204, 263, 339, 580, 749, 966, 1,651, then 2,130. From Lv. 10 #787's
  `2,130 × 1.12^(L − 10)`, unchanged. 4,963 EXP to Lv. 10 (was 4,658).
- **Monster EXP** (`monsterExp`, Q98): by the monster's level only, never the player's: 3 at Lv. 1, about 23% more
  a level up to 20 at Lv. 10, then 10% more a level. Green snail 3, blue snail 5, red snail 7, stump 11, mushroom 16, Giant Snail 20,
  slime 22, horned mushroom 24, blue slime 29, monkey 35, snake 43. Every monster takes its EXP from it.
- **Pace**, hunting on the right map: Lv. 1 about 3 minutes, then each level 13% to 27% longer than the last to
  about 18 minutes at Lv. 10 (no more drop on reaching a new map); from Lv. 11 +2% to +9% a level in the forest.
  Exceptions: Lv. 20 −1% (the class weapon), +5% to +12% a level once you out-level The Forest 3 (from Lv. 19, until
  The Highlands), Lv. 9 and 10 +25% and +27%. About an hour to Lv. 10 and 12.3 hours from 10 to 30.
- **Existing players**: Lv. 1 to 9 keep their level and EXP. Lv. 5 (344 to 339) and Lv. 8 (1,027 to 966) got smaller
  bars, and EXP past them carries over (`settledProgress`): a level up for anyone within 2% or 6% of it. Elsewhere at
  most about 1.5 minutes more play. Quest EXP follows the bar; `LEGACY_EXP_PER_KILL` is empty (no map's best kill
  went down).
- **Tests**: `shared/plainsPace.test.ts` runs the model on the real monsters, maps and swords and fails if any level
  is quicker than the one before (Lv. 20 excepted); `shared/plains.test.ts` pins the bars and checks every monster is
  on `monsterExp`.

## The Class tab's Moves card as built (round 12, 6 Dec 2026)

Daniel's brief (6 Dec 2026): "for the classes tab for the 4 classes, show animations or previews in the tab of the
skills and attacks." The plan is [`docs/plains/plans/class-previews.md`](plans/class-previews.md) (from draft #793); Q93 to Q95 and Q102 decided it.

- **Where**: `src/world/plains/MovesCard.tsx`, right under the class card on every trainer's Class tab, above the
  quest or status card, at every status and for every player (Q95). testIDs `class-moves-<job>`, `class-move-<id>`
  (the basic's id is `basic`) and `class-move-preview-<id>` for the box.
- **Rows and copy**: the basic attack then the class's three skills in `skillsOfJob` order (and, since the upgrades'
  PR 7, their six upgrades after them under an "Upgrades" heading: "Upgrades, PR 7 as built"). Skills take their name
  and `blurb` from `JOB_SKILL_TABLE` and their numbers from `jobSkillNumbers(id, 1)`, so they always match the Skills
  card; basics take `JOB_BASIC_BLURBS` and `basicNumbers(job)` (`shared/plainsJobs.ts`), worked out from `JOB_BASICS`
  and `JOBS`. Each row is one button whose label reads the name, the line and the numbers.
- **The preview** (`MovePreview.tsx`): a 112 x 72 pt box at 22 px a unit through `fixedCamera` (`plainsCamera.ts`).
  The stand-in fighter wears a plain look (`STAND_IN_LOOK`) and the class's Lv. 10 weapon and is drawn by the field's
  own `FighterArt` with `bare` (no name tag or class badge); the practice snail is the green snail drawn by
  `MonsterArt` with `bare` (no level or HP bar). Claws, arrows, zones, trails, charges, auras and the crit spark come
  from the field's own renderers, so the preview always matches the field. Distances inside the box are scaled by
  0.7 and the snail stands closer than the real reach; the numbers line gives the real ones.
- **The timeline** (`moveTimeline.ts`, pure and unit-tested): `previewFrame(job, move, t)` gives the fighter, the
  snail and the effects at `t`, with every time taken from the room's tables (`swingMs`, `hitAtMs`, `hitsAtMs`,
  `minHoldMs`, `fullMs`, `moveMs`, `rainVolley`, `cleaveArea`, `healCircle`). Moves start 300 ms in; a fighter who
  moved walks home at their class's walking speed before the loop ends, so loops join without a jump. Arrow Rain
  holds for half the full charge, which is four volleys (Q102). Iron Wall's glow shows for 1.5 s of its 6.
- **One clock**: one `requestAnimationFrame` loop stepped to 50 ms (20 frames a second) drives the playing row only;
  the others show their still frame (`stillAt`) and are memoised. `nextPlaying` cycles down the four rows after each
  loop and a 500 ms rest; a tap restarts that row and the cycle carries on from it. The clock stops with Reduce
  Motion or the saver setting (`useBatterySaver`), in the background (`useForeground`) and when the tab closes. It
  doesn't pause when scrolled out of view (Q102).
- **Moved out of `PlainsView.tsx`** without changing them: `FighterArt.tsx` (`FighterView`, `FighterArt`, `artClock`
  and the pose, swoosh and sword helpers), `MonsterArt.tsx` and `FlyingArrow.tsx`. The only additions are the `bare`
  props, which the field never passes.
- **Tests**: `moveTimeline.test.ts` (rows, hit times against the tables, charge lengths, loops that join, everything
  inside the box, still frames, the cycle), `shared/plainsJobs.test.ts` (`basicNumbers`), `plainsCamera.test.ts`
  (`fixedCamera`), `src/world/reduceMotion.test.ts`. Web check `plains-class-moves` runs on Playwright's page clock:
  it opens Josh's Class tab and checks the four Archer rows' rank-1 numbers, taps Roll Shot, stops the clock and checks
  that 300 ms later Roll Shot is still the row playing and its scene (inside the border) has changed while Basic's
  hasn't, checks the four Rogue rows at Wilfred, then checks Reduce Motion keeps Arrow Rain still over 1.5 s.
- **Reduce Motion while the app runs**: reanimated's `useReducedMotion()` keeps the value it read at start, so
  `useBatterySaver` (`src/world/settings.ts`) now follows the system setting through `src/world/reduceMotion.ts`
  (read again on change and on coming back to the foreground). Every World surface on the battery saver gets this.

## Equipping from the Bag in a map as built (7 Dec 2026, `feat/plains-bag-equip`)

Daniel, 7 Dec 2026: "allow equipping equipment from the bag inside the plains/fighting area". This replaces Q52's read-only in-map Bag for gear (the potion choice was already writable since #796).

- **The Bag in a map** equips, swaps and takes off gear like the Garden's Bag: the same rows, buttons and `plains.equip` mutation, which no longer refuses a player whose place is a map. Ownership, level and class checks are unchanged and stay in Convex.
- **The room picks it up from Convex, not the phone**: once `plains.equip` succeeds the phone sends `{ t: "gear" }`. The room treats it like `skills`: it reads the profile again (`joinFor`) and sets the fighter's gear from `equipped` (`gearSeen`), so damage (`swordDamage`), defence and the look all change, and the profile key sends the new look to everyone in the map. The message carries nothing the room trusts. Refreshes share `relearn`'s 2 s gap (`SKILLS_GAP_MS`): a second one inside it waits for the tick, so a burst of taps is one read. A read that fails (network or Convex error) is tried again after the same gap; a profile Convex refuses isn't asked for again. Max HP doesn't depend on gear, so HP is untouched.
- **Any time, mid-fight too**: you can equip while fighting or while down. Opening the Bag doesn't pause the fight. A change made while down is saved and the room has applied it by the time you get up.
- **Gear that just dropped**: its row shows "Saving" (disabled) until the room has saved it to Convex. A gear drop now makes the next tick save at once (`saveDue`), so that is about a second, not the usual batch wait.
- **Level for the check** is the saved level. A level up saves at once, so a sword that needs the new level is equippable a moment after the level up lands.
- **Older apps** keep their read-only in-map Bag with its "Change your gear back in the Garden." note. An older room (before this worker deploys) ignores `gear`, so the new look waits for the next map; the mutation still saves it.
- **Web check**: `plains-bag-equip` takes a seeded Lv. 4 fighter (`BAG_EQUIP_PERSON`, wearing the Bronze sword) into The Plains 1, equips the Starter sword from the Bag, waits for the fighter's sword marker (`plains-me-sword-<id>`, drawn from the room's state) to change, then puts the Bronze sword back.

## The QoL fixup as built (round 12, 6 Dec 2026)

Built from the plan in `docs/plains/plans/qol-fixup.md` (draft #792), with every open question taken as recommended (Q101).

- **Teleport vs walk in Convex** (Q88): `world.travel` takes an optional `teleport` flag. A trip is a teleport when the phone says so, or when it can only be one: no pad joins the two places and `canTeleport(from, to)` allows it (the Garden or any field map, from anywhere in the World: `shared/world.ts`, next to `canTravel`; `FIELD_PLACES` is pinned to `PLAINS_MAPS` by a test, and `OLD_APPS_SEE` is built from it). Only a teleport checks your level (`tooLowFor`, "Reach Lv. N to go to …"). A walk through a portal never does. A cheat could skip the room's 6 s calm by calling `travel({ teleport: true })` from inside a map; Convex can't see the calm, so the room stays the gate for honest phones, as it is for portal walks. Accepted, as the plan says.
- **Portals at any level** (Q89): `standOnPortal` counts down on every portal. Standing on a portal to a map above your level shows "Your level is too low for this area" (`plains-too-low`) over the portal timer, and the portal still takes you. The World map keeps its lock and red level for teleports. This replaces Q73's 5 Dec rule ("a map is now shut to anyone below …") for portals. Daniel, 6 Dec: "make it so you don't need to reach that lvl to go through the portal (you just cannot tp there)". Tested on each side: the sim (`a portal counts down at any level`), the room (a Lv. 1 player gets the portal event to The Plains 2 while a World map teleport there is refused with `why: "level"`), Convex (`a walk through a portal goes at any level`) and the app (web check `plains-portal-level`: a Lv. 2 player sees The Plains 2 locked on the World map, walks onto The Plains 1's portal by the minimap's dots, sees the warning and arrives).
- **The phone asks, and never strands itself**: the World map in the Garden (and every other World place) and in a map sends `teleport: true`; a portal walk sends nothing. `usePlainsRoom` returns `rejoin()`, and `PlainsField`'s `stayed` (the `failed` callback of every portal, teleport and leave trip) calls it: when a trip is refused after the room has closed, the phone says a fresh `hello` (not `back`) and comes out at the portal from where it first came, or the map's start. Before, the socket was closed and nothing reconnected: the field froze with no room.
- **Per-map edge trees** (Q91): `PLAINS[map].trees` (`treesOf(map)`), ids `<map>-<index>`, replace the seven shared `TREES`. Collision is per map, so `inBounds`, `moveToward`, `slideStep`, `walkStep`, `pushEnd` and `reachPastTrees` take the map (the room passes `field.map`, the phone the map it's in; no module-level map, since one isolate can hold several rooms). `inMap` stays map-free. The rule each list keeps (tested for every map): trunks in the top band (`z <= -7.2`) or the side bands (`|x| >= 9.6`), none along the bottom; 2.2 from both gates, the branch gate the Beach and the Ruins will use (`GATE_SPOTS`), the three arrival spots beside them, the start and the signpost; 1.5 apart; inside the map. Lists are the plan's appendix generator, unchanged: 16 round in The Plains 1 and 2, 16 autumn in The Plains 3, 26 and 27 pine and round in The Forest 1 and 2, 23 palms in The Forest 3. Later maps use the same rule and generator with their own seeds.
- **Tree sprites** (`Tree.tsx`, `TREE_ART` in `plainsArt.ts`): one image per kind, foot on the trunk, over the same ground shadow, fading to 35% near you as before. Each kind has a half-width in units and its picture's aspect; `treeReach`/`treeTall` feed `inView`. The minimap has no tree dots (open question 4).
- **Quest EXP** (Q92): `questExp` pays `expToNext(questLevel) * questBarShare(questLevel) * 1.2^step`, where `questLevel` is the lower whole level of the middle of the map's range, `questBarShare` is 0.5 to Lv. 10 easing in a straight line to 0.25 at Lv. 25 (a third at Lv. 20), and `step` is 0, 1, 2 for a first quest, its follow-up and the third. On the levelling review's bar (#789, merged first; the plan allowed for it, Q97/Q98) The Plains 1 and 2 pay a little more than the plan's table: The Plains 1 60 / 71 / 86 (bar 119 at Lv. 2), The Plains 2 132 / 158 / 189 (263 at Lv. 4). The Plains 3 is set by hand (`firstQuestExp: 200` in its `MapSpec`, the follow-ups still 20% more each): 200 / 240 / 288 (the formula gave 375 / 449 / 539). Daniel, 6 Dec: "quests should give around 200-300exp for the 3rd the plains 3 signpost", read as all three of the third signpost's quests (The Plains 3) inside 200 to 300, so the 20% steps stay and its first quest still pays more than The Plains 2's last (189). A later map can set `firstQuestExp` the same way. The forests are as in the plan: The Forest 1 1,065 / 1,278 / 1,534, The Forest 2 1,346 / 1,616 / 1,939, The Forest 3 1,682 / 2,018 / 2,422. With the 36 EXP its 12 snails give, claiming Snail trouble at Lv. 1 levels you up. `classQuestExp()` is unchanged.
- **Giant Snail EXP**: 150 a kill (`GIANT_SNAIL_EXP`), was `monsterExp(10)` = 20; every other monster stays on `monsterExp`. Daniel, 6 Dec: "giant snail should give a lot more exp, around 180exp?", then "giant snail should be around 150 actually". The Plains 3's claim ceiling (`maxExpPerKill`) follows its best kill, so it is 150 a kill now; Convex deploys before the room, and raising a ceiling needs no `LEGACY_EXP_PER_KILL` entry.
- **Older apps**: a portal to a map above an older phone's level now counts down in the new room and its `travel` (no flag) is a walk, so it works; the older phone shows its old "Reach Lv. N to go through" line while it counts down. An older World map's jump between maps no pad joins is inferred as a teleport and now works instead of stranding the phone, and the Garden's older World map reaches every map at or under your level. An older phone predicts against the seven old trees while the room uses the edge rows; the room's position wins through the usual correction near an old tree spot. Its Quest card shows the old EXP; Convex pays the new. No schema change; `travel`'s new arg is optional.
- **The World map, bigger and wider** (Daniel, 7 Dec: "make the world map bigger and wider when viewing, and put it on the top instead of skills for when you are in the garden (replace it)"): `worldMapZoom` grows the whole board (spots, dots, names, roads, height) up to 1.4 times when the screen is tall enough (its height less 180 for the card's header and margins), and `worldBoardWidth` spreads the spots sideways to fill the screen up to 900 wide, never below the board's own size, so it still scrolls on a phone held upright. The screen margin beside the card is 8 (was 12). The Garden spot sits at 52 (was 44) so "You are here" clears the board's left edge when zoomed.
- **The Garden's top bar**: the World map button (`world-map-open`, a map icon) takes the Skills button's place. Skills moves into the World menu in the Garden, in the World map's old place on the bottom row (`world-menu-skills`, "Skills (N)" while N points wait); everywhere else the menu keeps the World map. The Plains HUD's Skills button is unchanged. Verify checks that opened the map from the menu (`plains-teleport`, `plains-portal-level`, `plains-class-hud`, `plains-skill-ready`, `wilfred-potions`) tap `world-map-open`, and `plains-class-hud` opens Skills from the menu.
- **Comments left as they were**: the no-comments rule keeps existing comments untouched, so two older comments still describe the 5 Dec lock (above `tooLowFor` in `shared/plains.ts`, and above the level check in `convex/world.ts` `travel`), and one in `standOnPortal`. Three still give the Giant Snail 20 EXP from `monsterExp`: above `monsterExp` and above `LEGACY_EXP_PER_KILL` in `shared/plains.ts`, and in the EXP cap test in `shared/plains.test.ts`. The code under them is as above.
- **After Greptile's and CodeRabbit's reviews**: `inBounds` resolves a trunk and the map's edge together. A spot pushed out of a trunk that stands over the edge used to land outside the map (The Plains 1's tree at x 11.1 pushed to x 11.43); now it goes to the nearest spot on the trunk's rim inside the map, the rim's crossing with the edge when the straight push leaves it (tested for every trunk of every map). A snake's lunge stops where its line meets the edge (`reachInMap`) as well as short of a trunk, so it no longer turns along the wall. The World map sizes itself from its own layout, not the window, so it fits inside the turned field in the Plains. Away from the Garden and the Café the World map now loads your level while it's open, so its locks show in the chapel, home and backyard too, and a tap on a map waits until the level has loaded. The `plains-teleport` check confirms it arrived in The Plains 3 by the minimap's name and its portal to The Forest 1.
- **The `plains-player-hp` flake** (CI on cba6d80, third of three runs): the watching player stays in The Plains 1 between runs, idle by the Garden portal, and snails knock it about until a push leaves it on the portal for 1.5 s and it walks back to the Garden. The hurt player then has no one to walk away from. Nothing from this PR sends a player to the Garden: a World map teleport and a portal walk go only where the phone asks, a refused trip only rejoins the same map, and the Garden's World map button isn't shown in a map. In the shared sim, a Lv. 4 player left at The Plains 1's arrival from the Garden goes through the Garden portal within 4 minutes in 4 of 40 seeds on this branch and 10 of 40 on main before it. The check now walks the watcher at least 4 units right of the Garden portal (by the minimap's dots) before it starts.
- **Art** (Q90, Garden classic through agy, Gemini 4 Neon; `docs/plains/art/`, copied to `assets/images/plains/`): the four tree sprites (`tree-round`, `tree-autumn`, `tree-pine`, `tree-palm`, 384 px wide, trunk foot centred on the bottom edge) and the six fields repainted from the old pictures, same size and composition, with the fences, trees, bushes, logs, hay bales, big rocks, the Plains 2 pond and the Forest 3 palms and coconut piles taken out; the forests keep a faded treeline above the horizon only (open question 2). Each repaint was checked against the old picture: the sandy path is where it was.

## The Beach 1 and 2 as built (round 11's PR 3, 7 Dec 2026, `feat/plains-beaches`)

Built from the plan in `docs/plains/plans/beaches.md` (draft #794) on top of the QoL fixup (#798), the levelling review (#789) and the ranged pacing (#802), with every open question taken as recommended (Q104).

- **Maps** (`PLAINS`, ids `beach1` and `beach2`, after `forest3` in `PLAINS_MAPS`): The Beach 1 (Lv. 13-14) and The Beach 2 (Lv. 15-16), a side road off The Plains 3. The Plains 3 gets a third portal, the **branch gate** (`BRANCH_GATE`, (3.0, 7.9), the middle of the bottom edge, which the QoL fixup's tree rule already kept clear): 13.6 from the near gate, 17.4 from the far gate, 11 from the signpost; on screen it sits between the joystick and the attack button. The Beach 1's near gate leads back (you come out beside the branch gate) and its far gate on to The Beach 2. Two of the easier monster spawn for each harder one, 20 kills a minute at most, no sword drop, palms along the edges from the QoL fixup's generator (seeds 31 and 32, step 2.6, one row: 18 a map). The old Garden-side `beach` place is untouched: older apps still walk there from the Garden, it is not on the World map, and nothing joins it to the new maps (`placeName("beach1")` is "Beach 1"). The gate moved to The Forest 1 on 7 Dec: see "The Beach branches off The Forest 1" below.
- **Monsters** (Q82, Q98: EXP from `monsterExp` of the level; no special moves, Q83):

| Monster | Map | Level | HP | Touch | EXP | Wander / chase (x walk) | Gait | Spoil (2 coins) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Crab | Beach 1 | 13 | 280 | 35-40 | 27 | 0.40 / 0.62 | scuttle | Crab claw, 2% |
| Pig | Beach 1 | 14 | 325 | 37-43 | 29 | 0.42 / 0.66 | trot | Truffle, 2.5% |
| Ribboned pig | Beach 2 | 15 | 345 | 39-44 | 32 | 0.42 / 0.66 | wiggle | Pink ribbon, 2.5% |
| Lobster | Beach 2 | 16 | 385 | 40-46 | 35 | 0.32 / 0.50 | glide | Lobster tail, 2.5% |

  The pig has 325 HP, not the plan's 320, so a Lv. 14 level in The Beach 1 isn't quicker than a Lv. 13 one on `plainsPace.test.ts`'s yardstick (20.9 against 21.0 minutes at 320; 21.5 at 325).
- **Pace** (`shared/plainsPace.test.ts`): the main road's pace is measured on the main road only (a branch map at the same entry level no longer counts as "the right map"), and a new test holds each Beach level within 15% of the main road's and no quicker than the one before. On the yardstick (a Lv. 10 class weapon swung once a second): The Beach 1 21.0 and 21.5 minutes at Lv. 13 and 14 (The Forest 2 20.7 and 22.5), The Beach 2 24.0 and 26.2 at Lv. 15 and 16 (The Forest 3 24.4 and 24.8). With each class's `sustainedDps` at rank 1 (Warrior 1.46, Rogue 2.02, Archer 1.05, Mage 1.11 rolls a second, after #802): Warrior 15.6 / 16.8 / 18.3 / 19.8 minutes for Lv. 13 to 16 on the Beach, Rogue 13.2 / 14.8 / 15.8 / 17.0, Archer 19.2 / 20.9 / 23.4 / 24.1, Mage 19.2 / 20.9 / 22.1 / 24.1; every class keeps the forest's order and stays within a minute or two of the forest at the same level.
- **Gaits** (`gaitPace`, `gaitLift`, `gaitTilt`, `facesCamera` in `shared/plains.ts`): the **crab scuttles**, moving 0.6 of every 700 ms at 1/0.6 of its speed (so it covers the same ground as a steady walker, tested to 15% over 5 s in the room) and standing still between, drawn facing the camera whatever its heading (no left-right flip, also for its corpse) and rocking up to 4 degrees each burst. The **pig trots**: steady pace with a quick small bounce (`|sin|` over 380 ms, drawn at the 0.16 bounce scale). The **ribboned pig wiggles**: the trot plus a sway of up to 7 degrees every 300 ms. The **lobster glides** like the snails. Lift and tilt show only while the monster moves. The room needs nothing new: `moveMonster` already scales by `gaitPace`.
- **Quests** (three a signpost, Q103/Q104: coins as the forests at the same levels, no 30 cap): The Beach 1: Pinch and oink (10 crabs, 5 pigs, 25 coins), Snip snap (20 and 10, 30), Hog wash (32 and 16, 35). The Beach 2: Pretty in pink (10 ribboned pigs, 5 lobsters, 30), Lobster pot (20 and 10, 35), Shore thing (32 and 16, 40). EXP from the QoL fixup's formula with no `firstQuestExp`: The Beach 1 (middle level 13) 1,346 / 1,616 / 1,939, the same as The Forest 2; The Beach 2 (middle 15) 1,564 / 1,877 / 2,252, between The Forest 2 and 3.
- **The World** (`shared/world.ts`): `beach1` and `beach2` in `PLACES`, `PLACE_TITLES`, every per-place record and `FIELD_PLACES` (so `OLD_APPS_SEE`, `canTeleport` and the Garden fallback for older apps cover them). World pads: The Plains 3's `beach1` pad at (3.2, 3), the Beach maps' pads at the usual near and far spots. App records: `PLACE_ICONS` (crab), `PLACE_MARKS` ("map"), `BUILDERS` (`buildGarden`).
- **The World map** (`src/world/plains/worldMapLayout.ts`, pure, tested in `worldMapLayout.test.ts`): a third row for branches under the main road. The board is 278 high (was 208); the main road's rows moved up to 62 and 140 (the Garden between, at 101), the branch row is at 228: The Beach 1 straight below The Plains 3, The Beach 2 to its right. Regions take an optional `top` and `titleX`: The Beach is a sandy box (`beachGround`, `beachSpot` in the palette) from x 200 to 480 and y 188 down, drawn over the Plains and Forest grounds, its name 8 below its top at x 442, to the right of both spots: centred, it sat under the "You are here" tag of whichever Beach you were in (seen in the first verify screenshots). A test holds every region's name clear of every spot's dot, name, level and tag. Dots take their colour from their region (`regionOf`). The board scrolls up and down too (`mapWindowHeight`, a vertical `ScrollView` round the horizontal one, `world-map-window`) when the window is shorter than the board, and opens on your row as it already opened on your column. With the taller board, `worldMapZoom` zooms less on a mid-height screen (1 at 430 high, was 1.2).
- **Art** (Garden classic through agy, Gemini 4 Neon, one picture a call; `docs/plains/art/`, copied to `assets/images/plains/`): the four monsters and their defeated poses, the four spoils and the two fields, painted with nothing that looks solid (Q90).
- **Older apps** (2.16.x and before): they don't know the ids, so a player whose saved place is a Beach sees the Garden (`placeFrom`) and never opens a Beach room; their World map has no Beach. In The Plains 3 an older phone draws no branch gate and its prediction doesn't know it. The room does: standing on that spot for 1.5 s, the older phone's fighter shows the rising portal aura and the room sends `portal` to `beach1`, which the older phone ignores because its own `portalAt` finds no portal there (since #750's stale-event guard). So it stays in The Plains 3, and the aura repeats every 1.5 s while it stands on the invisible spot. Open question 4's tighter answer (skipping the countdown for phones that don't know the map) was not taken, as recommended. Convex: `travel` and `acceptClaim` read the maps from `PLAINS`, so nothing new; no schema change, no new function.
- **Tests**: `shared/plainsBeach.test.ts` (maps, gate, trees, levels, monsters, spawns, gaits, quests, spoils, claims, room paths); updated `shared/plains.test.ts`, `shared/world.test.ts`, `shared/plainsPace.test.ts`, `convex/plains.test.ts` (branch gate walk at Lv. 6, teleports from Lv. 13 and 15, Pinch and oink pays 25 coins and 1,346 EXP), `convex/world.test.ts`, `src/world/plains/hudLayout.test.ts`. Web check `plains-beach` (seeded Lv. 15 Warrior, person 29): the World map on a 667x375 window, The Plains 3's branch gate walked by the minimap's dots into The Beach 1, "You are here" on The Beach 1, and a teleport from the Garden to The Beach 2.
- **Schema**: none.

## Monster and quest EXP rebalance (7 Dec 2026, `feat/plains-exp-rebalance`)

Daniel, 7 Dec: "make mobs give more exp and quests give less, currently quests give like most of a lvl and around 50x what a mob gives, maybe reduce it to around 30x a mob, but make each mob give a bit more exp overall so it becomes around 40x overall (125%)". Then: "I don't want this just to be from level 10 maps, but overall all maps according to each level ... I want the mobs killing to also be satisfying. And the quest to be a nice bump to that."

- **Monsters give 25% more** (`monsterExp`): 4 at Lv. 1 (was 3) and 25 at Lv. 10 (was 20), the same curve. Green snail 4, blue snail 6, red snail 9, stump 13, mushroom 20, slime 28, horned mushroom 30, crab 33, blue slime 37, pig 37, ribboned pig 40, monkey 44, lobster 44, snake 54. The Giant Snail stays at Daniel's 150 (6 Dec).
- **One quest rule on every map, by level** (`questBarShare`): a first quest pays 30% of the bar at the map's middle level up to Lv. 10, easing to 20% at Lv. 25; follow-ups 20% more each (so a third quest is about 43% of a bar). It was a half to Lv. 10 and a quarter at Lv. 25, about 50% to 74% of a bar per quest. The Plains 3's own `firstQuestExp: 200` is gone: the rule gives it 225 / 270 / 324, inside Daniel's 200 to 300 for its first two.
- **Numbers**: The Plains 1 36 / 43 / 51, The Plains 2 79 / 95 / 114, The Plains 3 225 / 270 / 324, The Forest 1 639 / 767 / 920, The Forest 2 and The Beach 1 838 / 1,005 / 1,206, The Forest 3 1,093 / 1,312 / 1,574, The Beach 2 1,001 / 1,201 / 1,442. A first quest is 9 to 28 kills of its map's average monster (was 20 to 59). Snail trouble no longer levels you up at Lv. 1 on its own.
- **No step at Lv. 10**: the first draft cut only Lv. 10 maps, which made a Lv. 9 map pay more than The Forest 1 (Gemini's review). A test now checks `expToNext(L) * questBarShare(L)` rises every level, and that every map's first quest sits between 8 and 30 kills.
- **Pace**, hunting only: Lv. 1 2.4 minutes (was 3.2), Lv. 10 14 (was 18), Lv. 1 to 10 53 minutes (was 65), Lv. 10 to 30 9.8 hours (was 12.3), now pinned between 9 and 11 hours.
- **Older apps (2.16.x before this update)**: their quest card shows the old EXP, and Convex pays the new amount (lower everywhere but The Plains 3, which pays a little more); the claim's "+EXP" shows what was paid. `classQuestExp()` is unchanged.
- **Claim ceilings** follow each map's best kill, so they rose with it; Convex deploys before the room and a higher ceiling needs no `LEGACY_EXP_PER_KILL` entry.
- **Tests**: the Convex budget test's bot got stuck against an edge tree (bot and snail pinned at the top edge). It now steps 2.5 units sideways, alternating sides, when it hasn't closed in for 4 s, and must reach Lv. 6 with at least 48 saves (was Lv. 3 and 20). Checked on seeds 1, 5, 11, 20 and 38 (Gemini had 1, 20 and 38 stuck with a walk to the middle). The beginner replay starts at 88 EXP so it still levels to exactly 0, with the kill now worth 4.

## The Highlands 1 to 3 as built (round 11's PR 4, 7 Dec 2026, `feat/plains-highlands`)

Built from the plan in `docs/plains/plans/highlands.md` (draft #795) on top of the Beaches (#803), with Daniel's round 2 answers (Q97 to Q106): every open question taken as recommended (Q105), quest coins +5 a map past the Beaches (Q103), monster EXP from `monsterExp` of the level (Q98).

- **Maps** (`PLAINS`, ids `highlands1` to `highlands3`, after the beaches in `PLAINS_MAPS`): The Highlands 1 (Lv. 18-21, deer and boars), 2 (Lv. 21-24, boars and hawks) and 3 (Lv. 24-27, hawks and bulls), on the main road after The Forest 3, whose far corner (`FAR_GATE`) now has a portal to The Highlands 1. Each leads on through its far gate and back through its near gate; The Highlands 3 has only the way back while the Ruins are shut. Two of the easier monster spawn for each harder one, kill credit builds at 20 a minute (banked credit can cover a short burst above that, as `acceptClaim` allows), no sword drop. Trees from the QoL fixup's generator (seeds 41, 42 and 43, step 2.4, one row), pines and round trees alternating along each side edge. With the fence (#821) the top row is gone: 11 trees a map, sides only; the far gate is `FAR_GATE` (z -7.4), the Ruins gate and the signpost already stood in front of the fence, and the bull's charge and the hawk's dive stop or land at `FIELD_TOP` (tested in `shared/plainsHighlands.test.ts`). Levels to teleport in: 18, 21 and 24; portals take you at any level.
- **Monsters** (EXP from `monsterExp`, Q98; HP tuned so `plainsPace.test.ts` holds, see Pace):

| Monster | Map | Level | HP | Touch | EXP | Wander / chase (x walk) | Gait | Move | Spoil (2 coins) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Deer | Highlands 1 | 19 | 435 | 45-51 | 59 | 0.45 / 0.70 | bound | none | Antler, 2.5% |
| Boar | Highlands 1 and 2 | 21 | 590 | 48-55 | 71 | 0.40 / 0.68 | trot | none | Boar tusk, 2.5% |
| Hawk | Highlands 2 and 3 | 23 | 430 | 52-59 | 86 | 0.30 perched / 0.85 aloft | hop (perched) | dive | Hawk feather, 2.5% |
| Bull | Highlands 3 | 26 | 970 (880 from the weapon spread, 820 before; 970 with the level cap 50, 8 Dec 2026) | 57-65 | 115 | 0.30 / 0.52 | trot | charge | Bull horn, 2.5% |

  The plan's HP (470, 550, 420, 740) and EXP (46, 53, 64, 88) were set before `monsterExp`; with its EXP the plan's HP made Lv. 20 7% quicker than Lv. 19 and Lv. 21 quicker than Lv. 20 on the yardstick. The HP above is the nearest set (searched in steps of 5 and 10) that keeps every level no quicker than the one before (Lv. 20 within 5%), at most 13% slower, deer < boar < bull and the hawk under the boar.
- **Gaits**: the **deer bounds** (`bound`: 1000 ms hops, in the air 0.6 of each, moving only then and still when it stands, drawn at the hop's height scale with lift up to 1.0 against the monkey's leap of 1.4). The boar and the bull **trot** (the Beaches' gait); the bull's slow speed makes it a plod. A perched hawk **hops** as it wanders; in the low window after a dive it stands still (`flies` keeps `moving` false until `lowUntil`), so it doesn't hop.
- **The bull charges** (`MoveSpec` gains `recoverMs`): in chase within 4.5 it stops and paws for 0.6 s (the crouch-and-shake wind-up and dust puffs at its feet until the rush ends), a lane mark 5 units long and 1.5 wide (radius 0.75), then rushes along it in 450 ms. Unlike the snake's lunge it hurts whoever it runs over: each step, any fighter within 0.75 of the stretch it just covered is hit once (75-86 before armour, knockback 1.8; `m.trampled`, room only), thrown sideways off the lane's line rather than on ahead of it. It stops short of a trunk or the edge, stands winded for 600 ms after (`stunUntil`, a free hit window), and charges again after 5.2 s.
- **The hawk dives** (`MoveSpec` gains `lowMs`; `Monster` gains `aloftSince` and `lowUntil`, sent to phones): it perches and hops about until hit, then takes off (`TAKEOFF_MS` 400, drawn rising to `HAWK_HIGH` 2.2), circles whoever it chases at `ORBIT_RADIUS` 2.4 (from takeoff it waits as long before its first dive as it does between dives, `cooldownMs - lowMs`), and when its cooldown is done and they are within 6 it holds still where it is, up to 6 units from them, for 0.6 s (a ring of radius 1.0 where they stand) and then dives down to the ring in 350 ms: whoever is in the ring is hit (60-68, knockback 0.9). If they fall before it lands, it comes down where it is instead and the ring hurts nobody (CodeRabbit on #804); the dive keeps whom it was aimed at (`Move.chases`, room only), so this holds even when a hit has turned the hawk on someone else by then, and that someone falling doesn't end the dive; the target leaving the room ends it at once (`removeFighter`), so the same person joining again can't keep it going. After a dive that lands it sits on the ground for 3 s (`lowUntil`), where hits stun and push it and its body hurts on touch, and takes off again if whoever it chases is still standing (`lowUntil` is dropped once it has passed); a hit in the low window never keeps it down longer (the takeoff is checked before the stun). A dive cut short sets no `lowUntil`: the hawk takes off again whenever it chases someone still standing, which can be at once. Giving up (8 units off for 5 s) it lands and perches. A cycle is 4.2 s + 0.95 s, 3 s of it in reach (58%).
- **Out of reach** (`outOfReach(m, at)`): from takeoff to landing. Since 8 Dec 2026 (Daniel: a hawk in the air is no longer out of reach; anything whose hitbox overlaps it hits it, with normal damage and stun, and it isn't knocked down; it still doesn't hurt by touch) this only keeps it from hurting by touch: `touches` ignores it, and a late touch report counts only trail samples from while it was on the ground (`Trail.aloft`, `outOfReachThen`). Every attack and skill picks it like any monster at its ground spot: `seenBy` no longer leaves it out (basic attacks, Pierce, Heavy attack, Charge, Fan of Knives, Cleave, Twin Stab, the line shots), Arrow Rain's volleys hit it, and a Twin Claw, Twin Stab, Double Shot or Roll Shot hit on a target that has taken off since the cast lands on it. A hit stuns it as usual, except during the dive itself (a monster mid-move isn't stunned, as before), but never pushes it while it is in the air, or when it was in the air at any point between the hit's rewound time and now (`aloftSinceThen`, CodeRabbit on #804), so nothing slides it when it lands. A hawk stunned in the air holds still where it is (`flies` checks `stunUntil` after the takeoff, so it neither circles nor starts a dive until the stun ends) and stays up; it comes down only from its own dive or giving up. Before 8 Dec, `seenBy` left it out at the hit's rewound time, Arrow Rain skipped it, a targeted class hit on it landed nothing and a shot flew on along its line, and a rewound hit across takeoff hurt without stunning. You can lock it and tap it where it is drawn in the air; a lock on it turns you toward it on both the phone and the room (`headingToLock` in `shared/plains.ts`, used by the room's `faceLock` and the phone alike), and the phone's aims and predicted lunges use every monster, a hawk in the air included (`usePlainsRoom`; only the phone's touch check still leaves it out). A dive the phone keeps past the room's landing update keeps it drawn up until the dive ends, but never past the update that clears it (`smooth.ts`, `blend`), so a cancelled dive comes down there; the phone never knocks back a hawk in the air (`placedFor`). The phone draws it at `hawkHeight` (rising, aloft, hovering and shaking over its ring through the wind-up, coming down through the dive), `hawk-flying.png` (1.3 wide against the perched 0.9) with a quick wing flap and no hop while above the ground, its shadow shrinking with height, its level, HP bar and lock ring going up with it, kept on screen and fading the overlays it flies behind at its drawn height. Not built: the 300 ms ease down when a hawk gives up (it drops at once).
- **The Ruins** (`RUINS`, `MapSpec.shut`, `shutGateAt`): not a map. The Highlands 2 has a shut gate at `BRANCH_GATE` drawn as the portal at 45% with a lock, labelled "The Ruins / Coming soon" (`plains-portal-ruins`), a faded dot on the minimap (`plains-minimap-shut`), and standing on it shows "The Ruins aren't open yet" under the label (`plains-shut-note`). It isn't in `portals`, so nothing counts down; it isn't in `PLAINS_MAPS` or `PLACES`, so no room path, Convex trip, teleport or older-app fallback can reach it. Opening the Ruins later is adding three maps and turning this gate into a portal. The World map shows it as a locked spot (`LOCKED_SPOTS` in `worldMapLayout.ts`): a grey dot with a lock, "Coming soon", a dashed road from The Highlands 2 and its own grey ground, both painted into the island picture since #823 (`worldMapArt.ts` draws the Highlands' hills and rocks and the Ruins' columns and blocks, keeps decor off the Ruins' marks, and `node scripts/world-map-art.mjs` redraws the SVG and PNG); tapping it says "The Ruins aren't open yet." and never asks to teleport (`world-map-spot-ruins`).
- **Pace** (`plainsPace.test.ts` yardstick, minutes a level): Lv. 18 to 20 in The Highlands 1: 23.7, 24.0, 23.3; Lv. 21 to 23 in The Highlands 2: 23.8, 24.3, 26.5; Lv. 24 to 29 in The Highlands 3: 26.6, 27.8, 30.3, 33.1, 37.1, 39.4 (after #806's 25% more monster EXP; before it, 29.7 at Lv. 18 to 49.2 at Lv. 29). Lv. 10 to 30 now takes 8.0 hours (9.8 on main, where Lv. 18 and up hunt in The Forest 3), pinned between 7 and 9. Counting the hawk's reach (its kill takes its swings / 0.583) and 1.5 s a bull kill for stepping out of charges: The Highlands 2 28.1 to 30.4, The Highlands 3 34.4 to 51.7 (49.4 and 51.7 at Lv. 28 and 29, under the hour Q81 allowed). Tune on staging: if hawks feel like a chore, shorten `cooldownMs` or lengthen `lowMs` before touching HP.
- **Quests** (three a signpost, coins +5 a step and a map, Q103): The Highlands 1: Oh deer (10 deer, 5 boars, 35 coins), Tusks and antlers (20 and 10, 40), The hills are alive (32 and 16, 45). The Highlands 2: Boar hunt (10 boars, 5 hawks, 40), Hawkeye (20 and 10, 45), Eyes on the skies (32 and 16, 50). The Highlands 3: Seeing red (10 hawks, 5 bulls, 45), By the horns (20 and 10, 50), Top of the world (32 and 16, 55). EXP from the rebalance's `questBarShare` (#806), no `firstQuestExp`: 1,418 / 1,701 / 2,041 (middle level 19), 1,826 / 2,191 / 2,629 (22), 2,332 / 2,798 / 3,358 (25), each above The Forest 3's 1,093 / 1,312 / 1,574.
- **The World**: the three maps in `PLACES`, `PLACE_TITLES`, every per-place record and `FIELD_PLACES`; World pads (`PORTALS`) The Forest 3 to The Highlands 1 and on. App records: `PLACE_ICONS` (mountain), `PLACE_MARKS` ("map"), `BUILDERS` (`buildGarden`). The World map is 740 wide (The Forest ends at 497; The Highlands from 497 to 740 on its own ground colour): The Highlands 1 and 3 on the top row, 2 on the middle row, the Ruins under 2 on the branch row.
- **Art** (Garden classic through agy, Gemini 4 Neon, one picture a call; `docs/plains/art/`, copied to `assets/images/plains/`): deer, boar, hawk (perched and flying), bull and their defeated poses, the four spoils and the three fields, with nothing that looks solid on the grass (Q90).
- **Older apps** (2.16.x and before): they don't know the ids, so a player saved in the Highlands sees the Garden (`placeFrom`) and never opens a Highlands room; their World map has no Highlands or Ruins. In The Forest 3 an older phone draws no far gate; standing on that spot for 1.5 s, its fighter shows the portal aura and the room sends `portal` to `highlands1`, which the older phone ignores because its own `portalAt` finds no portal there (#750's guard), as with the Beaches' branch gate. The new monster fields and moves are only in Highlands rooms, which older phones never join. Convex: `travel` and `acceptClaim` read the maps from `PLAINS`; no schema change, no new function.
- **Tests**: `shared/plainsHighlands.test.ts` (maps, trees, ladder, gaits, the charge, the dive, out of reach, the wire, the Ruins, quests, spoils); updated `shared/plains.test.ts`, `shared/plainsForest.test.ts`, `shared/plainsPace.test.ts`, `shared/world.test.ts`, `convex/plains.test.ts` (Forest 3 to Highlands walk, teleports from Lv. 18/21/24, Oh deer pays 35 coins and 1,418 EXP), `convex/world.test.ts`, `src/world/plains/worldMapLayout.test.ts`. Web check `plains-highlands` (seeded Lv. 24 Warrior, person 40): the World map with The Highlands and the Ruins, the Ruins notice, a teleport to The Highlands 2 and a walk onto its shut gate, The Highlands 3, and The Highlands 1's near gate walked back into The Forest 3, beside its new far gate. Each trip and leave retries when the room says to slow down (the act bucket holds 3 trips).
- **Schema**: none.

## Mushroom and slime pace (7 Dec 2026, `fix/plains-mushroom-slime-speed`)

Daniel, 7 Dec: "mushrooms shouldn't be as fast, and slime should be same speed and bounce as mushrooms".

- **Mushroom** wanders at `WALK_SPEED * 0.3` and chases at `0.46` (was 0.4 and 0.62, the fastest chaser below the monkey), a little slower than a red snail's chase (0.58) and quicker than a stump's (0.42).
- **Slime** takes the same 0.3 / 0.46 (was 0.36 / 0.55) and the mushroom's `hop` gait (was `bounce`): it moves only in the air and rests on the ground between hops, like the mushroom. The blue slime keeps `bounce` and the horned mushroom keeps its speed.
- Tests: the slime's pace and lift equal the mushroom's frame for frame, the two share speeds, and the mushroom chases slower than a red snail.

## The Beach branches off The Forest 1 (7 Dec 2026, `feat/plains-beach-from-forest`)

Daniel, 7 Dec: "the beach should come out of forest 1, not plains 3". The Beach 1 (Lv. 13-14) and The Beach 2 (Lv. 15-16) are unchanged; only where you reach them moves.

- **The gate** (`BRANCH_GATE`, (3.0, 7.9), the middle of the bottom edge): now the third portal of `forest1` (`PLAINS.forest1.portals` is The Plains 3, The Forest 2, The Beach 1) and gone from `plains3`, which has its two gates again. The Beach 1's near gate leads back to The Forest 1 (you come out 1.7 in from the branch gate, at (2.4, 6.3), clear of it); its far gate still goes on to The Beach 2. Walking from The Plains 3 to The Beach 1 is no longer a walk: Convex's `travel` treats it as a teleport, so it needs Lv. 13 like any jump from the World map.
- **Collisions**: the spot is 13.6 from the near gate, 17.6 from the far gate, 11.0 from the signpost (-7.6, 5.0) and 12.5 from the start, and the nearest Forest 1 tree is 8.1 away ((11.1, 7.3), then (10.9, 5.4) at 8.3), so nothing in `forest1`'s trees, spawns (`spawnSpot` keeps clear of every portal) or signpost covers it. `plainsBeach.test.ts` keeps every tree of The Forest 1, The Plains 3 and both Beaches 2.2 clear of every `GATE_SPOTS` entry and The Forest 1's gate clear of its other gates, signpost and start. On screen it sits where it sat in The Plains 3, as every map shares the bounds and the camera: checked on web as sweep person 43 at 900x700 and 667x375, standing on the gate and just after coming back out beside it, its label clear of the joystick's corner, the attack button, the skill slots and the potion.
- **The World** (`shared/world.ts`, `PORTALS`): The Forest 1 gets the `beach1` pad at (3.2, 3) that The Plains 3 had, and loses nothing; The Beach 1's back pad leads to `forest1`. Every pad still has a pad back. `canTravel` allows The Forest 1 and The Beach 1 both ways and no longer The Plains 3 and The Beach 1.
- **The World map** (`src/world/plains/worldMapLayout.ts`): The Beach 1 sits straight below The Forest 1 (x 322, the branch row), The Beach 2 110 to its right (x 432), and the road to The Beach 1 starts at The Forest 1. The sandy box now runs from x 200 to the board's right edge (520), so The Beach 2's labels stay inside it, and its name moved to the left of both spots (x 238), the one stretch of the row with nothing in it. The layout test still holds every region name, dot, level and "You are here" tag clear of each other, and now also that no road joins The Plains 3 and The Beach 1.
- **Older apps**: two kinds of phone are out there.
  - **2.16.13 and before** do not know the Beach ids. As before, a saved Beach place shows the Garden, their World map has no Beach, and they never open a Beach room. In The Forest 1 they draw no branch gate and their prediction does not know it. Standing on that spot for 1.5 s still shows the rising aura and the room sends `portal` to `beach1`, which they ignore (`usePlainsRoom` acts on a portal event only where its own `portalAt` finds a portal), so they stay in The Forest 1 and the aura repeats while they stand there. They are never sent anywhere they cannot show.
  - **2.16.14 to 2.16.21** (every release since the Beach, up to this one) know the Beach and draw the old gate in The Plains 3. The room no longer has a portal there, so that gate is only a drawing: they can stand on it and nothing happens. In The Forest 1 they draw no gate, so the room's portal event is ignored as above; they reach the Beach from the World map teleport (Lv. 13). From The Beach 1 their near gate is still labelled The Plains 3 on their screen, but the room's event carries `forest1`, their own `portalAt` finds a portal under them, and `travel` accepts `beach1` to `forest1`, so they arrive in The Forest 1 (not stuck, only a wrong label until they update). Nobody is ever left in a map with no way out: The Beach 1's gates both lead somewhere in every version.
  - Convex: no schema change and no new function. A phone's `travel` to `beach1` from The Plains 3 (the old walk) is now refused below Lv. 13 with "Reach Lv. 13 to go to The Beach 1." and the phone stays where it is.
- **Tests**: `shared/plainsBeach.test.ts` (The Forest 1 has the gate and The Plains 3 has none, back path, spot clearances, trees, and the room's portal event on the gate in The Forest 1 and none at the same spot in The Plains 3), `shared/plains.test.ts`, `shared/plainsForest.test.ts` (The Forest 1 has three gates), `shared/world.test.ts` (pads both ways, `canTravel`), `convex/plains.test.ts` (walk The Forest 1 to The Beach 1 and back, The Plains 3 to The Beach 1 refused at Lv. 6), `src/world/plains/worldMapLayout.test.ts`. Web check `plains-beach` now finds no gate in The Plains 3, walks into the gate from The Forest 1, and walks back from The Beach 1, checking you come out nearer the branch gate than the near gate. Its trip to the Garden now reloads `/world` before Leave and again after it: in one page, Leave then Back to the Garden after two portal walks sometimes never left, and the Garden's World map teleport right after leaving a field sometimes never went (locally, and on CI's second of three runs, which starts in The Beach 2). A fresh page does both every time. Not fixed here; it looks like an app bug worth its own look.
- **Schema**: none.

## Partial charges and Pierce safety (7 Dec 2026, `feat/plains-partial-charge`)

Daniel, 7 Dec: "for halfcomplete charges of skills, just do the skills but it does less damage and does less distance (wherever you charged up until), but there is still a minimum threshold. also for pierce, it seems to still hurt you if the mob is at the edge of the pierce, I want throughout the duration of the pierce to make you invincible for that time being with a little leeway after as well".

What letting go early did before: Pierce cancelled below 0.6 s (its full charge) and fired at full strength after it; Twin Stab cancelled below 0.35 s (its full charge too); Cleave, Group Heal and Arrow Rain already fired from 0.3 s, sized from zero hold rather than from the minimum. Heavy attack doesn't charge.

- **One rule for every hold-to-charge skill**: below the minimum hold nothing fires and no cooldown is spent. From the minimum to the full charge the skill's size and damage grow in a straight line from its floor (at the minimum) to full (at `fullMs`). `chargeGrowth` now counts from `minHoldMs`.
- **Pierce**: minimum hold 0.3 s (`PIERCE_MIN_HOLD_MS`), full at 0.6 s (`PIERCE_CHARGE_MS`, unchanged). Floors 40% of the distance (`PIERCE_SMALLEST`: 1.6 of 4 units) and 40% of the damage (`PIERCE_WEAKEST`: 72% at skill Lv. 3, against 180% full). Half a charge (0.45 s) lunges 2.8 units for 126%. The lunge keeps its speed, so a shorter one is over sooner, and a snail past the shorter reach isn't hit.
- **Cleave**: 0.3 s to 1.2 s, reach 1.8 to 2.8 (rank 1), damage 60% to 100% (its `smallest` and `weakest`). **Group Heal**: 0.3 s to 1.5 s, radius 1.2 to 2.5, healing 40% to 100%. **Arrow Rain**: 0.3 s to 1.5 s, 2 to 6 volleys; the circle and each volley's damage don't change. **Twin Stab**: its minimum hold equals its full charge (0.35 s), so it has no partial range and is unchanged.
- **The hold reaches the room**: a release now carries `heldMs`, the phone's own hold, rounded. The room uses it, but no more than its own measure from charge to release plus 150 ms (`CHARGE_SLACK_MS`), so a phone can't claim a full charge it didn't hold. The phone works out the lunge, the target and the safe window from the same number, so both agree.
- **Older phones (2.16.x before this update)** send no `heldMs`. The room then does what it did: Pierce needs 0.6 s and fires full; Cleave, Group Heal and Arrow Rain are sized by the old curve from the room's own measure (`legacyGrowthHold`).
- **The charge indicator** shows what you'd get on release: Pierce's aim arrow grows to the 1.6-unit floor by 0.3 s, then to 4 units at 0.6 s. Cleave's arc and Group Heal's circle follow the new curve. Arrow Rain's ring stays small until 0.3 s.
- **Pierce safety**: nothing hurts you from the moment Pierce is released until its lunge would end, plus 250 ms (`PIERCE_SAFE_LEEWAY_MS`): touch, a late touch report, a coconut, a snake's lunge, a boss's stomp. The lunge time is the charge's reach at the lunge's speed (260 ms full, 104 ms at the floor), even when a snail stops it short, so the room and the phone agree without needing the same target. The room stores it as the fighter's `safe` window, the one Dodge uses, which every damage path already checks.
- **Why the edge still hurt**: Pierce stops 0.55 units short of its target, inside touch range (0.7), and the target's knockback waits until the lunge ends. The shield ended at the same moment, so the next room step (or the phone's touch report) counted the bump. A snail just past the lunge's reach, never targeted, did the same. The leeway lets the target slide away, and gives you a moment to step off one you weren't aimed at.
- **Twin Stab and Dodge** are unchanged: Twin Stab keeps its own 260 ms lunge shield (`piercing`, `lungingAt`), and Dodge its `safe` window by rank. A classed fighter can't cast beginner skills (`castLevelOf`), so the shared `safe` window never holds both.
- Tests: `shared/plainsPartialCharge.test.ts` (scaling and thresholds per skill, the sent and capped hold, old phones, damage-free lunge and leeway against an edge snail, a late report and a coconut, damage after the leeway, Twin Stab untouched); `predict.test.ts` and `thrust.test.ts` for the phone's window and aim. The web check `plains-pierce-charge` signs in as sweep person 42 (a fresh beginner), learns Pierce if needed, turns to a way no snail blocks, holds Q for 0.7 s (a full 4-unit lunge) and then about 0.36 s the other way back, and checks the brief lunge is as long as its hold gives (about 2.2 units) and that the room leaves you where the phone's lunge ended both times.

## Room deltas, the lead and the battery saver's field (7 Dec 2026, `perf/plains-room-deltas`)

From the retro on #796 to #805 (`docs/retros/2026-12-07-plains-prs-796-805.md`).

- **Changes only on the wire.** A phone that says `delta: true` in its hello gets each state's fighters and monsters as the fields that changed since the last state it was sent, with `-` naming fields an entity lost (`shared/plainsDelta.ts`); profile fields (`name`, `look`, `gear`, `job`) pass through as before. States like that carry `d: 1`; the phone rebuilds them (`roomWire.ts`). A new socket starts whole. Older apps never ask and keep getting whole states. A send that throws closes that socket with 1011 and drops the player once the step is done (`sendOrDrop`), so the phone reconnects whole rather than running a state behind.
- **The lead.** The phone asks the room to land a swing `lead` early: the 4th fastest of its last five round trips plus two steps (`leadOf`, `earlyHits.ts`), never more than its rewind and never more than `MAX_LEAD_MS`. Its own Fan of Knives and Cleave hits wait for the skill's first hit frame (`firstHitMs`), as the Heavy attack's do; lunges keep their own hold.
- **The field under the battery saver.** With the World's Motion setting on "saver", or on "auto" with the system's Reduce Motion on, the field is drawn at most 30 times a second (`SAVER_FRAMES`), and the clouds, plant sway, butterflies and the signpost's mark hold still; the birds aren't drawn. Monsters, players and hits still animate. Daniel, 7 Dec 2026, asked whether players who only turned on Reduce Motion should get this: "keep it".
- **Cheaper fighters.** A fighter's worn and weapon looks are the same objects frame to frame (`gearedLook` memoised, `weaponLook` cached), and a fighter only blinking after a hit redraws once a blink, 10 times a second (`artClock.ts`).

## Chat bubbles, reactions and the Settings tabs as built (7 Dec 2026, `feat/plains-chat-reactions-tabs`)

Daniel, 7 Dec 2026: "show messages on top of people even in the plains and allow reactions with a button at the top as well by having a reactions dialog that pops up, and putting skills, quests and settings inside the settings button in tabs".

- **Chat over fighters**: a line said in a map shows over the speaker's fighter in the World's own speech bubble (`Tag` from `Person.tsx`, drawn without its name pill since the fighter has one), for `BUBBLE_MS` with the World's fade in and out (`bubbleFade`, moved to `talk.ts` so both share it). It sits just above the fighter's name and HP bar, over the scenery, and is kept on screen sideways like the World's; a fighter off screen shows none, so no bubble floats at the edge (Greptile on #817). Under the battery saver it holds still. Muted people's lines don't show, as in the Garden. No typing dots in a map.
- **Where the line comes from**: Convex, not the room. Chat in a map already went through `world.say` and every phone in the map already reads the World roster for that room, so the bubble needs only to know which fighter is which World member. `joinFor` and `admitFor` now return the member (`member`), the room keeps it on the player and sends it with the profile (`Profile.member`, a `PROFILE_KEYS` field, so a changes-only phone gets it once like the name). The phone matches a fighter to a roster row by it (`talkerOf`); your own fighter is matched by `isMe`. Nothing new is said per message or per frame, and combat still never calls Convex.
- **Reactions**: a Reactions button (a smiley) in the top row opens a small dialog under it with all 12 World emotes in a 4 by 3 grid. Picking one closes it and calls the same `world.act` the World's emote tray uses (its rate limit and refusals are unchanged), so everyone in the map sees the icon rise over your fighter for `EMOTE_MS`, as over a person in the Garden. Only the icon plays: a fighter's face and arms stay as they are while holding a weapon. An emote sent from the chat bar's tray in a map shows the same way.
- **One Settings button**: the separate Skills and Quests buttons are gone. Settings opens one card with a Skills, Quests, Settings tab row (`MenuTabs`); it opens on Settings. The Skills and Quests tabs are the Skills card and the Quest card with the tab row in place of their title, so their buttons, confirm dialog, claim rules and test ids (`plains-skills-card`, `plains-skills-close`, `quest-card`, `quest-card-close`) are unchanged; the Settings tab keeps `plains-settings-card` and `plains-settings-done` and gains a close button. Unspent skill points badge the Settings button (`plains-skills-badge`) and the Skills tab. Tapping a signpost still opens that map's quests on their own, without tabs. The top row is four buttons (Chat, Reactions, Settings, Leave), so `TOP_BUTTONS` is 4.
- **Older apps**: `member` is a new profile field, so the room sends it only to phones that support `chat` (`PlainsCapability`, `CHAT_MIN_APP_VERSION`, 2.16.20); older phones and phones that send no version get profiles without it, as before. The gate is the version this branch ran as, so a 2.16.20 phone from before this change may get the field; its `withProfiles` drops fields it doesn't know. A room whose Convex hasn't deployed this sends no member, and the fighter simply shows no bubble.
- **Web check**: `plains-chat-reactions` takes two seeded players (`CHAT_PEOPLE`, persons 46 and 47) into The Plains 1. One says a line and picks Cheer from the dialog; the other sees both over that fighter (`plains-talk-other`), and the speaker sees them over their own (`plains-talk-me`). Then it opens Settings and walks the three tabs. `plains-pierce-charge` now reaches the Skills card through Settings and its Skills tab.

## The Settings panel redesign (8 Dec 2026, `feat/plains-menu-tabs`)

Daniel, 8 Dec: the panel the Settings button opens "looks bad"; make the tab bar, frame, Skills, Quests and Settings tabs polished, consistent and less text-heavy, and group quests by map with the latest map at the top.

- **One frame**: `MenuPanel` (in `MenuPanel.tsx`) draws the scrim, the card and a dark header with the tab bar and a close button, for all three tabs. The card keeps one top edge and width on every tab, so switching tabs doesn't move the tab bar; its height follows the tab, up to 640. The standalone Skills card (the Garden's World menu) and the signpost's Quest card use the same `PanelFrame` with a title in place of the tabs. The frame sizes itself from its own layout, and inside the Plains it keeps clear of the safe area as the field turns it (`PanelInsets`, the turned insets from `useSideways`): on a phone drawn turned, the notch and home bar are taken from the card's width, not its short height. The skill board scrolls when it is taller than the card. Test ids are unchanged except `plains-settings-done`, which is gone: the close button is the way out.
- **Tab bar** (`MenuTabs`): icon and label segments on the skill board's dark green. Skill points to spend and quests ready to claim show as terracotta counts on the tab icons (`plains-tab-skills-badge`, `plains-tab-quests-badge`).
- **Quests tab** (`QuestsTab`, `questMaps.ts`): one group per map that has quests, from The Highlands 3 down to The Plains 1. Each header shows the map's number on its field's colour (a lock above your level), its title and recommended levels, a count of quests ready to claim, and done/total. The map you're on starts open, scrolled into view and marked Here (if you're on none, the furthest map at or under your level); the rest start closed and open on a tap. Quests you haven't taken show their monsters as chips with Accept beside them.
- **Settings tab** (`SettingsTab`): Small minimap and Auto-lock on hit as icon rows with switches drawn for the cream card, and Edit HUD as its own row. In landscape the two cards stay in one centred column.
- **Web check**: `plains-quest-maps` takes `KIT_PERSON` (person 77) to The Forest 1 and checks the map order, which maps start open, the scroll, the Here mark, the ready badge, and opening and closing a map, in portrait and landscape.

## Parties as built (7 Dec 2026, `feat/plains-party`)

Daniel's decisions, 7 Dec: parties of up to 4; EXP and drops shared only with members on the same map at the kill, no proximity or activity rule; damage dealers split 85% of the monster's EXP by damage and every other member on the map gets 35%; every member on the map gets each spoil; invite and ask to join by tapping a player, with an Accept / Decline prompt that times out after 30 s; a party lasts across maps and survives a reconnect for 5 minutes; the longest-standing member leads when the leader goes; the leader kicks, anyone leaves, a party of one disbands; party kills count toward every member's quest; a party panel under the HP bar and coloured name tags; 2.16.x apps can't be invited, see no party controls and get solo EXP.

- **Where a party lives**: Convex, in `plainsParties` (the leader) and `plainsPartyMembers` (one row per member: user id, email, `since`, `goneAt`). The rules are pure functions in `shared/plainsParty.ts` (`rosterWith`, `rosterWithout`, `partyExp`, `partyMates`), so the room, Convex and the tests share them.
- **Asking goes through the room**, since both players are on the same map and the room knows each phone's app version. `party-ask` (kind `invite` or `join`) reaches the tapped player as `party-asked`; `party-answer` accepts or declines. The room refuses at once, as `party-answered` with a reason, when the other side is gone, on an older app, already asked, already in a party, or the party is full. An ask closes after `PARTY_ASK_MS` (30 s) on both phones, or when either player leaves the room. On accept the room asks Convex (`/plains/party`, op `join`, host and guest): an invite's host is the asker, an ask to join's host is the tapped player.
- **Kick and leave** are plain mutations (`plainsParty.kick`, leader only; `plainsParty.leave`). The panel reads `plainsParty.mine`. When that query changes, the phone sends `party` and the room reads the member's party again (`/plains/party`, op `of`), at most once a second. The room also gets each player's party with the profile at admission.
- **Mates** are players in the same room whose party views name the same party and list each other (`matesIn`), so a kicked phone that never refreshes can't keep sharing. "The same map" means the same room copy: travelling to a Plains map puts you in a party member's World room for it when it has space (`partyRoomOn`), so you land in their copy.
- **EXP** (`partyExp`): a dealer with a mate on the map gets 85% of the monster's EXP times their share of the damage; a dealer with none keeps the whole share, as before. Each mate who dealt nothing gets 35% (rounded, at least 1). Damage from someone who can't be paid still goes to the top dealer. A green snail (4 EXP) in a party of two gives its killer 3 and the mate 1. Shares go on the kill event, so `pendingAfter` counts the kill for the mate's save, and Convex moves the mate's quests on with it (`questsAfterKills`).
- **Drops**: when a spoil drops, the top dealer and each of their mates on the map get one. Gear drops (the map's gear drop and the Giant Snail's) are shared the same way: one roll, and everyone gets the same item. Daniel's rule named spoils; gear was the one call made here. *Changed 8 Dec ("Monsters drop gear around their level", below): a normal kill's gear goes to the killer, not the top dealer, and each mate gets a piece picked for their own class.*
- **Claim ceilings**: a save carries `party`, the largest party (mates on the map plus you) since the last save. Convex lets kill credit build that many times faster (at most 4), so a mate's shared kills aren't cut. The EXP per kill ceiling is unchanged: no share is more than a whole kill.
- **Reconnects**: leaving the World (`removeMember`: leave, sweep, rejoin) stamps `goneAt` and schedules `dropGone` 5 minutes on (`PARTY_RECONNECT_MS`); joining the World again clears it. Dropping out hands the lead on like leaving.
- **On the wire**: a fighter's `party` (the party id) and `partyable` ride with its profile, so they are in `PROFILE_KEYS` (`shared/plainsDelta.ts`): a phone on deltas takes them only with a profile, and a profile without them clears them.
- **Older apps**: the capability `party` starts at 2.17.0 (`PARTY_MIN_APP_VERSION`), so this ships as a minor release. A phone with this update also sends `party: true` in its hello, since a build from the branch still reports 2.16.18 until the release numbers it; released 2.16 apps never send it. A 2.16 phone's fighter has no party in the room (solo EXP even with a party saved), is never sent a party message, and shows no `partyable` flag, so newer phones say its app needs an update.
- **The phone**: the fighter card gets Invite to party, Ask to join, or a note (in your party, in another party, full, needs an update). The ask shows as a card with Accept, Decline and the seconds left. The panel sits under the HP and EXP bars, which move up by its height; same-room members show live HP and level, others what Convex last saved, dimmed. Tapping it opens the party card: where each member is, Kick for the leader, Leave. Mates' name tags are blue on a light pill. Tapping a name tag now opens the player too.
- Tests: `shared/plainsParty.test.ts` (roster, EXP split, mates, kill events, drops, claim ceilings, room asks, timeouts, refusals, refresh, old apps) and `convex/plainsParty.test.ts` (invite through a room into Convex, 4-member cap, leader handoff, disband, kick, the 5-minute window both ways, a party kill's saves and quest progress, a 2.16 phone playing solo, landing in a mate's copy). The web check `plains-party` signs in sweep persons 48, 49 and 50 (`PARTY_PEOPLE`, seeded at Lv. 7 so the snails don't beat them mid-check): 48 invites 49 by tapping their name tag, 50 asks to join, 48 kicks 50 (49 sees no Kick), and 49 leaves, disbanding the party.

## Slower ranged basics, damage-scaled knockback, longer cooldowns (7 Dec 2026, `fix/plains-ranged-basics-slower`)

Daniel, 7 Dec: "mage/archer still allows too much knockback and attacks still too fast, make them attack slower so mobs can actually get closer (albeit slower than usual) even if the mage/archer is holding the attack constantly". Then: "actually, the current knockback isn't too bad, the knockback should increase depending on how higher of a level/damage you are doing to the mob (each mob has a damage spectrum of what % of its health is actually counted as should be more of a knockback) than the mob and be lower for mobs that are higher lvl than you". And: "all skills should have higher cooldown in general".

- **Basics** (`JOB_BASICS`): the Mage swings every 1.4 s (was 1.05 s) at 135% damage (was 100%) with a 0.4 s stun (was 0.6 s); the Archer every 1.7 s (was 1.3 s) at 130% (was 100%) with a 0.45 s stun (was 0.75 s). Their base knockback stays 0.15 and the wind-up (`hitAtMs`) is unchanged. The higher share keeps damage a second near where it was.
- **Cooldowns**: `COOLDOWN_SCALE = 1.3` in `plainsSkills.ts`. `cooldownOf` (beginner skills) and `jobCooldownOf` (class skills) both go through `longerCooldown`, which multiplies by it and rounds to 100 ms. Heavy 8 / 7 / 6 s is now 10.4 / 9.1 / 7.8 s, Dash 10 / 8 / 6 s is 13 / 10.4 / 7.8 s, Pierce 12 / 11 / 10 s is 15.6 / 14.3 / 13 s; the class skill table above lists the new class cooldowns. Escapes too: Dodge 2.6 s to 2 s (3 s to 2 s since Daniel's 9 Dec ask), Blink and Roll Shot 10.4 s to 6.9 s. After rounding, some adjacent class ranks near rank 10 share a cooldown, so the test asks for "never longer" a rank and "shorter" from rank 1 to 10.
- **Closing pace**, the share of its chase speed a monster still gains on a Lv. 15 Mage or Archer holding attack on it from just inside reach (4 s, green snail, stump and horned mushroom, locked on):

  | | Before | After | Pinned |
  | --- | --- | --- | --- |
  | Basic only | 0.23 to 0.35 | 0.48 to 0.65 | 0.45 to 0.85 |
  | Every damaging skill, rank 1 or 10 | 0.24 to 0.57 | 0.37 to 0.62 | 0.3 to 0.8 |

  A chasing slime starting just inside reach closes to 1.2 units in 2.85 s when nobody attacks it from the Mage's reach; with a Mage holding attack it took 10.7 s before and 5.2 s now (1.82x). From the Archer's reach: 4.2 s free, 10.95 s before and 7.2 s now (1.71x). The test "a Mage or an Archer holding attack" pins 1.3x to 2.2x. A Warrior or Rogue still holds a monster where it is.
- **Damage a second** (`sustainedDps`, ranks 1 / 5 / 10): Mage 1.107 / 1.177 / 1.302 to 1.082 / 1.135 / 1.230, Archer 1.049 / 1.168 / 1.383 to 0.982 / 1.074 / 1.240, Rogue 2.019 / 2.118 / 2.298 to 2.005 / 2.082 / 2.221, Warrior 1.459 / 1.565 / 1.750 to 1.437 / 1.520 / 1.663. Rogue > Warrior > Archer and Mage by 15% still holds.
- **Levelling pace**: the model in `plainsPace.test.ts` lands one roll a second from Lv. 10 with no skills, so neither the slower basics nor the cooldowns move it (Lv. 1 to 10 about 53 minutes, Lv. 10 to 30 about 9.8 hours). Real play from Lv. 10 is a little slower for ranged classes: they kill 2% to 10% slower by `sustainedDps` (the Archer at rank 10 most), less once walking between monsters is counted.
- **Older apps (2.16.19 and before)** keep their own copy of the numbers; the room is authoritative for all of them. Cooldowns are worked out on the phone (`castCooldownOf` in `usePlainsRoom`), not sent: an old phone lights a ring up to 30% early, and a press in that gap gets a `fizzle` (a local Dash, Blink or roll snaps back to where the room has you), after which the ring shows ready again. Its basic swings start every 1.05 or 1.3 s while the room swings every 1.2 or 1.5 s, and only the room's hits show damage, a flash and a push, so some local swings show nothing. Its push guess is unscaled, so a hit's slide on screen can be off by the factor below until the monster's next state places it.

### Ranged basics a little faster (7 Dec 2026, `feat/ranged-basic-speed`)

Daniel, 7 Dec: "mage and archer should attack a little faster with basic attack, but not as fast as previous". The Mage now swings every 1.2 s (was 1.4 s, 1.05 s before that) and the Archer every 1.5 s (was 1.7 s, 1.3 s before that), halfway back. Damage per hit drops in step (Mage 135% to 116%, Archer 130% to 115%), so damage a second stays where the slower round put it (Daniel's earlier "maybe a bit weaker"). The stun drops in step too (Mage 0.4 s to 0.34 s, Archer 0.45 s to 0.4 s), so a monster spends the same share of time stunned and still closes in at the pace `plainsJobSkills.test.ts` pins. The wind-up and the base knockback are unchanged.

### Knockback scale (`knockScale`)

Every push a player's hit gives a monster, basic or skill, beginner or classed, is the hit's base push times `knockScale(fighterLevel, kind, damage)` in `shared/plains.ts`:

- `byDamage = clamp(0.5 + 3 * damage / MONSTERS[kind].hp, 0.5, 1.5)`. It reads the monster's full HP from its spec, not what's left. A hit worth a sixth of the monster's HP is neutral (1x), a third or more pushes 1.5x, a tiny hit half.
- `byLevel = clamp(1 + 0.06 * (fighterLevel - MONSTERS[kind].level), 0.4, 1.4)`. Each level you're above the monster adds 6%, each level below takes 6% off, down to 0.4x at 10 levels under.
- The factor is `byDamage * byLevel`, so 0.2x to 2.1x. `scaledPush` multiplies distance and speed together, so a slide still lasts `KNOCK_MS` and the hit-stop wait is unchanged. A stomping boss or a monster mid-move still takes no push, as before.
- **Twin Stab** caps the factor at 1x: its second stab checks a fixed 1.5-unit reach 150 ms after the first, and a bigger first push slid a surviving monster out of it (Greptile on #815: a Lv. 20 Rogue's dagger on a Stump 2.5 ahead and 0.6 aside). A weak stab still pushes less.
- Examples: a Lv. 1 beginner's 6 on a green snail (24 HP, Lv. 1) is 1.25x; a Lv. 15 Mage's 25 on a horned mushroom (250 HP, Lv. 12) is 0.8 * 1.18 = 0.94x; a Lv. 10 player's hit on a Lv. 16 lobster is at most 1.5 * 0.64 = 0.96x.
- **Phone and room agree**: the room's `strike` and the phone's `land` in `usePlainsRoom` both call `hitPush(aimed, level, kind, damage)`, the phone with the damage on the room's `hit` event and its own level from the same state. `plains.test.ts` checks the room's push equals `hitPush` of the same hit.

## Class weapon lock and the class advancement notice as built (7 Dec 2026, `feat/plains-class-lock-notice`)

Daniel, 7 Dec 2026: "don't allow buying class weapons that you are not of", "show a notice to go back to the garden for class advancement when you hit lvl 10 that is up until you accept a quest for class advancement" and "in the class advancement say to talk to different people based on which class you wanna be".

- **Buying.** `plains.buyGear` refuses a class weapon whose `job` isn't the buyer's (`classLockOf` in `shared/plainsGear.ts`), with "Only Archers can buy the apprentice bow." and no coins taken. A beginner (no job) can buy no class weapon. Gear with no `job` is unchanged. The rule is Convex's, so every app, old ones included, gets it; older apps still show a Buy button and get the error in the shop's error bar.
- **Wilfred's Swords tab.** A class weapon for another class shows "Archers only" (`classOnlyLabel`, `wilfred-locked-<id>`) in place of Buy. The price stays. The Equip button's refusal on owned off-class weapons, in the shop and the Bag, now reads the same ("Mages only", was "Mage only").
- **Equipping** already refused another class's weapon (`canEquip`, "Only Mages can equip that.") and still does.
- **Off-class weapons already owned stay.** Nothing is deleted or refunded: someone who bought one before this (any beginner could) or who kept their old class's weapon after a class reset still has it in the Bag, can't equip it (a worn one already falls back to the Starter sword in `equippedFor`), and can sell it to Wilfred for half its price as before.
- **The notice** (`shared/plainsClassNotice.ts`, `src/world/plains/ClassNotice.tsx`) shows while `classNoticeDue`: Lv. 10 or more, no job, no `classQuest.accepted` copy and no `classQuest.doneAt`. It goes the moment any trainer's copy is accepted or a class is chosen. A player who reset their class (`doneAt` kept) doesn't get it: every trainer already shows them the "?" mark and they can choose straight away.
  - In the fields: "Lv. 10: go back to the Garden for class advancement", centred over the HP bar's width, `NOTICE_GAP` above the bars (and above the party panel when in a party). `noticeSpan` in `hudLayout.ts` narrows it away from any skill ring, the potion slot or the attack button in its band, wherever the HUD editor put them; at 667x375 the lifted potion slot trims its right edge. Hidden while editing the HUD. The level is the room's, so it appears the moment you reach Lv. 10.
  - In the Garden and the Café: "Lv. 10: class advancement", above the chat bar, hidden while typing, decorating or at a table.
  - Both list the trainers in two columns by place: Garden (Archer: Josh Kim, Rogue: Wilfred Teh) and Café (Warrior: Josh Quek, Mage: Sijin Yang), from `CLASS_TRAINERS`, which `convex/plains.ts` now uses for `atJobNpc` too. Screen readers get one sentence naming who to talk to for each class.
- **Nothing on the wire changes**: the room protocol, schema and old-app capability gates are untouched.
- Tests: `shared/plainsGear.test.ts`, `shared/plainsClassNotice.test.ts`, `src/world/plains/hudLayout.test.ts`, `convex/plainsClassQuest.test.ts` (a beginner and a Rogue are refused with no charge, an owned off-class weapon stays, won't equip and sells). Web check `plains-class-notice` signs in sweep person 56 (Lv. 10 beginner): the Garden's notice, Wilfred's four locked apprentice weapons, then The Plains 1's notice at 900x700 and 667x375 clear of the HUD's buttons, bars, minimap and rings; then person 57 (Lv. 10, Archer quest accepted) sees no notice.
## Other players' level ups and the World map's counts (7 Dec 2026, `feat/plains-others-levelups`)

Daniel, 7 Dec: "show other players' level-ups" in the Plains, and "a player count on each map in the World map".

- **Other players' level ups were already drawn.** The room has sent its `level` event to everyone in the map room since the level-up burst went in (PR 5, "Level up" above), and `effectsOf` turns it into the same `levelup` effect, drawn by `LevelUpBurst` over whichever fighter levelled: you or anyone in `view.others`. The web check `plains-others-level-up` passed against `main` before any app change here: a Lv. 1 fighter one kill short of Lv. 2 (`LEVEL_UP_PEOPLE`, seeded at `ONE_KILL_TO_LV2` EXP) beats a snail, and the watcher (`LEVEL_UP_WATCHER`) sees "Level up!" and "Lv. 2" over them, once. So this PR changes nothing in the room or the phone for it; it adds the check, so a change that loses other players' bursts fails, and a unit test that a `level` event for another fighter makes a burst.
- **Only a real level change bursts.** The event comes from the room when it raises a fighter's level (`award` on a kill, a save that raises it, a quest claim), never from a join: someone who arrives at a higher level is sent with their level and no event. The check waits 90 frames after the leveller appears and fails on any burst for them.
- **Party mates** (#814) get theirs the same way: a kill's EXP shares go through the same `exp` record and `award`, so a mate who levels from a share bursts for everyone in the room (`plainsParty.test.ts`, "a mate who levels from their share").
- **World map counts.** Each spot on the World map (the Garden and every map) has a small badge on its dot, a person and a number, when anyone is there; nothing at zero. The number is `world.places`, the per-place sum of the World rooms' `memberCount` that the Garden's portal badges already read: one subscription the World holds open anyway (in the Garden and in a map), rerun by Convex only when someone joins, leaves or travels. No new query, no polling and no read per frame. The count is everyone on the map, you included (your own map shows at least 1). Someone who closes the app without leaving is counted until the presence sweep takes them out (`PRESENCE_TTL_MS`, 90 s). The spot's screen-reader label says "N here". The web check `world-map-counts` follows a player into The Plains 2 and out again from another player's map, and opens the map from The Plains 2's minimap.

## The World map drawn as a world, and zoom (7 Dec 2026, `feat/world-map-redesign`)

Daniel, 7 Dec: "update the world map so that I can zoom out, and also add little elements to make the UI of the world map look a lot nicer than just a blank color sheet with circles. Make the borders of each area not just straight edges, to make it seem more like an actual world."

- **One picture, drawn once.** The board is a single PNG (`assets/images/plains/world-map.png`, 3x the board) under the same Views as before: the spots, their names, levels, counts, locks and "You are here". The PNG is rasterised from an SVG that `worldMapArt.ts` builds from `worldMapLayout.ts` (`node scripts/world-map-art.mjs` writes both; the SVG is kept at `docs/plains/art/world-map.svg`). No react-native-svg and no Skia (Skia is native only), no new native code, and nothing animates: the map costs one image draw however long it stays open, battery saver or not. A unit test fails when the layout changes without the art being redrawn.
- **The art.** A wobbly coast round the whole board with a sea, foam and waves; a bay cut out by the Beach. Region borders are smoothed, noisy curves (seeded, so the same every run) with a dashed edge instead of straight lines. Each region gets its own decor in the app's flat style: bushes, tufts and flowers on the Plains, round trees, pines and mushrooms in the Forest, palms, shells and sand flecks on the Beach, hills and rocks for the Highlands and columns and blocks for the Ruins, ready for when those regions are in the layout. The roads are curved, the Garden sits in a hedge ring, and the sea has a compass and a few clouds. Decor is placed by rejection sampling, kept on land, in its own region and clear of every spot's marks and region title (`keepOut`), and that is unit tested.
- **The camera.** `worldMapView.ts` holds the pure camera: `{ scale, x, y }`, one scale for both axes (the old stretch to fill the window is gone). The window keeps the size it had. The map opens at the old framing (scale from `worldMapZoom`) centred on where you are. It zooms out to the whole map (`fitScale`, never below 0.5, enough for a window about 310 pt wide; below 0.6 the region names hide, as there is no room for them at 10 px) and in to 2x (or twice the opening scale on a large screen). A board smaller than the window is centred with sea round it.
- **Controls.** Pinch (gesture handler `Gesture.Pinch` with `Gesture.Pan`, simultaneous) zooms round the fingers and a one-finger drag pans. Zoom in, Zoom out and "Show the whole map" buttons sit bottom right on every platform, off at their limits. The buttons zoom round "You are here" when it is in view and nudge the camera so the tag stays in the window. On web a trackpad pinch (ctrl + wheel) zooms round the pointer and a plain wheel pans. A tap that ends a drag within 250 ms is ignored, so a pan that starts on a spot doesn't teleport.
- **Detail tiers.** At scale 0.9 and up the marks grow with the board. Below it the map is "compact": marks at 0.75, names shortened ("1", "Garden"), no level line, "You are here" becomes an accent ring on the dot, and a locked map shows a red lock in its dot. Text never drops under 10 px, region names included (compact region names drop their letter spacing to stay narrow, and the Beach's name sits at x 232). A unit test sweeps 40 scales and checks no spot's dot, badge, labels or tag overlaps another's, or a region title. Each spot's `Pressable` is only as big as its dot and names (inside a `box-none` wrapper that centres it), and a test checks no spot's touch area lies over the dot or names of a spot drawn under it, so a tap always picks the spot it lands on. The Garden's count badge moved to the left of its dot, where it no longer touched The Plains 1's name.
- **Checks.** Web check `world-map-zoom` (person 64, `MAP_ZOOM_PERSON`, Lv. 7) opens at today's framing, zooms to the whole map, checks text sizes, the Garden's count and The Forest 1's lock, taps a map to teleport and a locked one for its notice, zooms back in round you, pans by dragging without teleporting, and zooms with ctrl + wheel. `world-map-counts` also checks the counts survive a zoom. Pinch was driven by hand on the iOS Simulator, in the Garden and from The Plains 1's minimap with the field turned.

## The World map as one square island (13 Dec 2026, `feat/plains-world-map`)

Daniel, 13 Dec: "can you also make the map not just horizontal mostly but more a square where the areas curve around or spread out more normally like a real map", and of the drawing: "world map is good to build". The drawing and the reasons for each spot are in `docs/plains/plans/map-layouts.md`, "The World map". It replaces the strip of rows described above and in each area's own section; the camera, controls and detail tiers are as they were except where noted here.

- **The layout** (`worldMapLayout.ts`): 810 by 765, with the plan's 22 spots. A region is the list of its places and where its name goes, no longer a band between two x values. The Garden and The Outpost are areas of their own (hedge green, and tan with tents and a campfire); each has one place, so no second name.
- **The art** (`worldMapArt.ts`): the island is everywhere within 84 of a spot or road, eased along the board's edge, and each bit of it belongs to the area whose spots and roads are nearest. One seeded noise bends the coast and the borders together; `trace` follows the outlines on a 6-unit grid. The plan's picture left bare sand between the areas; here they meet at their borders, and the sand is a rim round the coast. Decor knows how high it stands (`TALL`), so a tree's top no longer covers a road or a name below it. A new area is a new region with its spots, and a rerun of `node scripts/world-map-art.mjs`.
- **The whole map on a phone.** The plan put the zoom floor at 0.4, but the window on a 375-point-high phone is 267 high and needs 0.349, so the floor is 0.345. Marks would touch there at 0.75, so below 0.43 they shrink with the board (a dot is 17 px on the smallest phone); text stays 10 px. In the compact view the count sits level with its dot, not above it. Every area is named there too, at its own spot (`farTitleAt`) as a plain 10 px word, since a label with paper behind it would touch the marks inland.
- **Tests**: the 40-scale sweep runs to the new floor with no marks touching; the whole board fits every iPhone's window held sideways; every area's name is clear of every mark; the coast leaves sea along every edge.

## A fence along the top of every map (7 Dec 2026, `feat/plains-top-fence`)

Daniel, 7 Dec: "make the top of the area maps not full of trees, but just a fence and don't allow mobs and players to go to the blue sky area (it currently does)".

- **Where the sky starts.** Each field picture (1376 by 768, stretched over `MAP_ART`) has a horizon: row 90 in The Plains 1 and 2 (z -9.47), row 121 in The Plains 3, the forests and the beaches (z -8.6). The old top bound was z -9.2, so in all but two maps your feet could stand 0.6 units into the sky, and your body was drawn over it on every map.
- **The bound** (`shared/plains.ts`): `FIELD_TOP = -8` is the map's top (`MAP_BOUNDS.minZ`, was -9.2), and the fence stands at `FENCE_Z = -8.5`, half a unit behind it and in front of every horizon. Everything that moves goes through `inMap`/`inBounds`, so one number covers the room and the phone alike: walking and tap-to-walk (`walkStep`, `moveToward`), knockback and every skill push (`slideStep`, `pushEnd`: Dash, Pierce, Blink, Charge, Dodge, Roll Shot), the phone's prediction and corrections (`predict.ts`), monster wander targets, chases, a lunge's lane (`reachInMap`) and a throw's landing, and spawns (`spawnSpot` picks from `minZ + 1` down). One shared constant rather than a line per map: The Plains 1 and 2 keep a strip of grass behind the fence.
- **Trees.** Every top-band trunk (`z <= -7.2`) is gone, including the forests' second row; the side rows stay as they were. `edgeOf` only knows left and right now, so each side keeps its kinds in the same order. Tree ids are renumbered (`<map>-<index>` of what's left); nothing stores them.
- **Moved out of the band.** The far gate (`FAR_GATE`) goes from z -8.0 to -7.4, so its portal stands in front of the fence and its arrival spot is still 2.2 from The Forest 1's nearest right-side trunk. Starts, signposts, the near and branch gates and every arrival were already below it.
- **The fence art** (`Fence.tsx`, `fenceLayout.ts`): a post and rail fence in the fields' flat style, wood with the ink outline, 21 posts 1.2 apart across the whole picture, two rails, a soft shadow along its foot. Plain views, about 25, drawn once in the world layer at `depthOf(FENCE_Z)` with the constant `originCamera`, so like the field picture it is never rebuilt while you walk (the #766 world layer slides it with everything else). Everyone standing at the top is drawn in front of it.
- **Older apps** (2.16.x and 2.17.x before this): they keep their own map, with the trees along the top and the bound at -9.2, and draw no fence. The room is authoritative, so walking up stops them at -8 and their prediction is pulled back by the usual correction. Their far portal is drawn at z -8.0: standing on it they are 0.6 from the new gate, inside `PORTAL_REACH`, so it still takes them (tested). In the forests an older phone still predicts against its second-row trunks (z about -7.5), which the room no longer has, so near one it can be shown a little short of where the room has it until it walks away. No wire change, no capability gate, no Convex change; `OLD_APPS_SEE` is untouched (fields still show as the Garden to apps from before the Plains).
- **Tests**: `shared/plainsFence.test.ts` (no spot above the fence in any map; walking, tapping the sky, knockback, Blink, Charge, Dodge and Dash all stop at `FIELD_TOP`; two minutes of monsters on every map never cross it; every portal, signpost, start and arrival reachable; an older app's far portal spot still takes you), `fenceLayout.test.ts` (posts across the picture, rails between foot and top, someone at the top drawn in front). The beginner replay in `plainsJobs.test.ts` pins its spawned snails at their new spots (spawns read the bound); the fighter's numbers are unchanged. Verify: `plains-top-fence` walks a Lv. 15 fighter (`FENCE_PERSON`) straight up in The Plains 1, The Forest 3 and The Beach 2 and checks they stop just in front of the fence, with no tree or monster above it, at 900x700 and 667x375.

## Group Heal heals others double (7 Dec 2026, `feat/plains-heal-double`)

Daniel, 7 Dec: "make heal by mage more for those around you, double for others and start at 25hp for lvl1". Read as: the Mage's own heal starts at 25 HP at rank 1 (was 20), and every other player inside the circle gets twice the Mage's amount.

- **The table** (`JOB_SKILL_TABLE.groupheal.heal`, `[25, 3]`, was `[20, 3]`): `healCircle(rank, heldMs)` returns `amount` (the Mage) and `others` (`amount` times 2, `HEAL_OTHERS_TIMES`). The charge scaling is as it was: the shortest hold (0.3 s) heals 40%, rounded, before doubling.

| Rank | Mage, short hold | Others, short hold | Mage, full hold | Others, full hold |
| --- | --- | --- | --- | --- |
| 1 | 10 | 20 | 25 | 50 |
| 2 | 11 | 22 | 28 | 56 |
| 5 | 15 | 30 | 37 | 74 |
| 10 | 21 | 42 | 52 | 104 |

- **The room** (`healAround` in `shared/plains.ts`) gives the caster `amount` and everyone else `others`, each still capped at their max HP; each gets its own `heal` event with what it really healed, so the floating numbers need no change.
- **Copy**: the blurb says others get twice as much; the Skills and Moves cards read "Heals you 25 HP and others 50 HP in 2.5 units, 19.5 s cooldown" (`jobSkillNumbers`).
- **Older apps** (2.16.x and 2.17.x before this): the room is authoritative, so their players are healed the new amounts and see the right floating numbers and HP bars. Their Skills and Moves cards still show their own table ("Heals up to 20 HP") until they update.
- **Tests**: `shared/plainsJobSkills.test.ts` (self and others at rank 1 and 10, short and full hold, the cap), `shared/plainsPartialCharge.test.ts`, `shared/plainsRoom.test.ts` (a rank 2 heal of a second player over the wire: 28 and 56).

## The Skills window as a skill tree (8 Dec 2026, `feat/skills-hud`)

Daniel, 8 Dec: "improve the skills UI so it looks more appealing instead of too much text, and you can see the level clearly on a top right of the icon, etc." UI only: learning, ranks, points, locks and the Convex calls are unchanged. Designed over three rounds with agy (gemini-4-neon-high) as a second pair of eyes; the PR lists what was taken and what wasn't.

- **The tree** (`SkillsCard.tsx`, `SkillTile.tsx`): a dark board inside the cream card (the card stays cream because it shares the Plains menu's tab strip with Quests and Settings). A class's basic attack sits on top with lines down to its three skills; a beginner's three skills sit in a row. Each tile shows the skill's icon, its rank at the top right (`2/3`, `4/10`, `plains-skill-level-<id>`), its key (Q, E, R, F on the web) or slot number at the bottom left, and a rank bar. States: locked (dashed, with a lock: no rank and no points), learnable (gold edge), learned (green edge), maxed (gold tile, gold badge, MAX under it).
- **Spending**: "+" under a tile (`plains-skill-learn-<id>`, only while a point is free) or the panel's Raise button asks once more inside the panel (`plains-skill-confirm`), then spends. The tile punches up with a gold ring and a rising +1, and the points counter pulses.
- **Numbers**: tapping a tile (or the basic attack) fills the detail panel with a one-line summary (`skillTaglines.ts`) and labelled stat chips (`skillStats.ts`: Dmg, Range, Area, Move, Safe, Guard, Heal, CD), each showing now and the next rank. The full blurb is the accessibility hint. `skillStats.test.ts` holds the chips to the shared `skillNumbers`/`jobSkillNumbers` lines. Dash's chip uses `DASH_DISTANCE` (2.5); the shared line still says 3.
- **Landscape** (wider than tall and at least 600 pt): the tree and the panel sit side by side and fit a 667x375 phone without scrolling. Portrait stacks them.
- **Class tab**: the class card shows Ranged or Melee and its HP share instead of the paragraph (the paragraph is its accessibility label); each Moves row has a one-line summary and chips instead of the blurb and the numbers line (the full line stays in its accessibility label).
- **Check**: `plains-skills-hud` (persons 72 to 75: a beginner with 3 points, a Warrior with 3, a Rogue who spends one each run, a Mage at 0 with two maxed skills) checks the badges sit at the top right, the panel, a confirmed spend, maxed and locked tiles, and the 667x375 fit.

## Each monster kind keeps its share (8 Dec 2026, `fix/plains-spawn-per-kind`)

Daniel, 7 Dec: "for an area control the different lvld mobs separately instead of it choosing randomly after killing a mob, because sometimes there's just one type of mob".

- **Before**: every spawn rolled its kind from the map's list, so a few kills could leave a map all one kind.
- **Shares** (`monsterShares`): a map's `monsterCount` split by how often its `monsters` list names each kind, by largest remainder, ties to the kind listed first. The Plains 1 is all green snails; every other map lists one kind twice (2 to 1), so 8 monsters are 5 and 3, 10 are 7 and 3, 12 are 8 and 4, and the 20 cap 13 and 7. The total, `RESPAWN_MS`, `spawnSpot` and bosses are unchanged.
- **Respawns**: a kill pushes its kind onto `Field.owed` beside its `respawns` time; every respawn waits the same 4 s, so they come due in kill order and each brings back the kind that died. The first fill, and places that open when someone joins, go to the kind furthest under its share. A due respawn whose kind is already at its share (someone left, or a field from before shares) goes to the kind furthest under instead, so a lopsided field evens out as kills happen.
- **Older apps**: nothing they read changes: the same monsters, kinds and messages, only fewer runs of one kind.
- **Tests**: `shared/plainsSpawnKinds.test.ts` (shares on every map and people count; the first fill at shares on every map; 300 kills, faster than respawns, on two-kind maps and a three-kind list keep alive plus owed at the shares, with respawns in kill order and of the killed kind; killing only red snails 100 times; a field of all one kind evens out; a join and a leave). A spawn still draws the random number that used to pick the kind, so spots, headings and the pinned replays are unchanged.

## Quest rewards (7 Dec 2026, `feat/plains-quest-rewards`)

Daniel, 7 Dec: "make quests not give as much coins as it is now" (a third), and "the exp should be more for the higher levels", then "start at 60% in lvl 1 ish, then around 50% in lvl 3, around 40% in lvl 8 ... slowly taper off to around 20% as the minimum".

- **Coins**: every quest in `QUESTS` pays a third of what it did, rounded, at least 1. The Plains 1: 1, 3, 6. The Forest 1: 7, 8, 10. The Beach 1: 8, 10, 12; The Beach 2: 10, 12, 13. The Highlands 1: 12, 13, 15; 2: 13, 15, 17; 3: 15, 17, 18. Each follow-up still pays more than the quest before it. The class quest (`CLASS_QUEST_COINS`, 25) is unchanged.
- **EXP** (`questBarShare`): a first quest pays `20% + 40% / (1 + (L - 1) / 6)` of the bar at the map's middle level L: 60% at Lv. 1, 50% at Lv. 3, about 38% at Lv. 8, 30% at Lv. 19, 28% at Lv. 25 and 22% at Lv. 100, never under 20%. It replaces 30% to Lv. 10 easing to 20% at Lv. 25. Follow-ups still pay 20% more each. First quests: The Plains 1 65 (was 36), The Forest 1 767 (639), The Forest 2 997 (838), The Highlands 1 1,772 (1,418), 2 2,397 (1,826), 3 3,265 (2,332). Snail trouble now levels a Lv. 1 player on its own.

## The Bag count moves on each pickup (8 Dec 2026, `fix/plains-bag-count-live`)

Daniel, 8 Dec: "the bag number doesn't increase when the spoil/equipment is picked up straight away, but it takes a while or going out and in for it to increase on the bottom left, fix it".

- **Why it lagged**: the HUD's Bag count was the room's `bag`, the spoils Convex had saved. A spoil waits for the next batched save (up to a minute), so the number moved then, or on the next welcome. Gear was never in it.
- **The count is now spoils plus gear you own** (the Starter sword left out, so a new player shows 0). Convex returns the profile's `gear` from `joinFor`, `admitFor` and each milestone save beside `spoils` (no new reads or writes: it is the row those already read), and the room counts both (`bagCount` in `shared/plainsRoom.ts`) for the welcome and each `saved`.
- **The phone adds what the room has given you but not saved yet**: the same unsaved tally the Bag card uses (`unsavedLoot.ts`), kept beside `bag` in the draw loop so both change in the same frame. A `saved` brings the new saved count and takes that batch's drops off the tally in one message, so a pickup counts once (`bagShown`). A refused save takes its drops back off. The tally clears on each welcome (a portal trip, a rejoin, an app restart), whose count already includes everything saved.
- **Older apps** show the room's count, which now includes gear, with no live part. An older room (before this worker deploys) counts spoils only.

## Twin Claw hits harder, level with the Archer (8 Dec 2026, `feat/plains-twin-claw-damage`)

Daniel, 8 Dec: "make twin claw do more dmg overall (maybe start at 100%x2 and go up?) balance it with archer dmg". Read as: each claw does 100% of a weapon roll at rank 1 and more with each rank, and the Mage's damage a second (`sustainedDps`) sits level with the Archer's at every rank, both still under the Warrior and the Rogue (the 6 Dec order).

- **Twin Claw** (`JOB_SKILL_TABLE.twinclaw.damage`, `[1, 0.05]`, was `[0.75, 0.03]`): 100% a claw at rank 1, 5 points more a rank, 145% at rank 10.
- **Why the Archer moved too.** Twin Claw is the Mage's only damaging skill, and 100% x2 alone put the Mage 17% above the Archer at rank 1 (1.149 to 0.984); the Archer, with three damaging skills, grows faster with rank, and the two met near rank 10. Raising the Archer is what keeps both wishes, so **Double Shot** (`[1.3, 0.005]`, was `[0.7, 0.02]`) does 130% an arrow at rank 1, rising to 134.5% at rank 10. It hits harder a hit than a claw because the Archer's basic is slower (1.5 s to the Mage's 1.2 s); over a fight the two classes do the same. Twin Claw's per-rank growth was then chosen to keep the two within 2% at every rank (worst 1.6%, at rank 10). Nothing else changed: basics, cooldowns, reach, Roll Shot and Arrow Rain are as they were.
- **Damage a second** (`sustainedDps`):

| Rank | Mage before | Mage | Archer before | Archer | Warrior | Rogue |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 1.085 | 1.149 | 0.984 | 1.138 | 1.437 | 2.005 |
| 5 | 1.137 | 1.234 | 1.076 | 1.235 | 1.520 | 2.082 |
| 10 | 1.232 | 1.388 | 1.242 | 1.411 | 1.663 | 2.221 |

  Rogue > Warrior > Archer and Mage by 15% still holds (the Archer at rank 10 is closest: 1.663 / 1.411 = 1.18). Rank 10 is the top rank (`JOB_SKILL_MAX`).
- **Closing pace**: the tests that let a monster still creep up on a Mage or Archer holding attack with every damaging skill pass unchanged.
- **Copy**: the blurbs give no percentage. The Skills and Moves cards read "2 x 100% damage, 4.5 units away, 7.8 s cooldown" for Twin Claw and "2 x 130% damage, 5.5 units away, 7.8 s cooldown" for Double Shot at rank 1 (`jobSkillNumbers`).
- **Older apps** (2.16.x and 2.17.x before this): the room decides every hit and sends every damage number, so their players deal and see the new damage. Their Skills and Moves cards show their own table (Twin Claw "2 x 75%", Double Shot "2 x 70%") until they update. No wire change.
- **Tests**: `shared/plainsJobSkills.test.ts` pins the shares at rank 1 and 10, the Mage and the Archer within 2% at every rank, both at least 5% above their old damage a second at ranks 1, 5 and 10, and the order. Verify: `plains-class-moves` expects Double Shot's "2 x 130%".

## A twin skill's second hit finds a new target; a hawk in the air can be hit and locked onto (8 Dec 2026, `fix/plains-hawk-lock-twin-retarget`)

Daniel, 8 Dec: if the first hit of Twin Claw, Twin Stab or Double Shot kills its target, the second should go to a different monster nearby instead of hitting nothing; and the room and the phone disagreed about a lock on a hawk in the air. Later the same day Daniel changed the hawk rule: a hawk in the air is no longer out of reach, so anything whose hitbox overlaps it hits it with normal damage and stun, it isn't knocked down, and it still doesn't hurt by touch.

- **The second hit retargets** (`followUpTarget` in `shared/plains.ts`, in the room's `landJobHit`). When a Twin Claw claw, a Double Shot arrow or Twin Stab's second stab comes due and the cast's target is gone (killed by the first hit, or by anyone else in between), it picks a new one the way the cast picked its first: your lock if it's in reach, else the closest. Twin Claw and Double Shot look within their reach (4.5 and 5.5 at every rank) of where you stand; Twin Stab within its 1.5 stab reach of where the lunge ends, and only on the blade's side (`arcTargets`, the Heavy attack's arc), so a monster behind you isn't stabbed. The candidates are what you could hit at the hit's rewound time (`seenBy`), so a monster still spawning is passed over (a hawk in the air is a candidate like any other), and only those the hit can still land on where they are now (the same reach check the hit makes, so a neighbour that has walked or been pushed out of reach since doesn't take the hit from one still in reach; Greptile on #838). The cast's `target` moves to the new monster. With none nearby nothing changes: the claw and the stab land nothing, and the Double Shot arrow isn't loosed, as before. Roll Shot has one arrow and is unchanged.
- **What you see**: the room sends the hit on the new monster like any other, with `from` set for a claw or arrow, so every phone (older ones too) draws the second arrow flying from the bow to the new monster and the second, mirrored claw on it (`timeShots` counts it as the cast's second shot). The fighter keeps facing the way it cast, as the cast holds its heading.
- **A hawk in the air** (Daniel's new rule; the "Out of reach" entry above has the details): `headingToLock` moved from `predict.ts` to `shared/plains.ts` and no longer skips a monster in the air, and the room's `faceLock` uses it too, so a lock on a hawk in the air turns you toward it on both (before, the phone ignored such a lock while the room still turned you; the two also differed on how close counts as "on top of", the room 1e-6 and the phone 1e-3, and both now use 1e-3). The room's `seenBy` and Arrow Rain stop leaving it out, a class hit on a target that has taken off lands, a hit stuns it but doesn't push it, and a stunned hawk hovers in place until the stun ends. The phone's aims use every monster; only touch still leaves a hawk in the air out.
- **Tests**: `shared/plainsJobSkills.test.ts` (each of the three skills: a kill on the first hit with a neighbour in reach, with one out of reach, Twin Stab with one behind the blade, and with none; a neighbour that left reach since the rewound time; both Double Shot arrows hitting a hawk that took off); `shared/plainsHighlands.test.ts` (a swing hits and stuns a hawk in the air without pushing it or bringing it down, and it hovers while stunned; Fan of Knives and Arrow Rain hit it in the air; rewound swings across a landing or a hop now hit and stun); `src/world/plains/predict.test.ts` (a lock on a hawk in the air turns you, in the room as on the phone).
- **Older apps**: no wire change. The room decides the hits, so older phones see the retargeted hits and the hits on a hawk in the air too. An older phone still doesn't turn you toward a locked hawk in the air on its own screen and still aims its predicted lunges past one, until it updates; the room turns you and lands the hits either way.

## Monsters drop gear around their level (8 Dec 2026, `feat/plains-gear-drops`)

Daniel, 8 Dec: monsters have a low chance to drop equipment around the monster's level. This replaces each map's own sword drop (Q55: 1 in 3,000 for a Bronze, Iron or Steel sword in The Plains 1 to 3, and none from The Forest on).

- **The roll** (`GEAR_DROP_CHANCE`, `gearDropsAt` and `gearDropAt` in `shared/plainsGear.ts`, in the room's `strike`): every kill of a normal monster drops one piece 1 time in 200, from the room's seeded `random`. The Giant Snail doesn't take this roll: it has its own.
- **The Giant Snail's steel, now 1 in 10** (Daniel, 8 Dec: "make steel helmet or plate drop 1/10", for the Giant Snail only): each Giant Snail kill rolls 1 in 10 (`GIANT_SNAIL_DROP_CHANCE`, was 1 in 50) for the Steel helmet or Steel plate at even odds, in `bossDropFor` (`shared/plains.ts`), unchanged otherwise: a `hashShare` of the snail's id, the top damage dealer and the time, called from the boss branch of `strike`, going to the top dealer and their mates on the map. A boss kill never takes the 1 in 200 roll, so it drops at most one piece. That is a steel piece every 10 Giant Snails, one every 30 to 50 minutes of a room's boss timer (3 to 5 minutes between spawns). No other monster gets this roll; the Steel pieces stay in the 1 in 200 windows of the Lv. 6 to 12 monsters, as above.
- **Which piece**: one of Wilfred's (not the Starter sword) whose level is within 3 of the monster's (`MONSTERS[kind].level`), picked evenly. When nothing is that close, the pieces at the nearest level. Armour can be any; weapons only the killer's class: a beginner's are the Bronze, Iron and Steel swords, a Warrior's the greatswords, and so on. A green snail (Lv. 1) drops a Leather cap, Padded tunic, Bronze sword, helmet or mail; a stump (Lv. 7) drops Lv. 6 or 9 gear.
- **Who gets it**: whoever landed the killing hit, and each of their party members on the map (alive), each with a piece picked for their own class. Before, the map's sword went to the top dealer and the same item to each mate.
- **Saving** is the path a spoil takes: the room adds it to the claim (`pendingAfter`), and Convex's `acceptClaim` takes no more pieces than kills, and only pieces some monster of that map can drop for some class (`mapGearDrops`) plus the boss's. A drop still makes that tick's save go at once (`saveDue`, 7 Dec "Gear that just dropped"), so the Bag's "Saving" row lasts about a second: at 1 kill in 200 that is one save per 200 kills, and nothing per kill.
- **What you see**: the piece flies from the monster to you and into the Bag with a gold "+1 Steel helmet" (unchanged), and now "Dropped: Steel helmet" across the top for 5 seconds (the boss banner's spot, `fieldEffects.ts`). The Bag has no limit, as for spoils.
- **Older apps**: no wire change. An older room (before the worker deploys) still rolls the old map sword, which is inside the new windows, so Convex keeps accepting it. An older phone draws the flight and "+1" label but no Dropped notice.
- **Tests**: `shared/plainsGiantSnail.test.ts` (the boss's 1 in 10 at even odds; a boss kill drops its steel or nothing, never a 1 in 200 piece as well); `shared/plainsGear.test.ts` (the rate, the level window, the nearest-level fallback, the class filter, the pick); `shared/plains.test.ts` (about 30 drops in 6,000 kills, all to the killer, from the window; what Convex accepts on The Plains 1, 2 and The Forest 1); `shared/plainsParty.test.ts` (each mate's piece fits their class); `shared/plainsRoom.test.ts` (the drop is saved and the phone hears it); `src/world/plains/fieldEffects.test.ts` (the Dropped notice is yours only).

## Letting go off a slot cancels; cooldowns carry across maps; every class crits (8 Dec 2026, `feat/plains-skill-release-and-save`)

Daniel, 8 Dec (grilled): letting go of a skill slot, or the attack button, anywhere off it cancels: nothing fires and no cooldown is used, and the slot turns red while the finger is held off it. Skill cooldowns carry across maps, the Garden and app restarts, without Convex usage growing during play. Every class crits at 1.5x: Mage 5%, Warrior 5%, Archer 7%, Rogue unchanged at 15%. Then: Twin Claw, Double Shot and Cleave crit like their class's basic attack, each hit of a two-hit skill on its own roll.

- **Letting go** (`touchAsk` and `offButton` in `src/world/plains/skillQueue.ts`, used by the skill rings' gestures in `PlainsView.tsx`). On touch, a tap skill now casts when the finger lifts on its slot instead of when it lands; a hold skill (Arrow Rain, Group Heal, Cleave, Twin Stab, Pierce) starts charging when it lands as before and casts when it lifts on the slot. A finger outside the slot's 54 pt box turns the ring red (`styles.cancelling`, `cancelFill` and `cancelRim` in the palette); lifting it there sends nothing for a tap skill and drops a held charge (the room's existing `cancel` phase), so no cooldown starts. Sliding back on clears the red. Each control keeps its own red (`withOff`), so a finger on the attack button can't clear a skill slot's red, or the other way round. A touch the system cancels counts as off. Keys on the web (Q, E, R, F) are unchanged, and so are screen readers' activate.
- **The attack button** keeps swinging while held on it. Sliding off stops the swings (`attack: false`) and turns it red; sliding back on swings again, and letting go off it sends nothing more. A swing that had already started from the press still lands: the basic attack has no cooldown, and the press is the swing.
- **Cooldowns carry** (`shared/plainsCombat.ts`). The room's `Fighter.readyAt` was already on the real clock (the Durable Object's `Date.now()`). When a player leaves a map's room for any reason it sees (Leave, a portal or teleport, a dropped socket, going silent, a newer socket), the leaving save (`flush(player, true)`) carries `combat: { readyAt }`, the cooldowns still running, if any of them differ from what the profile already held at the join; otherwise no field is added and, when nothing else changed, no save is made. Convex keeps it on `plainsProfiles.combat` (additive, optional) and hands it back with the profile on `/plains/join` and `/plains/admit` while any of it is still running; the room puts it on the new fighter and in the `welcome` message (`readyAt`), so the phone's rings show the remaining cooldown at once. No write during play; a room crash loses only what was never saved. `combat` is an object so a later PR can add an ultimate meter beside `readyAt`. Values are capped 10 minutes ahead (`COOLDOWN_KEEP_MS`) and unknown skills are dropped. Merges keep each skill's later time (`laterCooldowns`): Convex merges a leaving save with what the profile holds, so two copies of a room admitting the same account can't wipe each other's cooldowns, and a rejoin merges the profile's with any unsent leaving save of the old visit, so neither can shorten the other.
- **Crits** (`JOBS` in `shared/plainsJobs.ts`). Every hit from a job goes through `weaponHit`, so with the new chances the basic attack and every damaging skill crit: Heavy attack and Pierce are beginner skills and beginners never crit; Arcane Claw, Twin Claw (each claw), the arrow, Double Shot (each arrow), Roll Shot, Arrow Rain (each volley), the stab, Fan of Knives, Twin Stab (each stab), the greatsword swing, Cleave and Charge all can. Group Heal, Blink, Dodge and Iron Wall do no damage. Each hit rolls on its own (`crit:<skill>:<n>:...`), and a crit's number is drawn bigger and gold with the spark, as the Rogue's are. The Moves card's line and the stat chips show the crit for every class (`basicNumbers`, `basicStats`). `sustainedDps` counts crits, so the Mage and the Archer, level within 2% before, are now within 2% before crits; the Archer's 7% against the Mage's 5% puts it 1% ahead with them.
- **Tests**: `skillQueue.test.ts` (lift on and off the slot, tap and hold skills, the box edge), `shared/plainsRoom.test.ts` (a cooldown saved on leave comes back with the next join at the same clock time and blocks a cast; nothing written when no cooldown moved and an expired one dropped; a dropped socket saves them), `shared/plainsCombat.test.ts`, `convex/plains.test.ts` and `convex/plainsServer.test.ts` (stored, joined until it runs out, kept by a later save), `shared/plainsJobs.test.ts` and `shared/plainsJobSkills.test.ts` (each class's crit rate, Twin Claw, Double Shot and Cleave crits per hit).
- **Older apps**: no wire change they read. An older phone ignores `readyAt` in `welcome`, still casts tap skills on press, and still sees every crit the room sends. An older room ignores `combat` from Convex.

## Aiming Arrow Rain with the stick (8 Dec 2026, `feat/plains-rain-aim`)

Daniel, 8 Dec: while Arrow Rain is held, the joystick aims the rain ring. Its direction sets the bearing and its tilt the distance; with a lock the ring sits on the locked monster and follows it, whatever the stick says.

- **The aim, for any ground-aimed skill** (`shared/plainsGroundAim.ts`, so a later Gale Arrow is one table entry). `GROUND_AIMED` lists the skills aimed this way and whether a lock wins (Arrow Rain: yes); `groundAimOf(skill, level)` gives the reach (the skill's own) and that flag, or null for any other skill. `stickGroundAim(stick, heading, reach)` turns the stick into an offset and says where it came from (`source`: `"stick"` or `"default"`). The distance grows in a straight line with the tilt past the 0.15 dead zone (`tiltDistance`, `GROUND_AIM_DEAD_ZONE`, the same number as the room's `STICK_DEAD_ZONE`): about 1 unit (`GROUND_AIM_NEAR`) at a slight tilt, the full reach at full tilt. While a skill that aims a circle is held, the app's ring eases after that spot (`easeAim`, `AIM_EASE_MS` = 100 ms, in `src/world/plains/groundAim.ts`; Daniel, 9 Dec 2026: "less sensitive"): an average of where the stick has been, so it never moves faster than the straight line would and a held stick still reaches full reach. On the web, the movement keys walk that ring at `KEY_AIM_SPEED` (5 units a second) within reach, instead of walking you, while its aim uses them (`keysAimNow`: not under a live lock for a skill the lock wins, and only while the charge is on screen); the release sends the ring's spot, as drawn. A held stick inside the dead zone gives that near distance on its own bearing (on your facing if it's centred), never full reach, so a thumb drifting a pixel can't throw the rain 4.5 units. Only no stick at all gives the default, your facing at full reach, where the ring sat before. `groundAimSpot` puts it on the locked monster when the lock wins, and clamps either to the reach (`withinReach`): a lock past reach puts the ring at full reach on the way to it.
- **Phone and room agree** (`aimedGroundSpot` in `shared/plains.ts`, the same function in both, kept inside the map). The phone's half is `groundAim` in `src/world/plains/groundAim.ts`, used for the ring while you hold and for the release alike: it sends the offset as an optional `spot` on the release (and as `aim`, so you face where it lands), rounded to a thousandth, and draws the ring from that same rounded offset. The room, in `beginJobCast`, takes `spot` for any skill `groundAimOf` knows, applies its own lock first when the lock wins, then clamps to the reach, so a phone can't place it farther than the skill reaches. A release without `spot` (a phone older than this) gets `rainSpot` as before: the stick's direction at full reach when `steered`, else the lock in reach, else facing.
- **The stick aims, it doesn't walk**: a fighter already stood still while charging (the room's `moveFighter` and the phone's `moveOwn` both stop walking while a charge is held, and the stick only turns you), so nothing changed there. The phone sends the stick to the room in 4 tilt steps and 32 directions (`quantizeStick`); the aim reads the unrounded stick (`fineStick`), so the ring moves smoothly rather than in 4 jumps.
- **Letting go** (`nextAim`, `aimingStick` and `holdAim` in `groundAim.ts`): once the stick has been pushed outside the dead zone during a hold, that last pushed aim is kept for the rest of the hold, whether the stick then rests in the dead zone or the thumb lifts off it; only a new push replaces it. The phone ring and the spot sent with the release both read it, so the rain lands where the ring was. If the stick was never pushed during the hold, the aim is the default: the lock, else full reach along facing (a stick held in the dead zone aims near). Outside a hold, an aim let go of is kept for 200 ms (`AIM_LET_GO_MS`). A stick lifted (or relaxed into the dead zone) at most 200 ms before the skill is pressed still counts: at hold start it is carried into the hold as that hold's pushed aim and kept to the release, measured from the press, so a press that waits behind a swing or cast carries it too. Anything else kept from before the press (a dead-zone stick lifted just before it) is dropped at hold start, and the hold's end clears the kept aim, so a quick re-press never carries an old one.
- **Web**: there is no mouse aim. The keys are a stick at full tilt, so on the web the ring sits at full reach in the keys' direction (or on the lock), as before.
- **Tests**: `shared/plainsGroundAim.test.ts` (tilt to distance, bearing, no stick, the dead zone, lock override, clamp, the aimed-skill table), `src/world/plains/groundAim.test.ts` (the ring the phone draws is the spot the room's cast lands on, for a pushed stick, one in the dead zone, none, a lock, the let-go window and a thumb relaxing through the dead zone), `shared/plainsJobSkills.test.ts` (a sent spot lands where sent, clamped to reach, and a lock in or out of reach wins), `shared/plainsRoom.test.ts` (the same through the room's message).

## Monster moves on an uneven beat, monkeys that keep coming, trees in the middle (8 Dec 2026, `feat/plains-mob-move-rhythm`)

Daniel, 8 Dec 2026: monkeys "stop a few steps away" to throw and should keep walking at you; special moves should come more often with a random gap; and monsters get stuck on the trees near the right side of the map, so the trees should go into the middle with a clear margin along every edge.

- **Special move (supersedes the fixed cooldowns above).** A move's `cooldownMs` is now `gapMs: { min, max }`, and the Giant Snail's `STOMP_COOLDOWN_MS` is `STOMP_GAP_MS`. When a move lands (or a dive is called off, or a hawk takes off), the next one may start after `gapAfter(gap, monsterId, now)`: a whole number of ms in the range, from `hashShare` of the monster and the room's clock, the same helper the damage rolls use, so it is deterministic and a test can name it. The phone never works it out (the room sends the move when it starts), so nothing on the wire changes. The 0.6 s wind-up (`MOVE_WINDUP_MS`), the Giant Snail's 1.2 s, the marks, ranges and damage are unchanged.

  | Move | Was | Gap now | Mean cycle (wind-up + flight + gap) | Moves a minute in range | Damage a minute if never dodged (before armour) |
  | --- | --- | --- | --- | --- | --- |
  | Monkey throw | 3.8 s | 1.4 to 3.6 s | 4.95 s to 3.65 s | 12.1 to 16.4 | 394 to 534 (+36%) |
  | Snake lunge | 4.5 s | 1.6 to 4.0 s | 5.32 s to 3.62 s | 11.3 to 16.6 | 632 to 928 (+47%) |
  | Hawk dive | 4.2 s, low 3 s | 2.9 to 4.3 s, low 2.5 s | 5.15 s to 4.55 s | 11.7 to 13.2 | 746 to 844 (+13%) |
  | Bull charge | 5.2 s | 2.0 to 4.8 s | 6.25 s to 4.45 s | 9.6 to 13.5 | 773 to 1,085 (+40%) |
  | Giant Snail stomp | 5.5 s | 2.0 to 5.0 s | 6.70 s to 4.70 s | 9.0 to 12.8 | 340 to 485 (+43%) |

  Each range is 0.5 to about 1.25 times a base about a quarter to a third shorter than the old cooldown (monkey 2.8 s, snake 3.2 s, bull and Giant Snail 4 s). The hawk is the exception: its gap includes the time it stays low after a dive (`lowMs`, when melee can reach it), so the shortest gap is `lowMs` plus the 400 ms take-off and the low time came down from 3 s to 2.5 s to let it dive more often at all. The damage column is the ceiling for someone standing in every mark; walking or dashing out still dodges every move, and the levelling pace model (`plainsPace.test.ts`) counts no damage taken, so it is unchanged.
- **The monkey keeps coming.** `keepAway` is gone. A monkey chases like any monster, to within touch range, and keeps walking at its chase pace through the throw's wind-up and flight (`closeIn`); the ring stays where you stood when it started. The move's `from` follows the monkey until the release, so the coconut leaves from where it threw. Like any monster mid-move, a throwing monkey isn't knocked back or stunned and its body doesn't hurt on touch; between throws it now reaches you and its touch (40 to 46) hurts like the others'.
- **Trees in the middle.** Every map's trunks moved from the side edges into the middle (`fieldTrees`, six or seven a map, each nudged off the sandy path, the stone road and the ponds painted in its field), each with at least `TREE_EDGE_CLEAR` (3 units) of open ground between its trunk and every edge of the walkable map, none in the middle column where most fights start, and still 2.2 from every gate, arrival, start and signpost. A monster pressed between a trunk and the edge had nowhere to go; now there is no such gap. The art reads the same list (`treesOf`), so drawing and collision stay in step.
- **Walking round a trunk.** A chasing, wandering or circling monster now aims for a spot just beside the first trunk between it and where it is going (`aroundTrees`, `walkRound`), on the side the line already passes, and heads straight on once past. Before, a monster with you directly behind a tree pushed into the trunk and `inBounds` put it back where it was, every step.
- **Move animations** (`src/world/plains/monsterPose.ts`, designed by agy in two rounds against web clips). Every special move now has a pose that pivots at the feet and pauses the walking bob while it runs: the monkey leans back about 36 degrees and crouches through the wind-up, whips forward to about +34 degrees at the release, holds for 55 ms and eases back over the next 165 ms, and its coconut leaves from the raised hand at the held coconut's size (`COCONUT_SIZE` 0.38) with a short streak and a few specks; the snake coils back with a shiver and strikes low; the bull lowers its horns and paws twice, then rocks through the charge; the hawk pulls up, then tucks into the dive with its wings still; the Giant Snail crouches, heaves up and slams down. The pose values ride on the per-frame monster motion (`monsterPlace`), so a move animates without re-rendering the monster. A throwing monkey faces where it throws until the follow-through ends.
- **Older apps** keep the old edge trees for their own walking prediction; the room's position wins through the usual correction near an old or new trunk, as when the trees first moved (Q91).
- **Tests**: every map's trunks keep `TREE_EDGE_CLEAR` from every edge (`plainsFence.test.ts`); a monster chasing someone on the far side of every tree in every map, from eight directions, reaches them within 8 s (`plainsForest.test.ts`, which fails at the first tree without the steering); a monkey keeps walking through its throw and its coconut leaves from the release spot; each move's next start is `gapAfter` its landing.

## Rogue swings slower: swing speed 1.3 to 1.2 (8 Dec 2026, `feat/plains-rogue-swing-speed`)

Daniel chose this because the Rogue's damage a second (`sustainedDps`) sat far ahead of the Mage's and the Archer's (2.005 to about 1.18 at rank 1, with the crits above).

- **Swing speed** (`JOBS.rogue.swingSpeed`, 1.2, was 1.3): the stab cycle is 720 / 1.2 = 600 ms, landing at 313 / 1.2 = 261 ms (was 550 and 241). `JOB_BASICS.rogue.ms` went from 715 to 720 so the cycle is a whole number of room steps (`STEP_MS`, 50): the room only starts a swing on a step, so 715 / 1.2 = 596 ms would have run every 600 ms in the room while the phone's prediction chained every 596, drifting 4 ms a held swing, and the cards would have said 0.596 s. Every class's swing is now a whole number of steps (a test holds it). Nothing else changed: crits, walk speed, skills and the other classes are as they were.
- **Damage a second** (`sustainedDps`):

| Rank | Rogue before | Rogue | Warrior | Archer | Mage |
| --- | --- | --- | --- | --- | --- |
| 1 | 2.005 | 1.859 | 1.473 | 1.177 | 1.177 |
| 5 | 2.082 | 1.939 | 1.558 | 1.278 | 1.265 |
| 10 | 2.221 | 2.083 | 1.704 | 1.460 | 1.423 |

  Rogue > Warrior > Archer and Mage by 15% still holds (the Rogue over the Warrior is closest at rank 1: 1.859 / 1.473 = 1.26). The Warrior, Archer and Mage columns are after every class's crits above; the Rogue's 15% crits are unchanged..
- **Copy**: the Moves card reads "100% damage, 15% critical hits for 150%, every 0.6 s" (`basicNumbers`), and the Skills card's speed stat "0.6s" (was "0.55 s" and "0.55s"). The class description says the Rogue "Stabs 33% faster than a sword swings" (800 / 600; it said 45%, 800 / 550).
- **Older apps**: the room decides when a swing lands and sends every hit, so older phones' Rogues deal damage at the new pace. Their own predicted swing and Moves card keep 550 ms until they update. No wire change.
- **Tests**: `shared/plainsJobs.test.ts` and `shared/plainsJobSkills.test.ts` pin 1.2, 600 ms and 261 ms and the Moves card copy; `src/world/plains/skillStats.test.ts` the speed stat; `src/world/plains/classPoses.test.ts` keys the stab on the new timings. The sim test that a Rogue swings faster than a beginner now counts swings started over 4 s (7 to 5) instead of hits, since the shared slime's knockback left hits at 3 each. No verify check pins the Rogue's numbers.
## Plan: upgrades, the second layer of the skill tree (grilled 8 Dec 2026, `feat/plains-skill-tree`)

A plan, not built yet. Daniel, 8 Dec: "show skill tree that the next part is unlocked but shown even when locked of skills you can unlock when you up one of the skills to lvl 10 (max). it upgrades the skill e.g. twin claw -> triple claw or fireball which both do more damage than twin claw's lvl10 (lvl1 of both is higher dmg than lvl10 of twin claw). same with other skills, help me think of the next layer of skill trees for all the classes, start from mage". Grilled over eight rounds the same day; this is what he decided. Words: `docs/context/world.md` (Rank, Upgrade, Path, Skill tree). How upgrades are saved and shown to older phones: [ADR 0026](../adr/0026-plains-upgrades-beside-their-skill.md).

### Rules

- **Each class skill opens two upgrades at rank 10.** You choose one; the other stays locked for good. Only a class reset (200 coins at Wilfred, which already wipes every rank) undoes it.
- **The upgrade replaces its parent** in the skill slot. The parent stays on the tree as MAX.
- **Cost:** 1 class point to take an upgrade (that is rank 1), then 1 point a rank, 10 ranks. No coins, level or quest. Rank 10 of a skill needs Lv. 17, so the first upgrade comes at Lv. 18 and is maxed at Lv. 27 (20 points). At today's Lv. 30 cap (23 points) nobody maxes two upgrades. This work leaves the cap and the points alone: another PR raises the cap (Daniel, 8 Dec: "don't worry about the level cap as that will be increased by another pr"), and nothing here depends on it staying at 30.
- **Rank 1 of an upgrade beats rank 10 of its parent**, in one cast and over a fight (the class's damage a second with it, lost basic attacks counted). For a skill that does no damage it does more of what the skill is for, or adds something: Blink's upgrades go only a little further. Daniel accepted one tie: Triple Claw at rank 1 equals Twin Claw rank 10 over a fight.
- **No MP.** Cooldown is the only price.
- **Bosses** take the damage of any upgrade but are never pinned, stunned or dragged, and Smoke Bomb doesn't fool them. War Cry does turn a boss on the Warrior.
- **No immunity window:** a monster can be pinned or stunned again straight away.
- **A third layer** may come later: build so an upgrade can open two more; design and show none now.

### The upgrades (rank 1 → rank 10; cooldowns as shown in the app)

Parents at rank 10, from the code on 8 Dec (after #842): Twin Claw 2 x 145%, 5.5 s; Blink 4.85 units, 6.9 s; Group Heal 52 HP you and 104 others, 3.4 units, 13.7 s; Double Shot 2 x 134.5%, 5.5 s; Roll Shot 117%, 6.9 s; Arrow Rain 6 x 54%, 2.05 units, 12.4 s; Twin Stab 2 x 135%, 6.9 s; Dodge 0.49 s, 2 s; Fan of Knives 125% in 3.1 units, 8.2 s; Cleave up to 310%, 9.5 s; Charge 240%, 8.2 s; Iron Wall 39% for 8.7 s, 20.2 s. Take them from the code again when building.

Since 20 Dec 2026 every distance Blink, Warp, Nova Step, Singularity and Shock Step take you is 70% of what this table and the Parents list say (the Blink row in the table above already shows the shorter distances, so don't cut it again; Daniel: "decrease the range of the dodge skills for mage by 30% overall, especially the mage tp"): Warp and Nova Step 3.54 to 3.85 units over ranks 1 to 5.

| Class | From | Upgrade | What it does | Rank 1 | Rank 10 |
| --- | --- | --- | --- | --- | --- |
| Mage | Twin Claw | Triple Claw | Three claws at one monster | 3 x 110%, 6 s | 3 x 155%, 5.1 s (0.1 s less a rank) |
| Mage | Twin Claw | Fireball | Bursts on its target; monsters near it take a smaller hit that grows each rank | 310% target, 120% others within 1.5 units, 5.5 s | 410% target, 260% others within 2.0 units, 5.5 s |
| Mage | Blink | Warp | Leaves a wormhole of arcane energy where you left: it drags monsters on it toward its middle and hurts them a little each pulse (Arrow Rain's pulses, the push turned inward) | 5.0 units; 6 pulses of 10%, 1.6 units wide, 6.9 s | 5.5 units; 6 pulses of 20%, 2.2 units wide, 6.9 s |
| Mage | Blink | Nova Step | Bursts where you land; untouchable for a moment | 5.0 units; 150% within 1.5 units, 0.4 s, 6.9 s | 5.5 units; 240% within 2.0 units, 0.7 s, 6.9 s |
| Mage | Group Heal | Sanctuary | Hold and aim with the joystick like Arrow Rain (the stick only, never a monster lock); the circle stays 6 s and heals each second | You 12 HP a second, others 24, 3.4 units wide, up to 4.5 away, 13.7 s | You 20, others 40, 4.0 units wide, 13.7 s |
| Mage | Group Heal | Guardian Light | An instant heal around you plus a shield on everyone in it | You 56, others 112, shield 20 HP for 5 s, 13.7 s | You 92, others 184, shield 50 HP for 5 s, 13.7 s |
| Archer | Double Shot | Triple Shot | Three arrows at one monster | 3 x 110%, 6 s | 3 x 148%, 5.1 s (0.1 s less a rank) |
| Archer | Double Shot | Piercing Arrow | Flies through every monster in a line; those behind the first take less, growing each rank | 280% first, 110% behind, 5.5 units, 5.5 s | 380% first, 250% behind, 5.5 s |
| Archer | Roll Shot | Pinning Shot | Roll back 2.5 units; the arrow pins its target to the spot (it can still attack what's beside it) | 140%, pinned 1.5 s, 6.9 s | 210%, pinned 3 s, 6.9 s |
| Archer | Roll Shot | Scatter Shot | Roll back 2.5 units and loose a fan at up to three monsters in front | 130% each, 6.9 s | 190% each, 6.9 s |
| Archer | Arrow Rain | Arrow Storm | A wider, longer rain | Up to 8 volleys of 45%, 2.4 units wide, 12.4 s | Up to 8 of 65%, 3.0 units wide, 12.4 s |
| Archer | Arrow Rain | Falling Star | One great arrow lands 0.8 s after you let go, on a mark everyone sees | 400% within 1.6 units, 12.4 s | 600% within 2.0 units, 12.4 s |
| Rogue | Twin Stab | Triple Stab | Lunge in and stab three times | 3 x 110%, 7.4 s | 3 x 168%, 6.5 s (0.1 s less a rank) |
| Rogue | Twin Stab | Backstab | Teleport behind the monster for one giant stab with a high critical chance (the game has no misses, so "hit chance" was read as critical chance) | 280%, 40% critical chance, 6.9 s | 315%, 70% critical chance, 6.9 s |
| Rogue | Dodge | Shadow Step | Your next stab within 1.2 s to 2 s is a sure critical hit with extra; the blade glows or shows a charge while it lasts | 0.55 s untouchable, +50% within 1.2 s, 2.6 s (Dodge's rank 5) | 0.7 s, +120% within 2 s, 2 s (Dodge's rank 10; Daniel 9 Dec) |
| Rogue | Dodge | Smoke Bomb | Monsters chasing you lose you until the time is up or you hit them | 0.55 s untouchable, lost 1.5 s, 2 s | 0.7 s, lost 3 s, 2 s |
| Rogue | Fan of Knives | Blade Storm | A fast spin, three hits all around | 3 x 60% within 3.1 units, 8.2 s | 3 x 95% within 3.6 units, 8.2 s |
| Rogue | Fan of Knives | Dagger Volley | A forward fan with long reach, the Rogue's only ranged hit | 140% in a fan 4.5 units long, 8.2 s | 220% in a fan 5.5 units long, 8.2 s |
| Warrior | Cleave | Crushing Blow | Hold, then one great hit on one monster | Up to 440%, 10.4 s | Up to 630%, 9.5 s (0.1 s less a rank) |
| Warrior | Cleave | Whirlwind | Hold, then a swing all the way round you | Up to 350% within 3.0 units, 10.4 s | Up to 480% within 3.6 units, 9.5 s |
| Warrior | Charge | Stunning Charge | Rush into one monster and stun it (Charge stuns too since 11 Dec 2026) | 280%, stunned 1.5 s, 8.2 s | 400%, stunned 3 s, 8.2 s |
| Warrior | Charge | Trample | Rush further and through, hitting every monster on the way | 260% along 4 units, 8.2 s | 360% along 5 units, 8.2 s |
| Warrior | Iron Wall | Fortress | The biggest guard, you alone; nothing knocks you back | 45% less for 9 s, 20.2 s | 60% less for 12 s, 20.2 s |
| Warrior | Iron Wall | War Cry | A guard shared with every player near you (not only your party); monsters near you, bosses too, turn on you | You 42%, others within 3 units 25%, 9 s, 20.2 s | You 50%, others within 4 units 40%, 12 s, 20.2 s |

Rank-1 numbers are Daniel's or accepted by him; don't change them without asking. Rank-10 numbers are tuned to the balance rule below and may move a few points when the tests are written.

### Balance

- **Gain at rank 10** of each class's main upgrade over the class today (damage a second on one monster, every skill at rank 10, `sustainedDps`): Mage and Archer about 25%, Warrior about 18%, Rogue about 15% (Daniel: "for warrior and rogue, don't need to increase as much as their attacks are already a lot stronger"). Estimates on 8 Dec: Mage 1.42 → 1.77, Archer 1.46 → 1.82, Warrior 1.70 → 2.01, Rogue 2.22 → 2.55 (Triple Stab and Backstab level on average).
- The Rogue's figures here predate #845 (swing speed 1.3 to 1.2, merged later on 8 Dec: 2.08 today, not 2.22). Work its rank-10 numbers out again for the 15% target when building the Rogue's PR.
- **Order** stays Rogue, Warrior, Archer, Mage. The Warrior's lead over the Archer narrows from 17% to 10% with upgrades maxed, which Daniel accepted; the 6 Dec rule of 15% holds only for today's skills.
- **Area upgrades** (Fireball, Piercing Arrow, Whirlwind) gain less on one monster on purpose and far more on a pack. Fireball making the Mage quick on packs is intended.
- **Heals and guards** (Sanctuary, Guardian Light, Fortress, War Cry): tune so that at rank 10 in The Highlands 3 a party of two stands in a pack about twice as long as with today's rank-10 Group Heal or Iron Wall; show the numbers in the PR.
- **EXP** needed per level is unchanged; quicker kills are the reward.
- **Tests** in each class's PR: rank 1 of each upgrade beats rank 10 of its parent in one cast and over a fight (Triple Claw's tie allowed); the main upgrade's gain at rank 10 within 3 points of its class's target; the order. The Mage and the Archer are out of step between PR 1 and PR 3, accepted.

### The tree screen

- Board, top to bottom: the basic attack, the three class skills, and under each skill its two upgrades as smaller tiles (six in a row), with a line from the parent to each. The tree shows a pair only under a skill that has one.
- **Locked** (from the day you get your class): dimmed, a padlock, the name under it. Tapping it shows what it does, its rank-1 numbers beside its parent's rank-10 numbers, and "Unlocks when Twin Claw reaches rank 10 (you're at 4)".
- **Parent at rank 10:** both upgrades light up gold with Choose. Choosing asks inside the Skills window, where today's confirm box is (a pop-up over an open window doesn't show on iPhone): "Take the Triple Claw path? Fireball will stay locked for good. You can only choose one." Cancel / Choose.
- **After choosing:** the one taken shows its rank (1/10) and takes the parent's key or slot number; the parent stays gold with MAX. The one not taken is just grey; tapping it says you did not choose this path.
- The detail panel's "Lv. 3 → 4" becomes "Rank 3 → 4".
- Animated previews of upgrades (as on the Class tab's Moves card) come in a later PR; the first shows the line and numbers. (Built in PR 7, below.)

### Older phones

The room tells phones apart by what they say when they join: a phone that knows upgrades sends `upgrades: true` in its hello, and every other phone is treated as older. Don't use `supports(version, "upgrades")` for this: `upgrades` has no version entry, so it answers true for every version. Upgrades are saved in their own field and the parent stays learned at rank 10 (ADR 0026), so on an older phone: the slot still says Twin Claw and pressing it casts the upgrade you chose (the room decides every hit); anyone's upgrade cast is sent to it under the parent's name; its Skills window can't show or choose upgrades and shows the points spent on them as free, which Convex refuses. Test this against a released version in PR 1.

### The split

Every PR changes the map room, so each needs a review of its final head, and each waits for Daniel to try it on the staging app (STAGING READY, with what to try) before it merges. Each PR's skills are usable by everyone when it merges: no "coming soon" tiles.

1. The tree (second row, locked upgrades, choosing, saving, older phones) plus **Triple Claw and Fireball**.
2. The rest of the Mage: Warp, Nova Step, Sanctuary, Guardian Light. Sanctuary's aim uses `shared/plainsGroundAim.ts` from #851.
3. The Archer. 4. The Rogue. 5. The Warrior.
6. Two bosses. **The Highlands 3 boss** (around Lv. 27, in the Giant Snail's mould). **The Forest 3 boss** (Daniel: "a big monkey that throws many many coconuts and many directions and charges towards you as well"). Forest 3 today is Lv. 15 to 18 with monkeys (Lv. 16, 350 HP, one thrown coconut at 4.2 units) and snakes, and no boss. Both count as bosses for the rules above. Decided 9 Dec 2026: see "Plan: PR 6, the Giant Monkey and the Giant Bull" below.
7. Animated previews of upgrades.

Art: Gemini (`agy-do.sh`) makes the new icons and effect animations to the quality of the existing ones (`skillIcons.ts`, `SkillFx.tsx`, `ClassFx.tsx`, `classPoses.ts`); look at each in screenshots and redo any that look bad or unrealistic; say in the PR which it made (Daniel, 8 Dec).

## PR 6 as built: the Giant Monkey and the Giant Bull (grilled and built 9 Dec 2026, `feat/plains-skill-tree-6`)

Built after Warrior upgrades (#867) merged. One round, asked 9 Dec 2026. Daniel answered at 8:50am. His words are quoted, and the numbers he left to the agent ("you pick") are marked **picked**. The plan's boss rules above hold for both bosses.

- **Q1, the Highlands 3 boss**: ✅ "giant bull". It is a bigger bull with the Giant Snail's stomp and a triple charge.
- **Q2, names and levels**: ✅ the **Giant Monkey** (`giant-monkey`) is Lv. 19 in The Forest 3, and the **Giant Bull** (`giant-bull`) is Lv. 28 in The Highlands 3. Each is one level above its map's top level, as the Giant Snail is.
- **Q3, fight length**: ✅ "a bit harder for all 3 bosses (giant snail was a bit too easy)". The round offered about a minute alone for a Mage at the map's top level. **Picked**: 25% more HP for all three, so a fight takes about 75 s alone. The Giant Snail's touch and stomp also go up, since its touch was below a Lv. 11 slime's (29-34).

| Boss | HP (round's offer → built) | EXP | Touch | Big move damage |
| --- | --- | --- | --- | --- |
| Giant Snail (Lv. 10) | 840 → **1,050** | 150 → **190** | 22-27 → **27-32** | stomp 34-42 → **40-48** |
| Giant Monkey (Lv. 19) | 3,600 → **4,500** | 460 → **580** | 46-53 (42-48 since `feat/more-boss-moves`) | coconuts 32-38 each, charge 70-80 |
| Giant Bull (Lv. 28) | 6,500 → **8,100** | 770 → **960** | 64-72 | two stomps 95-110 each, charges 85-98 each |

- **Q4, EXP**: ✅ each boss pays the same EXP per HP as its map's harder monster (the snake's rate for the Giant Monkey, the bull's for the Giant Bull), split by damage dealt as for the Giant Snail. The numbers grow with Q3's HP, as the table shows. The Giant Snail keeps its EXP per HP (150 / 840) at its new HP.
- **Q5, touch**: ✅ the Giant Monkey's is 46-53 (42-48 since `feat/more-boss-moves`, when it began to stomp) and the Giant Bull's 64-72.
- **Q6, hit stun**: ✅ "go with rec". No hit stuns or pushes the Giant Monkey or the Giant Bull, so they keep coming. The Giant Snail stays as it is: hits stun and push it except while it stomps.
- **Q7, the Giant Monkey's coconuts**: ✅ "throw coconuts one after another to where the player is as one move, another move is to throw coconuts all around in a star". These are two moves, each with its own red rings. **Picked**:
  - **Barrage**: a 0.6 s wind-up, then **5 coconuts 0.35 s apart**. Each is aimed at where whoever it chases stands at that throw and lands 0.55 s later in a ring 0.85 wide, so each ring shows for 0.55 s before it lands. Each coconut does 32-38 with a small knockback (0.6). Keep moving to dodge it.
  - **Star**: a 0.9 s wind-up showing every ring at once, then **16 coconuts**: 8 rays every 45 degrees, the first toward whoever it chases, a coconut at 2 and at 4 units along each. Each lands in a ring 0.85 wide for 32-38, and you're hit once however many rings you stand in. Rings off the map are left out (`starMarks`). Built: at 2 units the rings of neighbouring rays touch, so the gaps are right beside it (within 1.15 units), between two rays out at 4 units, and past 4.85 units.
- **Q8, the Giant Monkey's charge**: ✅ 0.8 s pawing with a lane mark 6 units long and 1.6 wide, then a rush along it in 0.5 s. It hits whoever it runs over for 70-80, with knockback 1.8, then stands winded for 0.8 s.
- **Q9, how often**: ✅ one move every 3 to 6 s while it chases (`gapAfter`), picked at random from the moves it can make from where it stands. The charge needs whoever it chases 2.5 to 6 units away. The barrage and the star work at any range up to 6. (Since `feat/more-boss-moves` it stomps up close too, by turns with these.)
- **Q10, the Giant Bull's moves**: ✅ the **stomp** is **two stomps back to back** (Daniel, 8:52am: "giant bull should stomp 2 in a row"), each with its own wind-up ring 3.0 wide for 95-110, used when the player is close. **Picked**: the first winds up for 1.2 s; the second starts its wind-up as soon as the first lands, where the bull still stands, so a player still in the ring after the first is hit by the second unless they move out. Built with a **1.0 s** second wind-up, not the 0.9 s first written here: a hit gives 1 s of bump guard (`BUMP_GUARD_MS`), so at 0.9 s the second stomp could never hurt anyone the first had hit. The **triple charge** is three 5-unit charges, re-aimed before each with a 0.4 s paw between them, at 85-98 each, then 1 s winded, used from 3 to 6 units. It makes one move every 3 to 6 s. (Since `feat/more-boss-moves` it also kicks three rocks, at any range up to 6.)
- **Q11, where, when and credit**: ✅ "only alive, not dead, make it 1min to 1.5min for all 3". The Giant Monkey appears only in The Forest 3 and the Giant Bull only in The Highlands 3, one at a time, on top of the normal monsters. **For all three bosses** (the Giant Snail included):
  - The first spawn comes 1 to 1.5 minutes after the room opens, and each respawn 1 to 1.5 minutes after a kill. This is the orchestrator's reading of "1min to 1.5min": it replaces 1 to 2 and 3 to 5 minutes.
  - Credit goes only to players who hit it and are alive on the map when it dies. Players who are dead or have left get nothing; before, a dead player still got EXP.
  - The banners are "Something big stirs in The Forest 3..." and "The ground shakes in The Highlands 3...".
  - The new bosses don't count towards the class quest (still the Giant Snail's) or the maps' quests.
- **Q12, drops**: ✅ "or the killer's weapon". Each kill has a 1 in 10 chance of one piece: the Giant Monkey drops a Gilded helmet, a Gilded plate or the killer's Lv. 20 class weapon, and the Giant Bull a Runed helmet, a Runed plate or the killer's Lv. 30 class weapon. **Picked**: a third each. A beginner killer takes an armour piece, as there are no beginner swords at those levels. Each also drops its map monster's spoil at 20% (a banana; a bull horn). The Giant Snail's drop is unchanged.
- **Q13, art**: ✅ "do iterations on gemini art". Gemini (agy) draws both bosses in the Garden classic style, standing and defeated, 2.2 units wide, each with a gold-rimmed minimap dot. Redraw them until they look right in screenshots, and say in the PR how many rounds it took and what changed.
- **Older phones**: the room hides both new kinds and their events from any phone that doesn't send `bosses: true` in its hello (`SAID_BOSSES`, `unseenBy`, the room's `canDraw`), and they never hurt it (`unseen`). This uses a hello flag rather than a version entry beside `MONSTERS` because this release's version number isn't known until it merges.

### How it is built

- **Moves** (`shared/plains.ts`): a monster can have several moves (`MonsterSpec.moves`), picked at random among those it can make from where it stands (`pickMove`: `minRange` to `triggerRange`, one draw of `hashShare` per pick). New move kinds `barrage` (`shots`: the coconuts thrown so far on the `Move`, each aimed as it is thrown) and `star` (`rays`; the rings come from `starMarks`, so only the move is sent). A charge can chain (`chain`: the Giant Bull's three, `Move.step` and `windupOf`). The Giant Snail's stomp became a `StompSpec` on its monster, with `again` for the Giant Bull's second stomp (`Monster.stompAgain`, sent as `stompAgain`). After a boss with both a stomp and moves makes either, it waits the same 3 to 6 s before the other.
- **Steady** (`MonsterSpec.steady`): no hit stuns or pushes it, and the killing hit doesn't slide it; the phone doesn't predict a push on it either (`holdsGround`).
- **Credit**: `strike` gives a boss's EXP and kill only to damagers alive on the map, like any monster's; the Giant Snail's old rule (the dead in the map too) is gone.
- **Drops** (`bossDropFor`, `bossDrops`): one roll of the kill, from the top dealer; a weapon pick gives each sharer their own class's (`classWeaponAt`), and someone with no class one of the armour pieces. Convex accepts every class's weapon on those maps (`mapGearDrops`).
- **The phone**: `MoveFx.tsx` draws every ring and coconut of a barrage or a star and scales the coconut's start to the Giant Monkey's hand (`handScale`); `poseClock` plays a barrage as one wind-up then a throw pose for each coconut, and a star as one big throw. The stomp ring and its fill read the boss's own radius and wind-up (`stompOf`, `stompWindupOf`).
- **The claim ceiling**: a map's best EXP a kill (`maxExpPerKill`) is now its boss's, as The Plains 3's already was: 580 on The Forest 3 and 960 on The Highlands 3.
- **Art**: Gemini (agy, Gemini 4 Hydrogen) drew `giant-monkey.png` and `giant-bull.png` (512x512) in one round each, both right first time. Before it could draw the defeated poses, agy signed out, so `giant-monkey-dying.png` and `giant-bull-dying.png` are stand-ins: the standing picture tipped over with three dizzy stars. Redraw them through agy once it is signed in again. Redrawn 13 Dec (`feat/plains-art-rest-2`): the Giant Monkey slumped sitting with his wreath slipped and his coconuts rolled away, the Giant Bull flopped on his side. Both bosses are drawn 2.2 units wide.
- **Tests**: `shared/plainsBosses.test.ts` (stats, spawns and banners, steady, the barrage's aim and timing, the star's 16 rings and one hit, the move pick by range, the triple charge, the double stomp, drops, the hello flag); `shared/plainsGiantSnail.test.ts` (the new numbers and timers, credit only for the living).

## Upgrades, PR 1 as built: the tree's second row, Triple Claw and Fireball (8 Dec 2026, `feat/plains-skill-tree`)

What the plan above became in code. Where the two differ, this section is what shipped.

- **The table.** An upgrade is a row of `JOB_SKILL_TABLE` with `from` (the skill it comes from). `skillsOfJob` still returns a class's three skills; `upgradesOf(skill)` returns its pair. A later class's upgrades are rows, their branch in `landJobHit`, an icon, a tagline, stat chips and an effect: the tree, choosing, saving and older phones need no change.
- **Saving (ADR 0026).** `plainsProfiles.jobUpgrades` beside `jobSkills`, optional. `classLearnedOf(jobSkills, jobUpgrades, job)` is the one reader and gives the merged list a fighter fights with; it keeps an upgrade only for its class, with its skill at rank 10, one for each skill. `savedLearned` splits the list back for the two fields. `learnJobSkill` takes an upgrade's id as well; `resetJob` and the class changes clear both fields.
- **Casting.** The ring holds the upgrade (`jobSlotsOf`). The room casts the upgrade for either name (`castAs`), so a press of Twin Claw from a phone that doesn't know upgrades casts the one you took. Triple Claw and Fireball need a monster in reach, as Twin Claw does, and fizzle with no cooldown spent otherwise.
- **Fireball** lands 550 ms after the press (a wind-up, then the ball's flight on the phone) and its cast lasts 800 ms, the same as Triple Claw's. With the 600 ms cast of the first draft it out-damaged Triple Claw on one monster at ranks 1 to 3; at 800 ms the two start level (within 0.2%) and Triple Claw is ahead on one monster from rank 2, Fireball on a pack of three at every rank. The burst is drawn as wide as the room says (`burst` on the hit), and the monsters around the target take `jobSplashShare` of a weapon hit, rolled as any hit is.
- **Numbers pinned by `shared/plainsUpgrades.test.ts`:** rank 1 of each beats Twin Claw rank 10 in one cast (330% and 310% against 290%); over a fight Fireball rank 1 is ahead and Triple Claw level within 0.1% (the tie Daniel accepted); a maxed Triple Claw lifts the Mage 24%, inside 25% give or take 3 points. The class order test still compares today's skills only: with a maxed Triple Claw the Mage (1.77) passes today's Archer and Warrior until their PRs land, as the plan accepted.
- **Older phones.** A phone says `upgrades: true` in its hello when it can draw them (there is no version to compare: the number isn't known until the PR merges). To any other phone the room sends an upgrade's cast, hits and fizzle, the caster's `cast`, and its own cooldowns under the parent's name (`knownBefore`, at the end of `filterStateFor`), and the welcome's `jobSkills` never holds an upgrade.
- **The tree.** As planned, with two changes: the pair sits under its own skill's column (two tiles under Twin Claw, not six in a row, until the other skills have pairs), and a landscape phone under 400 points tall shows the pair's tiles without names or the Choose tag so the whole tree fits without scrolling; the detail beside it names them. The locked note reads "Unlocks when Twin Claw reaches rank 10 (you're at 4)."
- **Check.** `plains-skill-tree` (web): locked, ready, the warning, Cancel, choosing, the path not chosen, a 667x375 phone, a Warrior with no second row, and a Fireball cast in The Plains 1. One seeded chooser a run, as choosing is for good.

## Upgrades, PR 2 as built: Warp, Nova Step, Sanctuary and Guardian Light (8 Dec 2026, `feat/plains-skill-tree-2`)

The rest of the Mage. The tree, choosing and saving needed no change: each of these is a row with `from`, a branch in the room, an icon, a tagline, stat chips and an effect, as PR 1 said. Where this differs from the plan's table, this is what shipped.

- **Warp.** A Blink (`isBlinkSkill`) that also leaves a wormhole where the Mage left. The wormhole is Arrow Rain's volley on the caster (`Volley` with `skill` and `pull`): six pulses, the first 300 ms after the cast and one every 400 ms, 10% of a weapon hit each at rank 1 to 20% at rank 10, in 1.6 to 2.2 units. Each pulse drags a monster on it 0.6 units toward its middle and never past it (`pullFor`), where a rain pushes it away. A boss takes the damage and is not moved at all. The hit carries `pull`, the middle, so the phone plays the same drag.
- **Nova Step.** A Blink whose cast lasts 250 ms: the burst lands 100 ms after the Mage does, on every monster within 1.5 to 2.0 units of where they landed, for 150% to 240%, with a small knockback away from that spot (`Cast.spot`, saved at the press: the Mage can walk on before the burst lands). Nothing touches the Mage for 0.4 s to 0.7 s from the press (`jobSafeMs`, the same window Dodge uses, and the phone predicts it the same way).
- **Sanctuary.** Held like Arrow Rain, but the hold only aims: 0.3 s is enough, and there is no charge to fill. Ground-aimed by the stick alone (`GROUND_AIMED.sanctuary`, `lockWins: false`); with the stick at rest it lands on the Mage (`rest: "here"`), where Arrow Rain's lands a full reach ahead. The circle (`Fighter.haven`) stays where it was laid for 6 s and heals six times, the first 0.5 s after it is laid and then each second: whoever stands in it at that moment, so walking in or out counts. It ends early only if the Mage falls. **Rank 10 is 24 HP a second for the Mage and 48 for others, not the plan's 20 and 40**: at 20 and 40 the party of two below stood 1.6 times as long, short of "about twice".
- **Guardian Light.** One press, no hold: heals as the plan says in 3.4 units (Group Heal's full circle), and gives everyone it reaches a shield (`Fighter.shield`) of 20 to 50 HP for 5 s. The shield takes damage before HP does, after armour and Iron Wall have cut the hit; a second shield replaces the first, its amount and its time both, and never adds to it (a rank-1 cast over a rank-10 shield leaves 20 HP). The `hurt` event says how much the shield took (`blocked`), and a hit it took whole shows "Blocked". The fighter is sent with `shieldUntil` while it lasts, which draws the bubble.
- **Cooldowns** are the parents' rank-10 cooldowns at every rank (6.9 s and 13.7 s), as the plan's table has them.
- **Balance, pinned by `shared/plainsMageUpgrades.test.ts`.** Blink's upgrades go 5.0 units at rank 1 against Blink's 4.85 at rank 10, and add damage Blink never had; a whole wormhole at rank 10 (120%) is less than one Twin Claw, and neither lifts the Mage as much as a maxed Triple Claw. Group Heal's upgrades heal more in one cast at rank 1 (72 and 144 over 6 s, or 56 and 112 at once) than Group Heal at rank 10 (52 and 104), with no 1.5 s hold. **Standing in a pack:** a Lv. 27 Mage (248 HP) and a Lv. 27 Warrior (388 HP) in gilded armour in The Highlands 3, each bumped for 37 HP (the map's two hawks to a bull, less 20 defence) every 2.5 s, half a beat apart, the Mage healing whenever it is ready and someone is down a third. They stand 17.5 s with no heal, 22.5 s with Group Heal at rank 10, 47.5 s with Sanctuary at rank 10 (2.1 times) and 45 s with Guardian Light at rank 10 (2.0 times); at rank 1 22.5 s and 27.5 s. It is a model, as `sustainedDps` is: a room run of the same fight swung too much on where the monsters happened to walk to tune against.
- **Older phones, a second round (ADR 0026).** A phone now says which round of upgrades it can draw: `upgradeSet: 2` beside `upgrades: true`. The first build with upgrades (2.17.38) says only `upgrades: true` and is round 1: it is told Triple Claw and Fireball by name and these four as Blink and Group Heal (`knownBefore(skill, set)`), in events, on the fighter, in its welcome's `jobUpgrades` and in running cooldowns. A wormhole's drag is told to it as a push from the monster's far side, which it already plays. Pressing Group Heal there is a hold and a release: with Guardian Light taken the release is the press, and the hold is dropped. With Sanctuary taken the release sends no spot, so it is laid on the Mage.
- **On screen.** `MageFx.tsx`: the wormhole, the burst, the Sanctuary, Guardian Light's flash, the shield bubble on a fighter, and Sanctuary's aim ring. Zones that lie on the ground are drawn under the fighters (`isGroundZone`). Gemini drew these; the icons are Ionicons (`aperture`, `sparkles`, `flower`, `shield-checkmark`).
- **Check.** `plains-mage-upgrades` (web): two seeded Mages cast all four in The Plains 1.

## Upgrades, PR 3 as built: the Archer's six (9 Dec 2026, `feat/plains-skill-tree-3`)

Double Shot, Roll Shot and Arrow Rain each open a pair at rank 10. As PR 2 said, each is a row with `from` (round 3), a branch in the room, an icon, a tagline, stat chips and an effect; the tree, choosing and saving needed no change. The numbers are the plan's table, rank 1 and rank 10 alike.

- **Triple Shot.** Double Shot with a third arrow: hits 250, 450 and 650 ms into an 850 ms cast, 110% to 148% each, 6 s down to 5.1 s.
- **Piercing Arrow.** One arrow 450 ms into the cast along the line to the monster it was cast at (or straight ahead): every monster within 0.6 units of that line, up to 5.5 units out, is hit, the first for 280% to 380% and each behind it for 110% to 250% (`splash`). The phone draws one heavy arrow the whole length of the line (the `shot` event, which carries the time it was loosed so it waits as its hits do), however many it hits. Its stat chip says "Behind", not Fireball's "Nearby". Double Shot's rank-10 cooldown, 5.5 s.
- **Pinning Shot.** Roll Shot's roll (2.5 units back) and one arrow, 140% to 210%. The monster it hits is pinned (`Monster.pinnedUntil`) for 1.5 to 3 s: it can't walk, chase, take off, start a move or be knocked back, but still hurts whoever stands against it. Another pin keeps the longer time; there's no immunity, so it can be pinned again at once. A boss takes the hit and is never pinned. A monkey pinned mid-throw stays put while its coconut flies on. A knockback your phone was already playing stops when the pin shows and blends back to where the room holds it. The pin is sent on the monster with when it began (`pinnedAt`, so later hits don't restart its mark), and the phone draws an arrow in the ground at its feet inside a tight ring, fading as the pin runs out.
- **Scatter Shot.** Roll Shot's roll and three arrows: one at the monster it was cast at, the others at the closest in a 90° fan in front, each 130% to 190%. Arrows with nothing to go to fly on as `shot`s, so three always leave the bow.
- **Arrow Storm.** Arrow Rain held and aimed the same way (the lock wins, the stick steers): two volleys at the shortest hold and up to eight at the longest, 45% to 65% each, in 2.4 to 3.0 units. Arrow Rain's rank-10 cooldown, 12.4 s.
- **Falling Star.** Held and aimed as Arrow Rain is, but a 0.3 s hold is the whole charge. One arrow lands 800 ms after the release on every monster within 1.6 to 2.0 units of the mark, for 400% to 600%, with a 0.6 knockback. It lands at 800 ms on the room's clock even for an Archer whose phone runs ahead (the room lands a rain's volleys early by the caster's `lead`; a Falling Star's mark promises the time). The mark is the cast's `spot`, so everyone sees it; the strike shows 450 ms after it lands.
- **Balance, pinned by `shared/plainsArcherUpgrades.test.ts`.** Rank 1 of each beats its parent at rank 10 in one cast (Triple Shot 330% to Double Shot's 269%, Piercing Arrow 280%, Pinning Shot 140% and Scatter Shot 130% to Roll Shot's 117%, Arrow Storm 8 x 45% = 360% and Falling Star 400% to Arrow Rain's 6 x 54% = 324%) and over a fight. A maxed Triple Shot lifts the Archer 24.4% (1.460 to 1.817), inside 25% give or take 3 points; maxed, the Archer is 2.6% ahead of the maxed Mage (1.770). Falling Star gains 21.6% and Piercing Arrow 13.8% on one monster; Piercing Arrow outdoes Triple Shot on a line of three. Until the Warrior's PR, a maxed Archer passes today's Warrior (1.704), as the plan accepted for the Mage.
- **Older phones, a third round (ADR 0026).** `UPGRADE_SET` is 3. A phone on 2.17.44 (round 2) or earlier is told these six by the skill they come from, in events, on the fighter, in its welcome and in running cooldowns, and pressing Double Shot, Roll Shot or Arrow Rain there casts the upgrade taken. A pinned monster is sent with `pinnedUntil`, which older phones don't read: they predict a knockback that the next position puts right.
- **On screen.** `ArcherFx.tsx`: the storm (a wider, darker circle under slanting arrows), the Falling Star's mark, its fall and its strike, its aim ring, and the pin. Piercing Arrow is `ArrowShot` drawn heavy. Icons are Ionicons (`play-skip-forward-sharp`, `git-commit`, `pin`, `share-social`, `rainy-sharp`, `star`).
- **Check.** `plains-archer-upgrades` (web): two seeded Archers cast all six in The Plains 1.

## Upgrades, PR 4 as built: the Rogue's six (9 Dec 2026, `feat/plains-skill-tree-4`)

Twin Stab, Dodge and Fan of Knives each open a pair at rank 10, built as PR 3's were. The numbers are the plan's table, rank 1 and rank 10 alike: after #845 the Rogue's main upgrade lands at the 15% target without a retune. The brief for this PR said "Backstab and Chain Stab"; the plan says Triple Stab, which this PR builds.

- **Triple Stab.** Twin Stab's held lunge (3 units, the same 0.35 s full hold) with a third stab: hits 150 and 300 ms after the lunge's, 110% to 168% each, 7.4 s down to 6.5 s.
- **Backstab.** Pressed, at your locked monster within 4 units, or else the closest (`NEEDS_TARGET`; no facing check). The Rogue vanishes and appears 0.9 units past where it is now (a phone that sees it late picks it where it saw it, but lands behind it where the stab will look, even if it has since walked out of the 4 units), facing its back, and stabs 200 ms into the cast for 280% to 315%, with its own critical chance of 40% to 70% (a skill row's `critChance` overrides the class's 15%; Shadow Veil's critical chance still wins if higher). It lands touching the monster, so it is untouchable for the stab's 0.45 s. Twin Stab is held and let go; Backstab is pressed, so letting go of a Twin Stab hold on any phone casts it (`pressOnly`). 6.9 s.
- **Shadow Step.** Dodge's sidestep with a longer untouchable time (0.55 s to 0.7 s, where Dodge's is 0.4 s to 0.49 s), and the next basic stab within 1.2 s (rank 1) to 2 s (rank 10), 0.1 s more a rank, is a sure critical hit for 150% plus 50% to 120% (`Fighter.primed`, cleared by the first stab that lands). The room sends `primedUntil` on the fighter, and the phone draws the dagger glowing until then. Skills don't use it. Its cooldown starts at Dodge's rank-5 cooldown, 2.6 s, and falls evenly to Dodge's rank 10, 2 s, so rank 1 waits longer than a maxed Dodge (Daniel, 9 Dec 2026: "start with only 1.2s of critical hit chance and cooldown should start longer than lvl 10 of dodge", then "dodge should start with more cooldown, and shadow step should start at around rank 5 of dodge's cooldown").
- **Smoke Bomb.** Dodge's sidestep, and every monster chasing the Rogue loses them for 1.5 s to 3 s (`Monster.lost`): it stops chasing, and when the time is up it comes back for the Rogue if it is chasing no one else and the Rogue is alive, in the map and not under Shadow Veil. Hitting a monster that lost you ends it at once. A boss is never fooled. A cloud of 1.6 units' radius (`SMOKE_RADIUS`; 3.2 units across) is left where the Rogue stood, for as long as the smoke lasts. 2 s.
- **Blade Storm.** A spin, three hits 150, 330 and 510 ms in, on every monster within 3.1 to 3.6 units of the Rogue at each hit, 60% to 95% each. The Rogue can walk while spinning, and the spin is drawn round them where they are. Fan of Knives' rank-10 cooldown, 8.2 s.
- **Dagger Volley.** Daggers in a fan ahead (0.6 rad either side), 4.5 to 5.5 units long, 140% to 220% on each monster in it, 200 ms in. The Rogue stands still for the 0.45 s throw (`castRoots`, as Triple Shot), and the daggers fly from where it began (`Cast.spot`) even if a knock moves the Rogue, so the fan drawn is the fan that hits. 8.2 s.
- **Balance, pinned by `shared/plainsRogueUpgrades.test.ts`.** `sustainedDps` now counts each skill's own critical chance. Rank 1 of each beats its parent at rank 10 in one cast and over a fight. Maxed, Triple Stab lifts the Rogue 16.3% (2.083 to 2.424) and Backstab 13.7% (2.368), both within 3 points of 15%; Blade Storm gains 6.9% and Dagger Volley 5.5% on one monster and more on a pack. The order holds: the Rogue stays first, and until the Warrior's PR a maxed Archer (1.817) passes today's Warrior (1.704), as PR 3 accepted. Shadow Step isn't counted (it has no damage of its own): a Rogue who casts it every 2 s and stabs inside the window would gain about 39% at rank 10, more than Triple Stab. Daniel's answer (9 Dec): start it weaker, with a 1.2 s window and a 2.6 s cooldown at rank 1; rank 10 is unchanged.
- **Older phones, a fourth round (ADR 0026).** `UPGRADE_SET` is 4. A phone on 2.17.45 (round 3) or earlier is told these six by the skill they come from, and pressing Twin Stab, Dodge or Fan of Knives there casts the upgrade taken. `primedUntil` and the smoke's `lost` aren't read by older phones; `primedUntil` isn't sent to a phone from before classes.
- **On screen.** `RogueFx.tsx`: Blade Storm's spinning blades, Dagger Volley's fan of daggers, Smoke Bomb's cloud and the primed dagger's glow. Triple Stab draws as Twin Stab with a third stab, Backstab with Blink's vanishing trail. Icons are Ionicons (`cut-sharp`, `skull`, `contrast`, `cloud`, `sunny-sharp`, `funnel`).
- **Check.** `plains-rogue-upgrades` (web): two seeded Rogues cast all six in The Plains 1.

## Upgrades, PR 5 as built: the Warrior's six (9 Dec 2026, `feat/plains-skill-tree-5`)

Cleave, Charge and Iron Wall each open a pair at rank 10, built as PR 4's were. The numbers are the plan's table, but for two rank-10 numbers moved to reach the "about twice as long" rule (below).

- **Crushing Blow.** Held as Cleave is (0.3 s to 1.2 s), and one blow 250 ms after the release on the locked monster if it is in the arc in front within 2.8 units, else the closest there. 60% of the blow at the shortest hold, the whole of it at 1.2 s: up to 440% at rank 1, 630% at rank 10. 10.4 s down to 9.5 s, 0.1 s a rank.
- **Whirlwind.** Held the same way: one swing 200 ms after the release on every monster within the circle, which grows with the hold from 1.8 units to 3.0 (rank 1) or 3.6 (rank 10), up to 350% to 480%. The same cooldowns as Crushing Blow. While held, the circle shows round the Warrior, as Cleave's wedge does.
- **Stunning Charge.** Charge's rush (1.2 units into the first monster in the way), hitting that one alone for 280% to 400%, and stunning it 1.5 s to 3 s (`Monster.dazedUntil`): it can't walk, chase or start a move, and doesn't hurt anyone it touches. A later stun keeps the longer time; there's no immunity. A boss takes the hit and is never stunned. Stars circle a stunned monster's head on every phone from this build on (`dazedUntil` on the monster); an older phone ignores `dazedUntil` and draws none, though the monster stands still there too. Charge's rank-10 cooldown, 8.2 s.
- **Trample.** A rush of 4 to 5 units in 0.45 s, through the monsters, never stopping at the first: every one within 1 unit of the way is hit once as the Warrior reaches it, 260% to 360%, and thrown aside off the way (one right in the middle goes to a side), never on ahead where the Warrior stops. No bump hurts during the run (`trampling`, as Pierce's lunge). 8.2 s.
- **Fortress.** Iron Wall's guard, bigger and longer, the Warrior's alone: 45% less damage for 9 s at rank 1, **60% for 14 s at rank 10, not the plan's 12 s** (below), and nothing knocks the Warrior back meanwhile (`wall.steady`, as Rage does). With Rage the cuts still add to the 70% cap. The fighter is sent with `steady` beside `wallUntil`, which draws a heavier gold-edged shell and a ring at the feet. Iron Wall's rank-10 cooldown, 20.2 s.
- **War Cry.** One shout: the Warrior's own guard (42% at rank 1, **55% at rank 10, not the plan's 50%**), and a guard of 25% to 40% on every other player within 3 to 4 units, party or not, for 9 s to 12 s. A guard already on a player that cuts more and is still on stays. Every monster within the same circle, a boss too, turns on the Warrior and stays on them until the cry is over, whoever else hits it (`Monster.taunt`), unless the Warrior falls. The shout's rings roll out as far as it reaches; the guard shows on each player as Iron Wall's does. 20.2 s.
- **Balance, pinned by `shared/plainsWarriorUpgrades.test.ts`.** Rank 1 of each damaging upgrade beats its parent at rank 10 in one cast and over a fight. A maxed Crushing Blow lifts the Warrior 17.6% (1.704 to 2.004), inside 18% give or take 3 points; Stunning Charge gains 11.7%, Whirlwind 9.2% and Trample 7.8% on one monster, the area ones more on a pack. With every class's main upgrade maxed the order is Rogue 2.424, Warrior 2.004, Archer 1.817, Mage 1.770: the Warrior 10.3% ahead of the Archer, as the plan said.
- **Standing in a pack.** The Mage's model (PR 2): a Lv. 27 Warrior (388 HP) and a Lv. 27 Mage in gilded armour in The Highlands 3, 37 HP a bump, one each every 2.5 s, the Mage casting today's Group Heal at rank 10 whenever it is ready and someone is down a third. Fortress is the Warrior's alone, so it is measured with the Warrior holding the pack (both bumps on them): 20 s with Iron Wall at rank 10, 37.5 s with Fortress at rank 10 (1.9 times), 21.25 s at rank 1. War Cry is measured with the pack split until the cry turns it on the Warrior: 21.25 s with Iron Wall, 40 s with War Cry at rank 10 (1.9 times), 37.5 s at rank 1. With the plan's 12 s Fortress and 50% War Cry these were 1.7 and 1.8 times, short of "about twice".
- **Older phones, a fifth round (ADR 0026).** `UPGRADE_SET` is 5. A phone from before this build (round 4 or earlier) is told these six by the skill they come from, and pressing Cleave (held), Charge or Iron Wall there casts the upgrade taken. `steady` is sent only to phones from classes on, as `wallUntil` is.
- **On screen.** `WarriorFx.tsx`: Crushing Blow's sword path, crack and shockwave; Whirlwind's sweep and its hold circle; War Cry's shout; Fortress's shell; a stunned monster's stars. Stunning Charge and Trample draw as Charge does (its aura and trail). agy could not sign in for this PR, so these were drawn by hand to match `RogueFx.tsx`. Icons are Ionicons (`hammer-sharp`, `sync-circle`, `star-half`, `footsteps-sharp`, `shield-sharp`, `megaphone`).
- **Check.** `plains-warrior-upgrades` (web): two seeded Warriors cast all six in The Plains 1.

### Charge, unhurt and stunning (Daniel, 11 Dec 2026)

"pls change the charge move on warrior, make it so the warrior becomes invincible and the enemies are stunned and the charge itself is longer, so bad i always get recoil." The recoil was a touch: Pierce's lunge and Trample's run already took no bump, Charge's didn't, so running into a pack hurt and knocked the Warrior back.

- **Unhurt** (`keepSafe` in `shared/plains.ts`): Charge, Stunning Charge and Trample set the Warrior's `safe` window from the press to 250 ms (`RUSH_GRACE_MS`) after the rush stops, so no bump, move or poison tick hurts or knocks them back meanwhile; a longer window already running is kept. The phone's `bumpProof` (`predict.ts`) covers the same window from the cast's own `moveMs`, so it neither bounces you nor reports a touch.
- **Stun**: each monster Charge hits is stunned (`daze`) for `chargeDazeMsOf` (1.5 s at rank 1 to 2 s at rank 10), a boss for half (`CHARGE_BOSS_DAZE`). Stunning Charge still never stuns a boss.
- **Longer**: 2.5 units in 500 ms (was 1.2 in 400). 750 ms, at the old speed, kept the Warrior busy long enough to drop them under 15% ahead of the Archer at rank 10.
- **Tests**: `shared/plainsCharge.test.ts`; `predict.test.ts` for the phone's window. **Check**: `plains-charge` (web) lines a seeded Lv. 30 Warrior (`CHARGE_PERSON`) up 2.1 to 2.45 units from a monster in The Ruins 2, charges, and checks the rush runs past 1.2 units, stars circle the monster, and no number comes up over the Warrior during the rush.

## Upgrades, PR 7 as built: animated previews of the upgrades (9 Dec 2026, `feat/plains-skill-tree-7`)

Item 7 of the split. App only: no room, Convex or rule changes (`shared/plains.ts` only exports `SMOKE_RADIUS` for the preview).

- **Timelines.** Each of the 24 upgrades has a `previewFrame` script in `moveTimeline.ts`, beside its parent's, built from the same table (`hitsAtMs`, `moveMs`, `fullMs`, radii, reaches) and the same helpers the room uses (`wormhole`, `sanctuaryCircle`, `guardianLight`, `rainVolley`, `fallingStar`, `heldSwing`, `guardOf`, `pinMsOf`, `dazeMsOf`, `smokeMsOf`, `shadowStepOf`). A script may now have more than one snail (`others`), a hit may push its snail any way (`dir`, so Warp drags one in and Trample throws two off its line), and a snail may be pinned, stunned or turned round for a while (`marks`: Pinning Shot, Stunning Charge, Smoke Bomb, War Cry). Guards, shields and a primed blade show for `SHOWN_MS` (1.5 s), as Iron Wall's always has; Sanctuary's circle stays its whole 6 s.
- **Drawn with the field's renderers.** `MovePreview.tsx` draws ground zones under the snails as `isGroundZone` says (Warp, Nova Step, Sanctuary, Guardian Light, Cleave), the Fireball (`FireballShot`), Triple Claw's third claw, the heavy Piercing Arrow, the held aims (`SanctuaryAim`, `StarAim`, `RainCharge` for either rain), `PinMark` and `DazedStars`; the fighter's own glows (Fortress, the shield, Shadow Step) come from `FighterArt` as in the field.
- **Where they show.** In the Skills window, an upgrade's detail (locked, ready to choose, taken or not chosen) has its preview on the left of its tagline, looping with the Moves card's rest between plays; a class skill or the basic attack has none there yet. On the Class tab, the Moves card lists the six upgrades under an "Upgrades" heading after the three skills (ten rows), each tagged with the skill it comes from, and plays all ten in turn. Battery saver and Reduce Motion show the still frame, as before.
- **Tests.** `moveTimeline.test.ts`: every row of `JOB_SKILL_TABLE` is on its class's Moves card and has a timeline (a new upgrade row without one fails), every loop starts and ends at home and stays inside the box, and each upgrade's timing and size match the room's at rank 1. `plains-skill-tree` (web) waits for a Fireball to fly and burst in a locked Fireball's preview, Triple Claw's third claw in a ready one, Whirlwind's spin for a Warrior, and a taken Fireball's; the preview fits a 667x375 phone. `plains-class-moves` counts ten rows and plays Piercing Arrow's.

## Class weapon tier spread (8 Dec 2026, `balance/weapon-tier-spread`)

Daniel, 8 Dec: "the scaling of attack doesn't match the level of the monsters, the weapons should be a bit more further apart in terms of damage range", then "increase dmg range between each jump, so 6 at lvl 10, 7 at lvl 20 and so on, and even the gap between each, so 3 between lvl 10 and 20, 4 between lvl 20 and 30, etc. don't take this as gospel, but do it according to the mob's health and levels and balancing with every other aspect".

- **The ranges** (`GEAR` in `shared/plainsGear.ts`, all four classes alike): Lv. 10 24-30 (unchanged), Lv. 20 33-40 (was 30-37), Lv. 30 44-52 (was 38-46). Each tier is one wider than the last (6, 7, 8) and starts one further past the last one's top (3, then 4). Lv. 40 and 50 follow the same rule: 57-66 and 72-82. Beginner swords (Lv. 1, 3, 6, 9) are unchanged: the table shows each new sword cutting hits smoothly and no map below The Forest 1 asking more than 7 swings at its entry level.
- **The bull** (Highlands 3, Lv. 26): 880 HP, was 820. With the stronger Lv. 20 weapon, Lv. 24 on The Highlands 3 came out 2% quicker than Lv. 23 on The Highlands 2, the one place the pace rule broke; 880 puts Lv. 24 back level with Lv. 23 (+0.4%, as before).
- **What it does**: the Lv. 20 weapon is now 21% more damage a hit than the Lv. 19 apprentice one (was 14%), so Lv. 20 takes about 10% less time than Lv. 19 (was 3%). From Lv. 20 every hit is about 6% stronger than before: one hit fewer on most Highlands monsters. Below Lv. 20 nothing changes. Lv. 10 to 30 hunting takes 7.9 hours (was 8.0). The Lv. 30 weapon is held only at the level cap for now; it kills a bull in the same 12 hits that the old one did against 820 HP.
- **Why not more**: the climb in hits on a monster your own level (about 4 at Lv. 10, 10 at Lv. 19, 11 at Lv. 21, 14 to 15 on a bull) comes from monster HP growing faster than `level - 1` a level. Weapons change in steps of ten levels, so they can't flatten that inside a field. A bigger Lv. 20 jump (35-42 tried) breaks the width and gap rule, and makes Lv. 24 quicker than Lv. 23 again, even with the 880 HP bull. If Highlands still feels slow, the lever is the Highlands monsters' HP.
- **The model**: hits are rolls at 100% of the weapon (a Rogue's stab, no crit), the yardstick of `shared/plainsPace.test.ts`. Seconds to kill use `sustainedDps` (basic attacks between skills, every damaging skill on cooldown at full charge, crits) with skills at rank job points / 3 (1 at Lv. 10 to 14, 4 at Lv. 20, 6 at Lv. 27). Both use today's level gap (`dealtMultiplier`, -10% a level, floor 20%); the "-5% gap" column is the planned -5% a level, floor 40%. Under that gap, Lv. 24 on The Highlands 3 is 4% quicker than Lv. 23 with the old weapons and the new ones alike, so that PR has to answer the pace rule there.
- **Tests**: `shared/plainsGear.test.ts` pins the widths and gaps; `shared/plainsPace.test.ts` keeps Lv. 20 between 5% and 15% quicker than Lv. 19.

| Map | You | Weapon (avg hit now -> new) | Monster | Hits now | Hits new | Hits new, -5% gap | Seconds to kill, new: Rogue / Warrior / Archer / Mage |
|---|---|---|---|---|---|---|---|
| The Plains 1 | 1 | Starter (7.5 -> 7.5) | Green snail Lv. 1, 24 HP | 4 | 4 | 4 | sword, 0.8 s a swing |
| The Plains 1 | 3 | Bronze (12.5 -> 12.5) | Green snail Lv. 1, 24 HP | 2 | 2 | 2 | sword, 0.8 s a swing |
| The Plains 2 | 3 | Bronze (12.5 -> 12.5) | Blue snail Lv. 3, 45 HP | 4 | 4 | 4 | sword, 0.8 s a swing |
| The Plains 2 | 3 | Bronze (12.5 -> 12.5) | Red snail Lv. 5, 70 HP | 7 | 7 | 7 | sword, 0.8 s a swing |
| The Plains 2 | 6 | Iron (20 -> 20) | Blue snail Lv. 3, 45 HP | 3 | 3 | 3 | sword, 0.8 s a swing |
| The Plains 2 | 6 | Iron (20 -> 20) | Red snail Lv. 5, 70 HP | 4 | 4 | 4 | sword, 0.8 s a swing |
| The Plains 3 | 6 | Iron (20 -> 20) | Red snail Lv. 5, 70 HP | 4 | 4 | 4 | sword, 0.8 s a swing |
| The Plains 3 | 6 | Iron (20 -> 20) | Stump Lv. 7, 110 HP | 7 | 7 | 6 | sword, 0.8 s a swing |
| The Plains 3 | 9 | Steel (28.5 -> 28.5) | Red snail Lv. 5, 70 HP | 3 | 3 | 3 | sword, 0.8 s a swing |
| The Plains 3 | 9 | Steel (28.5 -> 28.5) | Stump Lv. 7, 110 HP | 4 | 4 | 4 | sword, 0.8 s a swing |
| The Forest 1 | 9 | Steel (28.5 -> 28.5) | Mushroom Lv. 9, 160 HP | 6 | 6 | 6 | sword, 0.8 s a swing |
| The Forest 1 | 9 | Steel (28.5 -> 28.5) | Slime Lv. 11, 230 HP | 11 | 11 | 9 | sword, 0.8 s a swing |
| The Forest 1 | 12 | Apprentice (38 -> 38) | Mushroom Lv. 9, 160 HP | 5 | 5 | 5 | 2.3 / 2.9 / 3.6 / 3.6 |
| The Forest 1 | 12 | Apprentice (38 -> 38) | Slime Lv. 11, 230 HP | 7 | 7 | 7 | 3.3 / 4.1 / 5.1 / 5.1 |
| The Forest 2 | 12 | Apprentice (38 -> 38) | Horned mushroom Lv. 12, 250 HP | 7 | 7 | 7 | 3.5 / 4.5 / 5.6 / 5.6 |
| The Forest 2 | 12 | Apprentice (38 -> 38) | Blue slime Lv. 14, 310 HP | 11 | 11 | 10 | 5.5 / 6.9 / 8.7 / 8.7 |
| The Forest 2 | 15 | Apprentice (41 -> 41) | Horned mushroom Lv. 12, 250 HP | 7 | 7 | 7 | 3.2 / 4.1 / 5.1 / 5.1 |
| The Forest 2 | 15 | Apprentice (41 -> 41) | Blue slime Lv. 14, 310 HP | 8 | 8 | 8 | 4.0 / 5.1 / 6.3 / 6.3 |
| The Forest 3 | 15 | Apprentice (41 -> 41) | Monkey Lv. 16, 350 HP | 10 | 10 | 9 | 5.1 / 6.4 / 7.9 / 7.9 |
| The Forest 3 | 15 | Apprentice (41 -> 41) | Snake Lv. 18, 420 HP | 15 | 15 | 13 | 7.8 / 9.8 / 12.2 / 12.2 |
| The Forest 3 | 18 | Apprentice (44 -> 44) | Monkey Lv. 16, 350 HP | 8 | 8 | 8 | 4.2 / 5.3 / 6.5 / 6.5 |
| The Forest 3 | 18 | Apprentice (44 -> 44) | Snake Lv. 18, 420 HP | 10 | 10 | 10 | 5.0 / 6.3 / 7.8 / 7.8 |
| The Beach 1 | 13 | Apprentice (39 -> 39) | Crab Lv. 13, 280 HP | 8 | 8 | 8 | 3.8 / 4.8 / 6.0 / 6.0 |
| The Beach 1 | 13 | Apprentice (39 -> 39) | Pig Lv. 14, 325 HP | 10 | 10 | 9 | 4.9 / 6.2 / 7.7 / 7.7 |
| The Beach 1 | 14 | Apprentice (40 -> 40) | Crab Lv. 13, 280 HP | 7 | 7 | 7 | 3.7 / 4.7 / 5.8 / 5.8 |
| The Beach 1 | 14 | Apprentice (40 -> 40) | Pig Lv. 14, 325 HP | 9 | 9 | 9 | 4.3 / 5.4 / 6.8 / 6.8 |
| The Beach 2 | 15 | Apprentice (41 -> 41) | Ribboned pig Lv. 15, 345 HP | 9 | 9 | 9 | 4.5 / 5.6 / 7.0 / 7.0 |
| The Beach 2 | 15 | Apprentice (41 -> 41) | Lobster Lv. 16, 385 HP | 11 | 11 | 10 | 5.6 / 7.0 / 8.7 / 8.7 |
| The Beach 2 | 16 | Apprentice (42 -> 42) | Ribboned pig Lv. 15, 345 HP | 9 | 9 | 9 | 4.3 / 5.4 / 6.7 / 6.7 |
| The Beach 2 | 16 | Apprentice (42 -> 42) | Lobster Lv. 16, 385 HP | 10 | 10 | 10 | 4.8 / 6.1 / 7.5 / 7.5 |
| The Highlands 1 | 18 | Apprentice (44 -> 44) | Deer Lv. 19, 435 HP | 11 | 11 | 11 | 5.8 / 7.3 / 9.0 / 9.0 |
| The Highlands 1 | 18 | Apprentice (44 -> 44) | Boar Lv. 21, 590 HP | 20 | 20 | 16 | 10.1 / 12.7 / 15.7 / 15.7 |
| The Highlands 1 | 21 | Lv. 20 (53.5 -> 56.5) | Deer Lv. 19, 435 HP | 9 | 8 | 8 | 4.0 / 5.0 / 6.1 / 6.2 |
| The Highlands 1 | 21 | Lv. 20 (53.5 -> 56.5) | Boar Lv. 21, 590 HP | 12 | 11 | 11 | 5.4 / 6.8 / 8.3 / 8.4 |
| The Highlands 2 | 21 | Lv. 20 (53.5 -> 56.5) | Boar Lv. 21, 590 HP | 12 | 11 | 11 | 5.4 / 6.8 / 8.3 / 8.4 |
| The Highlands 2 | 21 | Lv. 20 (53.5 -> 56.5) | Hawk Lv. 23, 430 HP | 11 | 10 | 9 | 5.0 / 6.2 / 7.6 / 7.7 |
| The Highlands 2 | 24 | Lv. 20 (56.5 -> 59.5) | Boar Lv. 21, 590 HP | 11 | 10 | 10 | 5.1 / 6.4 / 7.8 / 7.8 |
| The Highlands 2 | 24 | Lv. 20 (56.5 -> 59.5) | Hawk Lv. 23, 430 HP | 8 | 8 | 8 | 3.7 / 4.6 / 5.7 / 5.7 |
| The Highlands 3 | 24 | Lv. 20 (56.5 -> 59.5) | Hawk Lv. 23, 430 HP | 8 | 8 | 8 | 3.7 / 4.6 / 5.7 / 5.7 |
| The Highlands 3 | 24 | Lv. 20 (56.5 -> 59.5) | Bull Lv. 26, 820 -> 880 HP | 19 | 19 | 17 | 9.5 / 11.9 / 14.5 / 14.6 |
| The Highlands 3 | 27 | Lv. 20 (59.5 -> 62.5) | Hawk Lv. 23, 430 HP | 8 | 7 | 7 | 3.5 / 4.3 / 5.3 / 5.3 |
| The Highlands 3 | 27 | Lv. 20 (59.5 -> 62.5) | Bull Lv. 26, 820 -> 880 HP | 14 | 15 | 15 | 7.2 / 8.9 / 10.8 / 10.9 |

## Ultimates (8 Dec 2026, `feat/plains-ultimates`)

Daniel, 8 Dec: every class gets one Ultimate as soon as it has a class, on a meter filled by fighting. Words: `docs/context/world.md` (Ultimate, Ultimate meter).

- **The meter** (`Fighter.ult`, a share from 0 to 1, `shared/plainsUltimates.ts`). Each hit you land adds its damage up to the monster's remaining HP (overkill doesn't count) divided by `meterSize`: 90 s (`METER_FILL_SECONDS`) of your basic attack's damage a second, from your sword's average damage, the class's basic share, its swing time and its crits (`basicDps`). A better sword fills the same 90 s, so the meter is about time spent fighting, not gear. A party member's hits fill only their own meter. It never drains and doesn't fill while an Ultimate runs. Death ends an active Ultimate and empties it; changing class empties it (`setJob`, and Convex's `resetJob` drops `combat.ult`).
- **Saved like cooldowns**: the leaving save carries `combat.ult` (rounded to a thousandth, `keptMeter`) only when it differs from what the join had, in the same single write as `combat.readyAt`. Convex merges it into `plainsProfiles.combat` (additive, optional) and hands it back on join; no write during play.
- **The button** (`UltimateButton.tsx`): a 60 pt round button 6 pt above the attack button, centred on it. The meter is a ring round its face (a gold wedge growing clockwise); full, the face turns gold and a halo pulses (steady with the battery saver). While an Ultimate runs, the ring shows the time left in cyan (`meterOn`) and the icon turns white. It moves in the HUD editor like the attack button (`ultimate` in `HudSpots`, optional; a layout saved before it existed puts it above the attack button, or the nearest free cell). The default skill rings R and F moved out (R 52/142 to 80/160, F -6/152 to 20/182) to make room. Web key T. Letting go off it cancels, as on a skill slot; Gale Arrow, a hold skill, drops its aim and keeps the meter.
- **Arcane Beam** (Mage): an 8 s beam 4.5 long and 1.2 wide straight ahead, hitting every monster along it every 250 ms (32 ticks) for 3x the Mage's basic damage a second in all (`beamShare`, 0.725 of a weapon hit a tick at rank 1 numbers), each tick a 300 ms stun, longer than the gap to the next, and a push of 0.1 (scaled as any hit's, `hitPush`) along the beam, away from the Mage (up it, or, for one just behind the Mage, back the other way, never through them), that stops 0.1 inside its ends, so what it holds is driven back and stays in it (Daniel, 15 Dec 2026: "fix the magic beam ultimate for mage making mobs sometimes not get knocked back when they should, and teleporting towards the player even though they are taking damage over time"). Until then it was a 150 ms stun and no push: for 100 ms of every 250 a monster in it walked, lunged, charged or blinked at the Mage, while the phone drew it held where the last tick found it, then slid it there when the beam ended. A tick stops a non-boss's move wherever it is, a burrow mid-flight too, and calls off a stomp winding up; only a throw already flying flies on (`breakMove`). A boss keeps its moves and stomps, and a steady one isn't pushed, as for every hit. A tick doesn't cut short a harder push the monster is sliding from, if it carries it both up the beam and away from the Mage; any other gives way to the tick's (a push slanting up the beam can still carry one beside the Mage nearer them: CodeRabbit on #973). Phones play no knockback of their own for its ticks (`skillKnock`): they draw the monster where the room has it. Tests: `shared/plainsBeam.test.ts`, `src/world/plains/beamDrawn.test.ts`. Check: `plains-arcane-beam` (web). You walk at 70% and can't attack or cast meanwhile. It turns with you: toward the locked monster, else the stick, else your facing.
- **Gale Arrow** (Archer): hold to aim (a 2.4 wide lane over the whole flight, steered by the stick, `groundAimOf` with no lock override). Letting go on the button roots you for 0.8 s while wind gathers, then a huge arrow flies at 28 a second to the map's edge, hitting each monster in its 2.4 wide path once for 8x a basic arrow (`galeShare`), knockback 3 and a 900 ms stun.
- **Rage** (Warrior): 12 s, a red aura. Swings 1.5x faster (`ultimateHaste`), walks 1.3x faster (`ultimatePace`), isn't stunned or knocked back, and takes 35% less damage. With Iron Wall the cuts add, capped at 70% (`damageCut`, `DAMAGE_CUT_CAP`).
- **Awakening** (Warrior, was Rage; Daniel, 11 Dec 2026: "change the warrior ultimate to be like bankai / Passive type of cleave on all basic attacks + lifesteal + higher critical hit rate, all in one"). The id stays `rage`, so older phones keep casting it under the old name. Everything Rage gives, and while it lasts: every basic swing also hits each monster within 1.2 units of one it struck, not struck itself, for 55% of the swing's share, once a swing (`awakeCleave`); the Warrior heals 18% of what the swing dealt, cleave included, at most 6% of max HP a swing (`lifesteal`, a `heal` event by themself); and 25 points more crit chance, 5% to 30% (`isCrit`). Bosses take the cleave and feed the lifesteal like any monster. Skills don't cleave or heal. The Warrior is drawn 15% bigger from the feet (`AWAKE_SCALE`, testID `plains-awakened`) inside the red aura. Tests: `shared/plainsAwakening.test.ts`. Check: `plains-awakening` (web), one seeded Lv. 30 Warrior a run (`AWAKENING_PEOPLE`, full meter, 250 of 425 HP), casts it in The Ruins 2 and swings until a heal shows.
- **Shadow Veil** (Rogue): 10 s. Every monster chasing you stops and can't pick you again, even when you hit it. You're invincible (`isSafe`), walk through monsters, crit 50% of the time, and are drawn faded, to yourself and others. Moves already aimed at you do nothing.
- **Older apps**: the hello now says `ultimates: true`; the room sends Ultimate fields, events and casts only to phones that said so (`withoutUltimates`), so an older phone sees the hits (without a skill name) and never an unknown skill. An older phone can't cast one.
- **Tests**: `shared/plainsUltimates.test.ts` (meter fill, overkill, party, no fill during an Ultimate, death and class reset, each Ultimate's numbers, the Rage cap), `shared/plainsRoom.test.ts` (saved on leave once, back on join, filtered for older phones), `convex/plains.test.ts` (stored beside cooldowns, dropped by a class reset), `src/world/plains/hudLayout.test.ts` (the button's default spot and older layouts).

## Quests pay about 30% more (8 Dec 2026, `balance/quest-rewards`)

Daniel, 8 Dec: "quests should give a bit more than current overall".

- **Coins**: every quest in `QUESTS` pays about 30% more, rounded, at least 1 more. All 33 together pay 433 coins (was 330, +31%). Each follow-up still pays more than the one before it. The Plains 1's three are 14 coins, under the Lv. 3 Bronze sword (20); a whole map's quests still buy about one piece of its gear, so hunting and selling spoils stays the main income for gear. Over the same kills, spoils and the odd gear drop sold to Wilfred bring 1 to 15 coins, so a quest pays 1.5 to 5 times what its kills sell for (first quests the most).
- **EXP** (`questBarShare`): `26% + 52% / (1 + (L - 1) / 6)` of the bar at the map's middle level L (was 20% + 40%): 78% at Lv. 1, 65% at Lv. 3, 50% at Lv. 8, 39% at Lv. 19, never under 26%. Follow-ups still pay 20% more each, and every quest's EXP is now rounded to the nearest 5.
- **At most 39 kills' worth** (`QUEST_MOST_KILLS`): a first quest pays no more than 39 of its map's average kill (`questKillExp`), so it stays under the 40 kills' worth from Daniel's 7 Dec "around 40x overall". The flat 30% took four maps past 40 (The Forest 1 44, The Forest 2 40, The Highlands 2 41, The Highlands 3 44), so these four get less than 30% more: The Forest 1 +15%, The Forest 2 +26%, The Highlands 2 +24%, The Highlands 3 +14%. All quests together pay 59,520 EXP (was 48,068, +24%).
- **Not changed**: the class quest (`CLASS_QUEST_COINS` 25 and `classQuestExp`, half a Lv. 10 bar), and the levelling pace in `shared/plainsPace.test.ts`, which models hunting only.
- **Older apps** show the old amounts on the Quest card; Convex pays the new ones and the claim's "+EXP" and "+coins" show what was paid.

| Map (middle level) | Coins before | Coins after | EXP before | EXP after | Share of the bar after | Kills | Kill coins |
| --- | --- | --- | --- | --- | --- | --- | --- |
| The Plains 1 (2) | 1 / 3 / 6 | 2 / 4 / 8 | 65 / 78 / 93 | 85 / 100 / 120 | 71% / 84% / 101% | 12 / 24 / 40 | 1 / 2 / 3 |
| The Plains 2 (4) | 1 / 4 / 8 | 2 / 5 / 10 | 123 / 147 / 177 | 160 / 190 / 230 | 61% / 72% / 87% | 12 / 30 / 50 | 1 / 2 / 4 |
| The Plains 3 (7) | 2 / 5 / 10 | 3 / 7 / 13 | 300 / 360 / 431 | 390 / 465 / 560 | 52% / 62% / 75% | 10 / 30 / 45 | 1 / 4 / 5 |
| The Forest 1 (10) | 7 / 8 / 10 | 9 / 10 / 13 | 767 / 920 / 1,104 | 885 / 1,060 / 1,275 | 42% / 50% / 60% | 15 / 30 / 48 | 2 / 5 / 7 |
| The Forest 2 (13) | 8 / 10 / 12 | 10 / 13 / 16 | 997 / 1,197 / 1,436 | 1,260 / 1,515 / 1,815 | 42% / 51% / 61% | 15 / 30 / 48 | 3 / 5 / 9 |
| The Forest 3 (16) | 10 / 12 / 13 | 13 / 16 / 17 | 1,321 / 1,586 / 1,903 | 1,720 / 2,060 / 2,475 | 41% / 49% / 59% | 15 / 30 / 48 | 3 / 6 / 10 |
| The Beach 1 (13) | 8 / 10 / 12 | 10 / 13 / 16 | 997 / 1,197 / 1,436 | 1,295 / 1,555 / 1,865 | 43% / 52% / 62% | 15 / 30 / 48 | 3 / 6 / 10 |
| The Beach 2 (15) | 10 / 12 / 13 | 13 / 16 / 17 | 1,201 / 1,442 / 1,730 | 1,560 / 1,875 / 2,250 | 42% / 50% / 60% | 15 / 30 / 48 | 3 / 6 / 9 |
| The Highlands 1 (19) | 12 / 13 / 15 | 16 / 17 / 20 | 1,772 / 2,127 / 2,552 | 2,305 / 2,765 / 3,315 | 39% / 47% / 56% | 15 / 30 / 48 | 4 / 8 / 14 |
| The Highlands 2 (22) | 13 / 15 / 17 | 17 / 20 / 22 | 2,397 / 2,877 / 3,452 | 2,965 / 3,555 / 4,270 | 36% / 43% / 51% | 15 / 30 / 48 | 4 / 8 / 14 |
| The Highlands 3 (25) | 15 / 17 / 18 | 20 / 22 / 23 | 3,265 / 3,917 / 4,701 | 3,730 / 4,475 / 5,375 | 32% / 38% / 46% | 15 / 30 / 48 | 5 / 10 / 15 |

"Kill coins" is what the quest's own kills bring on average: spoils at 2 coins each by their drop chance, plus `GEAR_DROP_CHANCE` of a gear drop near the monster's level sold at half price.

## Level cap 50 and a softer level gap (8 Dec 2026, `balance/level-cap-50-gap`)

The first slice of the Ruins and Mountains plan (Q3 and Q4, Daniel, 8 Dec 2026). No new maps, monsters or gear: those come with The Ruins.

- **Level cap** (Q3): `MAX_LEVEL` is 50 (was 30). The EXP curve keeps its shape, "every level is harder and longer than previous but not by a crazy amount": the bar still grows 1.12 times a level from Lv. 10's 2,130 and a monster's EXP 10% a level from Lv. 10's 25. Nothing else in the code assumed 30 as the top: the EXP bar and the fighter card show "Top" at `MAX_LEVEL`, `gainExp` and `settledProgress` stop there, and quests, the death penalty and points read the level as it is. A saved Lv. 30 profile keeps its level with an empty bar and starts filling it. Phones older than this release clamp anyone above 30 to Lv. 30 with a full bar in their own HUD; the room and Convex use the real level.

| Level | EXP to the next | Monster EXP at that level |
| --- | --- | --- |
| 30 | 20,547 | 168 |
| 31 | 23,012 | 185 |
| 32 | 25,774 | 204 |
| 33 | 28,866 | 224 |
| 34 | 32,330 | 246 |
| 35 | 36,210 | 271 |
| 36 | 40,555 | 298 |
| 37 | 45,422 | 328 |
| 38 | 50,873 | 361 |
| 39 | 56,977 | 397 |
| 40 | 63,815 | 436 |
| 41 | 71,472 | 480 |
| 42 | 80,049 | 528 |
| 43 | 89,655 | 581 |
| 44 | 100,414 | 639 |
| 45 | 112,463 | 703 |
| 46 | 125,959 | 773 |
| 47 | 141,074 | 850 |
| 48 | 158,003 | 935 |
| 49 | 176,963 | 1,029 |
| 50 | top | 1,131 |

  Lv. 30 to 50 is 1,480,433 EXP (Lv. 10 to 30 is 153,473). Class points keep growing one a level, so Lv. 50 has 43; what they buy past Lv. 30 is the class progression PR's question (Q12). Points past what a class can spend (from Lv. 38, three skills at rank 10 take 30) no longer keep the skills badge lit: `jobSkillsWaiting` counts class points only while some class skill or open upgrade can still be raised, as the beginner badge already stopped once `allMaxed`.
- **Level gap** (Q4, Daniel: "make the damage you do and take be less per level, currently it's 10% per level that is lower"): for each level a monster is above you, you deal 5% less (`dealtMultiplier`, never under 40%) and it hits you 8% harder (`takenMultiplier`). It was 10% less (never under 20%) and 15% harder. Being above a monster still gives no bonus.

| Levels above you | You deal (was) | It hits you (was) |
| --- | --- | --- |
| 1 | 95% (90%) | 108% (115%) |
| 2 | 90% (80%) | 116% (130%) |
| 3 | 85% (70%) | 124% (145%) |
| 4 | 80% (60%) | 132% (160%) |
| 12 and more | 40% (20% from 8) | +8% a level, no cap (+15%) |

  Hits to kill and damage taken a touch, before -> after, for a Warrior (a beginner below Lv. 10) with the best weapon and full armour Wilfred sells for their level, an average roll (the yardstick of `shared/plainsPace.test.ts`), after defence:

| Monster | Your level | Gap | Weapon, average hit | HP | Hits to kill | Defence | Damage a touch |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Slime (Lv. 11) | 11 | 0 | Apprentice greatsword 37 | 230 -> 220 | 7 -> 6 | 11 | 21 -> 21 |
| Slime (Lv. 11) | 10 | 1 | Apprentice greatsword 36 | 230 -> 220 | 8 -> 7 | 11 | 25 -> 23 |
| Slime (Lv. 11) | 9 | 2 | Steel sword 28.5 | 230 -> 220 | 11 -> 9 | 11 | 30 -> 26 |
| Slime (Lv. 11) | 8 | 3 | Iron sword 22 | 230 -> 220 | 15 -> 12 | 8 | 38 -> 31 |
| Slime (Lv. 11) | 7 | 4 | Iron sword 21 | 230 -> 220 | 19 -> 14 | 8 | 42 -> 34 |
| Blue slime (Lv. 14) | 13 | 1 | Apprentice greatsword 39 | 310 | 9 -> 9 | 11 | 35 -> 32 |
| Blue slime (Lv. 14) | 12 | 2 | Apprentice greatsword 38 | 310 | 11 -> 10 | 11 | 41 -> 35 |
| Blue slime (Lv. 14) | 11 | 3 | Apprentice greatsword 37 | 310 | 12 -> 10 | 11 | 47 -> 39 |
| Blue slime (Lv. 14) | 10 | 4 | Apprentice greatsword 36 | 310 | 15 -> 11 | 11 | 53 -> 42 |
| Snake (Lv. 18) | 17 | 1 | Apprentice greatsword 43 | 420 | 11 -> 11 | 16 | 37 -> 34 |
| Snake (Lv. 18) | 16 | 2 | Apprentice greatsword 42 | 420 | 13 -> 12 | 16 | 44 -> 37 |
| Snake (Lv. 18) | 15 | 3 | Apprentice greatsword 41 | 420 | 15 -> 13 | 16 | 51 -> 41 |
| Snake (Lv. 18) | 14 | 4 | Apprentice greatsword 40 | 420 | 18 -> 14 | 11 | 63 -> 50 |
| Bull (Lv. 26) | 26 | 0 | Knight greatsword 61.5 | 880 -> 970 | 15 -> 16 | 20 | 41 -> 41 |
| Bull (Lv. 26) | 25 | 1 | Knight greatsword 60.5 | 880 -> 970 | 17 -> 17 | 20 | 50 -> 46 |
| Bull (Lv. 26) | 24 | 2 | Knight greatsword 59.5 | 880 -> 970 | 19 -> 19 | 20 | 59 -> 51 |
| Bull (Lv. 26) | 23 | 3 | Knight greatsword 58.5 | 880 -> 970 | 22 -> 20 | 20 | 68 -> 56 |
| Bull (Lv. 26) | 22 | 4 | Knight greatsword 57.5 | 880 -> 970 | 26 -> 22 | 20 | 78 -> 61 |

- **Keeping the pace rule** (`shared/plainsPace.test.ts`, unchanged: no level quicker than the one before but Lv. 20, Lv. 20 5% to 15% quicker than Lv. 19, Lv. 2 to 10 each 10% to 30% longer, from Lv. 11 at most 13% longer). The softer gap makes the first level on each new map cheaper, because the harder monster there is above you. With today's monsters it broke the rule four times: Lv. 10 took 30.01% longer than Lv. 9 (Lv. 9 got quicker on The Forest 1's slime), Lv. 12 was 0.4% quicker than Lv. 11, Lv. 15 1.3% quicker than Lv. 14, and Lv. 24 4.2% quicker than Lv. 23 (#855's measurement). Monster HP, searched in steps of 5 to 10 against the same model, fixes all four; EXP is untouched, so every monster still pays `monsterExp` of its level:
  - **Mushroom** (The Forest 1, Lv. 9): 160 -> **180** HP. Lv. 10 is now 22% longer than Lv. 9.
  - **Slime** (The Forest 1, Lv. 11): 230 -> **220** HP. With the mushroom, Lv. 12 is 3.6% longer than Lv. 11.
  - **Monkey** (The Forest 3, Lv. 16): 350 -> **370** HP. Lv. 15 is 3.6% longer than Lv. 14 (still under the lobster's 385, as the Beach test wants).
  - **Bull** (The Highlands 3, Lv. 26): 880 -> **970** HP. Lv. 24 is 0.4% longer than Lv. 23, as #855 left it.
  - Tried first: the horned mushroom (The Forest 2) at 275 to 280 fixes Lv. 12 too, but it is in the knockback test's three kinds, and a Warrior's hits stop holding it still (your knockback scales with the share of its HP a hit takes), so the fix sits on The Forest 1 instead. The blue slime at 350 fixes it as well but breaks the order the Beach test pins (it must stay under the pig's 325).

  Minutes a level on the yardstick, main -> this PR (unchanged levels left out): Lv. 6 6.5 -> 6.0, Lv. 10 14.1 -> 13.6, Lv. 11 15.2 -> 14.6, Lv. 12 15.6 -> 15.2, Lv. 15 19.4 -> 18.5, Lv. 16 19.7 -> 19.2, Lv. 18 23.7 -> 21.9, Lv. 19 24.0 -> 22.9, Lv. 21 22.2 -> 21.7, Lv. 22 24.3 -> 23.7, Lv. 26 28.8 -> 29.6, Lv. 27 32.3 -> 33.1, Lv. 28 35.2 -> 37.1, Lv. 29 39.4 -> 41.6. Lv. 1 to 10 is 52.1 minutes (52.5), Lv. 10 to 30 7.85 hours (7.87), Lv. 20 6% quicker than Lv. 19 (10%).
- **Tests**: the pace test still covers Lv. 1 to 29 (`PACED_UNTIL`, the levels today's maps are built for); levels past 30 have no map yet, so The Ruins PR moves it up with its maps. The armour test pins Runed at Lv. 30 instead of the cap. `shared/plains.test.ts` pins the Lv. 30 to 49 bars, monster EXP to Lv. 50 and the new gap rates.
## Quest coins down, quest EXP +20%, spoils by region (8 Dec 2026, `balance/quest-coins-spoils`)

Daniel, 8 Dec, after #858: "for quests paying more, make the coins stay the same or even give less than current, around 30%? For exp, instead of 30% just do around 20% more than before. Also spoils should give 1 coin for mobs in plains and forest, and 2 for highlands and ruins in the future".

- **Quest coins**: about 30% less than before #858, rounded, at least 1. All 33 quests pay 233 coins (330 before #858, 433 with it). Each follow-up still pays more than the one before it.
- **Quest EXP** (`questBarShare`): `24% + 48% / (1 + (L - 1) / 6)` (20% more than the 20% + 40% before #858): 72% at Lv. 1, 60% at Lv. 3, 46% at Lv. 8, 36% at Lv. 19, never under 24%. #858's 39 kills' worth cap (`QUEST_MOST_KILLS`) and the round to 5 stay. The cap holds The Forest 1 (885, +15%) and The Highlands 3 (3,730, +14%) where #858 had them; every other quest is +18% to +23% on before #858 (the round to 5 moves the small Plains 1 numbers most). All quests pay 56,855 EXP (48,068 before #858, 59,520 with it).
- **Spoils** (`spoilPrice`): Wilfred pays by the region of the map the spoil's monster lives in (`SPOIL_PRICE`): 1 coin for The Plains, The Forest and The Beach (was 2), 2 for The Highlands (unchanged), and 2 for The Ruins and The Mountains when their maps come (a map id starting `ruins` or `mountains`). `SPOILS` no longer carries a price; Convex's `sellSpoils` and Wilfred's shop both read `spoilPrice`. Gear sells for half its price as before (`sellPrice`).
- **Class quest**: 25 coins, unchanged. It is a one-off for beating the Giant Snail, and next to The Forest 1's three quests (18 coins now) and the 80-coin class weapon it isn't out of line.
- **Older apps** show the old quest amounts and 2 coins a spoil in Wilfred's shop; Convex pays the new ones and the sale and claim show what was paid.

| Map (middle level) | Coins before #858 | Coins with #858 | Coins now | EXP before #858 | EXP with #858 | EXP now | Share of the bar now | Kill coins now |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| The Plains 1 (2) | 1 / 3 / 6 | 2 / 4 / 8 | 1 / 2 / 4 | 65 / 78 / 93 | 85 / 100 / 120 | 80 / 95 / 110 | 67% / 80% / 92% | 1 / 1 / 2 |
| The Plains 2 (4) | 1 / 4 / 8 | 2 / 5 / 10 | 1 / 3 / 6 | 123 / 147 / 177 | 160 / 190 / 230 | 145 / 175 / 210 | 55% / 67% / 80% | 1 / 2 / 4 |
| The Plains 3 (7) | 2 / 5 / 10 | 3 / 7 / 13 | 1 / 4 / 7 | 300 / 360 / 431 | 390 / 465 / 560 | 360 / 430 / 520 | 48% / 57% / 69% | 1 / 3 / 5 |
| The Forest 1 (10) | 7 / 8 / 10 | 9 / 10 / 13 | 5 / 6 / 7 | 767 / 920 / 1,104 | 885 / 1,060 / 1,275 | 885 / 1,060 / 1,275 | 42% / 50% / 60% | 2 / 4 / 6 |
| The Forest 2 (13) | 8 / 10 / 12 | 10 / 13 / 16 | 6 / 7 / 8 | 997 / 1,197 / 1,436 | 1,260 / 1,515 / 1,815 | 1,195 / 1,435 / 1,725 | 40% / 48% / 58% | 2 / 5 / 8 |
| The Forest 3 (16) | 10 / 12 / 13 | 13 / 16 / 17 | 7 / 8 / 9 | 1,321 / 1,586 / 1,903 | 1,720 / 2,060 / 2,475 | 1,585 / 1,905 / 2,285 | 38% / 45% / 54% | 3 / 6 / 9 |
| The Beach 1 (13) | 8 / 10 / 12 | 10 / 13 / 16 | 6 / 7 / 8 | 997 / 1,197 / 1,436 | 1,295 / 1,555 / 1,865 | 1,195 / 1,435 / 1,725 | 40% / 48% / 58% | 3 / 5 / 9 |
| The Beach 2 (15) | 10 / 12 / 13 | 13 / 16 / 17 | 7 / 8 / 9 | 1,201 / 1,442 / 1,730 | 1,560 / 1,875 / 2,250 | 1,440 / 1,730 / 2,075 | 38% / 46% / 55% | 3 / 5 / 8 |
| The Highlands 1 (19) | 12 / 13 / 15 | 16 / 17 / 20 | 8 / 9 / 11 | 1,772 / 2,127 / 2,552 | 2,305 / 2,765 / 3,315 | 2,125 / 2,550 / 3,060 | 36% / 43% / 52% | 4 / 9 / 14 |
| The Highlands 2 (22) | 13 / 15 / 17 | 17 / 20 / 22 | 9 / 11 / 12 | 2,397 / 2,877 / 3,452 | 2,965 / 3,555 / 4,270 | 2,875 / 3,450 / 4,140 | 35% / 42% / 50% | 4 / 9 / 14 |
| The Highlands 3 (25) | 15 / 17 / 18 | 20 / 22 / 23 | 11 / 12 / 13 | 3,265 / 3,917 / 4,701 | 3,730 / 4,475 / 5,375 | 3,730 / 4,475 / 5,375 | 32% / 38% / 46% | 5 / 10 / 15 |

"Kill coins now" is what the quest's own kills bring on average at the new spoil prices: spoils by their drop chance, plus `GEAR_DROP_CHANCE` of a gear drop near the monster's level sold at half price. A quest's coins are now 0.8 to 2.8 times what its own kills sell for: first quests the most, a third quest about level with its kills.

## Faster levelling: smaller EXP bars (9 Dec 2026, `balance/faster-levelling`)

Daniel, 9 Dec: "make it a bit easier to lvl overall so that 30-50 isn't 25 hrs but around 15 hrs, so 1-30 becomes even easier", then: Lv. 1 to 30 about 20% faster than before, Lv. 30 to 50 about 15 hours, keeping "no level quicker than the one before"; and "keep today's quest exp numbers".

- **The bar** (`expToNext`): `LEVEL_10_BAR` 2,130 to 2,130 x `BAR_CUT` (0.8) = 1,704, so every bar up to Lv. 30 is 0.8 of what it was, in the same shape (1.29 a level and 1.71 into a new map below Lv. 10, 1.12 a level from Lv. 10). From Lv. 30 the bar grows 1.09 a level (`TOP_GROWTH`) instead of 1.12, so Lv. 30 to 50 takes 15 hours. Bars: 74 at Lv. 1, 1,704 at Lv. 10, 5,292 at Lv. 20, 16,437 at Lv. 30, 38,913 at Lv. 40, 84,515 at Lv. 49. Lv. 1 to 10 totals 3,969 (was 4,963), Lv. 10 to 30 122,775 (was 153,473), Lv. 30 to 50 840,935 (was 1,480,433).
- **The pace rule holds**: up to Lv. 30 every level's time is 0.8 of before, so the pace test's growth bounds pass unchanged; only its time targets moved. From Lv. 31 each level's time grows 1.09 / 1.12 (0.973) times what it did. On the planned Ruins and Mountains numbers each level there took at least 4.1% longer than the one before, so it still takes at least 1.3% longer (the Lv. 30 and 40 weapon levels aside, 5% and 9% quicker than the level before).
- **Monster EXP and HP** unchanged, so the Ruins and Mountains plan's monster numbers stay as they are.
- **Quest EXP unchanged** (Daniel, 9 Dec: "keep today's quest exp numbers"): `questExp` and `classQuestExp` read `questBar`, the bar before the cut (the unrounded bar / `BAR_CUT`, rounded), so every quest pays exactly what it did: The Plains 1 80 / 95 / 110, The Forest 1 885 / 1,060 / 1,275, The Highlands 3 3,730 / 4,475 / 5,375, the class quest 1,065. A quest is now 1.25 times the share of a level it was. No quest sits at Lv. 30 or above yet; a Ruins 3 or Mountains quest will get the tapered bar / 0.8, not the old 1.12 curve.
- **Saved progress**: Convex reads every profile through `settledProgress`, so EXP saved under the old bars past the new one carries into the next level with the rest, on the next read, join and save; nobody goes down. A row last saved under the 8 Dec bars goes up one level at most (its EXP is below the old bar, which is under the new bar plus the next). A row last saved before the 4 Dec curve (80 x 1.44^(L - 1)) at Lv. 13 or 14 can go up two or three (6,359 at Lv. 13 is Lv. 15 with 1,284); the test walks every level to 14 and checks every point of EXP is kept. At Lv. 49, EXP past the new bar takes you to Lv. 50, where EXP is 0 as always.
- **Older apps** draw the EXP bar against the old, bigger bar until they update (the bar looks less full); levels and EXP come from Convex and the room.

Hunting hours on the pace test's yardstick (`shared/plainsPace.test.ts`), with The Ruins and The Mountains as planned in `docs/plains/plans/next-work-guide.md` from Lv. 23:

| Levels | Before | Now |
| --- | --- | --- |
| 1 to 10 | 0.87 (52 min) | 0.69 (42 min) |
| 10 to 20 | 3.0 | 2.4 |
| 20 to 30 | 4.9 | 3.9 |
| 30 to 40 | 8.8 | 6.1 |
| 40 to 50 | 16.6 | 8.8 |
| 1 to 30 | 8.8 | 7.0 (-20%) |
| 30 to 50 | 25.4 | 15.0 |

## The Ruins 1 to 3 and the Golem King as built (9 Dec 2026, `feat/plains-ruins`)

Work item 2a of the next-work guide (#862). Daniel, 8 Dec: "The Ruins 1-3: Lv. 23-27, 27-31, 31-35 (contiguous, 4 levels per map), branch off The Highlands 2 (existing shut gate becomes the portal)" (Q1); "Ruins 1 bats+skeletons, Ruins 2 skeletons+mummies, Ruins 3 mummies+stone golems. Golems slow heavy hitters; bats dart in/out like the hawk dive" (Q5); "Golem King in The Ruins 3, Great Yeti in The Mountains 3, 1/10 gear drop like the Giant Snail" (Q7); "Golem King drops a Runed piece" (Q16); and Q8, "drop \"mountains\" from The Highlands' Avoid list". Built on main after the level cap 50 (#861), faster levelling (#863) and the Giant Monkey and Giant Bull (#872), whose boss rules it follows.

- **Maps** (`PLAINS`, ids `ruins1` to `ruins3`, after the Highlands in `PLAINS_MAPS`): The Ruins 1 (Lv. 23-27, bats and skeletons), 2 (Lv. 27-31, skeletons and mummies) and 3 (Lv. 31-35, mummies and stone golems). The Highlands 2's branch gate (`BRANCH_GATE`, where the shut Ruins gate stood) is now a portal to The Ruins 1; each Ruins map leads on through its far gate and back through its near gate. Two of the easier monster spawn for each harder one; kill credit 20 a minute; pines and round trees along the sides, clear of every gate spot, the signpost and the start. Teleport needs Lv. 23, 27 and 31; portals take anyone. World pads (`PORTALS`): The Highlands 2 gains a pad to The Ruins 1 at the branch spot, and each Ruins map has its near and far pads.
- **Monsters** (EXP from `monsterExp`; HP and touch are the guide's starting values, which pass the pace test unchanged):

| Monster | Map | Level | HP | Touch | EXP | Wander / chase (x walk) | Gait | Move | Spoil (2 coins) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Bat | Ruins 1 | 24 | 680 | 53-60 | 95 | 0.30 perched / 0.85 aloft | hop (perched) | dive | Bat wing, 2.5% |
| Skeleton | Ruins 1 and 2 | 26 | 770 | 57-65 | 115 | 0.40 / 0.62 | trot | none | Old bone, 2.5% |
| Mummy | Ruins 2 and 3 | 30 | 1,120 | 65-74 | 168 | 0.30 / 0.46 | glide | none | Linen wrap, 2.5% |
| Stone golem | Ruins 3 | 34 | 1,400 | 73-83 | 246 | 0.25 / 0.40 | trot | slam | Golem core, 2.5% |
| Golem King (boss) | Ruins 3 | 36 | 12,000 | 84-95 | 2,110 | 0.25 / 0.42 | trot | slam, boulders | Golem core, 20% |

- **The bat darts in and out** (Q5): the hawk's dive (`MoveSpec` kind `dive`, the same `flies`, `TAKEOFF_MS`, `HAWK_HIGH` and `ORBIT_RADIUS`), with a quicker dive (300 ms, the hawk's 350), shorter gaps (2.0 to 3.2 s, the hawk's 2.9 to 4.3) and a shorter stay on the ground after (`lowMs` 1.6 s, the hawk's 2.5), so it is in reach in short bursts. Its dive does 61-69 (about 15% over its touch, as the hawk's), knockback 0.8. **Picked**: these numbers; tune them on staging if bats feel like a chore.
- **Skeletons and mummies**: nothing decided (the guide), so plain chasers with no move. (Since `feat/more-boss-moves` a skeleton throws a bone and a mummy breathes grave dust.)
- **The stone golem slams** (Q5, "slow heavy hitters"): the slowest walker of the Ruins (chase 0.40), with the hardest touch, and a slam: within 1.3 units it stands still for 1 s over a red ring of 1.5 round itself, then hurts whoever is still in it for 96-108 (knockback 1.4); then 3.5 to 6 s before the next. It is the boss `StompSpec` on a regular monster: the room's stomp code ran for any monster with one already, and a hit no longer stuns or pushes any monster winding up a stomp (it was bosses only, the one kind that had one). **Picked**: the slam, over the guide's "none".
- **The Golem King** (Q7, Q16; #872's rules for every boss): Lv. 36, one above The Ruins 3's top; 12,000 HP (about 8.6 golems, the Giant Bull is 8.4 bulls), so a fight is a little longer than the Giant Bull's; the stone golem's EXP per HP (2,110), split by damage among those alive on the map at the kill; steady (no hit stuns or pushes it). It comes 1 to 1.5 minutes after the room opens and after each kill, with the banner "Stone grinds on stone in The Ruins 3...". Up close (3 units) it slams a 3.2 ring round itself (1.3 s wind-up, 120-138, knockback 1.7); from 3 to 7 units it throws boulders, either four at where you stand, 0.45 s apart (90-104 each, ring 1.0), or twelve all round it at once on six rays at 2.5 and 5 units (90-104, you're hit once). One move every 3 to 6 s. Drops 1 in 10: a Runed helmet, a Runed plate or the killer's Lv. 30 class weapon, a third each (the Giant Bull's drop list: there is no Lv. 40 gear until work item 2c), and its spoil, a Golem core, at 20%. The phone draws its boulders where the Giant Monkey's coconuts go (`MoveFx.tsx`, `SHOT_ART`). **Picked**: its moves, HP, damage and banner.
- **The shut Mountains gate**: the shut-gate code moved, not removed. `RUINS` became `MOUNTAINS` (`{ title: "The Mountains", recommended: [35, 47], note: "Coming soon", closed: "The Mountains aren't open yet" }`), and The Ruins 3's far gate (`FAR_GATE`) is shut with it until work item 3. A shut gate now carries its own `closed` text, which the note under it reads (`plains-shut-note`), and its label is `plains-portal-shut`. The World map's locked spot is now The Mountains (`LOCKED_SPOTS`, `world-map-spot-mountains`), past The Ruins 3 on a dashed road, in a region of its own with snowy peaks (`worldMapArt.ts`, ground `mountains`); tapping it says "The Mountains aren't open yet." The Highlands' _Avoid_ list drops "mountains" (Q8).
- **The World map** is 960 wide (was 740): The Ruins 1 to 3 on the branch row from straight under The Highlands 2 (x 602, 732, 862), The Ruins region from 540 to 910 with its title above the row, and The Mountains region from 740 to 960 with the locked spot at (902, middle row). Redrawn with `node scripts/world-map-art.mjs`.
- **Quests** (three a signpost; coins carry on from The Highlands, each follow-up and each map's first more than the one before; EXP from `questExp`, no `firstQuestExp`):

| Map | Quests (goal) | Coins | EXP |
| --- | --- | --- | --- |
| The Ruins 1 | Bats in the belfry (10 bats, 5 skeletons), Bone dry (20, 10), Skeleton crew (32, 16) | 12 / 13 / 15 | 3,915 / 4,700 / 5,640 |
| The Ruins 2 | Under wraps (10 skeletons, 5 mummies), Bare bones (20, 10), Curse of the tomb (32, 16) | 13 / 15 / 16 | 5,175 / 6,210 / 7,450 |
| The Ruins 3 | Set in stone (10 mummies, 5 stone golems), Rock bottom (20, 10), Heart of stone (32, 16) | 15 / 16 / 18 | 7,565 / 9,080 / 10,895 |

  Each first quest is 39 kills' worth (`QUEST_MOST_KILLS`). The Ruins 3 (middle level 33) reads #863's slower-growing bar / 0.8, so it pays less than the old 1.12 curve would have. **Picked**: the quest titles and the spoil names.
- **The main road and the pace test** (decided here, as the guide asked). `plainsPace.test.ts` hunts on the highest main-road map you may enter. The Mountains will come through The Ruins 3 (Q2), so the main road is now The Plains, The Forest, The Highlands 1 and 2, The Ruins (and later The Mountains): **The Highlands 3 joins the Beach in `BRANCH_MAPS`**, a dead end beside The Ruins 1. Without that, the model would hunt The Ruins 1 at Lv. 23 and The Highlands 3 at Lv. 24 to 26, which is not the road anyone walks on to the Ruins. The branch test holds it: The Highlands 3 at Lv. 24 to 27 takes 0.97, 0.95, 0.90 and 0.95 of the main road's time at the same level (inside 15%), none quicker than its level before. **`PACED_UNTIL` is 35** (the top of the Ruins; 50 with the Mountains). **The weapon-level rule covers Lv. 30 as well as 20** (`WEAPON_LEVELS`): each may be 5% to 15% quicker than the level before; Lv. 30 is 5.2% quicker. A new test pins the Ruins: each level from 23 to 34 takes 3% to 10% longer than the last (Lv. 30 aside) and Lv. 30 to 35 takes 2 to 3.5 hours (2.75). Every other bound passes unchanged; Lv. 10 to 30 is now 6.35 hours (pinned 5.6 to 7).

  Minutes a level on the yardstick: Lv. 22 18.9 (The Highlands 2); The Ruins 1 Lv. 23 to 26: 20.7, 21.8, 24.0, 26.3; The Ruins 2 Lv. 27 to 30: 27.9, 30.2, 32.0, 30.3; The Ruins 3 Lv. 31 to 34: 31.3, 33.0, 34.1, 36.5.

  Hits a kill on the yardstick (a Warrior's best class weapon rolled once a second, the level gap applied):

| Monster | Lv. 23 | 24 | 25 | 26 | 27 | 28 | 29 | 30 | 31 | 32 | 33 | 34 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Bat | 13 | 12 | 12 | 12 | 11 | 11 | 11 | 9 | 9 | 9 | 9 | 9 |
| Skeleton | 16 | 15 | 14 | 13 | 13 | 13 | 12 | 10 | 10 | 10 | 10 | 10 |
| Mummy | 30 | 27 | 25 | 23 | 22 | 20 | 19 | 15 | 15 | 15 | 14 | 14 |
| Stone golem | 54 | 48 | 43 | 38 | 35 | 32 | 29 | 23 | 22 | 20 | 19 | 18 |

  On each map's own levels: The Ruins 1 12 to 16, The Ruins 2 10 to 22, The Ruins 3 14 to 22. The Golem King takes about 165 rolls at Lv. 34 and 155 at Lv. 35.
- **Armour**: the Runed set (24 Defence) still cuts 30% to 45% of an on-level touch at Lv. 30 (the mummy's 65-74: 34.5%), as `plainsGear.test.ts` checks.
- **Older apps** (2.17.x and before): they don't know the Ruins ids, so a player saved in the Ruins sees the Garden (`placeFrom`) and never opens a Ruins room; their World map has the old shut Ruins spot. In The Highlands 2 an older phone still draws the shut Ruins gate where the portal now is: standing on it for 1.5 s, the room sends `portal` to `ruins1`, which the older phone ignores because its own `portalAt` finds no portal there (#750's guard), and the portal aura repeats while it stands there, as with the Beaches' and the Highlands' gates. Its note still reads "The Ruins aren't open yet". It is only a drawing: The Highlands 2's other two gates work as before, so nobody is left without a way out. The new monsters, the slam on a regular monster and the Golem King are only in Ruins rooms, which older phones never join, so the Golem King needs no `SAID_BOSSES` entry. Convex: `travel` and `acceptClaim` read the maps from `PLAINS`; no schema change, no new function; `world.places` returns three more counts.
- **Art** (Garden classic through agy, Gemini 4 Hydrogen, one picture a call; `docs/plains/art/`, copied to `assets/images/plains/`): Gemini drew the bat (perched, flying, defeated), the skeleton, the mummy and the stone golem, each standing and defeated; white backgrounds made transparent. Its image quota ran out partway, so the Golem King (the stone golem darkened, with a gold crown), the four spoils, the boulder and the three fields (The Highlands' re-tinted) shipped in #874 as stand-ins drawn here.
- **Art, the redraws** (13 Dec, `feat/plains-ruins-art`): Gemini (Garden classic through agy, one picture a call) drew all ten stand-ins at the same names and sizes, so no code changed: the Golem King (dark stone, amber runes and eyes, a carved crown with gold trim) and him defeated, the four spoils, the boulder (also the Great Yeti's avalanche) and the three fields. The fields keep the stand-ins' horizon, bands and path, with ruins on the horizon and only flat things on the ground.
- **Tests**: `shared/plainsRuins.test.ts` (maps, chain and levels, any level through the branch gate, spawn shares, trees, the ladder, golems slow and heavy, the bat's dive and its early end, the golem's slam and that a hit doesn't stop it, the Golem King's numbers, timer, moves by range, drops and save, the shut Mountains gate, quests and spoils); updated `shared/plainsHighlands.test.ts` (the branch gate leads to The Ruins 1), `shared/plainsPace.test.ts`, `shared/plains.test.ts`, `shared/world.test.ts`, `convex/plains.test.ts` (The Highlands 2 to The Ruins 3 and back on foot at Lv. 21, teleports from Lv. 23, 27 and 31, Bats in the belfry pays 12 coins and 3,915 EXP), `convex/world.test.ts`, `src/world/plains/worldMapLayout.test.ts`, `questMaps.test.ts`. Web checks: new `plains-ruins` (seeded Lv. 31 Warrior, person 95: the World map with The Ruins and the shut Mountains and its notice, a teleport to The Ruins 2, The Highlands 2's branch gate walked into The Ruins 1, The Ruins 3's shut Mountains gate) and `plains-golem-king` (seeded Lv. 35 Warrior in the Runed set, person 96: its banner, slam and boulders, through `plainsBossCheck.mjs`, which now takes how many star rings to wait for, and `farMoves`: up close a boss with a stomp always stomps, so for its boulders the Warrior lets go of the attack and keeps 4 to 6.5 units off, and the check fails unless one comes); iOS `plains-ruins.ios.yaml` (the same Lv. 35 Warrior teleports to The Ruins 3 and photographs the Golem King's banner: inside a Plains map Maestro finds nothing on iOS to assert on). The Ruins check's Lv. 31 Warrior wears the Runed set, and its walk to the far gate takes up to 400 steps; `plains-highlands` no longer walks onto a shut gate; `plains-quest-maps` lists the Ruins.
- **Schema**: none.

## The Desert 1 to 3 and the Sand Wyrm as built (10 Dec 2026, `feat/plains-desert`)

Daniel, 9 Dec: "after the mountains change, think of a new area to go from the highlands which is 5 levels per area and has 3 types of monsters and implement it". The orchestrator's brief picked the rest, and the open questions took its recommendations (it merges without Daniel's answer): The Desert, Lv. 47 to 62 in three maps of 5 levels, through a new far gate in The Highlands 3; scorpions that poison, sand worms that burrow, vultures that circle and dive; a boss in The Desert 3 that drops a new armour tier above Dragonscale. Built in parallel with The Mountains (Lv. 35 to 47) and The Outpost, on main after #876 (Obsidian, Dragonscale, Lv. 40 and 50 weapons).

- **Maps** (`PLAINS`, ids `desert1` to `desert3`, after the Ruins in `PLAINS_MAPS`): The Desert 1 (Lv. 47-52, scorpion, scorpion, sand worm), 2 (Lv. 52-57, sand worm, sand worm, vulture) and 3 (Lv. 57-62, vulture, vulture, sand worm). The Highlands 3's far gate (`FAR_GATE`, an empty spot until now) is a portal to The Desert 1; each Desert map leads on through its far gate and back through its near gate. Teleport needs Lv. 47, 52 and 57; portals take anyone. Kill credit 20 a minute; cacti (new `TreeKind` `cactus`) and a palm or two, clear of every gate, the signpost and the start. The phone draws no grass tufts, flowers or butterflies on its sand (`hasMeadow`), which is also less to draw. World pads (`PORTALS`): The Highlands 3 gains a pad to The Desert 1, and each Desert map has its near and far pads. The Highlands 3 keeps its trees, so an older phone's collision matches the room's.
- **Three kinds, not two a map.** The Desert 3 has no fourth monster to pair with the vulture, so it reuses the sand worm (Lv. 52) as its easier kind, not the scorpion (Lv. 48, nine levels under the map). **Picked**: sand worms in The Desert 3.
- **Monsters** (EXP from `monsterExp`; HP set so each level from 47 takes 3% to 10% longer than the last on the pace yardstick, with the Lv. 50 weapons' step down):

| Monster | Map | Level | HP | Touch | EXP | Wander / chase (x walk) | Gait | Move | Spoil (2 coins) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Scorpion | Desert 1 | 47 | 4,100 (3,800 until #877) | 99-112 | 850 | 0.40 / 0.70 | scuttle | poison sting | Scorpion stinger, 2.5% |
| Sand worm | Desert 1, 2, 3 | 52 | 4,800 | 109-123 | 1,369 | 0.30 / 0.50 | wiggle | burrow | Worm tooth, 2.5% |
| Vulture | Desert 2 and 3 | 57 | 7,600 | 119-134 | 2,205 | 0.30 / 0.90 | hop (perched) | dive | Vulture talon, 2.5% |
| Sand Wyrm (boss) | Desert 3 | 63 | 65,000 | 137-154 | 18,900 | 0.30 / 0.45 | wiggle | thrash, burrow, sand spouts | Worm tooth, 20% |

- **Poison** (new `MonsterSpec.poison`, the scorpion's): a touch that lands starts four more ticks, one a second, of 14 to 17 each (about 13% of the touch each, 55% in all). A second sting starts the four again; it never stacks. A tick goes through armour (it is not a touch) but Iron Wall and a shield cut it as they cut a touch; it doesn't push, counts as a hurt for the teleport's calm, and skips while you're safe (respawn shield, standing at the start). It ends on death, on leaving the map and after the fourth. The room sends each tick as a `hurt` with `poison: true`; the phone shows it as a smaller green number (`colours.poison`). Combat stays in the room: no Convex call a tick. **Picked**: these numbers.
- **The burrow** (new `MoveKind` `burrow`, the sand worm's and the Sand Wyrm's): from 2.5 to 7 units it sinks for 1 s while a red ring (radius 1.3) marks where you stand, runs under the sand for 0.5 s to it and bursts up, hurting whoever is still in the ring for 126 to 142 (about 15% over its touch, as the hawk's dive), knockback 1.4; then 3.5 to 5.5 s before the next. Under 2.5 it just bites. It reuses the charge's flight between two spots (`stepMove`), the ring the room already sends for a throw (`markShape`), and a pose on the phone (`burrowPose`): flattening into the sand in the wind-up, a low mound in flight, up at the end. **Picked**: these numbers.
- **The vulture** is the hawk's dive (`MoveSpec` kind `dive`, with `flies`, the hawk's take-off, height and circling), slower to start again (gaps 2.6 to 4 s) and longer on the ground after (`lowMs` 2.2 s); 137 to 154, knockback 1.0. Gemini's art isn't in yet (see Art).
- **The Sand Wyrm** (#872's rules for every boss): Lv. 63, one above The Desert 3's top; 65,000 HP (about 8.6 vultures, the Golem King is 8.6 golems); the vulture's EXP per HP rounded (18,900), split by damage among those alive on the map at the kill; steady. It comes 1 to 1.5 minutes after the room opens and after each kill, with the banner "The sand shifts in The Desert 3...". Up close (3 units) it thrashes a 3.2 ring round itself (1.3 s wind-up, 200 to 225, knockback 1.7); from 3 to 9 units it burrows at you (ring 2.0, 175 to 195, knockback 1.8), and from 3 to 7 it may send sand up all round it on eight rays at 2.5 and 5 units (160 to 180, you're hit once), drawn as sand clumps where the Giant Monkey's coconuts go. One move every 3 to 6 s. (Since `feat/more-boss-moves` it also blasts sand in a cone, at any range up to 7.) Drops 1 in 10: a Sunforged helmet, a Sunforged plate or the killer's Lv. 50 class weapon, a third each, and its spoil, a Worm tooth, at 20%. **Picked**: its name, moves, HP, damage and banner.
- **Sunforged armour** (tier 9, its own gold metal, `tierMetal`): a Lv. 60 helmet (18 Defence, 280 coins) and plate (23, 370), the next step on #876's line (Defence +2 and +3 a tier would be 17 and 22; one more each keeps the set at 32% of the Lv. 60 on-level touch, the vulture's 119-134, inside the 30% to 45% band, where 39 would sit at 30.8%; prices keep #876's widening gaps). The Sand Wyrm drops it, and so does any Lv. 57 monster (`gearDropsAt`: the vulture); scorpions and sand worms drop Dragonscale. It is sold with the other Lv. 30 and up gear: Wilfred's today, Daniel Kim's once The Outpost lands (its seller rule is by level, so Sunforged needs nothing more there). (Since `feat/plains-outpost` it is Daniel Kim's.) **Nobody can wear it yet**: it needs Lv. 60 and the cap is 50, so until the cap rises it is a trophy and a sell. **Picked**: the name, numbers and colour.
- **The World map** is 1,230 wide (was 960): The Desert 1 to 3 at x 1,012, 1,092 and 1,172 (top, middle, top rows), on a road on from The Highlands 3, in The Desert region (960 to 1,230, ground `desert`: dunes and little cacti). Redrawn with `node scripts/world-map-art.mjs`.
- **Quests** (three a signpost; coins carry on from The Ruins; EXP from `questExp`):

| Map | Quests (goal) | Coins | EXP |
| --- | --- | --- | --- |
| The Desert 1 | Sting operation (10 scorpions, 5 sand worms), Shifting sands (20, 10), A sting in the tail (32, 16) | 20 / 21 / 23 | 30,990 / 37,185 / 44,625 |
| The Desert 2 | Can of worms (10 sand worms, 5 vultures), Circling overhead (20, 10), Dust to dust (32, 16) | 21 / 23 / 24 | 46,945 / 56,335 / 67,600 |
| The Desert 3 | Picked clean (10 vultures, 5 sand worms), High noon (20, 10), Lord of the dunes (32, 16) | 23 / 24 / 26 | 71,280 / 85,535 / 102,640 |

  The Desert 3's middle level (59) is over the cap, so the quest test that checks `questExp` against the bar skips maps whose quest level is at the cap or over.
- **The pace test and the cap.** `MAX_LEVEL` stays 50. The Desert is on the main road (not a branch), so `plainsPace.test.ts` hunts The Desert 1 from Lv. 47; a new test pins Lv. 48 and 49 each 3% to 10% longer than the level before (the test's model: 51.6, 54.6 and 56.9 minutes at Lv. 47 to 49, steps of 5.9% and 4.2%). Lv. 47 to 49 gain only about 1.09 x (the level gap closing on the sand worm) a level, so with the scorpion at Lv. 48 the step to 48 was 1.7%; at Lv. 47, with 3,800 HP, it clears the 3% floor. The Desert 1 at Lv. 47 is about 0.6 of Lv. 46's time in The Ruins 3, which is the main road's top until The Mountains land. **Untested above the cap**: every level from 50 on. On the pace test's yardstick (`killMs`: the weapon's roll plus `level - 1` from `swordDamage`, times `dealtMultiplier`), with no weapon past Lv. 50 and the EXP bar assumed to grow 9% a level past Lv. 49, a Lv. 52 to 56 player takes 61 to 75 minutes a level in The Desert 2 and Lv. 57 to 62 79 to 117 in The Desert 3 (Lv. 50 in The Desert 1: 57). Hits a kill with the Lv. 50 class weapon (121 to 131 a roll at Lv. 50, 131 to 141 at Lv. 60, the level gap applied): at Lv. 50, scorpion 31, sand worm 43, vulture 93, the Sand Wyrm about 1,290; at Lv. 60 (above the cap, same weapon), scorpion 28, sand worm 36, vulture 56, the Sand Wyrm about 563, a fight for a party. A Lv. 60 weapon would bring those down when the cap rises.
- **Older apps** (2.17.x and before): they don't know the Desert ids, so a player saved in the Desert sees the Garden (`placeFrom`) and never opens a Desert room; their World map ends at The Mountains. In The Highlands 3 an older phone draws no far gate: standing on its spot for 1.5 s, the room sends `portal` to `desert1`, which the older phone ignores because its own `portalAt` finds no portal there (#750's guard), and the portal aura repeats while it stands there, as with the Ruins gate. The Highlands 3's near gate works as before. Scorpions, poison ticks, the burrow and the Sand Wyrm are only in Desert rooms, which older phones never join, so the `hurt` event's new `poison` field and the boss need no `SAID_BOSSES` entry. Convex: `travel` and `acceptClaim` read the maps from `PLAINS`; no schema change, no new function; `world.places` returns three more counts.
- **Art** (`docs/plains/art/`, copied to `assets/images/plains/`): Gemini (Garden classic through agy) drew the scorpion, the sand worm and The Desert 1's field; its image quota ran out after them (10 Dec, about 4 hours to reset). Stand-ins drawn here until it is back: the scorpion and sand worm defeated (turned and greyed), the Sand Wyrm (the sand worm gilded), the vulture (the hawk's three, darkened and browned), The Desert 2 and 3's fields (The Desert 1's, warmer), the three spoils, the cactus and the sand clump (flat SVG in the same outline).
- **Art, the redraws** (13 Dec, `feat/plains-art-rest-2`): Gemini (Garden classic through agy, one picture a call) drew the Sand Wyrm (a rearing armoured wyrm in rusty red-brown scales, horns and mandibles, far bigger than the sand worm) and him defeated, and the vulture standing, flying and defeated (bald pink head, cream ruff, hooked beak), at the same names and sizes, so no code changed. Its image quota then ran out, so the defeated scorpion and sand worm, the three spoils, the cactus and the sand clump are still stand-ins. On 14 Dec (`feat/plains-art-rest-4`) Gemini drew the defeated scorpion (flopped on its side, tail flat behind it) and sand worm (slumped out of its mound). Early that morning (`feat/plains-art-rest-5`) Gemini drew the last of them, right first time: the scorpion stinger (its orange bulb with a purple sting and a green drop), the worm tooth (a cream serrated fang with a sandy root), the vulture talon (a grey three-toed foot on a leather cord, unlike the eagle's single claw), the cactus (a saguaro in the palm's thin outline, its trunk foot centred where the stand-in's was, so `CACTUS_ASPECT` and `Tree.tsx` are unchanged) and the sand clump (a round ball of packed sand, centred, as it spins). Only The Desert 2 and 3's fields are still stand-ins, left on purpose: the maps are getting new layouts.
- **Tests**: `shared/plainsDesert.test.ts` (maps, chain and levels, any level through The Highlands 3's far gate, spawn lists, cacti, the ladder, poison, the burrow and its dodge, the vulture's dive, the Sand Wyrm's numbers, timer, moves by range, drops and save, Sunforged and who drops it, quests and spoils); `shared/plainsGear.test.ts` (Sunforged on the armour line, priced, inside the 30% to 45% band); updated `shared/plainsHighlands.test.ts`, `shared/plainsPace.test.ts`, `shared/plains.test.ts`, `shared/world.test.ts`, `convex/plains.test.ts` (The Highlands 3 to The Desert 3 and back on foot at Lv. 24, teleport from Lv. 47, The Desert 2 and 3 shut at Lv. 50), `convex/world.test.ts`, `src/world/plains/worldMapLayout.test.ts`, `fieldEffects.test.ts` (a poison tick's number), `monsterPose.test.ts` (the burrow pose). Web check: new `plains-desert` (seeded Lv. 50 Warrior in Dragonscale with the Lv. 50 greatsword, person 103: the World map with The Desert, The Desert 1 open and 2 and 3 locked, a teleport to The Desert 1, its far gate walked into The Desert 2, The Highlands 3's far gate walked into The Desert 1); `plains-quest-maps` lists the Desert.
- **Schema**: none.
## The Mountains 1 to 3 and the Great Yeti as built (10 Dec 2026, `feat/plains-mountains`)

Work item 3 of the next-work guide (#862). Daniel, 8 Dec: "The Mountains 1-3: Lv. 35-39, 39-43, 43-47, through The Ruins 3 far portal, main-road chain" (Q2); "Mountains 1 goats+wolves, 2 wolves+eagles, 3 eagles+yetis. Goats butt (bull charge), wolves packs, eagles dive, yeti big slow area slam" (Q6); "Great Yeti in The Mountains 3, 1/10 gear drop like the Giant Snail" (Q7); "Great Yeti an Obsidian piece" (Q16). Daniel, 9 Dec 5:31pm, on the orchestrator's Mountains ideas: "wolf packs, etc.", read as all of them: wolf packs, deep snow, the Great Yeti's avalanche, ice breath and double stomp, eagles diving from much further, and snowfall. Built on main after the Ruins (#874), with the Lv. 40 and 50 gear (#876).

- **Maps** (`PLAINS`, ids `mountains1` to `mountains3`, after the Ruins in `PLAINS_MAPS`): The Mountains 1 (Lv. 35-39, mountain goats and wolves), 2 (Lv. 39-43, wolves and eagles) and 3 (Lv. 43-47, eagles and yetis). The Ruins 3's far gate (`FAR_GATE`, the shut Mountains gate until now) is a portal to The Mountains 1; each Mountains map leads on through its far gate and back through its near gate, and The Mountains 3 has only the way back. Two of the easier monster spawn for each harder one; kill credit 20 a minute; pines along the sides, clear of every gate spot, the signpost and the start. Teleport needs Lv. 35, 39 and 43; portals take anyone. World pads (`PORTALS`): The Ruins 3 gains a far pad to The Mountains 1, and each Mountains map has its near and far pads.
- **No shut gate is left.** The `MOUNTAINS` constant and The Ruins 3's `shut` are gone, and `LOCKED_SPOTS` is empty. The shut-gate code (`MapSpec.shut`, `shutGateAt`, `ShutNote`, the World map's locked spot) stays, typed and tested, for the next region that is announced before it opens.
- **Monsters** (EXP from `monsterExp`; HP and touch are the guide's starting values, which pass the pace test unchanged):

| Monster | Map | Level | HP | Touch | EXP | Wander / chase (x walk) | Gait | Move | Spoil (2 coins) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Mountain goat | Mountains 1 | 36 | 1,770 | 77-87 | 298 | 0.45 / 0.70 | bound | butt | Goat horn, 2.5% |
| Wolf | Mountains 1 and 2 | 38 | 1,980 | 81-91 | 361 | 0.45 / 0.80 | trot | pack | Wolf pelt, 2.5% |
| Eagle | Mountains 2 and 3 | 42 | 2,560 | 89-100 | 528 | 0.30 perched / 0.85 aloft | hop (perched) | dive | Eagle talon, 2.5% |
| Yeti | Mountains 3 | 46 | 3,700 | 97-109 | 773 | 0.25 / 0.45 | trot | slam | Yeti fur, 2.5% |
| Great Yeti (boss) | Mountains 3 | 48 | 22,000 | 112-125 | 4,600 | 0.25 / 0.42 | trot | two stomps | Yeti fur, 20% |

- **The goat butts** (Q6, "Goats butt (bull charge)"): the bull's `charge`, short and quick: within 3.5 units it lowers its head for 1.1 s over a lane, then runs 3.5 units in 0.52 s (the bull runs 5 in 0.45), hitting whoever is in the lane once for 100-113 (about 1.3x its touch, as the bull's), knockback 1.6, then stands winded for 0.9 s and waits 5 to 8 s. **Picked**: these numbers. Slower since 23 Dec 2026 (Daniel: "make the mountains mobs wolf and the other mobs less aggressive with their moves, take a bit longer, and make the other mob slower than the wolf and even charging have a longer charge time and slower charge"): it was 0.6 s, 0.3 s, 0.5 s and 2 to 4 s. The goat chases at 0.55 of a walk (was 0.7), the wolf 0.7 (0.8), the eagle 0.6 (0.85), the yeti 0.45 as before. A phone times each mark by its own table, so one from before says no `calmMountains` in its hello and the room tells it each of these attacks began later (`laterForOlder`: goat 0.72 s, wolf 0.33, eagle 0.4, yeti 0.3): its mark shows from the start, fills late and goes as the hit lands.
- **Wolves hunt in packs** (Daniel, 9 Dec, 5:31pm: "when one wolf starts chasing someone, every wolf near it joins the chase; wolves spawn near each other"). `MonsterSpec.pack` is the pack's reach, 5 units. When a hit makes a wolf start chasing someone (`strike`), every other wolf within 5 units of it that is chasing no one, isn't lost in smoke and has finished appearing turns on the same fighter (`rallyPack`). A War Cry that turns a wolf, and a wolf that finds its Rogue again as a Smoke Bomb clears, call the pack the same way (CodeRabbit on #877). A wolf already chasing that fighter doesn't call the pack again, and a wolf chasing someone else keeps to them. A new wolf spawns 1.2 to 2.4 units from a wolf already on the field (`packSpot`), unless that spot is within 5 units of someone or a gate, when it spawns as any monster does. Room-only: nothing new goes to phones. Since 23 Dec 2026 a wolf doesn't start its lunge within 0.9 s of a packmate starting one at the same fighter (`PACK_APART_MS`). **Picked**: the reach, the spread and the 0.9 s.
- **The eagle dives from much further than the hawk** (Daniel, 9 Dec, 5:31pm). (Since 23 Dec 2026 it circles 3.2 out and dives from up to 4.4: see "One red circle, and birds that stay closer".) The hawk's `dive`, with a new optional `MoveSpec.orbit`: aloft, an eagle circles 6 units out (the hawk `ORBIT_RADIUS`, 2.4, unchanged) and dives from up to 7 (the hawk 6), a 0.65 s flight after a 0.85 s warning (0.5 s and 0.6 s before 23 Dec 2026), crossing to its mark over 1 s (0.6 before) and hanging over it for the last 0.2, for 102-115 (about 15% over its touch, as the hawk's) in a ring 1.1 wide, then stays low for 2.5 s. Gaps 5 to 7.5 s (3 to 4.6 before 23 Dec 2026), and never before it has had time to climb back out to its orbit after taking off (`climbMs`: 0.4 s to take off and 6 units at its chase speed), so every dive comes from far off, not from where it last landed (CodeRabbit on #877). Time it spends stunned or pinned once off the ground doesn't count towards that, so a Pinning Shot just after take-off can't bring its dive in close (CodeRabbit again). Landed on someone in a corner of the field, where its orbit spot lies outside the field and the edge would hold it in place, it climbs toward the middle of the field instead (`orbitSpot`; CodeRabbit a third time). **Picked**: these numbers.
- **The yeti slams** (Q6, "yeti big slow area slam"): the stone golem's slam (`StompSpec` on a regular monster), slower and wider: within 1.8 units it stands still for 1.7 s (1.4 before 23 Dec 2026) over a ring of 2.4 round itself (the golem 1 s and 1.5), then hurts whoever is still in it for 126-142 (knockback 1.7), then 6 to 9 s (4 to 6.5) before the next. The slowest walker of the Mountains (chase 0.45). **Picked**: these numbers.
- **The Great Yeti** (Q7, Q16; #872's rules for every boss): Lv. 48, one above The Mountains 3's top; 22,000 HP (about 5.9 yetis, the guide's "about 6x"), so a fight is a little longer than the Golem King's: about 216 hits of the yardstick at Lv. 47 (the Golem King 165 at Lv. 34); touch 112-125 (about 1.15x the yeti's, as the Golem King is the golem's); the yeti's EXP per HP (4,600), split by damage among those alive on the map at the kill; steady. It comes 1 to 1.5 minutes after the room opens and after each kill, with the banner "A roar shakes the snow in The Mountains 3...". Up close (3.2 units) it **stomps twice in a row** like the Giant Bull (Daniel, 5:31pm): a 3.4 ring round itself, 1.3 s wind-up, then the second winds up for `BUMP_GUARD_MS` where it stands, 150-172 each, knockback 1.8. Drops 1 in 10: an Obsidian helmet, an Obsidian plate or the killer's Lv. 40 class weapon, a third each (the Golem King's rule with the next tier), and its spoil, Yeti fur, at 20%. **Picked**: its HP, damage and banner.
- **Quests** (three a signpost; coins carry on from the Ruins as the guide suggested; EXP from `questExp`, no `firstQuestExp`):

| Map | Quests (goal) | Coins | EXP |
| --- | --- | --- | --- |
| The Mountains 1 | Old goats (10 goats, 5 wolves), Cry wolf (20, 10), Leader of the pack (32, 16) | 16 / 18 / 19 | 11,590 / 13,910 / 16,690 |
| The Mountains 2 | Howl at the moon (10 wolves, 5 eagles), Eagle eyed (20, 10), Birds of prey (32, 16) | 18 / 19 / 21 | 16,045 / 19,255 / 23,105 |
| The Mountains 3 | Snow blind (10 eagles, 5 yetis), Big foot (20, 10), Peak season (32, 16) | 19 / 21 / 22 | 22,275 / 26,725 / 32,075 |

  **Picked**: the quest titles and the spoil names.
- **The pace test** runs to Lv. 49 (`PACED_UNTIL` 50, `MAX_LEVEL`), with the main road on through The Ruins 3 to the Mountains (`mapFor`: The Mountains 1 from Lv. 35, 2 from 39, 3 from 43). **The weapon-level rule covers Lv. 40** (`WEAPON_LEVELS` 20, 30, 40): Lv. 40 is 8.6% quicker than Lv. 39 with the Warlord greatsword. The Ruins test now stops at Lv. 34, its own top (it ran to `PACED_UNTIL`). A new test pins the Mountains: each level from 35 to 49 takes 1% to 10% longer than the last (Lv. 40 aside), and Lv. 30 to 50 takes 14 to 16 hours (14.95, Daniel 9 Dec: "around 15 hrs"). Every other bound passes unchanged.

  Minutes a level on the yardstick: The Mountains 1 Lv. 35 to 38: 37.0, 38.4, 40.8, 42.8; The Mountains 2 Lv. 39 to 42: 44.3, 40.5, 43.0, 45.6; The Mountains 3 Lv. 43 to 49: 46.8, 49.6, 52.4, 55.9, 59.6, 65.0, 70.1. Lv. 30 to 40 6.1 hours, Lv. 40 to 50 8.8.

  Hits a kill on the yardstick (a Warrior's best class weapon rolled once a second, the level gap applied; the Champion greatsword to Lv. 39, the Warlord greatsword from 40, the Dragonslayer greatsword at 50):

| Monster | Lv. 35 | 36 | 37 | 38 | 39 | 40 | 41 | 42 | 43 | 44 | 45 | 46 | 47 | 48 | 49 | 50 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Mountain goat | 23 | 22 | 22 | 21 | 21 | 18 | 18 | 18 | 18 | 17 | 17 | 17 | 17 | 17 | 17 | 15 |
| Wolf | 29 | 27 | 25 | 24 | 24 | 20 | 20 | 20 | 20 | 19 | 19 | 19 | 19 | 19 | 19 | 16 |
| Eagle | 49 | 45 | 41 | 38 | 36 | 29 | 27 | 25 | 25 | 25 | 25 | 25 | 24 | 24 | 24 | 21 |
| Yeti | 101 | 90 | 81 | 73 | 67 | 53 | 49 | 46 | 43 | 40 | 37 | 35 | 35 | 35 | 34 | 30 |
| Great Yeti | 671 | 663 | 583 | 518 | 466 | 365 | 334 | 307 | 284 | 264 | 246 | 230 | 216 | 203 | 201 | 175 |

  On each map's own levels: The Mountains 1 21 to 29, The Mountains 2 20 to 36, The Mountains 3 24 to 43, as the guide's model said (its open item: fewer hits would need a faster monster EXP growth past Lv. 30 with lower HP; Daniel kept the numbers as they are, 10 Dec 5:24am "yes to all recommender").
- **The Lv. 40 and 50 gear against the Mountains** (#876, the guide's "re-check in item 3"): with these monsters in, a full Obsidian set (29 Defence) cuts 32% of the Lv. 40 on-level touch (90, between the wolf and the eagle) and a full Dragonscale set (34) 33% of the Lv. 50 one (the yeti's 103), inside `plainsGear.test.ts`'s 30% to 45%, so no change here. Both sit below the 40% #848 aimed at; raising them is #876's to decide. The Lv. 40 weapon is the clear jump the pace test asks for (Lv. 40 8.6% quicker than Lv. 39).
- **Older apps** (2.17.x and before): they don't know the Mountains ids, so a player saved in the Mountains sees the Garden (`placeFrom`) and never opens a Mountains room; their World map has the old shut Mountains spot. In The Ruins 3 an older phone that knows the Ruins (2.17.58 on) still draws the shut Mountains gate where the portal now is: standing on it for 1.5 s, the room sends `portal` to `mountains1`, which the older phone ignores because its own `portalAt` finds no portal there (#750's guard), and the portal aura repeats while it stands there, as with every gate before. Its note still reads "The Mountains aren't open yet". It is only a drawing: The Ruins 3's near gate works as before, so nobody is left without a way out. The new monsters, the eagle's orbit, wolf packs and the Great Yeti are only in Mountains rooms, which older phones never join, so the Great Yeti needs no `SAID_BOSSES` entry. Convex: `travel` and `acceptClaim` read the maps from `PLAINS`; no schema change, no new function; `world.places` returns three more counts.
- **Art** (Garden classic through agy, Gemini 4 Hydrogen, one picture a call; `docs/plains/art/`, copied to `assets/images/plains/`): Gemini drew the mountain goat, the wolf and the eagle, right first time. Its image quota ran out at the fourth picture (it resets about four hours later), so the rest are stand-ins drawn here, to be redrawn by Gemini: the defeated goat, wolf and eagle (the standing picture tipped over), the flying eagle (its standing picture), the yeti and the Great Yeti (the stone golem and the Golem King, whitened), the four spoils (recoloured older spoils) and the three fields (The Highlands' fields under snow).
- **Art, the first redraws** (10 Dec, `feat/plains-mountains-art`, after #877 merged): Gemini (Garden classic through agy, one picture a call) drew the flying eagle (wings spread, diving left, matched to `eagle.png`) and the yeti (fists raised for its slam), replacing their stand-ins; the flying eagle came back on white and was cut out by flood-filling the white from its edges. Its image quota then ran out for about 64 hours, so the Great Yeti, the defeated goat, wolf, eagle, yeti and Great Yeti, the four spoils and the three fields are still the stand-ins, to be redrawn when it resets.
- **Art, the Great Yeti** (13 Dec, `feat/plains-art-rest`): Gemini (Garden classic through agy, one picture a call) drew him and him defeated, at the same names and sizes, so no code changed: the yeti's own kind, huge, in shaggy white fur with a blue-grey face, ice-blue eyes, cream horns and a crown of ice crystals, which lies cracked beside him when he's beaten. Its image quota then ran out, so the defeated goat, wolf, eagle and yeti and the four spoils are still stand-ins. Later the same day (`feat/plains-art-rest-2`) Gemini drew the defeated yeti, wolf and mountain goat, flopped like `bull-dying.png`; the four spoils are still stand-ins (Gemini drew them on 14 Dec, `feat/plains-art-rest-4`: a tied tuft of yeti fur, a folded wolf pelt with its tail, a curled ram's horn and a single eagle talon). The defeated eagle followed that evening (`feat/plains-art-rest-3`), on its back with its feet up like `hawk-dying.png`. So are the three fields, left on purpose: the maps are getting new layouts.
- **Tests**: `shared/plainsMountains.test.ts` (maps, chain and levels, no gate shut anywhere, any level through The Ruins 3's far gate, spawn shares, trees, the ladder, the goat's butt and its reach, the wolf pack and who it pulls in, wolves spawning near each other, the eagle's orbit and long dive, the yeti's slam, the Great Yeti's numbers, timer, double stomp, drops and save, quests and spoils); updated `shared/plainsRuins.test.ts` (the far gate leads to The Mountains 1), `shared/plainsPace.test.ts`, `shared/plains.test.ts`, `shared/world.test.ts`, `convex/plains.test.ts` (The Ruins 3 to The Mountains 3 and back on foot at Lv. 31, teleports from Lv. 35, 39 and 43, Old goats pays 16 coins and 11,590 EXP), `convex/world.test.ts`, `src/world/plains/worldMapLayout.test.ts`. Web checks: new `plains-mountains` (seeded Lv. 43 Warrior in the Runed set, person 105: the World map with The Mountains open and nothing shut, teleports to The Mountains 2 and 3, The Ruins 3's far gate walked into The Mountains 1) and `plains-great-yeti` (seeded Lv. 50 Warrior, person 106: its banner and both stomps, through `plainsBossCheck.mjs`); `plains-ruins` no longer walks onto a shut gate; `plains-quest-maps` lists the Mountains.
- **The World map**: The Mountains first went up on the main road's rows right of The Ruins 3 (x 902 middle, 972 top, 1042 middle, 1,200 wide). An early CI screenshot showed The Mountains 3's name under the zoom buttons when the map was 1,110 wide, so the map now keeps room right of it. Where The Mountains sit now, beside The Desert: "Merged with The Desert" below. Redrawn with `node scripts/world-map-art.mjs`.
- **Merged with The Desert** (#878 merged first, 10 Dec 9:57am):
  - **One road for the pace test.** The yardstick hunts The Mountains 3 to Lv. 46 and The Desert 1 from 47. With the scorpion at 3,800 HP, Lv. 47 came out 2.6% quicker than Lv. 46, against "no level quicker than the one before". The scorpion now has 4,100 HP (8% more, `plainsDesert.test.ts` pins it): Lv. 47 takes 1.6% longer than 46, and The Desert's own steps to Lv. 48 and 49 are 4.6% and 5.9%, inside its 3% to 10%. Minutes at Lv. 47 to 49 on The Desert 1: 56.8, 59.4, 62.9 (51.6, 54.6, 56.9 in #878's model, before the Mountains were on the road). Lv. 30 to 50 stays inside 14 to 16 hours.
  - **The World map** stays 1,230 wide, as #878 left it: at 1,410 the whole map no longer fits a 667-wide phone at the smallest zoom (0.5). The Desert 1 to 3 move left to x 802 (top row), 872 (middle) and 942 (top), on from The Highlands 3. The Mountains 1 to 3 go on from The Ruins 3 at 972 (bottom row), 1,042 (middle) and 1,112 (bottom), in a band of their own (940 to 1,230, `top` 120, name at x 1,160) under The Desert's (740 to 1,230). The Ruins' name moves from x 797 to 740, clear of The Desert 2. The Mountains 3 has 118 to its right for its name (about 100 wide) and the 44-wide zoom buttons. The world pads add up to 50 (44 each before).
- **Merged with The Outpost** (#879 merged 10 Dec 1:37pm): #879 put The Outpost at x 800, y 100, where The Desert 1 now stands. It sits at x 695, y 150 instead, between The Highlands 3 and The Ruins 2, on its road from The Ruins 2. The branch row moved down 10 (y 238, the board 288 high) to leave room above it, and The Ruins' name moved to x 795 (top 171), clear of both at every zoom where region names show. The Mountains' checks moved to persons 105 and 106, as The Outpost's took 101 and 102. The Ruins 2 lists The Outpost among its gates; the map pair count is 52.
- **Schema**: none.
- **Where the guide (#862) is out of date**: section 1's open PRs have all merged (#857 Ultimates, #861, #863, the skill tree series to #873); the Ruins (#874) built the shut gate the guide's 2a describes and a slam the guide left as "none, or a slow heavy swing"; bosses since #872 drop the killer's class weapon too (Q12), which this PR follows for the Great Yeti; the guide's line numbers in `shared/plains.ts` moved by about 1,000.

## The Great Yeti's avalanche and ice breath, deep snow and snowfall as built (10 Dec 2026, `feat/plains-mountains-snow`)

The second half of work item 3 (#862), split from The Mountains 1 to 3 (#877) as the brief allowed. Daniel, 9 Dec 5:31pm, on the orchestrator's Mountains ideas, read as all of them: the Great Yeti's "avalanche: boulders roll down the field in lanes you dodge, with a warning mark first" and "ice breath: a cone that slows you", "deep snow slows you, packed paths don't", and "snowfall: light in The Mountains 1, thicker in 3", kept cheap and measured on the iOS Simulator.

- **Ice breath** (`kind: "breath"`, a new `MoveKind`): from 3.2 to 6 units off (past its stomp's reach, so it never breathes up close), the Great Yeti faces whoever it chases for 1 s (0.75 s winding up, 0.25 s breathing) while a cone shows on the ground from its feet out to 6 units, 0.5 radians either side of its aim (`MoveSpec.cone`, `inCone`). The mark is the triangle whose far side touches the end of the reach (`breathMarkCorners`), so it holds the whole sector the breath hits, projected corner by corner so it stays true on a slant. As the second ends, everyone in the cone takes 118-134 (a little under its touch), knockback 0.6, and walks at `CHILLED_PACE` (0.55) for 3 s (`MoveSpec.chillMs`, `Fighter.chilledUntil`). The room sends `chilledUntil` on the fighter while it lasts, so your own phone predicts your walk at the same pace (`walkPace`, which multiplies the Ultimates' pace by the chill).
- **Avalanche** (`kind: "avalanche"`): from 3.2 to 9 units off, it slams the ground (the stomp's pose) for 1.5 s while three lanes, 3.4 apart, one on whoever it chases, show from the fence to the bottom of the field (`avalancheLanes`; a lane off the map is left out). Then a boulder rolls down each lane in 1.6 s (`boulderZ`), hitting whoever it reaches in its lane (0.8 either side of the lane, `BOULDER_RADIUS` 0.6 up and down) once each for 132-150, knockback 1.4 down the field. The longest warning of any move: the way out is to step sideways out of the lane.
- **Its moves together**: up close, the double stomp (#877); further off, the breath or the avalanche, chosen as the Golem King chooses (`pickMove`), each with the bosses' 3 to 6 s gap. (Since `feat/more-boss-moves` it leaps too, at any range up to 7.)
- **Deep snow** (`MapSpec.snow`, ovals): The Mountains 1 has two patches, 2 three and 3 four, off the packed road between the gates (each oval's edge at least 2 units from the line gate to gate) and away from the start, the signpost and every gate. Walking in it goes at `DEEP_SNOW_PACE` (0.7); `walkStep` reads it, so the room and your phone's prediction agree. Monsters aren't slowed (they would only be easier to outrun on the way to a patch). Drawn under everything as pale ovals with a grey edge (`DeepSnow` in `PlainsView.tsx`), all of a map's patches at once: they never change. Each is a circle squashed up and down (`scaleY`) to the same ellipse `snowPatchAt` slows you in; a box with rounded corners was a capsule, wider at its ends than the snow (CodeRabbit on #880).
- **Snowfall** (`MapSpec.snowfall`, drawn only): 10 flakes in The Mountains 1, 18 in 2 and 30 in 3, over the screen (not the field), `Snowfall` in `Scenery.tsx`. Cheap on purpose: the flakes are plain Views laid out once on two screen-sized tiles, one above the other, and one animated style slides the pair down and sways it, so a frame costs one transform whatever the count. It ticks on the art clock the birds use (`ART_STEP_MS`), and stands still with the field calm (battery saver, Reduce Motion).
- **Measured** on the iOS Simulator (iPhone 17 Pro, the dev client, so a debug native build that overstates native work; #875): the new iOS check run twice, once as built and once with every map's `snowfall` set to 0, the app's CPU sampled each second over the 30 s it stands in The Mountains 3. With snow: mean 109%, median 106% (24 samples, 89 to 144). Without: mean 100%, median 100% (26 samples, 91 to 107). So 30 flakes cost about 5% (median) to 9% (mean) of one core on the Simulator, about what one more animated view costs. The Mountains 1's 10 flakes cost the same per frame (one transform for the lot); fewer only means less to draw.
- **Older apps**: they never open a Mountains room (#877), so nothing here reaches them. A phone with #877 but not this PR, in The Mountains 3: the room sends the Great Yeti's `move` with a kind that phone has no spec for; `moveSpecOf` finds none, so it draws no mark and no pose for it (the monster stands while it winds up), and the hit comes as any hit does. Its walk prediction ignores `chilledUntil` and deep snow, and the room's position corrects it, as after a knockback. No schema change, no new Convex function.
- **Tests**: `shared/plainsMountainsSnow.test.ts` (where the snow lies, its pace in the room and in `walkStep`, more snowfall the higher the map, the breath's cone, its hit and its chill, the avalanche's lanes, that each boulder hits once and only in its lane, and that nothing rolls during the warning). Web: `plains-great-yeti` now waits for a far move (the breath's cone or the avalanche's lanes), and `plains-mountains` sees The Mountains 3's four snow patches and its snowfall. iOS: new `plains-mountains.ios.yaml` (its own Lv. 43 Warrior, person 104; #878 took 103) photographs The Mountains 3 as it arrives and 30 s later.

## Mobile performance: where a frame goes, and butterflies out of sight (9 Dec 2026, `feat/plains-perf`)

Daniel: "improve performance on mobile, it's laggy at the moment and uses a lot of cpu/gpu, is there a way to optimise?"

**What the numbers say.** Measured first, on a production web export (headless Chrome slowed 4 times, roughly a mid-range phone) and on the iOS Simulator (a production JS bundle, `--no-dev --minify`, on the dev client), with macOS `sample` for where the app's threads spend their time.

- **React is not the cost any more.** Standing in The Plains 1 the field commits about once a second; walking, it is one avatar a frame. The Garden standing commits under once a second.
- **On iOS the cost is on the UI thread, in Reanimated's commits.** Each frame something animates (your avatar, a monster, the plant sway, a butterfly), Reanimated clones the shadow tree with the new styles, diffs it and mounts it, on the main thread: about 190 ms a second standing in The Plains (`ReanimatedModuleProxy::commitUpdates`), against 60 ms a second on the JS thread. The price is per commit, not per animated view: leaving three animated views out a frame did not move it.
- **The Garden's 67% CPU on the Simulator is the debug build.** 80% of the Garden's main thread is `YogaLayoutableShadowNode::ensureYogaChildrenLookFine`, a check compiled only into debug native builds (`REACT_NATIVE_DEBUG`), run over a big tree on each of the 15 sway commits a second. A store build does not run it. Simulator CPU figures from the dev client overstate native work for the same reason.
- **On web every animated style is a DOM write.** Standing in The Plains: about 1,200 style writes a second, 455 of them from five butterflies that were animated wherever they were, on screen or not.

**As built.** Butterflies are now drawn only when they are **in sight**, the same two-tile `Sight` box plants already use (`butterfliesInSight`, `src/world/plains/butterflies.ts`). A butterfly's flight is a function of the time alone (`butterflyAt`), so one coming into sight is exactly where it would have been. `butterflies.test.ts` checks, for every camera spot on the map and over two minutes of flight, that a butterfly that could show on screen is always kept.

`scripts/plains-perf.mjs` gains what the measuring needed: `web --cpu <rate>`, `--profile` (the hottest functions), `--garden`, `--components` (renders a second per component, with `stack --no-minify`), `--styles` (style writes a second by test ID) and `--video`.

**Measured** (production web export, Chrome at 4x slowdown, standing in The Plains 1 as the archer, two runs each, ms of script and of main-thread tasks a second):

| | Before | After |
| --- | --- | --- |
| Script | 144, 179 | 89, 103 |
| Tasks | 415, 489 | 301, 321 |
| Style writes | 1,183, 1,250 | 878, 813 |

iOS Simulator, standing in The Plains 1, app CPU: 39.1% before, 38.9% after (no change, as above).

**Left for later (needs a store build).**

- Reanimated's `IOS_SYNCHRONOUSLY_UPDATE_UI_PROPS` (and `ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS`) static flags apply transform and opacity straight to the native views without a shadow-tree commit. That is most of the UI thread's work standing in a field. They are native flags (`package.json` → `reanimated.staticFeatureFlags`). `@expo/fingerprint` hashes only `package.json`'s scripts, so `fingerprint.config.js` hashes the flags as an extra source: turning one on changes the fingerprint, and over-the-air updates stop until a store build has it. #890 turned the iOS flag on and merged ahead of a store build, which stopped 2.17.74's update; #894 took it back out. It was timed in a build of its own on 26 Dec 2026 and made no difference (`docs/plains/plans/frame-rate.md`), so it stays off in the next store build.
- The Simulator's numbers need a Release native build to be trusted; the dev client is a debug build.

## Obsidian and Dragonscale armour, Lv. 40 and 50 weapons (10 Dec 2026, `feat/plains-gear-40-50`)

Daniel, 8 Dec, Q9: "Armour every 10 levels from 30: Runed stays at 30, Obsidian helmet+plate at Lv. 40, Dragonscale helmet+plate at Lv. 50. Defence tuned to monster damage like #848." Q10: "Weapons: each class gets new weapons at Lv. 40 and 50." The weapon spread: "increase dmg range between each jump, so 6 at lvl 10, 7 at lvl 20 and so on, and even the gap between each, so 3 between lvl 10 and 20, 4 between lvl 20 and 30, etc. don't take this as gospel, but do it according to the mob's health and levels and balancing with every other aspect". Daniel, 10 Dec 5:13am, through the orchestrator: open questions (art) take the agent's recommendation; 5:24am he confirmed the weapon names.

- **Weapons** (`GEAR` in `shared/plainsGear.ts`, all four classes alike): Lv. 40 57-66 for 270 coins, Lv. 50 72-82 for 400. The spread rule carries on: widths 6, 7, 8, 9, 10 and gaps 3, 4, 5, 6 (`shared/plainsGear.test.ts`). Names (suggested on 9 Dec, confirmed by Daniel on 10 Dec 5:24am): Lv. 40 Storm bow, Nightfang dagger, Warlord greatsword, Elder staff; Lv. 50 Dragonbone bow, Dragonfang dagger, Dragonslayer greatsword, Dragonheart staff.
- **What a new weapon does**: a Lv. 40 hit averages 100.5 against the Lv. 30 weapon's 86 at Lv. 39 (+17%), a Lv. 50 hit 126 against 109.5 at Lv. 49 (+15%); the Lv. 30 jump was +19% and Lv. 20 +21%. A stone golem goes from 17 hits to 14 at Lv. 40, and from 13 to 12 at Lv. 50. The table below backs the sketch, so the decided numbers stand.
- **Armour**: Obsidian helmet 13 and plate 16 (29 a set, 140 and 180 coins, tier 7), Dragonscale helmet 15 and plate 19 (34 a set, 200 and 260 coins, tier 8). Each piece beats the one before (Runed 11 and 13); a set gains 5 a tier, as Mithril, Gilded and Runed did (16, 20, 24).
- **Defence tuned like #848**: "a full set cuts 30% to 45% off the touch of a monster at its level" now leaves bosses out (it already left out the Giant Snail; the Giant Monkey, Giant Bull and Golem King are bosses too). With the Ruins (#874) the top monster is the stone golem, Lv. 34, touch 73-83 (78 on average), so both new tiers are measured against it: Obsidian cuts 37% and Dragonscale 44%. Runed against the Lv. 30 mummy (69.5) cuts 35%. With the Mountains' start touches in the guide (Lv. 40 about 90, the Lv. 46 yeti 103) they would cut 32% and 33%: still inside the rule, so the Mountains PR re-checks them and may raise them.
- **Drops**: nothing new. `gearDropsAt` takes a piece within 3 levels, or the nearest level: Lv. 30 gear drops up to Lv. 35, Lv. 40 gear from Lv. 35 to 45, Lv. 50 gear from Lv. 45. A stone golem (Lv. 34) still drops only Lv. 30 gear; the Golem King's drops are its own.
- **Looks**: there are no picture icons for gear: the thumbnails in the Bag and the shop, the helmet, the top and the weapon in hand are drawn from colours (`GearThumb.tsx`, `palette.ts`). So the new pieces need colours, not Gemini art: Obsidian a dark violet-black (`#4A4360`), Dragonscale a dragon red (`#C0453A`). Each class weapon gets two new looks: Storm bow slate blue with an ice gem, Dragonbone bow bone with a red grip; Nightfang dagger a dark blade with a green gem, Dragonfang ivory with a red guard; Warlord greatsword dark steel with a red gem, Dragonslayer pale gold with a crimson guard; Elder staff dark wood with an ice orb, Dragonheart a wine-red staff with a red orb. Weapons glow from Lv. 30 (was only the Lv. 30 one) and grow in the hand: 1, 1.1, 1.2, 1.25, 1.3 (`CLASS_SIZES`).
- **Who sells them**: for now Wilfred lists them like every piece in `GEAR`; once The Outpost is on `main`, its seller rule gives every Lv. 30+ piece to Daniel Kim (Q11). (Since `feat/plains-outpost` they are Daniel Kim's.)
- **Older apps**: a released phone doesn't know the new ids. `gearSeen` draws an unknown sword as the Starter sword and unknown armour as none, so another player in Obsidian looks bare to it, and its Bag can't show the pieces. Nothing a released app calls changes.
- **Tests**: `shared/plainsGear.test.ts` (catalogue, prices, five weapon tiers, nine armour tiers, the cut with bosses aside, drops at Lv. 34 to 50), `src/world/plains/gearLook.test.ts` (sizes, glow, a metal per tier), `convex/plains.test.ts` (equip at Lv. 40 and 50, not before, another class's weapon refused).

The model is #855's: hits are rolls at 100% of the weapon (a Rogue's stab, no crit) under the level gap (`dealtMultiplier`, -5% a level, floor 40%), with the best Warrior weapon at that level; seconds use `sustainedDps` with skills at rank job points / 3. Monsters as on #874's branch.

| Map | You | Weapon (average hit) | Monster | Hits | Seconds to kill: Rogue / Warrior / Archer / Mage |
|---|---|---|---|---|---|
| The Ruins 1 | 23 | Knight Lv. 20 (58.5) | Bat Lv. 24, 680 HP | 13 | 6.3 / 7.9 / 9.6 / 9.7 |
| The Ruins 1 | 23 | Knight Lv. 20 (58.5) | Skeleton Lv. 26, 770 HP | 16 | 8.0 / 9.9 / 12.1 / 12.2 |
| The Ruins 1 | 27 | Knight Lv. 20 (62.5) | Bat Lv. 24, 680 HP | 11 | 5.5 / 6.9 / 8.3 / 8.4 |
| The Ruins 1 | 27 | Knight Lv. 20 (62.5) | Skeleton Lv. 26, 770 HP | 13 | 6.3 / 7.8 / 9.4 / 9.5 |
| The Ruins 2 | 27 | Knight Lv. 20 (62.5) | Skeleton Lv. 26, 770 HP | 13 | 6.3 / 7.8 / 9.4 / 9.5 |
| The Ruins 2 | 27 | Knight Lv. 20 (62.5) | Mummy Lv. 30, 1,120 HP | 22 | 10.7 / 13.3 / 16.1 / 16.3 |
| The Ruins 2 | 31 | Champion Lv. 30 (78) | Skeleton Lv. 26, 770 HP | 10 | 4.9 / 6.0 / 7.2 / 7.3 |
| The Ruins 2 | 31 | Champion Lv. 30 (78) | Mummy Lv. 30, 1,120 HP | 15 | 7.1 / 8.8 / 10.4 / 10.6 |
| The Ruins 3 | 31 | Champion Lv. 30 (78) | Mummy Lv. 30, 1,120 HP | 15 | 7.1 / 8.8 / 10.4 / 10.6 |
| The Ruins 3 | 31 | Champion Lv. 30 (78) | Stone golem Lv. 34, 1,400 HP | 22 | 10.5 / 12.9 / 15.3 / 15.6 |
| The Ruins 3 | 35 | Champion Lv. 30 (82) | Mummy Lv. 30, 1,120 HP | 14 | 6.7 / 8.2 / 9.6 / 9.8 |
| The Ruins 3 | 35 | Champion Lv. 30 (82) | Stone golem Lv. 34, 1,400 HP | 18 | 8.3 / 10.2 / 12.0 / 12.3 |
| The Ruins 3 | 39 | Champion Lv. 30 (86) | Mummy Lv. 30, 1,120 HP | 14 | 6.3 / 7.6 / 8.9 / 9.2 |
| The Ruins 3 | 39 | Champion Lv. 30 (86) | Stone golem Lv. 34, 1,400 HP | 17 | 7.8 / 9.6 / 11.1 / 11.4 |
| The Ruins 3 | 40 | Warlord Lv. 40 (100.5) | Mummy Lv. 30, 1,120 HP | 12 | 5.3 / 6.5 / 7.6 / 7.8 |
| The Ruins 3 | 40 | Warlord Lv. 40 (100.5) | Stone golem Lv. 34, 1,400 HP | 14 | 6.7 / 8.2 / 9.5 / 9.8 |
| The Ruins 3 | 49 | Warlord Lv. 40 (109.5) | Mummy Lv. 30, 1,120 HP | 11 | 4.9 / 6.0 / 7.0 / 7.2 |
| The Ruins 3 | 49 | Warlord Lv. 40 (109.5) | Stone golem Lv. 34, 1,400 HP | 13 | 6.1 / 7.5 / 8.8 / 9.0 |
| The Ruins 3 | 50 | Dragonslayer Lv. 50 (126) | Mummy Lv. 30, 1,120 HP | 9 | 4.3 / 5.2 / 6.1 / 6.2 |
| The Ruins 3 | 50 | Dragonslayer Lv. 50 (126) | Stone golem Lv. 34, 1,400 HP | 12 | 5.3 / 6.5 / 7.6 / 7.8 |

The Mountains will ask a lot more: on the guide's start HP an on-level eagle at Lv. 40 is 28 hits and a yeti at Lv. 50 is 30 (open item "Hits a kill in the Mountains"). That's the Mountains PR's to tune through monster HP; the weapons follow the spread as decided.

## The Outpost, Daniel Kim's shop, the Lv. 30 gear move and Elixirs as built (10 Dec 2026, `feat/plains-outpost`)

Work item 2b of the next-work guide (#862, section 7), from Daniel's answers of 8 Dec:

> Q11 New base area after The Ruins 2, only Lv. 30+ may enter. Daniel Kim's shop there sells all Lv. 30+ equipment (the existing Lv. 30 Runed armour and Lv. 30 class weapons move from Wilfred to Daniel Kim, plus the new 40/50 gear). Wilfred Teh sells only gear below Lv. 30.
> Q13 settled (Daniel 2026-12-08): players under Lv. 30 CAN walk into The Outpost through The Ruins 2's portal; only teleporting there needs Lv. 30.
> Q14 The Outpost is like the Garden but landscape, joystick walking like the Plains, no monsters. Daniel Kim's shop there. One portal back to The Ruins 2.
> Q15 Daniel Kim sells Lv. 30+ gear, all potions plus higher potions healing 200-300+ (decided: Elixir 250 HP, Grand elixir 400 HP), buys spoils and gear.

and of 9 Dec, 5:29pm: "the elixirs can be 300hp for 1 coin" and "daniel kim can be the same as one that exists in prod".

- **The Outpost is a field map with no monsters** (`PLAINS.outpost` in `shared/plains.ts`: `recommended: [30, null]`, `monsters: []`, no signpost, no boss, `maxKillsPerMinute: 0`). Landscape, the joystick, the camera, the fence and the portals are the field's own. `monstersWanted` is 0 for a map with no monsters, so `kindToSpawn`, `fillMonsters` and the respawn tick spawn nothing however many people come; `HUNTING_MAPS` is every map but this one, for the tests and the pace model that walk every map with monsters. Its art (`field-outpost.jpg`) is The Highlands 1 repainted by Gemini (agy, one round) as a camp: tents, crates, barrels, a fire pit, lanterns and a rug, all on the edges, nothing solid where you walk.
- **Getting in.** The Ruins 2's branch gate leads in and The Outpost's one portal leads back. A portal takes anyone; the World map's teleport needs Lv. 30 (`levelToEnter`, "Lv. 30+"), refused by Convex's travel and the room as for every map. Standing on The Ruins 2's gate below Lv. 30 doesn't say "Your level is too low for this area" (`walksInAtAnyLevel`): Q13 says you may walk in.
- **Daniel Kim** (`DANIEL_KIM` in `shared/world.ts`) stands in The Outpost beside where you arrive, at (-6.0, 5.8), clear of the portal and where you arrive, and low enough on a phone held sideways that the chat lines never cover him (a first try at (-5.4, 3.4) stood under them). He is drawn in the field's world layer (`KeeperArt.tsx`) with a "🛒 Daniel Kim" tag, and a tap on him opens his shop, the way a tap on a signpost opens its quests (`fieldTap`'s `shop`). He is solid: his spot is a trunk in the field's collision (`solidsOf`), so fighters walk round him. **His look is our pick**: the app has no Daniel Kim character (only Sijin, Josh Kim, Wilfred and Josh Quek), and reading Daniel's own World look from production needs prod access an agent doesn't have. It is one `look` object to swap.
- **The shop in a field.** `ShopPanel` is drawn inside `PlainsView` (its `shop` prop) while the field is covered, so it turns with the field on a phone held upright. Esc closes it on web. Daniel Kim's tabs are Weapons, Armour, Potions and Sell; the class reset stays with Wilfred. `WilfredShop.tsx` is now `GearShop.tsx`, serving either keeper; its test IDs keep their `wilfred-` names.
- **The seller rule** (`shared/plainsShops.ts`), read by the shop and by Convex: `gearSellerOf` is Daniel Kim from Lv. 30 (`HIGH_GEAR_LEVEL`) and Wilfred below it; a potion's `seller` is `everyone`, `danielkim` or `nobody`. The Lv. 40 and 50 gear of #876 (Obsidian and Dragonscale armour, the Lv. 40 and 50 class weapons), merged into this branch, is on Daniel Kim's list by its level alone; `plainsShops.test.ts` pins the whole list.
- **Convex.** `buyGear`, `sellGear`, `sellSpoils` and `buyPotions` take an optional `keeper` (`"wilfred"` when left out, as every released app calls them). Each checks you stand where that keeper is (`atKeeper`), and a piece the other keeper sells is refused with their name: "Daniel Kim sells that in The Outpost." / "Wilfred Teh sells that in The Garden." Either keeper buys any spoil or spare piece. `resetJob` is Wilfred's alone, as before. No schema change.
- **Elixirs** (`shared/plainsPotions.ts`): the Elixir heals 250 HP, 6 for 5 coins; the Grand elixir heals 400 HP, 3 for 4 coins. Each potion now carries its own pack `price` (`packPrice`; `PACK_PRICE` is gone), so all six come to 300 HP a coin:

  | Potion | HP | Pack | Coins | HP a coin |
  | --- | --- | --- | --- | --- |
  | Red | 30 | 10 | 1 | 300 |
  | Greater | 75 | 4 | 1 | 300 |
  | Mega | 150 | 2 | 1 | 300 |
  | Elixir | 250 | 6 | 5 | 1,500 / 5 = 300 |
  | Grand elixir | 400 | 3 | 4 | 1,200 / 4 = 300 |

  Six and three are the smallest packs that come to whole coins at 300 HP a coin. You still carry 100 of each (16 packs of Elixirs, 33 of Grand elixirs). Either can go in the potion slot.
- **Older apps.** They don't know `outpost`: they see the Garden and never join it, and their World map has no spot for it, as for every new map. Their Wilfred still lists the Runed set and the Lv. 30 weapons; buying one is now refused with "Daniel Kim sells that in The Outpost." as a toast (an allowed change: the error path exists). Someone else's Elixir drink shows on an older phone as a heal number and a red aura (`fieldEffects` drops a potion id it doesn't know, and `DrinkAura` falls back to red), and their Bag drops the Elixirs it can't name (`potionsOf`); their potion slot falls back to the red potion.
- **Tests.** `shared/plainsOutpost.test.ts` (no monsters with any number of people, the portal both ways, Lv. 30 to teleport, no too-low label, Daniel Kim's spot and his trunk), `shared/plainsShops.test.ts` (who sells each piece and potion; Wilfred nothing from Lv. 30), `shared/plainsPotions.test.ts` (prices, 300 HP a coin), `convex/plains.test.ts` ("Daniel Kim in The Outpost"), `shared/plainsRoom.test.ts` (the room's teleport at Lv. 29 and 30). Web: `plains-outpost` (a seeded Lv. 30 Warrior teleports in, taps Daniel Kim, sees the Lv. 30 gear and the Elixirs, buys six Elixirs, sells spoils and a helmet, closes the shop with Esc, and the shop fits a 667x375 screen; a seeded Lv. 28 walks in from The Ruins 2 and is never told the level is too low).

## The map's new links: The Outpost in the middle, the Mountains on to the Desert (10 Dec 2026, `feat/plains-map-links`)

Daniel, 10 Dec 7:10pm: "the highlands 3 should also connect to the outpost / the mountain should lead to the desert and the desert should curve above the mountains in the map / the outpost should be in the middle between the ruins 2, highlands 3 and the mountains 1 and the ruins 3 should lead to nothing else".

- **Gates** (`PLAINS` in `shared/plains.ts`, the matching pads in `PORTALS` in `shared/world.ts`), every one both ways:
  - The Outpost: near gate back to The Ruins 2 (as before), far gate to The Mountains 1, branch gate to The Highlands 3.
  - The Highlands 3: a new branch gate to The Outpost; its near gate (The Highlands 2) and far gate (The Desert 1) stay.
  - The Mountains 1: its near gate now leads to The Outpost, not The Ruins 3.
  - The Mountains 3: a new far gate to The Desert 1, which gets a branch gate back.
  - The Ruins 3: a dead end, its far gate gone; only the near gate back to The Ruins 2.
- **The reading of "the mountain should lead to the desert"**: The Highlands 3 keeps its gate to The Desert 1 ("also" in the first line), so The Desert 1 has three gates. The Mountains 3, the last Mountains map, is the one that leads on.
- **Older apps** (released before this): the room decides when you walk through a gate, and it runs the new gates, so:
  - **The Ruins 3:** an older phone still draws the far gate to The Mountains 1, but it is only a drawing (CodeRabbit on #885). The room sends no `portal` there, so standing on it does nothing. Its near gate back to The Ruins 2 works, so nobody is stuck. An older phone can still reach The Mountains 1 by the World map's teleport (Lv. 35+) or through The Outpost.
  - **The Outpost:** the room's new far gate (The Mountains 1) and branch gate (The Highlands 3) take an older phone's fighter even though the phone doesn't draw them. Its own `portalAt` finds no portal there, so it ignores the event (#750's guard), as with every new gate before.
  - **The Mountains 1:** its near gate, which an older phone labels "The Ruins 3", now takes it to The Outpost. Every phone that knows The Mountains knows The Outpost (#879 came first).
  - **Why it stays this way:** there's no app-version signal for gates to keep the old far gate for older phones alone. They lose the walk from The Ruins 3 until the update, which comes over the air on their next launch. This is the accepted gap, as with the Ruins', the Desert's and the Mountains' gates (above).
  - **Travel:** the server still accepts travel between The Ruins 3 and The Mountains 1 (`OLD_WAYS` in `shared/world.ts`), for a room whose deploy lags Convex's and still runs the old gates.
  - **Saved places:** a fighter's saved place is a map, and no map went away, so nothing saved needs moving.
- **World map** (`src/world/plains/worldMapLayout.ts`): The Outpost sits between The Ruins 2, The Highlands 3 and The Mountains 1. The Mountains run low on the right from it (1 and 3 on a raised row, 2 on the branch row), and The Desert curves over them along the top, The Desert 2 highest. The board grows from 288 to 308 high to fit The Ruins' name under The Outpost; at 1,230 wide the width still decides the zoomed-out fit, so a 667-wide phone sees the same. A new test checks that every road is a gate both ways and every gate has a road, the Garden's to The Plains 1 included.
- **Checks**: `plains-mountains` walks in through The Outpost's far gate and sees The Mountains 3's gate to The Desert 1; `plains-ruins` sees The Ruins 3's one gate; `plains-outpost` sees The Outpost's three; `world-map-zoom` measures the 308-high board.

## The eagle and the bat fly their own way (10 Dec 2026, `feat/plains-flyers`)

Daniel, 10 Dec 5:59pm: "also the eagle and the bat should have slightly different moves and animations to the highlands hawk".

- **The hawk** (and the vulture) is unchanged.
- **The eagle** (`MONSTERS.eagle.move`): `high: 3.2`, against the hawk's `HAWK_HIGH` of 2.2, on its 6-unit circle as before. `stoop: true` makes its height through the dive fall as `1 - flown³` rather than in a straight line (`hawkHeight`), so it holds its height and drops steeply at the end.
  - On the phone (`flyerLook.ts`): slow beats (120 ms per radian) between glides with its wings held out, about 60% of its time. It doesn't bob as it winds up.
  - Its pose (`stoopPose`): it hangs with its wings spread and rises 0.4 as it winds up, then dives pitched 58 degrees with its wings tucked.
- **The bat** (`MONSTERS.bat.move`): `high: 1.5`.
  - `weave: { depth: 0.6, everyMs: 800, lead: 0.5 }` (`orbitNow`): it turns back round you every 800 ms, heading for a spot 0.5 radians along its circle, so each leg carries it about 40 degrees round you. Its distance swings a little either side of its 2.4 orbit (1.9 to 2.3 off in the room's tests). Both come from its id and the time, so nothing is stored.
  - **Why `lead`:** the first cut (0.7 either side, every 650 ms) swung in and out faster than the bat flies, so almost every step went on that, and each leg went only 7 to 10 degrees round you: a bob in place, not a zig-zag. The `plains-flyers` check caught it (0 turns back seen in 3 s), and the room's test now needs every leg past 30 degrees.
  - Its swoop: `triggerRange` and `reach` 4.5 instead of 6, and `flightMs` 250 instead of 300.
  - `retreat: { ms: 700, pace: 1.8 }`: once it takes off after a dive, it flies at 1.8 times its chase speed for 700 ms.
  - `lowMs` 1300 instead of 1600, so it darts away sooner.
  - On the phone: a fast flutter (16 ms per radian, the wings squashing the body 15%) and a constant 0.12 bob.
  - Its pose (`flutterPose`): it shivers side to side and dips as it winds up, then swoops and pulls out by 60% of the swoop.
- **Unchanged:** damage, HP, EXP, how often each dives (`gapMs`), the wind-up, and the ring's size. The bat's shorter low time is the one difficulty change; it still dives as often.
- **Tests:** `shared/plainsFlyers.test.ts` (heights, the stoop's curve, how far round each zig-zag leg goes and its swing, the retreat's pace, the hawk unchanged), `src/world/plains/flyerLook.test.ts` and `monsterPose.test.ts` (wing beats, bobs and both poses). The web check `plains-flyers` (seeded persons 107 to 146, Lv. 50 Warriors with no kills and the Starter sword, whose critical can't kill a 680-HP bat, a fresh pair for each of verify's up to 20 runs of a check (`MAX_REPEAT`), so the HP lost to dives in one run can't fell the next) hits a bat in The Ruins 1 and an eagle in The Mountains 2 and checks from the room's frames that the bat zig-zags close, the eagle circles out wide one way round, and both dive. It goes only for a bird with no other monster within 4 and clear of the gates, and swings once, so the fight stays one bird's, with pictures of each circling, winding up and diving.

## Fewer animated views: tufts, butterflies and a monster's pose (11 Dec 2026, `perf/plains-js`)

Daniel, 11 Dec 2026: "what happened to the performance/ui improvements?" #875 measured; #890 turned on Reanimated's native `IOS_SYNCHRONOUSLY_UPDATE_UI_PROPS` flag and #894 took it out again, since it changed the native fingerprint and stopped the over-the-air update. This is the JavaScript side, which ships over the air.

**What the numbers said** (production web export, Chrome 4x slowdown, The Plains 1 as the archer). Standing still, the frame's JavaScript is mostly Reanimated's style updates, and the screen wrote about 1,240 styles a second: 650 of them grass and flowers swaying (a tuft animated each of its three blades), 182 butterflies (three animated views each), monsters 140 to 390 (how many are on screen). Every frame writes something while a monster walks in view, so lining up the slower clocks (clouds, sway) would not cut Reanimated's commits on iOS. React is quiet standing (1 to 7 commits a second); walking, your avatar re-renders every frame for its stride, on purpose (above). Convex sends about 37 bytes a second standing.

**As built.**

- A tuft is one animated view that sways; its blades sit inside it at their fixed lean (`Blade` in `Scenery.tsx`). Before, each blade turned by sway plus lean about its own root; now the side blades' roots ride the tuft's sway, under a pixel at its widest.
- A butterfly's two wings are in one animated view, scaled across the body's centre line. Each wing already scaled about that line by the same amount, so the picture is the same.
- A moving monster's pose (`poseOf`) is worked out once a frame in a `useDerivedValue`, and its five styles read it, instead of each running `poseOf` itself.
- `scripts/plains-perf.mjs web --styles` also counts frames a second that write any style (about Reanimated's commits a second on iOS) and the frames one test ID wrote alone; every run counts Convex socket bytes; `--shots` saves a screenshot of each span. Plants and clouds have test IDs (`plains-plant`, `plains-cloud`).

**Measured** (same scenario, three before and after pairs run alternately): standing, style writes 1,212, 1,326, 1,183 a second before and 966, 786, 904 after; grass and flowers 650 to 270; butterflies 182 to 121. Walking and fighting, 2,457, 2,399, 2,485 before and 1,661, 1,916, 1,801 after. On the iOS Simulator (the dev client, a dev JS bundle since it can't load a production bundle's World chunk from Metro, macOS `sample` over 10 s, two runs each), standing in The Plains 1: main thread 277 and 251 ms a second before, 230 and 212 after; Reanimated's `commitUpdates` 190 and 168 before, 163 and 156 after; the JS thread 103 and 135 before, 76 and 70 after. Walking, no change: the JS thread is about 510 to 600 ms a second either way, nearly all of it the avatar's per-frame render.

**Left for later.** The avatar's stride re-renders it every frame while walking; drawing the stride on Reanimated means rewriting how `Person.tsx` draws the avatar. The native flag waits for the store build.

## A layout per map, all still the first shape (13 Dec 2026, `feat/plains-map-layout-data`)

Daniel, 13 Dec 2026 11:05am: "especially the maps, it is just the same size, same path shape, same rectangle, same portal positions / can we make it more varied and interesting?" The design is `docs/plains/plans/map-layouts.md` (#927). This is its first groundwork PR: nothing you can see changes.

**As built.**

- `shared/plainsLayout.ts` holds a map's shape (`MapLayout`): `edges` (the ground you walk on), `art` (what its painted field covers) and `round`. Every map in `PLAINS` has a `layout`, all 21 `FIRST_LAYOUT` (22.8 by 17.3 units). `MAP_BOUNDS` and `MAP_ART` are gone: `edgesOf(map)` and `artOf(map)` replace them.
- Everything that read the shared bounds takes the map: walking, pushes, spawns, lunges, star rings, avalanche lanes, a flier's orbit, Gale Arrow's length and ground aims in the rules; the camera, fence, field picture, minimap, scenery, clouds, butterflies and move marks on the phone. The fence and the top of the field (`FENCE_Z`, `FIELD_TOP`) are in the same place on every map.
- `TILT` comes from the field pictures' pixels to a unit (`PICTURE_SCALE`), so a map of another size isn't stretched.
- **Layout rounds.** `round` goes up whenever a map's shape or gates change. The phone's hello says the round it has (`layout`); the room takes only its own. It decides before it reads or saves anything for that person. Behind: `outdated`, and the phone shows "This map has changed. Update to play it." with Update and Back to the Garden (Daniel, 11:23am: "get a msg to update when they are on the older map"). From before this release, saying nothing: `denied`, which those apps show as "<map> isn't open to you right now." with Back to the Garden; they have no other words for it. Ahead, in the minutes between the two deploys: closed, and the phone tries again by itself.
- **Tests:** `shared/plainsLayout.test.ts` plays a seeded two-person hunt of three and a half minutes on every map, a boss included, against fingerprints taken on 2.17.108. A map's line goes when its shape changes. `plainsRoom.test.ts` has the rounds, and the web check `plains-map-changed` plays each kind of app against the real room.

## Level cap 65 and the Lv. 60 weapons as built (13 Dec 2026, `feat/plains-level-cap-65`)

Daniel, 13 Dec 11:23am, to "should the level cap go up from 50 to 65?": "level cap can go up yes". The Desert has run to Lv. 62 since #878 and nobody could get there. Built from the cap section of the Caverns plan; where the two differ, this section says why. No new map, monster or skill.

- **The cap** (`MAX_LEVEL`): 65 (was 50). Teleports to The Desert 2 (Lv. 52) and 3 (Lv. 57) and Sunforged armour (Lv. 60) open by themselves.
- **EXP at the cap** is dropped: `gainExp` and `settledProgress` set it to 0 at `MAX_LEVEL`, so nothing was banked at Lv. 50 and nothing will be at 65. Someone at Lv. 50 keeps the level, gear, coins, quests and points, with an empty bar that now fills. Quests don't hold back at the cap: they can be claimed and pay their coins, and their EXP is dropped.
- **The bar** keeps growing 9% a level (`TOP_GROWTH`): 92,121 at Lv. 50, 141,740 at 55, 218,085 at 60, 307,844 at 64. Lv. 50 to 65 is 2,704,765 EXP.
- **The pace** (`shared/plainsPace.test.ts`, now to the cap). With the monsters as they were, Lv. 52, 55 and 57 were quicker than or level with the one before (0.95, 0.98, 1.00). One number fixes all of them: the **vulture's HP, 7,600 to 8,700**. The plan's own fix, about 5% more HP on the sand worm, only moves the dip to Lv. 63. Every level from 51 to 64 now takes 1% to 9% longer than the last, but Lv. 60, which its new weapon holds level with 59. Lv. 50 to 65 is about 11.3 hours on the yardstick (Lv. 30 to 50 is 10.7), as Daniel settled on 13 Dec 11:48am.

| Lv. | 49 | 50 | 51 | 52 | 53 | 54 | 55 | 56 | 57 | 58 | 59 | 60 | 61 | 62 | 63 | 64 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Map (Desert) | 1 | 1 | 1 | 2 | 2 | 2 | 2 | 2 | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 3 |
| Minutes | 39.6 | 36.0 | 38.1 | 38.6 | 39.3 | 40.8 | 41.1 | 42.4 | 43.5 | 47.4 | 48.9 | 48.7 | 49.8 | 52.4 | 53.2 | 58.0 |
| Against the last | 1.04 | 0.91 | 1.06 | 1.01 | 1.02 | 1.04 | 1.01 | 1.03 | 1.03 | 1.09 | 1.03 | 1.00 | 1.02 | 1.05 | 1.01 | 1.09 |

- **Lv. 60 class weapons** (`GEAR`): Sunstrike bow, Sunfang dagger, Sunforged greatsword, Sunfire staff, Damage 89-100, 600 coins. #876's rule carries on (widths 6 to 11, gaps 3 to 7; each price half as much again). Daniel Kim sells them by level alone, `gearDropsAt` drops them from Lv. 55 monsters, and the Sand Wyrm's weapon is now the Lv. 60 one. Gold and sun-orange, with a glow, 1.35 in the hand. Names, damage and price settled by Daniel, 13 Dec 11:48am. Armour needed nothing new: Dragonscale carries Lv. 50 to 59 and Sunforged the rest.
- **Hits a kill** (`shared/plainsDamageCurve.test.ts`, now to 65): damage already grows 5% a level with no top, so the average class takes 5 to 10 basic hits on a monster of its level all the way. Mage / Archer / Rogue / Warrior: sand worm at Lv. 52 7 / 7 / 8 / 6; vulture at Lv. 57 10 / 10 / 11 / 7, at Lv. 60 with the new weapon 7 / 7 / 8 / 6, at Lv. 65 6 / 6 / 6 / 4.
- **The Sand Wyrm: 65,000 to 75,000 HP** (Daniel, 13 Dec 12:44pm: "sand wyrm should be suggested scaling similar to the other bosses", in place of the 180,000 settled an hour before). EXP stays 7,600, the vulture's per HP, and it is 8.6 vultures, as the Golem King is 8.6 stone golems. `plainsDamageCurve.test.ts` now holds every boss but the Giant Snail to 50 to 100 average weapon hits at its own level. Times are for every hit landing, basic attacks then rank 10 skills all the time; the party is one of each class.

| Boss | Lv. | HP | Hits | Alone: Rogue / Warrior / Mage / Archer, basics | With skills | Party of 4 |
| --- | --- | --- | --- | --- | --- | --- |
| Giant Snail (class quest) | 10 | 1,050 | 30 | 16 / 21 / 29 / 37 s | 14 / 17 / 20 / 20 s | 6 / 4 s |
| Giant Monkey | 19 | 4,500 | 100 | 56 / 72 / 101 / 126 s | 48 / 59 / 70 / 68 s | 20 / 15 s |
| Giant Bull | 28 | 8,100 | 87 | 48 / 62 / 87 / 109 s | 41 / 51 / 61 / 59 s | 17 / 13 s |
| Golem King | 36 | 12,000 | 67 | 37 / 47 / 67 / 84 s | 32 / 39 / 47 / 45 s | 13 / 10 s |
| Great Yeti | 48 | 22,000 | 52 | 29 / 37 / 52 / 65 s | 25 / 31 / 36 / 35 s | 10 / 8 s |
| Sand Wyrm | 63 | 75,000 | 59 | 33 / 42 / 59 / 74 s | 28 / 35 / 41 / 40 s | 12 / 9 s |

- **Class points**: one a level as before, so 58 at Lv. 65 (43 at Lv. 50). Three skills and one upgrade of each take 60, so nothing is left over and no new skill is needed.
- **Older apps** (checked by running `main`'s shared code on a Lv. 57 row). The HUD reads the room's level, so it says "Lv. 57" with the right HP, but the EXP bar stays full and reads "Top". The Skills card, World map and quest list cap the level at 50: they show 43 class points, so the ones past that can't be spent yet, and The Desert 2 and 3 stay locked for a teleport (walking in works). A Lv. 60 weapon is missing from its Bag and drawn as the Starter sword. The room and Convex use the real level and weapon throughout, so nothing is lost and the next update shows it all.
- **Schema**: none. No Convex function added, removed or renamed.
- **Web and iOS checks**: `plains-top-gear` is now a Lv. 65 Mage (the HUD's "Top", Sunforged and the Sunfire staff, 58 points, The Desert 3 unlocked), with an iOS half; `plains-desert` checks a Lv. 50 fighter has a bar to fill; `plains-outpost` looks for the new gear in Daniel Kim's shop.

## Blocks, the way round them, gates on any side (13 Dec 2026, `feat/plains-map-blocks`)

The second groundwork PR of `docs/plains/plans/map-layouts.md`. No map uses any of it yet, so nothing you can see changes; the area PRs turn each map's drawing into its `layout`.

**How to give a map a shape.** `drawnLayout({ round, w, d, boxes, ovals })` in `shared/plainsLayout.ts` takes the numbers as `map-layouts/layouts.mjs` draws them (from the top left corner) and hands back the `layout` and `at(x, z)`, which turns any other spot on the drawing (a gate, the signpost, trees, the boss) into the game's units. Raise `round` whenever the shape or a gate changes, or a monster on the map gets a move older apps can't draw.

**As built.**

- **Blocks** (`MapLayout.blocks`): boxes and ovals nobody can stand on. `shared/plainsGround.ts` has the rules, run by the room and the phone alike. Every step, push and teleport goes through `moveTo`: it slides along a block, in steps short enough never to come out beyond the thinnest wall. A block against an edge carries on past it, so there is no gap to walk along.
- **The way round** (`wayRound`): the turns of the shortest way, worked out once a layout. Tap to walk (`walkToward`) and a chasing or wandering monster use it. Walking by stick slides, as at an edge.
- **Fliers** cross blocks in the air. One left with nobody to chase over a block flies on to the nearest open ground before it lands.
- **Moves.** A lunge or charge stops at a block, and isn't started at someone behind one: the monster walks round instead. Star rings on a block and avalanche lanes one stands in are left out. Arrows, spells and swings cross blocks, as they cross trunks.
- **Gates** can carry a `side` (W, E, N, S): you arrive a step in from it, and one on N opens a gap in the fence. Gates without one, on the first layout, arrive as before.
- **Boss ground** (`boss.at`, `boss.keep`): where it wakes, and the box it won't leave. Someone who steps out of the box for `GIVE_UP_MS` is given up, and the boss walks back to `at`; until then it still makes its moves at them in range, so standing outside isn't a free shot.
- **Monsters by ground.** `monsterCount` is today's number times the map's walkable ground against the first layout's (`groundShare`), at most 24. A map of the first shape has exactly as many as before, 20 at most.
- **Not built:** the plan's named open spot for a flier pinned in a corner. Fliers pass over blocks, so the middle of the map does.
- **Tests.** `shared/plainsGround.test.ts` draws a map only it has. `scripts/lib/plainsDrawnLayouts.test.mjs` puts all 21 approved drawings through the rules: every gate, signpost and boss by tap from every other, a monster chasing between every two gates, and everywhere someone could stand today coming out on open ground. The 21 maps in the game still replay as on 2.17.108.
- **Measured.** One person alone, the mean distance to the nearest monster on each drawing is within 13% of the same map today. The room's step with four people in The Mountains 3: 15.1 µs on main, 15.3 now. On the shape with the most walls, The Ruins 2's, 124 µs, of the 50 ms a step has.
- The boss checks read the map's gates and edges from the page (`plainsTrace`'s second argument), not a copy of their own.

## The Caverns 1, the first dark map, as built (13 Dec 2026, `feat/plains-caverns-1`)

PR 2 of `docs/plains/plans/caverns.md`'s build plan; its "As built (PR 2)" says where it differs from the plan.

- **The map**: 30 x 16, Lv. 48-50, glow-worms only, a mouth chamber and a second chamber through a tunnel (`drawnLayout`, round 1). In through The Mountains 3's cave mouth (its west gate), or by teleport from Lv. 48.
- **Dark** (`MapSpec.cave`): the phone draws it with PR 1's dark, its lamps the three crystals and the daylight at the mouth (`caveFieldOf`). The "Bright cave light" row shows in Settings on a dark map only.
- **Crystals** are solid. A hit ahead within reach lights one for `CRYSTAL_LIT_MS` (20 s) on the room's clock (`lightCrystals`, `Field.lit`); the room sends the lit ones in `state`.
- **In light** (`inLight`): auto-lock takes only monsters in light (someone's own light, a lit crystal, the daylight, or a monster that glows). A hit lands either way.
- **Glow-worm**: inches (`gait: "inch"`, moving only while it stretches), glows, 4,100 HP. (Since `feat/more-boss-moves` it also spits glow.) A kill leaves a puddle the phone draws from the `kill` event, lighting 2.5 units for 8 s.
- **World map**: The Caverns sit in the "Underground" inset above the island, joined to The Mountains 3 by a dashed tunnel. The island's shape and decor are as before.
- **Older apps**: no change for them. They don't know `caverns1` (a player saved there sees the Garden), and The Mountains 3's cave mouth is no gate to them: the room's `portal` there is ignored by their own `portalAt`.

## The Caverns 2 and 3, as built (13 Dec 2026, `feat/plains-caverns-2-3`)

PR 3 of `docs/plains/plans/caverns.md`'s build plan; its "As built (PR 3)" says where it differs from the plan.

- **The maps**: The Caverns 2 (34 x 20, Lv. 50-55, "The Burrows": three chambers zig-zag, glow-worms, moles and a pale newt) and The Caverns 3 (30 x 20, Lv. 55-60, "The Crystal Ring": a ring round a block of rock with The Geode in the middle, pale newts, crystal crabs and a boulder bug). In from The Caverns 1's west gate, down The Desert 2's sinkhole (its new south gate) into The Caverns 2's middle chamber, or by teleport from Lv. 50 and 55.
- **Under ground** (`MonsterSpec.digs`, `buried`): a mole not up is out of every hit's targets (`hittable`, for swings, skills, arrows, lock-on and the touch), and phones draw its mound. Its burrow lands it up for 2.5 s, dazed.
- **Hunting** (`MonsterSpec.hunts`): a mole or pale newt goes after the nearest fighter within reach without being hit. **Blind** (`MonsterSpec.blind`): a newt in a lit crystal's light or the daylight (`inCrystalLight`, not anyone's own light) lets go of whoever it hunted and sleeps until hit.
- **Shells** (`MonsterSpec.shell`, `shellTakes`, `SHELL_TAKES`): "front" (the crab, from all but behind) and "curled" (the boulder bug, while it rolls). `strike` takes 40% off and marks the `hit` event `shell: true`.
- **The roll** is a charge with `bounce`: stopped more than half a unit short, it turns off what stopped it and rolls on (`bounceOff`, `Move.step` 2). The crab's claw snap is a lunge with `recoverMs`: stuck, it can't turn.
- **World map**: the Underground inset is wider, the three Caverns in a row, with a second dashed tunnel from The Desert 2.
- **Art** (Garden classic through agy, one picture a call; `docs/plains/art/`, copied to `assets/images/plains/`): Gemini drew the mole (a plump dark mole with a pink star nose and pale digging claws), the beaten mole on its back, its mound of earth and the Mole claw, at the stand-ins' names and sizes; `MONSTER_ART.mole.eyes` is measured from its picture. The quota then ran out (about 5 hours to reset), so the pale newt, the crystal crab, the boulder bug (standing, curled and beaten), their spoils and both fields are stand-ins from `scripts/plains-cave-art.mjs`.
- **Older apps**: they can't enter The Caverns, so the new monsters never meet them. The Desert 2's sinkhole is no gate to them: the room's `portal` there is ignored by their own `portalAt`, as The Mountains 3's cave mouth was.

## The Caverns 4 and the Crystal Spider, as built (14 Dec 2026, `feat/plains-caverns-4`)

PR 4 of `docs/plains/plans/caverns.md`'s build plan; its "As built (PR 4)" says where it differs from the plan.

- **The map**: The Caverns 4 (34 x 20, Lv. 60-65, "The Spider's Hollow"): an antechamber, one tunnel and a round
  hollow; boulder bugs, cave wisps and a spiderling, and the Crystal Spider. In from The Caverns 3's west gate, or by
  teleport from Lv. 60. It is the pace test's main road from Lv. 62 (`MAIN_FROM`).
- **Lights out** (`MonsterSpec.lightsOut`, `LightsOutSpec`): a screech (`MoveKind` "screech", no ring), then the
  room's `lit` cleared, `Fighter.dimmedUntil` (`ownLightShare`, `DIMMED_SHARE`), the spider on the roof (`onRoof`:
  out of every hit's targets with `buried`, as `unreachable`), and `dropFromRoof`, a "drop" ring where it lands.
  `roofHeight` draws it climbing and falling through `hawkHeight`.
- **The dazzle** (`MonsterSpec.dazzle`, `lightCrystal`): lighting a crystal near a dazzle monster dazes and stuns it
  and drops its move, once a crystal (`Monster.dazzledBy`) between two lights out.
- **The cave wisp**: `blinks` (`Monster.nextBlinkAt`, `blinkAt`, sent to phones), `keepsAway`, `light` (counted by
  `inLight`, `lightsOf` and the dark's glows) and `drawnToLight` (`litCrystalNear`). Its gait is the new "float".
- **The spiderling**: `fromRoof` (phones lower it over its birth). A ring's `chillMs` slows whoever it hits.
- **A boss's own prize** (`BossSpec.prize`, `bossPrizeFor`): the Crystal helmet, 1 in 20 to the top damage dealer.
  `GearSpec.unsold` keeps it out of the shops (`onSale`) and the drops; `CAVE_REACH.helmet` is its 4.5-unit light.
- **Art**: all stand-ins from `scripts/plains-cave-art.mjs`. Redrawn 14 Dec (`feat/plains-art-rest-6`): Gemini (Garden classic through agy, one picture a call) drew the cave wisp (a pale cyan flame spirit with a curling tail and loose sparks) and it beaten (melted into a dim puddle), and the spiderling (dark purple-navy, eight red eyes, its thread going up) and it beaten (on its back, legs curled up), right first time; the script no longer draws them. Its image quota then ran out until about 08:51 AEDT on 20 Dec, so the Crystal Spider (standing and beaten), the Wisp ember, the Spider silk and The Caverns 4's field are still stand-ins. Those five were drawn 20 Dec (`feat/plains-art-caverns4`), the same way: the Crystal Spider (a big dark purple spider like the spiderling, pale-cyan crystals growing from its back, a face of red eyes and two small fangs) and it beaten (on its back, legs curled up, dizzy stars, its crystals broken off beside it), the Wisp ember (a pale cyan flame) and the Spider silk (a skein of pearly silk with a loose strand). The field was painted over its stand-in, kept to it so the rock, walls, ceiling and path are where the room has them (checked by laying one over the other); it has no crystals of its own, so none can be taken for the six real ones, no stalactites over the floor, and a thin wall along its bottom edge. The script no longer draws any of them. `MONSTER_ART["crystal-spider"].eyes` is measured from the painting (its two big red eyes), so in the dark its eyes glow on its face.
- **Older apps**: they can't enter The Caverns, so none of this reaches them, except someone in a Crystal helmet,
  whom an older phone draws bare-headed (`gearSeen`).

## The Lantern Camp as built (14 Dec 2026, `feat/plains-cavern-rest`)

Daniel, 14 Dec 2026, 8:21pm: "also, between caverns 1 and 2, add a resting place similar to the outpost but for lvl 50+
and have wilfred sell weapons and armour for lvl 60+".

- **The map** (`PLAINS.cavecamp`, "The Lantern Camp", `CAVE_CAMP` in `shared/plains.ts`): 26 x 16, one chamber with
  rock in its four corners, `recommended: [50, null]`, no monsters, signpost, quests or boss, `maxKillsPerMinute: 0`,
  two stalagmites. No `cave` spec: its lanterns light it, so it isn't dark. A teleport sets you down by the campfire,
  with Wilfred in view. The name is ours, and the id `cavecamp` stays if Daniel renames it.
- **Gates.** The Caverns 1's west gate now leads to the camp (was The Caverns 2); the camp's east gate leads back and
  its west gate on to The Caverns 2, whose east gate leads back to the camp (was The Caverns 1). The Desert 2's sinkhole
  still goes straight to The Caverns 2. A gate takes anyone in (`walksInAtAnyLevel`, as The Outpost); a teleport needs
  Lv. 50. The World's `PORTALS` follow, and `OLD_WAYS` keeps The Caverns 1 to 2 and back accepted by Convex for a room
  still on the old gates.
- **Older apps.** The Caverns 1 is layout round 3 and The Caverns 2 round 2, so a phone with their old gates is turned
  away from those two rooms to update (`wrongLayout`), rather than walk into a camp it can't draw. Elsewhere they see
  the camp as the Garden (`OLD_APPS_SEE`), as every new map.
- **The campfire** (`CAMPFIRE` in `shared/plainsFountain.ts`, (0, -2.6)) heals by the fountain's rule, as The
  Outpost's bonfire (`HEALING_SPOTS`).
- **Wilfred's stall** (`WILFRED_CAMP` in `shared/world.ts`, keeper `wilfredcamp` in `shared/plainsShops.ts`): Wilfred
  Teh's name and look, his own id, at (-4.6, 3.8), solid like a trunk. Tap him for Weapons, Armour, Potions and Sell (no
  Class tab: a class is reset in the Garden). He sells every piece from Lv. 60 (`CAMP_GEAR_LEVEL`): today the Sunforged
  set, which Daniel Kim keeps selling too, and any Lv. 60+ piece added later. Potions: the Garden Wilfred's three. A
  refusal names the first other keeper who sells the thing (`soldElsewhere(keeper, sells)`), or says nobody here does.
- **Convex.** `keeperArg` takes `"wilfredcamp"` as well: additive, released apps never send it. No schema change.
- **World map.** Its own one-place region, underground, in the inset between The Caverns 1 and 2. Five names in one
  row don't fit between the board's edge and the coast below the Desert, so the inset now fills the board's top-left
  corner (0, 0 to 434, 150) and its spots go up and down by turns, 86 apart; The Caverns' name moved to the inset's
  foot, and zoomed out to the sea off its top-right corner (beside "Camp" it read "Camp Caverns" on the iOS run). A spot's name now takes its own width in `spotBoxes` (it was 74 for every name, so the tests passed while the
  first try's names ran into each other on the web). Zoomed out, a spot's short name is its title's last word ("Camp").
- **Art.** `field-cave-camp.jpg` is a stand-in from `scripts/plains-cave-art.mjs`: a Caverns floor with the campfire,
  bedrolls, five lanterns and Wilfred's rug and chest. Owed a repaint with the other Caverns stand-ins. No new item art:
  the Lv. 60 gear had its art already.
- **Tests.** `shared/plainsCaveCamp.test.ts` (no monsters, the gates, a walk from The Caverns 1 through the camp to The
  Caverns 2 and all the way back, the campfire, Wilfred's spot), `shared/plainsShops.test.ts` (his list),
  `convex/plains.test.ts` ("Wilfred in The Lantern Camp": the Lv. 50 teleport, the walk's trips, a Sunforged buy and the
  refusals). Verify: `plains-cave-camp` (web: World map, teleport, buy a Sunforged helmet and sell it back, the gates to
  The Caverns 2 and 1) and its iOS check (the camp and Wilfred's shop on a phone).

## The Plains 2 and 3 redrawn (13 Dec 2026, `feat/plains-map-plains-2-3`)

The first maps through the whole pipeline of `docs/plains/plans/map-layouts.md`: layout, guide, painted field,
overlay screenshot, checks.

- **The Plains 2, The Long Meadow:** 30 by 13, gates west and east facing each other on the road, which arches over a
  pond in the middle. The drawing's pond (rz 1.6, centred 8.8 down) left 2.6 units below it; it is now rz 1.5,
  centred 6.5 down, so 5 units clear above and below (the plan's narrowest way through), and the road moved up to
  keep clear of it (the orchestrator, 13 Dec: "if moving or trimming the water a little does it without changing the
  map's look"). `layouts.mjs` has the same change.
- **The Plains 3, Snail Hollow:** 26 by 20, the road straight across the top and a fork down into a hollow between
  two hedge banks, where the Giant Snail wakes (`boss.at`; it needs no `keep`).
- Both are round 1. An app with the first drawing is turned away from these two maps with the update notice (one
  from before maps had layouts gets the refusal it knows); The Plains 1 and every other map still take it.
- **Trees** stand 3 units clear of every edge and block (`plainsFence.test.ts` now checks blocks too), off the road
  and away from the gates, arrivals, start and signpost.
- **Spacing:** with monsters counted by ground, the mean distance to the nearest monster on each is within 15% of
  The Plains 1's (`plainsLayout.test.ts`).
- **The guide** (`scripts/plains-field-guide.mjs`, `scripts/lib/plainsFieldGuide.mjs`): each map's layout drawn flat
  at the field picture's real size, which agy paints over. `docs/plains/art/guides/` has the guides, their
  fingerprints and the prompts. `plainsFieldGuide.test.mjs` fails when a layout moves without its guide, or a field
  picture isn't its guide's size.
- **The overlay** (`plains-map-layouts.web.mjs`, and `plains-map-layouts-far` from The Ruins on): each redrawn map with its edges, blocks and gates drawn over the
  painted field, from the layout the page traces (`plainsTrace` now also says the art box, blocks and round).
- **The room** puts a spot it kept for a dropped phone through `inBounds` too, so it is on the map's ground whatever
  the map was when it was kept.

## The Forest and The Beach redrawn (14 Dec 2026, `feat/plains-map-forest-beach`)

The plan's fourth PR (`docs/plains/plans/map-layouts.md`, "Build plan"): the first thickets, the first map with three
gates and the bridge. All five are round 1, built as drawn in `layouts.mjs`.

- **The Forest 1, Three Clearings:** 32 by 18, three thickets (two from the bottom corners, one from the top middle)
  leaving three clearings joined by 5-unit gaps. Gates W to The Plains 3, E to The Forest 2 and S to The Beach 1,
  where the road forks off the middle clearing.
- **The Forest 2, The Winding Wood:** 32 by 16, one thicket down from the top and one up from the bottom. Its gate
  to The Forest 3 is now N, at the top of the east clearing (the plan's "Gates moved for the World map").
- **The Forest 3, The Great Tree:** 26 by 20, a ring round one huge tree (an oval block). Its gate from The Forest 2
  is now S, on the ring's south side, and the Giant Monkey wakes north of the tree (`boss.at`).
- **The Beach 1, The Long Shore:** 36 by 10. The drawing's rock pool left a 2-unit slot between it and the bottom
  edge; 10 units deep, no pool can have 5 on both sides, so it sits on the shore line instead (centred 9 down, was
  6.8), with 7.8 units of beach above it and no slot below (the orchestrator, 13 Dec: build it at the plan's 5-unit
  minimum "if moving or trimming the water a little does it without changing the map's look"). It runs 0.2 past the
  bottom edge, blocking 2.4 units of it: an oval's rim is open ground, and at 8.8 down it only touched the edge, so you
  could walk along the edge behind it (CodeRabbit on #945). `layouts.mjs` moves it too.
- **The Beach 2, The Sandbar:** 34 by 10, an inlet above and below a 5-unit bridge to the islet.
- **`crowd`:** with monsters counted by ground alone, a monster in The Forest 1 stood 20% further off than in The
  Plains 1 (29% with four people): its clearings and gaps leave more ground far from any. A layout's `crowd` adds to
  its count (`monstersFor` in `shared/plains.ts`): 1.35 for The Forest 1 (10 monsters alone, against 8) and 1.1 for
  The Forest 2, which bring both within 15% at 1, 2 and 4 people. `plainsLayout.test.ts` holds the rule.
- **Tests that used these maps only as open ground** (the monkey's and snake's moves, the Giant Monkey's, the Mage's,
  Archer's and Rogue's skills, the upgrades in the room) run on The Plains 1, which keeps the first layout: the Great
  Tree now stands where they fought.
- **Checks:** `plains-top-fence` walks to a column with nothing above it before walking up (the Great Tree stands
  over The Forest 3's start), from the trees and blocks the page traces (`plainsTrace` now says the trees too).
  `plains-map-layouts` covers all seven redrawn maps on web, as its own Lv. 15 Warrior (person 253). On iOS a map
  visit takes about 80 s and one check has 300 s, so the maps are split over four checks of at most two
  (`plains-map-layouts`, `-forest`, `-great-tree`, `-beach`; the two-map ones take about 270 s). All four sign in as
  person 254 and share `flows/plains-map-sign-in.yaml`, `plains-map-visit.yaml` and `plains-map-sign-out.yaml`. A
  visit waits for the field to draw before its screenshot: Maestro sees nothing inside a Plains map on iOS, so a
  screenshot of the dark joining screen once passed.
- **The fields are stand-ins.** The Gemini image quota ran out on 14 Dec until about Sun 20 Dec, and Daniel said
  "Ship stand-ins now": `scripts/plains-field-standins.mjs` draws each from the same plan as its guide
  (`fieldPlan` in `plainsFieldGuide.mjs`), so every thicket, the Great Tree's roots, the rock pool and the inlet sit
  exactly on their blocks, in the banded style of the fields they replaced. The Beach 2's whole 5-unit gap between
  its inlet blocks is plank bridge, since all of it can be walked. A follow-up PR paints them with agy over their
  guides (`docs/plains/art/guides/README.md` has the prompts).

## The Highlands redrawn (14 Dec 2026, `feat/plains-map-highlands`)

The plan's fifth PR (`docs/plains/plans/map-layouts.md`, "Build plan"): the first cliffs, and the Giant Bull's
corner. All three are round 1, built as drawn in `layouts.mjs`, with nothing moved or trimmed: every way through is
5 units or more as drawn.

- **The Highlands 1, The Stair:** 30 by 18, a cliff in the top left and one in the bottom right make a broad step:
  the low meadow to the west, the high meadow to the east, the rise between. Gates E (high) to The Forest 3, where
  you arrive, and W (low) to The Highlands 2. `crowd` 1.3: the cliffs leave the two meadows far apart, and with
  ground alone a monster stood 24% further off than in The Plains 1 (9 monsters alone, against 8).
- **The Highlands 2, The Crossroads:** 28 by 20, four tors fill the corners, and the roads cross in the middle. Gates
  E to The Highlands 1 (where you arrive), W to The Highlands 3 and S to The Ruins 1; the road north ends at the
  lookout.
- **The Highlands 3, The Bull's Corner:** 30 by 20, an L: a cliff fills the bottom left. You come in at the foot of the
  leg (S, from The Highlands 2) and turn the corner west to The Outpost, past the Giant Bull, who wakes at the corner
  (`boss.at`; no `keep`: the plan gives one only to the Golem King and the Great Yeti).
- **Tests that used these maps as open ground** now stand where the ground is: the bull's charges run down the
  pasture across the top of The Highlands 3, the edge charge runs down the leg to the bottom edge, and the trunk test
  uses a tree of the new layout. The Highlands 2's branch gate and the trees' distance from the gates are read from
  each map's own portals.
- **Checks:** `plains-map-layouts` covers all ten redrawn maps on web. Its two Warriors (persons 253 and 254) are
  Lv. 24 now, to teleport to The Highlands 3. On iOS the Highlands take two more checks, `plains-map-layouts-highlands`
  (1 and 2) and `-bulls-corner` (3), on the shared flows.
- **The fields are stand-ins**, as The Forest's and The Beach's are: `plainsFieldStandIn.mjs` now paints a cliff
  (grey layered rock clipped to its block, a darker foot along its front) and the Highlands' looks (rolling hills
  behind The Highlands 1, blue-grey mountains behind 2, snow peaks over the dry pasture of 3). They are on the list in
  `docs/plains/art/guides/README.md`, with their prompts, for the same agy repaint.
## The Ruins and The Outpost redrawn (14 Dec 2026, `feat/plains-map-ruins-outpost`)

The plan's sixth PR (docs/plains/plans/map-layouts.md, "Build plan"): walls and doorways, and the first kept boss.

- **The Ruins 1, The Gatehouse:** 28 by 16, a wall down the middle with one 5-unit doorway. N gate to The Highlands
  2, W to The Ruins 2.
- **The Ruins 2, The Four Courts:** 26 by 20, four rooms round a crossed wall, a doorway in each arm. E to The Ruins
  1, S to The Ruins 3, N to The Outpost. Its rooms leave room for three trees.
- **The Ruins 3, The Throne Hall:** 34 by 14, an antechamber, a passage 6 units wide and the hall. N gate to The
  Ruins 2, still its only one. The Golem King wakes at the hall's far end (`boss.at`) and keeps to the hall
  (`boss.keep`, from the passage's end at x 3 to the east edge): it drops a chase once you are out of the hall.
  Its middle stops `boss.doorGap` short of that line, so its body isn't drawn in the doorway either.
  `shared/plainsRuins.test.ts` stands you in the passage with it chasing and its throws held off; with no `keep` it
  follows you down the passage to the far wall. Its star test now fires in the hall: from (0, 0), now in the passage,
  the walls stopped three of its twelve rays.
- **The Outpost:** 18 by 13, no blocks and no monsters. S to The Ruins 2, N to The Mountains 1, E to The Highlands 3.
  Daniel Kim (`DANIEL_KIM` in `shared/world.ts`) and the bonfire (`BONFIRE` in `shared/plainsFountain.ts`) move onto
  it: today's spots are off the new map. Convex only checks you are in The Outpost to trade, never where you stand,
  and an app on the old drawing can't enter. One tree fits.
- **Pace:** the Ruins keep the spacing rule (within 15% of The Plains 1) with no `crowd`. The Outpost has no monsters,
  so the rule's test skips it.
- **Stand-in fields**, as for The Forest and The Beach: stone walls in courses, a stone road, broken columns on the
  skyline; and in The Outpost a shop tent behind Daniel Kim and the bonfire's ring of stones where the room heals you
  (`scripts/plains-field-standins.mjs` reads the spot from `HEALING_SPOTS`). They replace #925's paintings, which stay
  in `docs/plains/art/` as the references for the repaint; the four are on the README's stand-in list with prompts.
- **Checks:** `plains-map-layouts` covers the four (its fighters are now Lv. 31, to reach them), on iOS in two more
  checks of two maps (`-ruins`, `-throne`). `plains-flyers` reads each map's gates from the page's trace in place of
  the three old shared spots, and `plains-bonfire` walks to the bonfire's new spot.

## The Mountains redrawn (15 Dec 2026, `feat/plains-map-mountains`)

The plan's seventh PR (docs/plains/plans/map-layouts.md, "Build plan"): deep snow moved onto the new ledges, and the
Great Yeti's shelf.

- **The Mountains 1, The Pass Road:** 24 by 20, a switchback. Two rock bands, 17 units long, leave three ledges joined
  at alternate ends. W gate to The Outpost, S to The Mountains 2. No tree fits: a ledge is 5 to 5.5 units deep, and a
  trunk keeps `TREE_EDGE_CLEAR` from rock on both sides, so the fence test and the pines test both allow it none, by
  name.
- **The Mountains 2, The Horseshoe:** 28 by 16, a rock spur 6 wide down from the north edge. Both gates are on the
  north edge, one each side of the spur. Five pines.
- **The Mountains 3, The Summit Shelf:** 26 by 18. The pass runs up the west side, with all three gates: S to The
  Mountains 2, N to The Desert 1, and the cave mouth to The Caverns 1 in its west cliff (`MOUNTAINS_3_CAVE_MOUTH`, the
  old shared spot, goes). Through a 7-unit gap in the pass's cliff is the shelf. The Great Yeti wakes in its middle
  (`boss.at`) and keeps to it (`boss.keep`, from the cliff's east face at x -4 to the east edge). No block stands on
  the shelf, so the avalanche's lanes still run fence to bottom there (`avalancheLanes` leaves out the lanes the
  cliff stands in). `shared/plainsMountains.test.ts` stands you in the gap with it chasing and its moves held off;
  with no `keep` it follows you off the shelf. Four pines, all on the shelf: the pass is 7 wide with the road down
  its middle.
- **Deep snow** moves onto the drawings' patches: two in The Mountains 1 by the road's turns, one under The Mountains
  2's spur, one at each end of the Yeti's shelf (2, 1 and 2, where today's were 2, 3 and 4). The room's shortest way
  between gates may wade through, as cutting a corner should. The painted road is kept off it, now tested against the
  drawings in `scripts/lib/plainsFieldGuide.test.mjs`. Three patches moved up to 0.2 units, in the drawing too, so
  the road's edge doesn't touch them.
- **Pace:** `crowd` 1.5 in The Mountains 1 and 1.2 in The Mountains 3 keep the spacing rule. The Mountains 2's wolves
  spawn in packs, so its nearest monster was already 1.28 times The Plains 1's on today's shape. The test holds it to
  that figure, within 15% (`crowd` 1.1).
- **Stand-in fields**, as for The Ruins: blue-grey rock with snow along its top, a pale road, snowy peaks on the
  skyline, the ground greener in 1 and whiter in 3. The app draws the deep snow over the field, as before. #925's
  paintings stay in `docs/plains/art/` for the repaint; the three are on the README's stand-in list with prompts.
- **Checks:** `plains-map-layouts` covers the three (its fighters are now Lv. 43, to reach The Mountains 3), on iOS in
  two more checks (`-mountains`, `-summit`). `plains-mountains` counts The Mountains 3's two snow patches.

## The Desert redrawn (15 Dec 2026, `feat/plains-map-desert`)

The plan's eighth and last PR (docs/plains/plans/map-layouts.md, "Build plan"): every map but The Plains 1 now has a
shape of its own.

- **The Desert 1, The Oasis:** 34 by 18, the biggest map, at 1.5 times the first shape's ground (Daniel, 13 Dec: "biggest
  map can be 1.5 times today's"), open but for the oasis. Its monster count follows its ground, with no `crowd`, so 12
  alone where The Plains 1 has 8, and 21 with four people. S gate to The Mountains 3, E to The Desert 2. Seven cacti
  and palms.
- **The Desert 2, The Canyon:** 34 by 16, two basins joined by a pass 6 wide between two mesas. W gate to The Desert 1,
  E to The Desert 3, and the sinkhole to The Caverns 2 on the east basin's south edge, at the end of a fork in the road
  (`DESERT_2_SINKHOLE`, the old shared spot, goes). `crowd` 1.25 keeps the spacing rule. No cactus fits in the pass: a
  trunk keeps `TREE_EDGE_CLEAR` from the mesas on both sides. Six cacti in the basins.
- **The Desert 3, The Sink:** 26 by 22, a bowl with a mesa in each corner. One gate, W to The Desert 2. The Sand Wyrm
  wakes in the middle (`boss.at`), and needs no `keep`: the bowl is open. Four cacti, above and below the road round
  the bowl, so the middle stays clear for its burrow. Its corners are rock, so the edges test treats it as
  The Caverns 3's.
- **A burrow needs a clear way** (Fable on #958): a sand worm, the Sand Wyrm or a mole no longer burrows at someone
  behind a block, as a lunge doesn't: it walks round. The burrow runs straight under the sand and the phone draws it
  sliding there, so across The Desert 1's oasis or a mesa's corner it crossed water and rock. In The Caverns, a mole
  across cave rock now walks round too.
- **Spacing:** a monster is 6 to 9% further off than in The Plains 1 in The Desert 2 and 3, and 11 to 14% in The
  Desert 1, with 1, 2 and 4 people: all within the plan's 15%. The Desert 1 takes no `crowd`, as nothing goes over 1.5
  times the monsters.
- **Speed:** `scripts/plains-perf.mjs room` takes `--maps` now, and `web` takes `--map`. With four people The Desert 1
  sends each phone 6.3 KB a second of changes against The Plains 1's 5.2, and its room step is 83 µs against 65 (a step
  has 50 ms). On web, the same Lv. 50 Warrior holds 60 fps with a 95th-percentile frame of 16.7 to 16.8 ms in both
  maps, fighting and standing, at full speed and with the CPU slowed four times, so the cap stays at 24 (the plan's
  10% rule).
- **Stand-in fields**, as for The Mountains: sand in the colours of #925's fields, dunes on the skyline, sandstone
  mesas, the oasis as a pool ringed with stones. #925's paintings stay in `docs/plains/art/` for the repaint; the three
  are on the README's stand-in list with prompts.
- **Checks:** `plains-map-layouts` covers the three (its fighters are now Lv. 57, to reach The Desert 3), on iOS in two
  more checks (`-desert`, `-sink`). `plains-desert` walks from The Desert 1 to The Desert 2 with `walkToGate` instead
  of steering at the gate's dot on the minimap.

## Level cap 75 and the Railsteel gear as built (15 Dec 2026, `feat/plains-level-cap-75`)

The Metro's first build PR (docs/plains/plans/metro.md, on #959: "Raising the cap to 75" and "What you win"), from
Daniel's "go for it" to its round 1, 15 Dec 1:02pm. No new map, monster or skill: The Metro's maps follow in their own PRs.

- **The cap** (`MAX_LEVEL`): 75 (was 65). EXP at the cap is still dropped. Someone saved at Lv. 65 keeps the level with
  an empty bar that now fills. The bar keeps growing 9% a level: 335,550 at Lv. 65 to 728,779 at 74, 5,097,990 EXP
  from 65 to 75.
- **Nowhere of Lv. 66 to 75 to hunt yet.** Until The Metro 1 comes, someone past 65 hunts The Caverns 4 and The Desert
  3. The pace test runs to the cap with The Caverns 4 as the main road from Lv. 62 to 75: about 11.7 hours from 65 to
  75 on the yardstick, each level 4% to 9% longer than the last but Lv. 67 (1% quicker) and Lv. 70, the Railsteel
  weapon's (2% quicker). The Metro's maps take over from there. The damage curve test still stops at 65, the top of the
  highest map's band: past it nothing is of your level to fight.
- **Class points**: 68 at Lv. 75; 60 fill a class, so from Lv. 67 the rest have nothing to buy (the plan's "Picked" 1).
  The "points waiting" badge (`jobSkillsWaiting`) and the Skills card's pill (`jobPointsToSpend`) now count only the
  ranks a class can still buy, so a Lv. 70 Mage with all three skills at the top sees 30, not 33, and 0 once everything
  is full (the pill went on showing the spare points until Fable's review).
- **The Railsteel gear** (`GEAR`): the Railsteel bow, dagger, greatsword and staff, Lv. 70, Damage 108-120, 900 coins
  (#876's rule: width 12, gap 8, half as much again); the Railsteel helmet, Lv. 70, Defence 21, 390 coins; and the
  Railsteel plate, Defence 27, 520 coins. Together they take 30 to 45% of an on-level touch, as every set does. A new
  metal, tier 11, a blued steel (`tierMetal`); each class weapon a look of its own at size 1.4, with a red gem and a glow.
  Daniel Kim and Wilfred in The Lantern Camp sell it by level, with no code; `gearDropsAt` drops it from Lv. 65 monsters,
  which come with The Metro (the Crystal Spider, Lv. 66, drops by its own list).
- **Older apps**: as at the cap's last rise. The HUD reads the room's level and says "Lv. 70", the EXP bar reads "Top"
  from 65, the Skills card, World map and quest list read the level as 65 (58 points), and a Railsteel piece is missing
  from its Bag and drawn as the Starter sword or no armour. The room and Convex use the real level and gear, so nothing
  is lost.
- **Schema**: none. No Convex function added, removed or renamed.
- **Checks**: `plains-top-gear` is now a Lv. 75 Mage in Railsteel with the Railsteel staff and 68 points, who also owns
  Sunforged and the Sunfire staff; the card and both badges (the HUD's and the menu's) read 60, the points it can spend.
  Its iOS half is the same flow on the same seed.

## Quest coins down 30% again (15 Dec 2026, `feat/quest-coins`)

Daniel, 15 Dec: "lower the amount of coins you get from quests by 30%". The 10 Dec cut (#887) had already taken every
quest to 70%, rounded down.

- **Every quest's coins** (`QUESTS[quest].coins`) are 70% of what they were, rounded down as on 10 Dec, but never
  below 1 for a quest that pays: More snail trouble keeps its 1. The three first quests of The Plains still pay none.
  All 72 quests pay 446 coins (684 before, 35% less). Some follow-ups now pay the same as the quest before them (The
  Forest 1 pays 2 / 2 / 2); the area tests name each one.
- **The class quest** (`CLASS_QUEST_COINS`) pays 11 (17 before).
- **Not quests, unchanged**: spoils, games, the arcade's re-win, and gifts.
- **Coins already paid stay paid**, and a claimed quest is never paid again (`claimQuestFor` checks `doneAt`). An app
  from before this change shows the old amount on the quest card and the class tab until it takes the update; Convex
  pays the new one, and the "+N coins" that rises on a claim shows what was paid.
- **Tests**: `shared/plainsCoins.test.ts` keeps each quest's coins before 10 Dec, before 15 Dec and now, and checks
  every quest pays its 15 Dec amount times 0.7, rounded down, at least 1.

## The Metro 1 and its trains as built (15 Dec 2026, `feat/plains-metro-1`)

PR 2 of `docs/plains/plans/metro.md`'s build plan: one map, one monster and the trains. The plan's "As built" notes say
where it differs.

- **The map** (`metro1`, "The Metro 1", Lv. 65-67): a station platform 30 by 16 (`drawnLayout`, round 1), walls at two
  corners, one line across it east to west (`tracks`, 2.5 wide at plan z 7). In by stairs at The Desert 3's north-west
  (`SINK.at(8, 0.6)`), which take anyone, as every gate has since Q89 (6 Dec), with "Your level is too low for this
  area" over them below Lv. 65; The Metro 1's own way out is the same stairs, up. 20 kills a minute at most, no trees.
- **The tunnel rat** (Lv. 66, 17,000 HP, touch 135-151, 1,670 EXP): scurries (`gait: "scurry"`, a dash, a pause, a
  shorter dash, a sniff) and bites. Spoil: the Chewed ticket. Quests "Mind the gap" (15), "Rat run" (30) and "End of
  the line" (48), paying The Caverns 4's 11, 12 and 12 coins (after #971's cut). Drops Railsteel (`gearDropsAt`, Lv. 65 up).
- **Trains** (`runTrains`, every step after the monsters move and their touches, so a bump in the same step can't
  take the throw's place): one a track every 20 to 30 s (`nextTrainAt`, on the
  room's step), warned 2.5 s ahead and passing in 1 s. At the pass it hits once whoever stands in the lane: a fighter
  loses 20% of their most HP but never the last 1 (at 1 HP it takes nothing and shows no number, so a World map teleport isn't held), and is thrown straight out to open ground (`offTrack`) unless Rage
  or Fortress holds them; the dead, the away and anyone Dodging, veiled or Blinked in the last 0.3 s (`blinkedAt`) are
  spared. A monster loses 30% and
  is pushed off; one it finishes pays its EXP and spoil to whoever hurt it most, as a kill by them would (`slay`, split
  out of `strike`), and its gear roll too. Bosses, monsters spawning and any under ground are spared.
- **The phone**: a signal at each end of the line, two lamps, red above green, one lit (green; red from the warning until the train has gone, so it reads without colour), the red lane
  filling over the warning as a lunge's does, and the train (`metro-train.png`) out of the west tunnel and into the
  east. The room sends `trains` (track to when the train comes out) only while one is warned of or passing, and a
  `run-over` event for a monster it hits (a damage number). A fighter's hit is the `hurt` event, with `train: true`.
- **The World map**: The Metro 1 isn't on it yet (`OFF_MAP`): the board has no sea for a Metro panel. See the plan's
  "The maps". The World map opens from The Metro 1 with no "You are here".
- **Older apps** can't go in: their bundle has no `metro1`, so The Desert 3's stairs aren't drawn, and though the room
  counts down on them for anyone (Q89), an older phone's own `portalAt` finds no gate there and never travels. Nothing they're sent changes: the room sends `trains` only on The
  Metro 1, and `run-over` only there. **One way they can end up there**, as with every map before it: someone who leaves
  the World in The Metro 1 on a newer app or the web and then opens an older bundle is put back there by `world.join`
  (`cameBackTo`), which doesn't know the app's version. The older bundle reads the unknown place as the Garden
  (`placeFrom`) while the server has it in The Metro 1, until it travels. Fixing that means `join` taking the app's
  version, for every new map, in its own PR.
- **Stand-in art** (`scripts/plains-metro-art.mjs`, drawn, not painted): the field, the rat and its dying frame, the
  Chewed ticket and the train.
- **Schema**: none. No Convex function added, removed or renamed; `metro1` joins `PLACES` and `PORTALS`.
- **Checks**: `plains-metro` (web) walks a Lv. 66 Warrior down The Desert 3's stairs, waits on the line for a train,
  and sees the signals go red, the lane, the train, the HP it took and the throw off the line, then walks back up. Its
  iOS half starts in The Metro 1 (seeded there, then signed out from there each run) and photographs it every 2.5 s
  for 35 s, failing if the World puts it anywhere else.

## A quest for each level an area spans, and more quest EXP (15 Dec 2026, `feat/plains-quest-count`)

Daniel, 15 Dec 9:58pm: "for areas that span 4 levels, like ruins, have 4 quests / for areas that span 5 levels, have 5 quests / and overall let quests give more exp, and taper off at 35% instead of lower before".

- **How many**: as many quests as the map's band spans (`recommended` high minus low), never under three (5 Dec's "3 quests per sign post"; the orchestrator, 15 Dec: nothing is removed). The Ruins 1 to 3 and The Mountains 1 to 3 (4 levels) get a fourth; The Desert 1 to 3 and The Caverns 2 to 4 (5 levels) a fourth and a fifth. The Plains 1, The Caverns 1 and The Metro 1 (2 levels) and The Beach 1 and 2 (1) keep three. `shared/plains.test.ts` checks the rule on every map.
- **The new quests** follow the third: 54 kills, then 66 (36 and 18, then 44 and 22 of a two-kind map; 27/18/9, then 33/22/11 of a three-kind cavern). A kill on one earns at least what it does on the third (48 kills for 1.2² of the first quest; these 1.2³ and 1.2⁴), so a fourth or fifth never makes a level slower.
- **Coins**: an area pays no more all told than its three quests did (Fable on #974: quest coins had just been cut 30%). Each quest's place on the map's ladder is scaled to that total, rounded down, at least 1, so every quest on these signposts pays less than before: The Ruins 1 3 / 4 / 5 / 5 (was 5 / 6 / 7), The Desert 3 6 / 6 / 6 / 6 / 7 (was 11 / 11 / 12). All quests together pay 456 coins, 25 fewer than the 481 before.
- **EXP** (`questBarShare`): `35% + 55% / (1 + (L - 1) / 6)` of `questBar` (the bar before the 0.8 cut), was `24% + 48% / ...`. The cap on a first quest (`QUEST_MOST_KILLS`) goes from 39 to 52 kills' worth. Two limits on what is really paid, of `expToNext` at the map's middle level (Fable on #974): a first quest pays **at least 35%** (`QUEST_PAID_FLOOR`; the kill cap had held The Desert 3 to 21%), and **no quest pays more than one bar** (Snail trouble had paid 105%). Paid share of a first quest: The Plains 1 100% (84% before), The Forest 1 69% (52%), The Highlands 3 48% (36%), and 35% from The Ruins 3 up (16% to 27% before).
- **A level with its quests done**, kills of the map's middle level to level up: The Plains 1 12 (unchanged: its three quests pay 95 each, one bar, 285 all told as before), The Forest 1 30 to 25, The Highlands 3 43 to 36, The Ruins 2 53 to 46, The Mountains 3 70 to 54, The Desert 3 99 to 62, The Caverns 4 94 to 61.
- **Old apps**: the app lists quests from its own `QUESTS`, so one without this release shows three on each signpost and skips the new ids in a saved profile; Convex and the room pay `questExp` and the coins from the new code to everyone.

## The Metro 2 as built (16 Dec 2026, `feat/plains-metro-2`)

PR 3 of `docs/plains/plans/metro.md`'s build plan, which named The Metro 2 and 3 together; it is The Metro 2 alone,
with The Metro 3 the next PR, as The Caverns came a map at a time. The plan's "As built" notes say where it differs.

- **The map** (`metro2`, "The Metro 2", "The Junction", Lv. 67-70): 34 by 20 (`drawnLayout`, round 1), a wall in each
  corner, two lines crossing in the middle (`tracks`: `trackAcross` at plan z 8.75, west to east, and `trackDown` at
  plan x 15.75, north to south), so four platforms. In from The Metro 1's new east gate on its north platform, arriving
  on the west; its own way on east to The Metro 3 comes with that map. 20 kills a minute at most, no trees. Teleport
  would need Lv. 67, but it isn't on the World map yet either (`OFF_MAP`, with The Metro 1).
- **Its trains take turns** (`runTrains`, `nextTrainAt` with `lines`): one train every 10 to 15 s between the two lines,
  alternating, so each line still has one every 20 to 30 s and the crossing is never warned of twice at once. The
  phone draws a north-south train out of the back wall and off the south edge (`metro-train-down.png`).
- **The lamp moth** (Lv. 68, 18,000 HP, touch 139-155, 1,923 EXP): flutters (`gait: "flutter"`, a quick bob, rocking)
  and shakes its dust over you (a `throw`: a ring where you stand, 0.8 s, 130-146) that slows your walk for 3 s
  (`chillMs`, the Great Yeti's chill). Spoil: Moth dust. The plan's "loops round the platform lamps" isn't built: there
  are no lamps yet; it wanders as others do.
- **The drain eel** (Lv. 69, 19,000 HP, touch 141-157, 2,064 EXP): one in each of the three `drains` (`MonsterSpec.drain`,
  `Monster.drain`), outside the map's listed monsters (`listedKind`), so `monstersFor` and the shares count only the rats
  and moths. In its grate it is `buried` (`digs`, as the mole): nobody can hit it and it touches nobody; the phone draws
  its eyes over the water (`drain-eel-eyes.png`). It lunges out at the nearest fighter within 3 units (a `lunge`, a lane,
  0.8 s, 170-190), lies on the floor 2 s (`digs.upMs`), the time to hit it, then slides back under to its grate
  (`lurk`). It never wanders or chases. Beaten, it comes back to its own grate RESPAWN_MS later (`Field.drainEels`,
  `fillDrains`), never through `respawns` or `owed`. Spoil: Eel fin. Held off its grate past its 2 s (a Pinning Shot,
  a stun) or sliding home, it stays down and can be hit (`outOfItsGrate`), and goes under only at its grate. Code that
  asks what a map holds reads `kindsOn` (listed monsters plus a map's drain eels): the Eel fin's price (2 coins), a
  claim's EXP ceiling and kills by kind, and the map's gear drops (Fable on #975).
- **HP**: the plan's 7.5 basic hits sketch gave the moth too few for the pace rule. The moth's 18,000 and the eel's
  19,000 keep every level from 67 to 75 on The Metro 2 within the pace test's 3% quicker and 10% longer than the last
  (1.06 at most), and the average class at 9.25 hits on the moth at Lv. 68 and 9 on the eel at 69, inside the damage
  curve's 5 to 10. Lv. 65 to 75 is about 10 hours (8.9 for Lv. 60 to 70 and 5.3 for Lv. 70 to 75 in the pace test's bands).
- **Quests** at its signpost: "Moths to the lamp" (9 rats, 6 moths), "Change here" (18, 12) and "All change" (29, 19),
  12, 12 and 13 coins. The eels aren't in a quest: they aren't listed monsters.
- **Older apps**: as The Metro 1. Their bundle has no `metro2`, so The Metro 1's east gate isn't drawn for them and their
  own `portalAt` never travels through it; and they never reach The Metro 1 anyway. Nothing new is sent on other maps.
- **Stand-in art** (`scripts/plains-metro-art.mjs`, `--only` draws just the named pictures): the field, the moth and the
  eel (standing, beaten, and the eel's eyes), Moth dust, Eel fin and the north-south train.
- **Light** (`FIELD_LIGHT`, #972's layer): `junction-light.png` (`scripts/plains-light.mjs`, "junction"), a row of
  lights on each of the four platforms, clear of both lines and their signals, in The Metro 1's colours.
- **After #974**: The Metro 2 spans 3 levels, so its signpost keeps three quests and its coins; their EXP follows the new
  `questBarShare` (152,090, 182,510 and 219,010).
- **Schema**: none. `metro2` joins `PLACES`, `FIELD_PLACES` and `PORTALS`.
- **Checks**: `plains-metro-2` (web) starts a seeded Lv. 68 Warrior in The Metro 2 (it was last there, `METRO_TWO_LAST`),
  sees both lines' signals, the three kinds and an eel in each grate, stands by a grate until its eel lunges out and
  slides back, and watches a train on each line in turn. Its iOS half photographs The Metro 2 every 2.5 s for 35 s.
  Both end in The Metro 2, so the next run starts there.

## The Metro 3 as built (16 Dec 2026, `feat/plains-metro-3`)

The rest of PR 3 of `docs/plains/plans/metro.md`'s build plan, after The Metro 2 (#975).

- **The map** (`metro3`, "The Metro 3", "The Depot", Lv. 70-73): 34 by 20 (`drawnLayout`, round 1, `crowd` 1.1). One
  live line across the middle (`tracks`: `trackAcross` at plan z 8.75, to 11.25), and a siding either side of it
  (`MapSpec.sidings`, plan z 5 and 12.5) that no train runs on, with two parked carriages on each, where
  `plans/metro/layouts.mjs` has them (9 by 2.5): the room's four blocks, so solid, and cover (a lunge or a leap can't pass
  one, `clearWay`). Every way round them is 5 units or more (#927's rule): a 5-unit platform behind each row, 5 between
  the two of a row and 5 or 6 to the side walls; a 1.25-unit strip runs between each row and the line. `crowd` 1.1 keeps
  the plan's spacing rule (1.150 against 1.15 without it). Four drain grates, two on each wide platform (the plan's
  (31, 6.5) falls on the north siding as built, so it is at (12, 2.5)). The signpost is at (5, 3.2), not the plan's
  (3.6, 5), which is on the siding's edge. In from The Metro 2's new east gate on its north-east platform, arriving on
  the west at plan z 2.5; its own way on east to The Metro 4 comes with that map. 20 kills a minute at most, no trees.
  Off the World map with The Metro 1 and 2 (`OFF_MAP`). Fable on #976: the first cut had the carriages at depth 2.1 and
  15.1, leaving 2.1 to 3 unit strips behind them that monsters spent a third of their time in.
- **The track cricket** (Lv. 71, 25,000 HP, touch 145-161, 2,377 EXP): `gait: "leap"`, and a new move, a `leap`
  (`MoveKind`): a ring where you stand, 0.9 s, then it springs to it in an arc (0.45 s, 175-195) and lands there, from
  up to 5 units off. It has no `minRange`, so it leaps at a fighter it is touching as well: with 2 (the first cut) it
  leapt about once a fight against melee, on the way in (Fable on #976). It runs along like a burrow (`runsAlong`) and
  needs a clear way, so it never leaps over a carriage. A train passes under a cricket in the air (`leaping`) and still
  runs over one on the ground.
  Phones draw a crouch, then an arc (`leapPose`). Spoil: Cricket wing.
- **The rust centipede** (Lv. 72, 26,500 HP, touch 147-163, 2,551 EXP): `MonsterSpec.rails`, `{ on: 1.8, off: 0.75 }`:
  its walk is 1.8 times as fast on a line or a siding and 0.75 times on the platform (`groundPace`), so it comes at you
  down the rails. It bites twice: a short charge (2.5 units, 120-135) and a second straight after (`chain`). Spoil: Rusty
  segment.
- **HP**: the plan's 7.5 basic hits sketch made Lv. 70 15% quicker than Lv. 69, with the Railsteel weapon, past the pace
  rule's 3% (Lv. 70 isn't one of the weapon levels allowed a jump). At 25,000 and 26,500 every level from 65 to 75 is
  within 3% quicker and 10% longer than the last (0.986 at Lv. 70), Lv. 65 to 75 is 9.8 hours, and the average class
  takes 9.75 hits on the cricket at Lv. 71 and the centipede at 72, 9.25 at 73.
- **Quests** at its signpost: "Leap of faith" (10 crickets, 5 centipedes), "Off the rails" (20, 10) and "Shunting yard"
  (32, 16), 14 coins each (one step up The Metro 2's ladder, then both cuts), EXP 196,965, 236,355 and 283,625. Three:
  it spans 3 levels.
- **Light**: `depot-light.png` (`scripts/plains-light.mjs`, "depot"), a row over each wide platform, behind each row of
  carriages, clear of the sidings and the line, measured on the field picture (its back wall takes its top).
- **Older apps**: their bundle has no `metro3`, so The Metro 2's east gate isn't drawn for them and their own `portalAt`
  never travels through it. The `leap` move and `rails` live only in Metro 3 rooms, which they never join.
- **Stand-in art** (`scripts/plains-metro-art.mjs --only ...`): the field (the sidings with buffer stops, the carriages
  seen from above), the cricket and the centipede (standing and beaten), Cricket wing and Rusty segment.
- **Schema**: none. `metro3` joins `PLACES`, `FIELD_PLACES` and `PORTALS`.
- **Checks**: `plains-metro-3` (web) starts a seeded Lv. 71 Warrior in The Metro 3 (`METRO_THREE_LAST`), sees the line's
  signal, four carriages off the line, the three kinds and an eel in each of four grates, walks toward a cricket until
  one leaps, and watches a train warned of and passing. Its iOS half photographs The Metro 3 every 2.5 s for 35 s. Both
  end in The Metro 3.

## The Cloudtop as built (25 Dec 2026, `feat/plains-cloudtop`)

A second place to hunt from Lv. 70 to the cap, beside The Metro 3 and 4. `docs/plains/plans/cloudtop.md` has the
choices behind it and the ones left for Daniel.

- **The map** (`cloudtop`, Lv. 70-75): 34 by 20 (`drawnLayout`, round 1, `crowd` 1.95), a figure of eight round two
  holes of open sky, its corners cut off by sky too. No fence (`hasFence`), grass or trees. Three patches of soft cloud
  use `snow`, so they slow you to 0.7 as deep snow does.
- **The way in**: a gate on The Mountains 1's top ledge, at its north-east. Teleport takes you there from the World map
  at Lv. 70, where it is a cloud floating off the island's edge with a stair up from The Mountains 1.
- **Monsters**: cloud lamb (Lv. 71, a bouncing charge), sky ray (Lv. 73, throws a gust), thunderhead (Lv. 75, a star
  of six bolts). HP and EXP come from the same ladders as every other map's, so it keeps the main road's pace within 15%
  (`plainsPace.test.ts` holds it as a branch).
- **Mini boss**: the Big Cloud Lamb. No final boss, so its size is measured against The Mountains' Great Yeti.
- **Quests**: five, as the band spans five levels. Together they pay 31 coins, about what The Metro 4's three do (30), for 223 kills to
  its 119: more quests, no more coins (15 Dec).
- **Older apps**: their bundle has no `cloudtop`, so The Mountains 1's new gate isn't drawn for them. Standing on
  it shows the travel ring and goes nowhere, as The Desert 3's stairs do.

## The Blossom Terraces as built (26 Dec 2026, `feat/plains-terraces-1-maps` to `feat/plains-terraces-4-open`)

Four maps for Lv. 34 to 42, a hillside beside The Mountains 1 and 2. `docs/plains/plans/new-area.md` has the design
Daniel approved, its pictures, and the build in four PRs. The last one opens the area:

- **The ways in and out**: a gate on The Outpost's west side to The Terraces 1's east side, and one on The Terraces 4's
  east side to The Mountains 2's west side. As at The Outpost's other gates, anyone may walk in at any level. Teleport
  takes you to each map from its first level (34, 36, 38 and 40).
- **Rounds**: The Terraces 1 and 4 went from 3 to 4, so an app from while the area was closed is told to update there.
  The Outpost and The Mountains 2 keep theirs: a new gate has never raised one, as an older app plays on around it.
- **The Terraces 1's signpost** moved three units along the road, so the new gate isn't on top of it.
- **The closed list** (`shared/closedPlaces.ts`) is empty. What it does is still tested, with a map put on it by the tests.
- **On the World map** (`worldMapLayout.ts`) the board is 90 wider and everything older moved 90 right (`ISLAND_RIGHT`).
  The Terraces are an island of their own west of The Outpost, with pink trees. The spots are a little off the design
  picture's, so no name covers another. The dotted way on to The Mountains 2 comes in from the west; over the north, as
  drawn in the picture, it would run through The Cloudtop and the names round it.
- **The Quests list** puts the area between The Ruins and The Mountains, by level (`questMaps.ts`), though its maps come
  last in `PLAINS_MAPS`.
- **Warnings** keep 3 to 1 on all four grounds, by the tones `plains-mood.mjs` measures from the lit pictures
  (`scripts/lib/plainsMoodGrounds.json`, `moodLight.test.ts`).
- **Music**: The Highlands' theme and boss theme, until it has its own.
- **Older apps**: their bundle has no `terraces1` to `terraces4`, so neither new gate is drawn for them. Standing on one
  shows the travel ring and goes nowhere, as at The Mountains 1's gate to The Cloudtop. A friend who is there shows as
  "Elsewhere" (`olderApp.test.ts`).

## The suitcase mimic as built (27 Dec 2026, `feat/plains-level-73`)

The first of the monsters for the levels below 75 that had none (Daniel, 26 Dec: "add monsters overall so that there is
at least 1 every level"; he agreed to fill each empty level with its own monster, one area at a time). The Metro 4 runs
from Lv. 73, but its monsters were Lv. 72, 74 and 75; the only Lv. 73 monster was The Cloudtop's sky ray.

- **The monster** (`suitcase-mimic`, Lv. 73): a lost suitcase whose lid is a jaw. The sky ray's numbers, as both are
  Lv. 73 on the same ladders: 27,000 HP before the tree's power (133,445 in play), touch 149-165, `monsterExp(73)`
  (2,737 after the cut), spoil 1 in 40.
- **Its walk**, `gait: "clatter"`: four quick low hops in the first half of every 1.4 s, rocking 7 degrees one way and
  then the other, then it sits. It stands still when idle, as a hopper does.
- **Its attack**: a `barrage` of three boots, 550 ms apart (0.9 s wind-up, each 0.6 s in the air, a ring of 0.9, 118-131
  each), each thrown at where whoever it chases stands then, so walking on leaves every boot behind. The second boot
  comes inside the guard the first left (`BUMP_GUARD_MS`), so standing still takes two of the three. A barrage was a
  boss's move or the vulture's; this is the first ordinary monster on the ground to throw one. The boots are drawn
  with the spoil's picture (`SHOT_ART`).
- **Spoil**: Odd boot, 2 coins as every spoil above Lv. 30.
- **The map's monsters**: three rust centipedes, two mimics, two porters and a fuse sprite. With two centipedes, two
  mimics, two porters and a sprite, Lv. 73 came 4.6% quicker than Lv. 72, past the pace test's 4% for a map's first
  level; with the third centipede kept it stays inside.
- **Quests**: none new; the map spans three levels, so the rule (one quest a level, never under three) gives it three
  already. Daniel, 27 Dec: one of them uses the mimic. "Lost luggage" asks for 8 centipedes, 6 mimics and 5 porters
  (was 10 centipedes, 6 porters and 3 sprites): the same 19 kills, in three kinds as its neighbours are, so the HUD's
  tracker line stays as long as its neighbours'. "Blown fuse" still asks for the sprites. Its 10 coins and 255,075 EXP
  stay (its EXP is the bar's share, not the kills'). "Blown fuse" and "End of the road" keep their goals.
  - Someone part-way keeps their centipede and porter kills up to the new goal (a save caps them at the goal, so 10
    centipedes count as 8); fuse sprites no longer count toward it, and the mimics are still to beat. Someone who met
    the old goal and hadn't claimed it needs 6 mimics before it is ready; no other kill finishes it, and no save holds a
    mimic kill from before, so nobody's finishes by itself. Someone who claimed it keeps it, and Blown fuse stays open;
    the claimed row shows the centipedes and porters they beat, with no mimics (`questDefeated` leaves out a kind their
    saved kills don't name; without that it would show 6 mimics they never fought).
  - An older app reads a save made under the new goal with the old goal, so it shows it unfinished (8 of 10 centipedes,
    5 of 6 porters, 0 of 3 sprites); it can't go into The Metro 4 to hunt or claim (the round, below), so the server's
    answer is the one that counts once it updates.
- **Older apps**: The Metro 4's round goes from 2 to 3 (`METRO_4`), so an app from before is told to update when it
  joins The Metro 4, as at The Terraces. It has no picture for the mimic and doesn't know the clatter. Nothing changes
  on any other map.
- **Art**: Gemini (Neon, through agy) drew the mimic, its beaten pose and the boot on flat magenta, in the flat style of
  The Metro's stand-ins (`scripts/plains-metro-art.mjs`): one thick dark outline, flat fills, facing left on a 256
  square. The magenta was keyed out and the pictures cut to the stand-ins' sizes by hand; the script doesn't draw them.
- **Schema**: none. No Convex change.
- **Checks**: `shared/plainsMetro4.test.ts` (the barrage standing and walking, the clatter, the numbers against the
  sky ray's, Lost luggage's goal and each way a save can meet it), `src/world/plains/questMaps.test.ts` (a claim from
  before shows no mimics), `shared/plainsRoom.test.ts` (an app on round 2 is told to update in The Metro 4), and the
  `plains-metro-4` web check now expects mimics among the map's monsters.

## The Plains 1 to 3's new monsters as built (27 Dec 2026, `feat/plains-empty-levels-plains`)

The second PR of the monsters for the levels below 75 that had none, after the suitcase mimic: The Plains 1 to 3, where
everyone starts. Lv. 2, 4, 6 and 8 had no monster anywhere (green snail 1, blue 3, red 5, stump 7, mushroom 9).

| Monster | Lv. | Map | HP (listed, in play) | Touch | EXP | Spoil (chance) | Walk |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Sprout | 2 | The Plains 1 | 36, 42 | 9-11 | 5 | Sprout leaf (1 in 80) | `toddle` |
| Ladybug | 4 | The Plains 2 | 56, 79 | 13-15 | 7 | Spotted wing (1 in 80) | `patter` |
| Hedgehog | 6 | The Plains 2 | 88, 139 | 17-21 | 11 | Hedgehog quill (1 in 62.5) | `bustle` |
| Leaf pile | 8 | The Plains 3 | 141, 263 | 22-26 | 16 | Autumn leaf (1 in 50) | `gust` |

- **Numbers**: each sits between the monsters a level below and above it on HP, touch and EXP (`monsterExp` of its
  level), with a spoil chance no higher than the lower neighbour's, so none is richer; every spoil sells for 1 coin. The sprout's HP is
  36, not the 33 halfway, because at 33 Lv. 2 came 9.5% slower than Lv. 1, under the pace test's 10% floor for a level
  below 11. The sprout is under `GENTLE_UP_TO`, so it hits as its table says; the other three get the 15% every monster
  from the red snail on has. None moves faster than the snails.
- **Touch only**: no monster below Lv. 16 has a move, and these are the first fights in the game.
- **Walks**, each new: the sprout toddles on, leaning one way and then the other each step (900 ms); the ladybug patters
  in runs for 60% of 1.5 s with a quick shimmy, then stops; the hedgehog bustles for 75% of 1.1 s, bobbing on five quick
  steps, then stops; the leaf pile sits until a gust slides it on for 35% of 2 s, puffed up and leaning. Each averages
  its own walking speed. All four stand still when idle.
- **Where**: The Plains 1 lists four green snails and a sprout; The Plains 2 four blue snails, a ladybug, two red snails
  and a hedgehog; The Plains 3 two red snails, four stumps and a leaf pile. The old kinds keep their weights to each
  other. Lv. 6 is The Plains 2's last level and The Plains 3's first; the hedgehog went to The Plains 2: either way one map
  holds four kinds, and this way the quests came out a little quicker in the model below.
- **Shares** (`monsterShares`): a kind no quest of its map asks for has a minimum of one place, not two, so it doesn't
  take a place from what the quests ask for (it can still get more as people join). One person on The Plains 1 meets four
  green snails and a sprout (with the old minimum it would be three and two). No map had such a kind before, so no other
  map's mix changes. One person gets five monsters, so on The Plains 3 a new kind still costs an old one a place: two red
  snails, two stumps and a leaf pile (was two and three).
- **The Plains 2 holds seven for one person** (`alone`; Daniel, 27 Dec; six at first), so its quests keep the three blue
  snails and two red they had when it held five. The other two are new monsters. With five it would have been one red
  snail at a time. Two people and more get what they did (8, 10 and so on); The Plains 1 and 3
  keep five.
- **Quests**: none changed and none added (each map spans three levels and has three). Their EXP is as it was
  (`questKillExp` doesn't move it: each map's are at the floor), and since #1201 they pay no coins, as every quest
  through The Mountains. Time to finish them, one person beating whatever
  is near (the slowest way; someone who beats only what the quest asks needs the same kills, and walks a little further
  between them), was then is:
  - The Plains 1: Snail trouble 1.2 to 1.6 min, More snail trouble 2.5 to 3.3, Snail season 4.1 to 5.4.
  - The Plains 2, with six places: Feeling blue 2.4 to 4.7, Still feeling blue 4.0 to 7.8, Deep blue 6.0 to 11.7 (with
    five places they were 3.8, 6.4 and 12.7: the sixth place brings back the second red snail, and blue snails are 2 of
    6 rather than 2 of 5). Someone who beats only snails needs the same kills as before the new monsters, with 4 snails
    on the map where there were 5.
  - The Plains 3: Stumped 2.1 to 3.3, Still stumped 4.2 to 6.6, Stumped for good 6.4 to 8.3.
  The Plains 2 now has seven places for one person (Daniel, 27 Dec: "7 is fine, just spawn ones that are closer to the
  player's level"): three blue snails, two red and two of the new monster nearest their level. That is ladybugs up to
  Lv. 4, one of each at Lv. 5 and hedgehogs from Lv. 6 (`sharesHere`). In the same model Deep blue takes 8.8 minutes.
  It follows your level as monsters come back, so nothing on the field changes in front of you, and a second person
  brings back the shares above.
- **Pace** (`plainsPace.test.ts`): Lv. 1 to 9 hunting takes 32.0 minutes (was 32.3), Lv. 1 to 10 40.9 (was 41.1); every
  level below 11 still takes 10% to 30% longer than the one before (Lv. 2 12.6%, was 11.8%).
- **Gear**: a Lv. 6 monster drops gear from Lv. 3 to 9 (`gearDropsAt`), so steel gear now drops on The Plains 2, from its
  hedgehogs, at the usual chance. The Plains 1's window is unchanged.
- **Older apps**: The Plains 1 to 3 keep their layout rounds (0, 1 and 2). A gate there would have told every phone that
  hadn't updated, new players included, to update before playing the first maps. Instead the four are **monster set 1**
  (`MONSTER_SETS`, `MONSTER_SET`), as the mini bosses are hidden from phones that don't say `minis`: today's app says
  `monsterSet: 1` in its hello, an older one says nothing. To an older phone the room never sends one of them, its hits
  or a spoil only they drop as it drops (`filterStateFor`; the `saved` totals can still name them, and an older phone
  skips names it doesn't know), its fighter can't hit one and is never touched or chased by one (`unseenBy`; War Cry
  too, `turnOnMe`). A party mate's kill of one isn't told to it, so its EXP bar catches up at the next save. A later set
  raises `MONSTER_SET` and names its kinds; nothing else in the room changes.
  - **Never short of monsters** (Fable on the PR): a monster that no fighter on the map can fight doesn't count toward the
    map's number (`regularMonsterCount`, `kindsHeld`), and what spawns is chosen from the kinds someone there can fight
    (`kindToSpawn`, shares over those kinds). Without it, when everyone but an older phone left, the hidden ones kept
    their places, which only an updated phone can free: by simulation (one older phone hunting alone, minutes 5 to 10)
    it saw 3, 2 and 1 of its 5 after The Plains 1 had held 2, 4 and 8 people, 3, 1 and 1 on The Plains 2, and 4, 3 and
    2 on The Plains 3; now 5 in every case. The hidden ones stay (1 to 4 of them), unseen, until an updated phone comes
    and beats them, so nothing vanishes and no event is needed; if the only updated phone drops out for a moment,
    nothing goes and nothing extra comes. With every fighter able to fight every kind (any updated room, and every other
    map) the rule changes nothing, and The Plains 1's seeded replays come out the same. Mini bosses are left as they
    were: they are on top of the count, so they never starve anyone.
  - An older phone alone on The Plains 2 has seven to fight, five blue snails and two red ones (it had five before the new
    monsters). Beside updated phones an older one sees the kinds it knows at their shares: alone with one updated phone
    on The Plains 1 or 2 it sees 6 of the 8.
- **Convex**: a claim that names no kinds counted as The Plains 1's only kind; with two kinds it counts none, as on every
  other map. Only the room saves, and it always names them. No schema change.
- **Art**: Gemini (Neon, through agy) drew each monster, its beaten pose and its spoil on flat magenta, in the painted
  style of the snails, stump and mushroom; the magenta was keyed out and each fitted to a 256 square (spoils 160 by
  139) by hand. Fable critiqued a contact sheet of each on its map, unlit and lit, at game size and 3x, and the ladybug,
  leaf pile, hedgehog's face, quill and wing were redrawn. In its second round the leaf pile, a low wide mound, came out the
  smallest on its map, so it is drawn 1.3 units wide (the stump is 1.05) and its beaten pose a fifth smaller inside its
  picture; the sprout is 0.86 wide (the green snail 0.8) so its leaves clear the path. The lit pictures are baked by `scripts/plains-mood.mjs`
  (`goldenAfternoon`); the old ones came out byte for byte the same.
- **Checks**: `shared/plainsFirstMaps.test.ts` (every level has a monster, the numbers against the neighbours, the walks,
  the quests as they were, the set, a room shrinking from 2, 4 and 8 people to one older phone hunting for six minutes,
  two older phones together, an updated phone dropping out and back, an older Warrior's War Cry), `shared/plainsRoom.test.ts` (an older phone in The Plains 1 is never sent a sprout,
  can't hit one and isn't hurt by one; spoils; the maps' rounds), `shared/plainsSpawnKinds.test.ts` (the shares). The
  seeded replays of The Plains 1 (`plainsLayout.test.ts`, `plainsJobs.test.ts`) run with its old monsters, as they test
  the field, not the mix.

## The Forest's new monsters as built (28 Dec 2026, `feat/plains-forest-levels`)

The third PR of the monsters for the levels below 75 that had none, after The Plains 1 to 3 (#1197, which this builds on
for monster sets). Lv. 10 and 17 had no monster anywhere (mushroom 9, slime 11; monkey 16, snake 18). Daniel, 28 Dec:
"continue for all the other levels, but it is okay to have a few levels missing, like 4, 8, 12, etc."

| Monster | Lv. | Map | HP (listed, in play) | Touch | EXP | Spoil (chance) | Walk | Move |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Pinecone | 10 | The Forest 1 | 200, 386 | 26-31 | 25 | Pine nut (1 in 50) | `tumble` | none |
| Tree frog | 17 | The Forest 3 | 395, 1,263 | 41-47 | 49 | Lily pad (1 in 40) | `spring` | `leap`, 38-44 |

- **Numbers**: each between the monsters a level below and above on HP, touch and EXP, with the lower neighbour's spoil
  chance; both spoils sell for 1 coin. Neither moves faster than its faster neighbour.
- **Moves**: no monster below Lv. 16 has one, so the pinecone only touches. The tree frog leaps as the track cricket does
  (an existing move): a 0.9 s red ring where you stand, 0.45 s in the air, a ring of 0.9, 3 to 5 s between, from up to 4
  units, for 38 to 44, between the monkey's coconut (30 to 35) and the snake's bite (52 to 60). Walking on as the ring
  shows takes you out of it (tested).
- **Walks**, each new: the pinecone tips itself forward by up to 30 degrees and back over 45% of 1.3 s, rising a little,
  then rests; the tree frog sits, then springs a long low way over 30% of 1.6 s, nose up. Both lean the way they go
  (`tiltsForward`: the picture's tilt follows its facing, which no gait needed before). Each averages its own speed and
  stands still when idle.
- **Where**: The Forest 1 lists four mushrooms, two slimes and a pinecone; The Forest 3 four monkeys, two snakes and a tree
  frog; the old kinds keep their weights to each other. One person meets 3 mushrooms, 2 slimes and a pinecone (was 4 and 2)
  and 3 monkeys, 2 snakes and a tree frog (was 4 and 2).
- **Quests**: none changed and none added; since #1201 they pay no coins. `questKillExp` now averages only the kinds from before any monster set, so a
  new kind doesn't change what a quest pays: with the pinecone counted, The Forest 1's three would have paid 1,195, 1,435
  and 1,704 (they pay 1,180, 1,415 and 1,695). Minutes to finish each, one person beating whatever is near (the slowest
  way), was then is: Into the woods 2.3 to 3.1, Deeper into the woods 4.6 to 6.2, Lost in the woods 7.3 to 9.9, Monkey
  business 3.5 to 4.8, Snakes in the grass 7.0 to 9.6, King of the jungle 11.2 to 15.3.
- **Pace** (`plainsPace.test.ts`): Lv. 1 to 10 takes 40.8 minutes (was 40.9); Lv. 10 to 18 106.6 (was 106.5). Every level
  stays inside the test's bounds.
- **Older apps**: set 2 (`MONSTER_SET` 2). A phone on #1197's release says set 1 and a phone from before it nothing; neither
  sees the pinecone or tree frog, and #1197's rule keeps a full room of what each can fight (tested from 2, 4 and 8 people
  on both maps). No layout round changes.
- **Art**: Gemini (Neon, through agy) drew each monster, its beaten pose and its spoil in the style of the mushroom, slime,
  monkey and snake; the lit pictures are baked by `scripts/plains-mood.mjs` (`forestLight`), and the old ones came out the
  same. Fable critiqued two rounds: the tree frog's eyes became the house's dark ovals with brows, its beaten pose was
  redrawn at its own scale and colours, and its green was moved off the snake's and then softened by hand; the pinecone's
  face was enlarged; the pine nut flattened and the lily pad's outline thickened. Both are drawn 1.05 units wide, beside
  the mushroom's 1.0 and the monkey's 1.1.
- **Checks**: `shared/plainsForestLevels.test.ts` (the numbers, the walks, the leap standing and walking on, the quests as
  they were, set 2, a room shrinking to an older phone, and a phone on set 1 beside a tree frog that is never hurt by it,
  never hits it and is never sent it or its landing).

## Lv. 39 to 45's new monsters as built (27 Dec 2026, `feat/plains-levels-39-45`)

The fourth PR of the monsters for the levels below 75 that had none, after The Forest (#1203, which this builds on). Lv. 39,
41, 43 and 45 had no monster anywhere (drum panda 38, tile gecko 40, eagle and petal mantis 42, yeti 46). Lv. 44 stays a
gap: Daniel, 27 Dec, "it is okay to have a few levels missing".

| Monster | Lv. | Map | HP (listed, in play) | Touch | EXP | Spoil (1 in 40, 2 coins) | Walk | Move |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Paper parasol | 39 | The Terraces 3 | 2,110, 9,851 | 83-93 | 248 | Oiled paper | `twirl` | `star`, 102-116 |
| Dango | 41 | The Terraces 4 | 2,430, 11,138 | 87-98 | 286 | Rice dumplings | `pogo` | `leap`, 106-120 |
| Snow penguin | 43 | The Mountains 3 | 2,810, 13,269 | 91-102 | 329 | Frozen fish | `slide` | `charge`, 108-122 |
| Snowman | 45 | The Mountains 3 | 3,370, 16,185 | 95-107 | 379 | Carrot nose | `heave` | `barrage`, three of 42-47 |

EXP is before `killExpShare`, as in `monsterExp`.

- **Numbers**: each between the monsters a level or so below and above on HP, touch and EXP, with their spoil chance.
- **Moves**: all existing kinds, and none that another ordinary monster on the same map has. The parasol flings rain along
  five lines, two rings on each, the first line at you; between the lines is safe. The dango bounces onto where you stand,
  then rests 0.9 s. The penguin slides down a lane, 1.5 past you and at most 5 units, slower than the goat's charge after a
  longer warning, then gets up and stands still for 1 s. The snowman throws three snowballs 0.7 s apart, each at where you stand then; all three do
  no more than one yeti slam. Walking aside as the mark shows dodges each one (tested).
- **Walks**, each new: the parasol turns round three times as it goes (its picture narrows and widens), then wobbles to a
  stop; the dango taps twice on the spot, then one high bound; the penguin waddles, flops onto its belly and slides, slower
  and slower, then gets up; the snowman leans back, heaves itself over and rocks to a stop. The last three lean the way they
  go (`tiltsForward`). Each averages its own speed and stands still when idle. The penguin's attack has its own pose
  (`bellyPose`, from the move's `belly`).
- **Where**: the old kinds are listed four and two, the new ones once each, so the old kinds keep their weights to each
  other. One person meets 5 drum pandas, 2 tile geckos and a parasol (was 5 and 3); 3 mantises, 2 geckos and a dango (was 4
  and 2); 3 eagles, 2 yetis, a penguin and a snowman (was 5 and 2).
- **Quests**: none changed and none added. Minutes to finish each, one person beating whatever is near (the slowest way),
  was then is: Drum roll 3.6 to 4.5, On the tiles 7.1 to 8.9, Beat the drum 11.4 to 14.3, Cut flowers 3.1 to 4.1, Praying
  for rain 6.2 to 8.1, Festival night 9.9 to 13.0, Snow blind 3.5 to 4.9, Big foot 7.1 to 9.8, Peak season 11.3 to 15.6,
  Abominable 12.8 to 17.6.
- **Pace** (`plainsPace.test.ts`): Lv. 43 to 47 takes 131.3 minutes (was 131.7), and Lv. 40 to 50 5.4 hours, as before.
- **Older apps**: set 3 (`MONSTER_SET` 3). A phone that says less sees none of them, and keeps a full room to fight.
- **Art**: Gemini (Neon, through agy) drew each monster, its beaten pose, its spoil, the raindrop and the snowball; the lit
  pictures are baked by `scripts/plains-mood.mjs`. Fable critiqued two rounds.
- **Checks**: `shared/plainsHighLevels.test.ts`.

## The Highlands' new monsters as built (27 Dec 2026, `feat/plains-highlands-monsters`)

The fifth PR of the monsters for the levels below 75 that had none, after Lv. 39 to 45 (#1209). Lv. 22, 25 and 27 had no
monster anywhere (boar 21, hawk 23, bat 24, bull and skeleton 26, mummy 30). Each goes on the Highlands map whose range holds
its level: Lv. 22 on The Highlands 2 (21-24), Lv. 25 and 27 on The Highlands 3 (24-27).

| Monster | Lv. | Map | HP (listed, in play) | Touch | EXP | Spoil (1 in 40, 1 coin) | Walk | Move |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Thistle | 22 | The Highlands 2 | 520, 2,040 | 50-57 | 75 | Thistle burr | `bristle` | `throw`, 60-67 |
| Haggis | 25 | The Highlands 3 | 720, 2,886 | 55-62 | 92 | Oatcake | `lollop` | `leap`, 66-75 |
| Cairn | 27 | The Highlands 3 | 1,040, 4,237 | 60-69 | 106 | Mossy pebble | `totter` | `barrage`, three of 25-28 |

- **Numbers**: each between the monsters a level or so below and above on HP (listed and in play), touch and EXP: the
  thistle between the boar and the hawk, the haggis between the bat and the skeleton, the cairn between the bull and the
  mummy. Spoils at their neighbours' chance, 1 coin as every Highlands spoil. None chases faster than its faster neighbour.
- **Moves**: all existing kinds, none that another ordinary monster on its map has (the boar, hawk and bull all charge).
  The thistle throws one burr at where you stand, from 2.5 to 5 units off, after a 0.8 s mark. The haggis bounds onto where
  you stand (0.95 s mark, a ring of 1), then sits 0.8 s. The cairn throws three pebbles 0.7 s apart, each at where you stand
  then; all three do no more than one bull charge. Walking aside as the mark shows dodges each one (tested).
- **Walks**, each new: the thistle shuffles a little way leaning one way, then a little way leaning the other, then stops
  and shakes; the haggis lollops along in three bounds, leaning to its short legs, then stops; the cairn totters forward
  two steps, rocking back between them, then wobbles still. The haggis and the cairn lean the way they go (`tiltsForward`).
  Each averages its own speed and stands still when idle.
- **Where**: the old kinds are listed four and two, the new ones once each, so the old kinds keep their weights to each
  other.
- **More for one person** (`alone`): with a new kind, five places would have cost the quests' kinds a place each, and
  more on The Highlands 3, where each of the two new kinds takes at least one (two hawks and a bull). The Highlands 2 now
  holds six for one person (was five): three boars and two hawks as before, and a thistle. The Highlands 3 holds seven
  (was five): three hawks and two bulls as before, and two of the new monster nearest your level, as The Plains 2 does
  (#1211): haggises to Lv. 25, one of each at Lv. 26, cairns from Lv. 27. Six there would have been worse than five (two
  hawks of six). Two people and more get as many as before (8, 11, 14 and so on, and 9, 12, 15), each kind at its share,
  so the new kinds take some of them: two people on The Highlands 3 meet 5 hawks, 2 bulls, a haggis and a cairn (was 6 and
  3), four 7, 4, 2 and 2 (was 10 and 5).
- **Quests**: none changed and none added. Minutes to finish each, one person beating whatever is near (the slowest way),
  was then is: Boar hunt 3.4 to 4.1, Hawkeye 6.8 to 8.1, Eyes on the skies
  10.8 to 13.0 (20% longer); Seeing red 3.4 to 4.8, By the horns 6.8 to 9.7, Top of the world 10.8 to 15.5 (43% longer,
  at Lv. 24, with two haggises). With five places on The Highlands 3 they would be 62% longer, with six 104%. Eight
  places (four hawks, two bulls, two new) would make them 18% longer, and only the haggis there (Lv. 27 left a gap, six
  places) 21%: Daniel can pick either later.
- **Walking through** (a Lv. 24 fighter with no armour walking The Highlands 3 from its near gate to The Outpost's, 40
  seeded runs): no run fell either way; it lost 15% of its HP on average with five monsters
  (49% at most) and 19% with seven (70% at most), 0.6 and 0.8 hits a walk.
- **Pace** (`plainsPace.test.ts`): Lv. 21 on The Highlands 2 takes 16.5 minutes (was 16.6), Lv. 22 18.05 (was 18.1);
  The Highlands 3 stays within the test's 15% of the main road (Lv. 24 to 27 at 96%, 100%, 96% and 98% of it, was 92%, 96%,
  93% and 95%), each level no quicker than the one before. Lv. 10 to 30 takes 5.9 hours, as before.
- **Older apps**: set 4 (`MONSTER_SET` 4). A phone that says 3 or less sees none of the three, and keeps a full room to
  fight. Alone it gets the map's new number of the kinds it knows, as on The Plains 2: 4 boars and 2 hawks (was 3 and 2),
  5 hawks and 2 bulls (was 3 and 2). Beside an updated phone it sees the kinds it knows at their shares. No layout round
  changes.
- **Art**: Gemini (Neon, through agy) drew each monster, its beaten pose and its spoil, in the style of the deer, boar,
  hawk and bull; the burr and the pebble are also what the thistle and the cairn throw. The lit pictures are baked by
  `scripts/plains-mood.mjs` (`highlandMorning`); the old ones came out the same. Fable critiqued two rounds on a contact sheet of each on its map, unlit and lit,
  at game size and full size: the thistle's body was darkened off the grass and its cyan fringe cleaned, the burr took the
  thistle's own green and purple, the cairn's stone was greyed and its heather moved from lavender to pink, the beaten cairn
  was redrawn and drawn a fifth bigger so its stones are as big as when it stands, and the pebble was redrawn as a flat
  stone. Widths: thistle 1.15, haggis 1.1, cairn 1.1 (boar 1.15, bull 1.5).
- **Checks**: `shared/plainsHighlandsLevels.test.ts`.

## The Desert and The Caverns' new monsters as built (27 Dec 2026, `feat/plains-desert-caverns-monsters`)

The sixth PR of the monsters for the levels below 75 that had none, after The Highlands (#1217). Lv. 50, 54, 55, 59, 62
and 65 had no ordinary monster anywhere (glow-worm 49, mole 51, sand worm 52, pale newt 53, crystal crab 56, vulture 57,
boulder bug 58, cave wisp 61, spiderling 63, tunnel rat 66; the temple's idols at 50 and the quarry's lanterns at 60 are
a dungeon's). Their levels fall in more than one map's range, so each went to a different map: one new kind a map keeps
each map's quests quicker than two would, and no map needs `alone`'s picking by level. Lv. 48, 60 and 64 stay gaps.

| Monster | Lv. | Map | HP (listed, in play) | Touch | EXP | Spoil (1 in 40, 2 coins) | Walk | Move |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tumbleweed | 50 | The Desert 1 | 4,450, 21,402 | 105-118 | 539 | Dry twig | `drift` | `charge`, 105-119 |
| Glowcap | 54 | The Caverns 2 | 6,100, 29,944 | 113-127 | 715 | Glow spores | `bob` | `barrage`, three of 44-50 |
| Prickly pear | 55 | The Desert 2 | 6,800, 33,490 | 115-129 | 768 | Cactus fruit | `plod` | `throw`, 130-146 |
| Quartz tortoise | 59 | The Caverns 3 | 10,300, 52,074 | 123-138 | 1,018 | Amethyst | `trundle` | `star`, 141-157 |
| Dust devil | 62 | The Desert 3 | 13,100, 64,978 | 128-144 | 1,259 | Desert glass | `whirl` | `lunge`, 141-157 |
| Stalagmite | 65 | The Caverns 4 | 16,000, 80,009 | 132-148 | 1,556 | Cave pearl | `creep` | `leap`, 143-158 |

EXP is before `killExpShare`, as in `monsterExp`.

- **Numbers**: each between the ordinary monsters a level or so below and above it on HP (listed and in play), touch and
  EXP: the tumbleweed between the glow-worm and the mole, the glowcap and the prickly pear between the pale newt and the
  crystal crab (the prickly pear above the glowcap), the quartz tortoise between the boulder bug and the cave wisp, the
  dust devil between the cave wisp and the spiderling, the stalagmite between the spiderling and the tunnel rat. Spoils
  at their neighbours' chance and 2 coins, as every Desert and Caverns spoil. None chases faster than its faster
  neighbour. The tumbleweed's HP is 4,450, near the mole's 4,500: at 4,300 Lv. 47, the first on The Desert 1, came 7.4%
  quicker than Lv. 46, past the pace test's 7%. The stalagmite's is 16,000: at 15,500 Lv. 62, the first on The Caverns
  4's main road, came 1.1% quicker than Lv. 61, past its 1%.
- **Moves**: all existing kinds, none that another ordinary monster on its map has (The Desert 1 burrows; The Desert 2
  burrows and barrages; The Desert 3 too; The Caverns 2 throws and burrows; The Caverns 3 lunges and charges; The Caverns
  4 charges, throws and lunges). The tumbleweed rolls along a lane at you, 1.5 past, after a 0.9 s mark. The glowcap
  puffs three spore clouds 0.7 s apart, each at where you stand then; all three do no more than one crystal crab snap.
  The prickly pear throws its fruit at where you stand from 2.5 to 5.5 units off. The quartz tortoise flings shards along
  five lines, two rings on each, the first line at you, as the paper parasol's rain. The dust devil darts 3.2 units at
  you. The stalagmite springs onto where you stand (a ring of 1), then stands 1 s. Walking aside as the mark shows dodges
  each one (tested).
- **Walks**, each new: the tumbleweed rolls on in two bounces, leaning into them, then rests; the glowcap glides with its
  cap bobbing twice, swaying one way and the other, then stands; the prickly pear heaves itself up slowly leaning back,
  drops and shudders; the quartz tortoise trundles on four short steps, rocking side to side; the dust devil sways and
  hovers without stopping, as fast standing as moving (it is the one of the six that doesn't stand still when idle); the
  stalagmite scrapes forward in four little shuffles. The tumbleweed and the stalagmite lean the way they go, and the
  prickly pear leans back from it (`tiltsForward`). Each averages its own speed.
- **Where**: the old kinds are listed as they were (four and two, or three, two and one), the new one once, so the old
  kinds keep their weights to each other.
- **For one person** (`alone`, as #1211 and #1217): The Desert 1 holds 9 (was 8): 5 scorpions and 3 sand worms as
  before, and a tumbleweed. The Caverns 2 holds 8 (was 7): 3 glow-worms, 2 moles and 2 pale newts, and a glowcap. The
  Desert 3 holds 7 (was 6): 4 vultures and 2 sand worms, and a dust devil. The Caverns 4 holds 8 (was 7): 3 boulder
  bugs, 2 cave wisps and 2 spiderlings, and a stalagmite. The Desert 2 and The Caverns 3 keep 7 and 6, which already
  keep their quests within 4% and 1%: one person meets 4 sand worms, 2 vultures and a prickly pear (was 5 and 2), and 2
  pale newts, 2 crystal crabs, a boulder bug and a quartz tortoise (was 2, 2 and 2). An eighth place on The Desert 2 or a
  seventh on The Caverns 3 would make their quests slower (16% and 21%), as the quests' scarcest kind would be a smaller
  share. Two people and more get as many as before, each kind at its share.
- **Quests**: none changed and none added. Minutes to finish each, one person beating whatever is near (the slowest way),
  at the map's first level, was then is: Sting operation 3.7 to 4.1, Shifting sands 7.3 to 8.3, A sting in the tail
  11.7 to 13.2, Sand in your boots 13.2 to 14.9, Desert storm 16.1 to 18.2 (13% longer); Molehills 3.4 to 4.0, Under
  your feet 6.3 to 7.5, The Burrows 10.1 to 12.0, Tunnel vision 11.4 to 13.5, Down the hole 13.9 to 16.5 (18%); Can of
  worms 3.4 to 3.5, Circling overhead 6.8 to 7.1, Dust to dust 10.9 to 11.3, The worm turns 12.3 to 12.8, Bone yard
  15.0 to 15.6 (4%); Pale and blind 5.1, Hard shells 9.5 to 9.6, The crystal ring 15.2 to 15.4, Crystal clear 17.1 to
  17.3, Shell shock 20.9 to 21.2 (1%); Picked clean 2.9 to 3.7, High noon 5.8 to 7.3, Lord of the dunes 9.3 to 11.7,
  Heat wave 10.5 to 13.2, Mirage 12.8 to 16.1 (26%); Rolling stones 4.0 to 4.7, Will o' the wisp 7.4 to 8.8, The
  spider's hollow 11.9 to 14.0, Tangled web 13.3 to 15.8, Into the web 16.3 to 19.2 (18%).
- **Walking through** (a fighter at the map's first level with no armour walking gate to gate, through whatever is
  there, 40 seeded runs each way; The Caverns 4 has one gate, so from it to the Crystal Spider's hollow): nobody fell on
  The Desert 1 to 3, The Caverns 3 or 4. HP lost on average, both ways, before then after: The Desert 1 3% to 2%, The
  Desert 2 12% to 13%, The Desert 3 4% to 3%, The Caverns 2 18% to 23%, The Caverns 3 24% to 16%, The Caverns 4 3% to 6%.
  The Caverns 2
  was already the hardest walk: over 200 runs each way a Lv. 50 fighter fell once before and three times after (0.25%
  and 0.75% of walks), losing 17% and 19% on average.
- **Pace** (`plainsPace.test.ts`): Lv. 47 is 6.5% quicker than Lv. 46 (was 5.9%, within the test's 7%), Lv. 62 0.1%
  longer than Lv. 61 (was 0.3% quicker); every Desert level stays within its bounds, and Lv. 50 to 65 takes 10.2 hours
  (was 10.3). The branches (The Caverns 2 to 4) stay within 15% of the main road.
- **Older apps**: set 5 (`MONSTER_SET` 5). A phone that says 4 or less sees none of the six, and keeps a full room to
  fight. Alone it gets the map's new number of the kinds it knows: 6 scorpions and 3 sand worms on The Desert 1, 3
  glow-worms, 3 moles and 2 pale newts on The Caverns 2, 5 vultures and 2 sand worms on The Desert 3, 3 boulder bugs, 3
  cave wisps and 2 spiderlings on The Caverns 4; on The Desert 2 and The Caverns 3 what it had. No layout round changes.
- **Art**: Gemini (Neon, through agy) drew each monster, its beaten pose and its spoil, in the style of the scorpion,
  sand worm, mole, glow-worm, cave wisp and spiderling, with the desert's teal outline or the caverns' violet one. The
  glow spores, cactus fruit and amethyst are also what the glowcap, prickly pear and quartz tortoise throw. No lit
  pictures: neither The Desert nor The Caverns has a mood yet. Fable critiqued two rounds on a contact sheet of each on
  its map (the caverns dimmed), at game size and full size: the tumbleweed read as a bush, so its gaps were filled dark,
  its twigs darkened and a stroke drawn round it; magenta and cyan fringes were cleaned off the glowcap and the prickly
  pear and a stray speck off the beaten tortoise; the dust devil, the colour of The Desert 3's sand, was paled and
  desaturated; the stalagmite, the colour of The Caverns 4's floor, was lightened (its beaten pose again, more smoothly,
  in round 2) and its face enlarged; the twig, the desert glass and the amethyst were drawn again as one forked twig, an
  angular shard and a single crystal; the icons were drawn about 15% bigger. Widths: tumbleweed 1.2, glowcap 1.2, prickly
  pear 1.25, quartz tortoise 1.35, dust devil 1.3, stalagmite 1.3 (scorpion 1.3, mole 1.2, spiderling 1.4).
- **Checks**: `shared/plainsDesertCavernsLevels.test.ts`.

## The Metro and The Cloudtop's new monsters as built (27 Dec 2026, `feat/plains-metro-cloudtop-monsters`)

The seventh PR of the monsters for the levels below 75 that had none, after The Desert and The Caverns (#1218). Lv. 67,
69 and 70 had no ordinary monster on any map's list (tunnel rat 66, lamp moth 68, track cricket and cloud lamb 71; the
drain eel is Lv. 69 but lives in The Metro 2 and 3's grates, not on a list). Each went to a map whose range holds it, one
a map: Lv. 67 to The Metro 1 (65-67), Lv. 69 to The Metro 2 (67-70), Lv. 70 to The Cloudtop (70-75). One new kind a map
keeps each map's quests quicker than two would (Lv. 67 and 69 both on The Metro 2 made its quests 41% to 47% longer,
picking by level, against 14% to 16%), so no map needs `alone`'s picking by level, and every level from 65 to 75 has a
monster (48, 60 and 64 stay empty).

| Monster | Lv. | Map | HP (listed, in play) | Touch | EXP | Spoil (1 in 40, 2 coins) | Walk | Move |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Pigeon | 67 | The Metro 1 | 17,500, 88,012 | 137-153 | 1,792 | Grey feather | `strut` | `charge`, 138-154 |
| Mop bucket | 69 | The Metro 2 | 19,500, 98,533 | 141-157 | 2,064 | Mop head | `slosh` | `star`, 148-165 |
| Sky jelly | 70 | The Cloudtop | 22,000, 107,938 | 143-159 | 2,215 | Jelly tendril | `pulse` | `leap`, 162-180 |

EXP is before `killExpShare`, as in `monsterExp`.

- **Numbers**: each between the ordinary monsters a level or so below and above it on HP (listed and in play), touch and
  EXP: the pigeon between the tunnel rat and the lamp moth, the mop bucket between the lamp moth and the track cricket
  (the drain eel's touch and EXP, its HP 500 more), the sky jelly between the mop bucket and the cloud lamb. Spoils at
  their neighbours' chance and 2 coins. None chases faster than its faster neighbour, and each move hits within its
  neighbours' moves.
- **Moves**: all existing kinds, none that another ordinary monster on its map has (The Metro 1's rat lunges; The Metro
  2's rat and eel lunge and its moth throws; The Cloudtop's lamb charges, its ray throws and its thunderhead stars). The
  pigeon puffs up for 0.9 s and runs at you along a lane, 1 past where you stood, from 2 to 4.5 units off. The mop
  bucket spins its mop and splashes water along four lines, two splashes on each (1.4 and 2.6 out), the first line at
  you; between the lines is safe, and the splashes are drawn with the paper parasol's raindrop. The sky jelly drops onto
  where you stand (a ring of 1), then sits 0.9 s. Walking aside as the mark shows dodges each one (tested).
- **Walks**, each new: the pigeon struts in five quick steps, nodding forward and back on each, then stops; the mop
  bucket rolls on its castors with a small wobble, then brakes, tipping forward and rocking back; the sky jelly never
  touches the ground and moves in pulses, surging forward leaning in, then rising, and slowing leaning back as it sinks,
  its bell narrowing as it rises and widening as it sinks (`pulseRise`). All three lean the way they go
  (`tiltsForward`); the pigeon and the mop bucket stand still when idle, and the sky jelly keeps bobbing. Each averages
  its own speed.
- **Where**: The Metro 1 lists six rats and the pigeon; The Metro 2 and The Cloudtop list their old kinds as before and
  the new one once, so the old kinds keep their weights to each other.
- **For one person**: The Metro 1 holds 7 (`alone`, was 5): 6 tunnel rats and a pigeon, so its rat quests are 17% longer
  (6 places would make them 20%). The Metro 2 and The Cloudtop keep 8: 4 rats, 3 lamp moths and a mop bucket (was 5 and
  3), and 3 lambs, 2 rays, 2 thunderheads and a sky jelly (was 3, 3 and 2). A ninth place would make The Metro 2's
  quests 13% longer instead of 14% to 16%, and The Cloudtop's 11% longer instead of 2% quicker. Two people and more get
  as many as before, each kind at its share.
- **Quests**: none changed and none added. Minutes to finish each, one person beating whatever is near (the slowest
  way), at the map's first level, was then is: Mind the gap 3.5 to 4.1, Rat run 7.0 to 8.2, End of the line 11.2 to 13.1
  (17% longer); Moths to the lamp 3.5 to 3.9, Change here 6.9 to 7.9 (14%), All change 11.0 to 12.7 (16%); Counting
  sheep 6.2 to 6.1, Head in the clouds 11.1 to 10.9, Silver lining 14.8 to 14.5, Storm in a teacup 16.6 to 16.4, Steal
  their thunder 20.4 to 20.0 (2% quicker).
- **Walking through** (a fighter at the map's first level with no armour walking gate to gate through whatever is there,
  trains too, 200 seeded runs each way; The Cloudtop has one gate, so from it to the far side and back): nobody fell
  either way, before or after. HP lost on average, there then back, before then after: The Metro 1 7% and 7% to 11% and
  11%, The Metro 2 21% and 12% to 23% and 12% (96% at most, was 73%), The Cloudtop 6% and 6% to 6% and 8%.
- **Pace** (`plainsPace.test.ts`): Lv. 65, the first on The Metro 1, is 1.9% quicker than Lv. 64 (was 0.9%, the test
  allows 3%), Lv. 67 2.3% longer than Lv. 66 (was 2.7%), Lv. 69 6.1% (was 5.5%), Lv. 70 with its weapon 9% quicker (was
  10%); Lv. 65 to 75 takes 8.8 hours (was 8.8), Lv. 60 to 70 8.2 (was 8.3). The Cloudtop stays within 15% of the main
  road (96% to 105%, was 95% to 104%).
- **Older apps**: set 6 (`MONSTER_SET` 6). A phone that says 5 or less sees none of the three, and keeps a full room to
  fight. Alone it gets the map's new number of the kinds it knows: 7 tunnel rats on The Metro 1, 5 rats and 3 moths on
  The Metro 2, 3 lambs, 3 rays and 2 thunderheads on The Cloudtop. No layout round changes.
- **Art**: Gemini (Neon, through agy) drew each monster, its beaten pose and its spoil: the pigeon and the mop bucket in
  The Metro's flat style (the suitcase mimic's), the sky jelly in The Cloudtop's painted one (the cloud lamb's). Nine
  new pictures, no lit ones: neither The Metro nor The Cloudtop has a mood. Fable critiqued them on a contact sheet of
  each on its map, at game size and full size: the beaten mop bucket stood on its end, as tall as standing, so it was
  drawn again tipped flat on its side, and drawn 15% bigger so its bucket is as big as when it stands. Widths: pigeon
  1.15, mop bucket 1.45, sky jelly 1.5 (tunnel rat 1.3, lamp moth 1.4, cloud lamb 1.7).
- **Checks**: `shared/plainsMetroCloudtopLevels.test.ts`; the `plains-metro`, `plains-metro-2` and `plains-cloudtop` web
  checks allow the new kinds.

## The Ruins' new monsters as built (27 Dec 2026, `feat/plains-ruins-monsters`)

The eighth PR of the monsters for the levels below 75 that had none, after The Metro and The Cloudtop (#1221). Lv. 29, 31
and 33 had no ordinary monster on any map's list (cairn 27, mummy 30, stone golem 34). Lv. 29 goes on The Ruins 2
(27-31), Lv. 33 on The Ruins 3 (31-35), and Lv. 31, in both ranges, on The Ruins 2: that keeps every quest within 42%
longer for one person, where Lv. 31 and 33 both on The Ruins 3 made its quests 39% to 45% longer. Lv. 28 and 32 stay
empty.

| Monster | Lv. | Map | HP (listed, in play) | Touch | EXP | Spoil (1 in 40) | Walk | Move |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Scarab | 29 | The Ruins 2 | 1,070, 4,538 | 63-72 | 122 | Scarab shell, 1 coin | `skitter` | `charge`, 31-35 |
| Gargoyle | 31 | The Ruins 2 | 1,190, 4,990 | 67-77 | 141 | Stone horn, 1 coin | `flap` | `leap`, 76-86 |
| Asp | 33 | The Ruins 3 | 1,300, 5,627 | 70-80 | 162 | Asp fang, 2 coins | `sidewind` | `lunge`, 82-93 |

EXP is before `killExpShare`, as in `monsterExp`.

- **Numbers**: each between the ordinary monsters a level or so below and above it on HP (listed and in play), touch and
  EXP: the scarab between the cairn and the mummy, the gargoyle between the mummy and the asp, the asp between the
  gargoyle and the stone golem. Spoils at their neighbours' chance, priced by their map as every spoil is: 1 coin on The
  Ruins 2 (the old bone's), 2 on The Ruins 3. The gargoyle's is a coin under the mummy's, which is 2 because the mummy
  lives on The Ruins 3 too. None chases faster than its faster neighbour, and each move hits within the moves of the
  older monsters either side of it: the cairn's pebbles or the mummy's breath below, the mummy's breath or the stone
  golem's slam above. The scarab's charge (31-35) hurts at most as much as the mummy's breath (30-35), well under its
  touch, as the skeleton's and the mummy's moves are under theirs.
- **Moves**: all existing kinds, none that another ordinary monster on its map has (The Ruins 2's skeleton throws and its
  mummy breathes; The Ruins 3's mummy breathes and its stone golem slams). The scarab hunches for 0.95 s and runs at you
  along a lane, 1 past where you stood, from 2 to 4.5 units off. The gargoyle springs onto where you stand (a ring of 1),
  then crouches 0.8 s. The asp rears for 0.85 s and lunges 3 units at you. Walking aside as the mark shows dodges each one
  (tested).
- **Walks**, each new: the scarab skitters in four quick dashes low to the ground, leaning into each, then stops; the
  gargoyle hops twice on its stubby wings, leaning forward as it springs and back as it lands, then crouches; the asp
  sidewinds without stopping, surging twice for each sway from side to side. The scarab and the gargoyle lean the way they
  go (`tiltsForward`) and stand still when idle; the gargoyle's hops are drawn with the same share of their lift as the
  other hopping walks (the haggis's, for one). Each averages its own speed.
- **Where**: The Ruins 2 lists four skeletons, two mummies and each new kind once; The Ruins 3 four mummies, two stone
  golems and the asp, so the old kinds keep their weights to each other.
- **For one person** (`alone`): The Ruins 2 holds 8 (was 6): 4 skeletons and 2 mummies as before, and two of the new
  monster nearest your level, as #1211 and #1217 do: scarabs to Lv. 29, one of each at Lv. 30, gargoyles at Lv. 31. The
  Ruins 3 holds 6 (was 5): 3 mummies, 2 stone golems and an asp. Two people and more get as many as before (10, 13, 17
  and so on, and 9, 12, 15), each kind at its share.
- **Quests**: none changed and none added. Minutes to finish each, one person beating whatever is near (the slowest
  way), at the map's first level, was then is: Under wraps 3.3 to 4.7, Bare bones 6.7 to 9.3, Curse of the tomb 10.7 to
  14.9, It's a wrap 12.0 to 16.8 (40% longer; 39% to 42% across the map's levels); Set in stone 3.4 to 4.1, Rock bottom
  6.8 to 8.2, Heart of stone 10.8 to 13.2, Stone cold 12.2 to 14.8 (21%; 20% to 22%).
- **Walking through** (a fighter at the map's first level with no armour walking gate to gate through whatever is there,
  200 seeded runs each way; The Ruins 3 has one gate, so from it through the passage to the Golem King's hall, with no
  Golem King, and back): nobody fell, before or after. HP lost on average, there then back, before then after: The Ruins 2
  7% and 6% to 7% and 10% (73% at most, was 50%), The Ruins 3 10% and 11% to 11% and 11% (75% at most, was 52%).
- **Pace** (`plainsPace.test.ts`): The Ruins' levels stay within the test's bounds: Lv. 27 1.3% longer than Lv. 26 (was
  0.3%), Lv. 29 7.7% (was 9.0%), Lv. 31 2.2% quicker than Lv. 30 (was 0.5%), Lv. 33 3.7% longer (was 2.8%), the average
  step 4.8% (was 5.0%); Lv. 30 to 35 takes 2.2 hours, as before, and Lv. 10 to 30 5.9.
- **Older apps**: set 7 (`MONSTER_SET` 7). A phone that says 6 or less sees none of the three, and keeps a full room to
  fight. Alone it gets the map's new number of the kinds it knows: 5 skeletons and 3 mummies on The Ruins 2, 4 mummies
  and 2 stone golems on The Ruins 3. No layout round changes.
- **Art**: Gemini (Neon, through agy) drew each monster, its beaten pose and its spoil, in the style of the skeleton,
  mummy and stone golem, on a flat background keyed out. The lit pictures are baked by `scripts/plains-mood.mjs`
  (`dustyEvening`): a body sheet and an edge for each, 6 lit files of the 15 new pictures, and the old ones came out the
  same. Fable
  critiqued two rounds on a contact sheet of each on its map, unlit and lit, at game size and full size: the scarab, olive
  brown on the sand, was moved to yellow-gold; the asp, sandy on sand, was darkened toward ochre with darker bands; the
  beaten asp, a thin line at game size, was drawn again as a slumped heap with its hood flat; the scarab shell was drawn
  again as a whole domed shell with its sun disc; the stone horn was greyed to the gargoyle's stone; the asp fang was drawn
  bigger with an outline as thick as the old bone's. Widths: scarab 1.05, gargoyle 1.2, asp 1.15 (skeleton 1.15, mummy
  1.2, stone golem 1.55).
- **Checks**: `shared/plainsRuinsLevels.test.ts`. No web check lists the kinds that may live on The Ruins 2 or 3.

## Next agent: start here

1. **PR 1 and PR 2 are fully decided** (rounds 1 to 4, 3 Dec 2026). Build from the statuses above, not the recommendations: where they differ, the status wins.
2. **PRs 1 to 8 are built** (4 Dec 2026), each from its "as built" section; rounds 8 to 10 ("Daniel's answers, rounds 8 to 10") replaced round 1's split and prices, and a later round wins over an earlier one. Still open: classes and MP (Q62, Q63: postponed, a permanent choice at Lv. 10 when they come, with jobs using the points saved from Lv. 10 to 15, Q74). Ask them as a round before starting that PR. Keep `docs/context/world.md` ("The Plains") and `docs/adr/` up to date as terms and decisions settle (Matt Pocock's grilling and domain-modeling skills).
3. **The PR split as built** (round 10's, replacing Q1's):
   1. Portal to The Plains 1 (replacing the Beach for updated apps) · landscape · joystick + tap to walk · attack button with empty skill and potion slots · bigger map, camera follows · green snails spawn, chase you, die, respawn · HP and EXP bars · levelling to 10 · death → Garden, losing half the EXP towards the next level · starter sword. Plus the World map and Minimap (Q23). The game rules live in `shared/` as plain TypeScript so the Durable Object room can run the same code.
   2. The Durable Object room: shared maps, the room writes milestones to Convex, the `plains-deploy.yml` workflow. PR 1 stays a staging draft and merges together with this one (Q12).
   3. Wilfred Teh by the notice board, buying weapons and armour for SOW coins and buying spoils (2 coins each since PR 4's answer; round 6 said 1).
   4. Red potions in their slot (the blue slot stays hidden until MP exists), HP kept between maps, and the Garden fountain. This PR removes the slow auto-healing from Q25.
   5. The Plains 2 and 3 (blue and red snails, stumps), edge portals showing recommended levels with no minimum level (Q18), quests and follow-ups for every map so far, "!" signposts, quest EXP and the level-up burst.
   6. The Forest 1 (mushrooms, slimes that bounce), the Lv. 15 cap, the new EXP curve, the low-level warning and the Forest quests.
   7. The Skills window, skill points, Heavy attack, Dash and Pierce.
   8. The Convex batch allocator (ADR 0025).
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

## The Metro on the World map (16 Dec 2026, `feat/plains-metro-worldmap`)

Daniel, 16 Dec, to the question on #967 of where The Metro goes on the World map: "Second box, map bigger".

- **The panel** (`METRO_PANEL`, `worldMapLayout.ts`): 446 to 810 across the top, 150 deep, beside The Caverns' (0 to
  434), above The Desert. Drawn as a tunnel in section (`metroPanel`, `worldMapArt.ts`): a tiled wall under an arched
  roof, in the station's greys. Its places make no land, as The Caverns' don't (`isUnderground` takes both).
- **The stations**: The Metro 1 to 3 in a line at y 58, 90 apart (a name is 74 wide), The Metro 1 at the east end
  (760), over The Desert 3, and 491 left for The Metro 4: a spot keeps 45 inside its panel, so 474, as first kept,
  didn't fit (Fable on #980). A railway, two rails on sleepers, runs between them (`railwayOf`). The stations sit high
  in the panel so that The Metro's name fits under them zoomed far out.
- **The ways down** (`tunnelsOf`): a dashed stairway climbs the east edge of The Metro's panel from The Desert 3 and
  comes in to The Metro 1 above its name. The Desert 2's tunnel climbs the gap between the panels and runs along The
  Caverns' top into The Caverns 2. Both first came up from below, through The Metro 1's name and under The Lantern
  Camp's (Fable on #980); a test now holds every way clear of other places' marks and names and of the area names, at
  every zoom. The Mountains 3's tunnel now comes up west of the gap, and the two no longer cross.
- **The island** moved down 130 (`ISLAND_DOWN`) and the board is 810 by 895. Two clouds that sat where the panel is went
  to the new sea under the panels.
- **The least zoom** is the whole board on a 375-point phone held sideways, 375 / 895, about 0.419 (`MIN_SCALE`): the
  map has filled the screen since 14 Dec, so the 0.345 worked out for a 267-high window was stale (Fable on #980). The
  whole map on that phone is 15% smaller than on the 765 board (0.49). The compact marks shrink with the board below
  0.43, so a dot is 20.5 px there (21 before); text stays 10 px. The Plains 2 moved 4 south and The Outpost 4 west, for
  room at the lower floor first tried. The far-out area names were re-placed, each clear of every mark and name at
  every far zoom, and The Caverns' and The Metro's inside their own panels (a test holds them there).
- **The test's zooms** now take in the two where the marks change (0.6, where area names get their label paper back,
  and 0.9) as well as 40 evenly spaced: spaced zooms stepped over 0.60 to 0.61, where The Caverns' name touched The
  Lantern Camp's (so that name moved 4 west).
- **Teleports**: `OFF_MAP` is empty, so The Metro 1 to 3 have spots and teleports with the usual level rule ("Reach
  Lv. 65 to go to The Metro 1.").

## The Metro 4 as built (16 Dec 2026, `feat/plains-metro-4`)

PR 4 of `docs/plains/plans/metro.md`'s build plan, the last: The Metro 4, the Runaway Engine, its levers and spurs, the
Lv. 70 prizes and the Engineer's plate.

- **The map** (`metro4`, "The Metro 4", "The Terminus", Lv. 73-75): 34 by 20 (`drawnLayout`, round 1), as
  `plans/metro/layouts.mjs` draws it. The concourse in the east, through the barrier (two blocks, plan x 27 to 29, with a
  6-unit way between), a strip of platform 2.5 wide, then the engine's loop of track (`loopRails`, plan box 6.5 to 24.5
  by 3.5 to 16.5) round the old booking hall, which is solid (plan 11 to 21 by 7.75 to 12.25). A spur runs west to a
  buffer stop and one north (`spurRails`), with a lever by each. In from The Metro 3's new east gate on its south-east
  platform (plan (33.2, 17.5)), arriving at plan (31.5, 10), by the signpost (30.6, 7.2): the plan's (6.4) was 3.7 from
  where you arrive, past the 3.5 a signpost may be. A dead end; no trains (the boss is the train); 20 kills a minute.
- **The rails** (`MapSpec.engine`, `EngineRails`): `loop`, the middle of the track's four corners clockwise from the
  north-west; `lanes`, its four sides as bands; `spurs`, each a junction on the loop, a buffer stop and its band;
  `levers`, each naming its spur. The centipede runs fast on all of them (`onRails`).
- **The Runaway Engine** (Lv. 76, 150,000 HP, touch 190-210, 14,400 EXP, the rust centipede's EXP per HP): a boss
  (`RUNAWAY_ENGINE_KIND`, banner "A whistle echoes down the tunnels of The Metro 4..."), `steady`, and `engine`, so
  `runEngine` moves it, not the chase. It laps clockwise at 3.25 a second (the loop is 52 round, 16 s of running) and
  stands 2.5 s at each corner (`CORNER_STOP_MS`), venting as it stops (its stomp: 1.2 s, radius 2.8, 220-245). The plan's
  "a lap about every 16 s" is its running; the stops come on top, about 26 s a lap. It throws coal at the nearest
  fighter 5 to 12 off (a `throw`, 0.9 s, radius 1.3, 185-205) every 3 to 6 s, from its rails, never at anyone east of
  the barrier (`EngineRails.concourse`), so you arrive, read the signpost and leave in peace (Fable on #985); nor does coal landing by the gap hurt anyone there (CodeRabbit on #985). Running it takes a quarter
  of a hit (`engineTakes`, `ENGINE_RUNNING_TAKES`), standing all, dazed twice (`ENGINE_DAZED_TAKES`); a hit while it
  runs shows as a shell's. Only a buffer stop dazes it: a skill's daze doesn't (`daze`). Anyone in the band it is on
  within 1.7 of its middle is run over (its touch) and thrown off the band (`throwOff`), once a pass: not again until you and it have parted (`underEngine`), however long a steady Warrior walking along its lane stays under it (CodeRabbit on #985).
  As by a train, Dodge's and Blink's moment and Shadow Veil spare you, and a Rogue's lunge, as from any monster
  (`piercing`, CodeRabbit on #985); the guard after a bump doesn't, so a porter's
  bump doesn't let you stand in its lane (Fable on #985). It is never hurt by touch
  (`touches` passes it by). 52 average weapon hits at its level (the test's 50 to 100).
- **Levers** (`throwLevers`, `Field.levers`): stand within 0.8 for 0.5 s (`LEVER_STAND_MS`), having walked there: a push
  onto one never starts it (`Fighter.leverSince`, as `portalSince`). Thrown, its spur's points are set for 5 s
  (`POINTS_SET_MS`) or until the engine takes them, and it can't be thrown again for 10 s (`LEVER_GAP_MS`). One throw a
  step on: to throw it again you step off and back on, so parking on a lever doesn't set its points every 10 s without
  timing (Fable on #985). A set
  junction it reaches takes it out along the spur to the buffer stop (a "buffer" event), where it stands dazed 4 s
  (`BUFFER_DAZE_MS`), then backs out at 2 a second, still facing the buffer, and goes on round. Phones get the set
  levers in the snapshot (`levers`, like `trains`, left out when none are) and draw each lever thrown, its spur's lane
  red, and the red lane ahead of the engine round the loop, two seconds of its run (`EngineRails.tsx`).
- **The clockwork porter** (Lv. 74, 28,000 HP, touch 151-167, 2,938 EXP): `gait: "march"` (stiff steps, tick-tock). A
  trolley charge (1 s wind-up, 6 long, 180-200), with no least range, so it charges in melee too; after every third
  move it winds down, dazed 2.5 s (`MonsterSpec.windsDown`, `restAfterMove`). With a least range of 1.5, as first
  written, it made one charge a fight and never wound down against a fighter it touched. Spoil: Brass cog.
- **The fuse sprite** (Lv. 75, 29,500 HP, touch 153-169, 3,152 EXP): `gait: "zip"` (quick darts, off the ground). Its
  shock jumps to everyone within 2 units of the one it hurts (`MonsterSpec.arcs`, an "arc" event), so a party spreads
  out. It passes by a Rogue mid-lunge, as all harm does (CodeRabbit on #985). Spoil: Spark coil.
- **The map's monsters**: three rust centipedes, two porters and a fuse sprite.
- **Prizes**: Railsteel helmet and plate at the boss's odds (`RUNAWAY_ENGINE_DROPS`, `BOSS_DROP_CHANCE`), Lv. 70
  weapons (`weaponLevel` 70), and the Engineer's plate (`engineers-plate`: body, Lv. 75, Defence 29 against Railsteel
  plate's 27, tier 12, soot-black iron `#2B2724`, `unsold`; it sells back for what Railsteel plate does), its own 1 in 20
  to the top damage dealer (`ENGINEERS_PLATE_PRIZE`). Spoil: Engine whistle (1 in 5), 2 coins: the first spoil only a
  boss drops, so spoil prices now read the map's boss too (`mapMonsterKinds`; it sold for 1 before, Fable on #985).
  The plate and the ordinary drop roll apart and can land on one kill: a claim keeps one prize a boss kill on top of
  its one gear a kill (`acceptClaim`), which also saves a Crystal helmet that came with a Crystal Spider's drop (it was
  cut before; CodeRabbit on #985).
- **Quests** at its signpost: "Lost luggage" (10 centipedes, 6 porters, 3 sprites), "Blown fuse" (20, 12, 6) and "End
  of the road" (32, 20, 10), 15 coins each, EXP 255,075, 306,085 and 367,305. Three: it spans 3 levels.
- **Pace**: The Metro 4 is the main road from Lv. 73 to the cap. Lv. 70 to 75 is 5 hours (5.1 with The Metro 3 the
  last), and every level from 65 to 75 stays within 3% quicker and 10% longer than the last.
- **Light**: `terminus-light.png` (`scripts/plains-light.mjs`, "terminus"), lamps over the platforms round the loop,
  clear of its rails and spurs, a narrow one on the strip, and a warm row over the concourse. Baked into `lit/field-metro-4.jpg`
  with the other maps' light (`plainsBake.mjs` takes "terminus" as its mask).
- **World map**: The Metro 4's spot is at x 491, the west end of The Metro's panel, kept for it on #980, with a
  railway from The Metro 3. Teleports follow the usual rule ("Reach Lv. 73 to go to The Metro 4.").
- **Older apps**: their bundle has no `metro4`, so The Metro 3's east gate isn't drawn for them and their `portalAt`
  never travels through it. The engine, levers, `levers` in the snapshot, the porter and the sprite live only in Metro 4
  rooms, which they never join. Someone in the Engineer's plate is drawn with no body armour (`gearSeen`), as the
  Crystal helmet is.
- **Stand-in art** (`scripts/plains-metro-art.mjs --only ...`): the field (the loop and spurs with their buffer stops),
  the porter, the sprite and the engine (standing and beaten), Brass cog, Spark coil and Engine whistle. The levers are
  drawn by the app.
- **Schema**: none. `metro4` joins `PLACES`, `FIELD_PLACES` and `PORTALS`.

## The Metro finished (17 Dec 2026, `feat/plains-metro-finish`)

The three things docs/plains/plans/metro.md agreed and the four map PRs left out.

- **Train doors.** A gate between two Metro maps (`isTrainDoor`, `src/world/plains/trainDoors.ts`) is drawn as a
  carriage's doorway (`TrainDoorway`, behind whoever stands in it) instead of the gate's swirl, with two doors
  (`TrainDoors`, in front) that slide together as the gate's wait runs for whoever has waited longest on it
  (`doorsShut`): shut at 0.8 of PORTAL_STAND_MS, open again the moment nobody waits. Only the drawing changes; the
  room treats it as any gate. The stairs between The Desert 3 and The Metro 1 stay a gate. Stand-in art. Only a
  fighter's first wait since stepping on closes them, and only until it runs 300 ms over (`DoorWaits`, the phone's
  memory while they stand on the gate): a stalled fighter or one staying on leaves them open (Fable on #989). A wait
  starting half a wait or more after the first is the room's restart; less is the phone's playout shift of the same
  wait (CodeRabbit on #989).
- **The cricket's chirp.** `MonsterSpec.chirps` (the track cricket). Standing still, not mid-move and not dazed, it
  chirps for CHIRP_MS (450) every CHIRP_EVERY_MS (1,500), each on its own beat from its id (`chirpAge`,
  `src/world/plains/chirp.ts`): short arcs either side of it, over its back (`ChirpMarks`). Drawn only; the room knows nothing
  of it.
- **The moth's lamps.** The Metro 2's `lamps`, eight of the twelve pools of `junction-light` (the middle four of each
  row over the platforms, clear of both lines with 2 units to loop round). Not the four corner pools: a loop round one
  ran into the corner blocks and over where you arrive from The Metro 1 and 3, so a moth there bumped you (Fable on #989). The lamp moth is `drawnToLight`, as the cave wisp is: wandering, it
  heads for the nearest light within 10 (a lit crystal or a lamp, `lightNear`). Round a lamp it goes on round from
  where it is, LAMP_LOOP_STEP (a seventh of a turn) a leg, clockwise from above, 2 out, and doesn't stand between legs;
  the wisp still drifts and rests round its crystals as before. A moth chasing someone is as it was.
- **Checks.** `plains-metro-2` (web) also watches a moth loop round a lamp away from the Warrior (a quarter turn one way
  in 8 s, never more than 2.4 from it), and takes the Warrior through the west gate's doors to The Metro 1 and back,
  each time seeing the doors close round it (`plains-train-doors`). `plains-metro-3` (web) waits for a cricket's chirp
  (`plains-chirp`) before it strikes one. The frame trace hands checks the map's `lamps`.

## More moves for bosses and monsters as built (22 Dec 2026, `feat/more-boss-moves`)

Every boss but the Golem King and the Runaway Engine has one more move, and eight monsters that only walked at you have
their first. All of it is `MoveSpec` rows in `shared/plains.ts` using the move kinds that were there, so nothing the room
sends has changed shape. Damage is as rolled, before `MONSTER_STRENGTH` (1.15 above Lv. 3) and armour.

| Boss | New move | Range | Warning | Damage | The way out |
| --- | --- | --- | --- | --- | --- |
| Giant Snail | Slime glob: a ring of 1 where you stand, and you walk slowly for 2 s | up to 6 | 0.9 + 0.6 s | 14-17 | step out of the ring |
| Giant Monkey | Stomp: a ring of 2.4 round itself, knocked back 1.7 | 2.4 | 1.2 s | 32-38 | back off |
| Giant Bull | Three rocks, 0.7 s apart, each a ring of 0.95 where you stand | up to 6 | 0.8 + 0.6 s | 56-64 each | keep walking |
| Great Yeti | Leap onto you, a ring of 1.9, then winded for 0.8 s | up to 7 | 0.9 + 0.6 s | 135-154 | step out, then close in |
| Sand Wyrm | Sand blast: a cone 7 long, and you walk slowly for 2.5 s | up to 7 | 1.0 + 0.3 s | 165-185 | step round to its side |
| Crystal Spider | Charge along a lane up to 8 long, 3 past you, then winded for 1 s | up to 8 | 0.9 + 0.7 s | 180-202 | sidestep |

| Monster | New move | Range | Warning | Damage | Gap |
| --- | --- | --- | --- | --- | --- |
| Lobster | Pincer lunge, then still for 0.3 s | 2.2 | 0.7 + 0.22 s | 18-22 | 8 to 12 s |
| Boar | Charge, 0.8 past you, then winded for 0.3 s | 2.5 to 4 | 0.6 + 0.38 s | 60-68 | 7 to 10 s |
| Skeleton | Throws a bone | 2.5 to 5 | 0.7 + 0.55 s | 40-46 | 6 to 9 s |
| Mummy | Grave dust, a cone 3 long; you walk slowly for 1.5 s | 2.8 | 0.75 + 0.15 s | 30-35 | 11 to 15 s |
| Wolf | Lunge | 3 | 0.85 + 0.34 s | 95-107 | 7 to 10 s |
| Glow-worm | Spits glow | 2.5 to 5 | 0.9 + 0.55 s | 88-100 | 6 to 9 s |
| Tunnel rat | Lunge | 2.4 | 0.8 + 0.23 s | 142-158 | 10 to 14 s |
| Fuse sprite | Five sparks round it at 1.7, clear between them and right beside it | 2.6 | 0.8 + 0.25 s | 165-182 | 9 to 13 s |

- **By turns with the stomp.** A boss's new move can be made up close, so it takes turns with its stomp there
  (`slammedLast`, as the Golem King's star does). It comes in place of every other stomp, not on top: the gap is still
  3 to 6 s (the Giant Snail's 2 to 5 after its stomp, 3.5 to 6 after its glob).
- **No deadlier than before.** Tuned against a seeded fight before and after: someone who stands still and dodges nothing
  takes about what they did from every monster, alone or in the numbers that chase one person, and someone who keeps
  walking takes the same or less. So the ordinary monsters' gaps are long (each lunge replaces a touch, not adds to it), the
  Giant Monkey's stomp is light, and its touch went from 46-53 to 42-48. A held attack can't put off a move, so the
  lobster's and the mummy's, which a quick weapon used to keep from ever landing a hit, are light and far apart; the
  boar, the skeleton and the glow-worm make theirs only from 2.5 units off, and only touch you up close. The boar's
  charge from there brings a group back together instead of scattering it, and the mummy's dust doesn't knock you back,
  so neither makes a group take longer to beat.
- **Slowed, then hit.** A slow is never longer than the shortest gap after the move that gave it (2 s, 2.5 s and 1.5 s
  against 3.5, 3 and 11), so it is over by the time that monster's next warning shows; and all three walk slower than
  someone slowed.
- **A pack in turns.** Wolves called to the chase (`rallyPack`) each wait up to a lunge's longest gap before their first,
  so they don't all lunge in the same half second.
- **On its ground.** The Great Yeti's leap comes down inside its shelf (`standingGroundOf`) and starts only at someone on
  it (`startsOnItsGround`), and its landing hurts nobody off it, so the pass stays clear of it. The Crystal
  Spider's charge stops short of its hollow's edge, as every charge of a boss with a keep does, by as much as its lane is
  wide each side, so it runs over nobody outside.
- **From further off** the Giant Bull picks its triple charge twice as often as its rocks, and the Crystal Spider its web
  twice as often as its charge (`weight: 2`).
- **Pictures.** What is thrown is drawn with art already there (`SHOT_ART`): slime gel, the boulder, an old bone, a glow
  sac, a wisp's ember.
- **Phones on an older bundle** would get the move but no warning: no ring and no wind-up pose, only the landing and the
  hit. So the 19 maps with a changed monster or boss have a higher `round`, and a phone with the old one is told "This
  map has changed. Update to play it." there, as when a map is redrawn. They are The Plains 3, The Forest 3, The Beach 2,
  The Highlands 1 to 3, The Ruins 1 to 3, The Mountains 1 to 3, The Desert 3, The Caverns 1, 2 and 4, and The Metro 1, 2
  and 4. Every other map plays on as it did.
- **Left as they were.** The Runaway Engine: a move's marks stay where it began, and it never stops running its loop
  while it makes one, so a star or barrage would leave its rings behind, and a longer move would hold up its corner
  steam. The Golem King, the monsters of The Plains 1, and those with something of their own already (the scorpion's
  poison, the pale newt's hunting in the dark).
- **Tests.** `shared/plainsMoreMoves.test.ts`, and the rounds in `shared/plainsRoom.test.ts`.

## Quest coins down 30% a third time (23 Dec 2026, `fix/coins-cut-30`)

Daniel, 23 Dec: "reduce all quests coins by 30% again". The same rule as 15 Dec, taken from what each quest then paid
(after the fourth and fifth quests shared an area's coins).

- **Every quest's coins** are 70% of what they were, rounded down, never below 1 for a quest that pays. The four that
  paid 1 keep it, and the three first quests of The Plains still pay none. All 102 quests pay 366 coins (580 before,
  37% less: rounding down costs the small ones more). More neighbours on a signpost now pay the same.
- **The class quest** (`CLASS_QUEST_COINS`) pays 7 (11 before). **EXP** is unchanged.
- **Older apps** show the old amount on the quest card and the class tab until they update; Convex pays the new one, and
  the "+N coins" on a claim shows what was paid. Coins already paid stay paid.
- **Tests**: `shared/plainsCoins.test.ts` takes the third cut from the 15 Dec amounts.

## The Sunken Temple as built (24 Dec 2026, `docs/plains-dungeon`)

A party dungeon from The Outpost, from Daniel's answers in `docs/plains/plans/dungeon.md`. The rules and numbers are in
`shared/plainsDungeon.ts`, the words in `shared/plainsDungeonCopy.ts` (written by Gemini, as Daniel asked), the runs in
`convex/plainsDungeon.ts`, the screens in `src/world/plains/Temple.tsx`.

- **Getting in.** Daniel Kim's Temple tab. The leader starts, the others have 30 s to answer, and one "Not now" or no
  answer calls it off. 2 to 4 people, all Lv. 30 or higher, within 15 levels, at The Outpost.
- **A private copy.** `plainsDungeonRuns` holds the run and its room, `plainsDungeonMembers` who is in it. Only they are
  let in, and someone who drops out can come back to the same run. Leaving by the button ends the run for that person, and
  what comes after is sized for those still there. An
  app from before the temple never shows the prompt, so it calls the run off when the 30 s are up.
- **Dropping out for a moment.** Come back and you stand with the party, wherever they have got to. The last one still
  standing has 30 s to come back before the run is lost, and someone gone less than 30 s when the idol falls is paid when
  they return. If every phone drops, the room keeps the run for 2 minutes. Putting
  the app in the background counts as dropping out, not as leaving. The room turns away anyone sent to another
  party's copy.
- **The rooms.** Crabs and snakes, skeletons and mummies, stone golems and bats, three waves each, all raised to the
  party's average level. The party is carried on together 5 s after a room is cleared. Then 20 s of rest.
- **Down, not defeated.** A teammate within 1.3 for 3 s gets you up with 40% HP and 3 s when nothing hurts you. Being
  knocked aside for up to 1.5 s doesn't start it again. All down
  at once ends the run: no EXP lost, back at The Outpost with 30% HP.
- **Late saves and midnight.** A win carries its run's id, so one saved late never ends the next run. The full reward goes
  by the day the idol falls. A run keeps its copy while everyone is away (CodeRabbit on #1067).
- **The idol.** Six arms: slam, sweep, fire, frost, one that mends the others (6% every 9 s) and one that calls monsters
  (2 at a time, every 18 s). Then the body, faster and with bigger rings, and angrier at 30% health.
- **Health by party.** An idol for four has 1 in every case; for three 0.72, for two 0.46. Bots with gear for their level,
  up to 100 potions each and no skills won 7 of 12 runs, in 8 to 13 minutes. The others ran out of potions, mostly parties
  with Rogues and no Warrior. People haven't played it for balance yet.
- **What the HUD covers.** The temple's sign fades when a fighter, a monster or a friend who is down is behind it. With a
  party panel showing, the camera goes that much further down at a map's bottom edge, on every map (Fable on #1067).

| Reward, each player's own roll | First win of the day | Later wins |
| --- | --- | --- |
| EXP for the idol, of the bar at the party's average level | 59% | 15% |
| Gear for your level and class | 1 in 2 | 1 in 10 |
| Many-Handed Mask (a Runed helmet to wear, not sold) | 1 in 10 | 1 in 50 |

- **The rooms' monsters** pay 6% of that bar over the run on top, every run, so a first win is about 65% and a later one
  about 21%. They pay little so that clearing the rooms and leaving never beats hunting (Fable on #1067).
- **A lost run** doesn't use up the day's full reward. The day turns at midnight in Sydney.
- **Pictures**: the boss and its things are made by `scripts/plains-temple-art.mjs`, the ground is painted ("The dungeons redrawn"). The music is The Ruins' own.
- **Tests**: `shared/plainsDungeon.test.ts`, `convex/plainsDungeon.test.ts`, `src/world/plains/templeSign.test.ts`, and
  the web check `plains-temple`, which plays from the party invite to a revival and out again.

## The Café Cellar as built (25 Dec 2026, `feat/plains-cellar-dungeon`)

Daniel, 24 Dec: "work on another dungeon that is available from lvl 10, that you talk to josh quek about, that is easier, but
gives less reward". It keeps every rule of The Sunken Temple that he had already settled: 2 to 4 people within 15 levels, the
ready check, a private copy, monsters at the average level, standing by someone to get them up, and one full reward a day.

- **One set of rules, a row for each dungeon.** `DUNGEON_SPECS` (`shared/plainsDungeon.ts`) holds a dungeon's level, rooms, boss
  and rewards, `DUNGEON_DOOR` (`shared/world.ts`) the place it opens from, `DUNGEON_COPY` its words (Gemini's again).
- **Getting in.** Josh Quek's Cellar tab in The Café. Parties are made on The Plains, and stay together on the walk over.
- **The rooms.** Mushrooms and slimes, then horned mushrooms and blue slimes, three waves each. Then the 20 s of rest.
- **The Grumpy Kettle.** One body, no arms: a stomp, sugar cubes and a cone of steam. At 70% and at 35% health its lid clamps
  shut and slimes at half health come, 3 for a party of two, 5 for three, 6 for four. Nothing hurts it until they are beaten.
- **How long.** Bots with gear for their level and no skills took 3 to 5 minutes from Lv. 10 to 60, nearly always with nobody
  down. One pair of a Mage and an Archer who only ever backed away was cornered and lost. People haven't played it for balance.

| Reward, each player's own roll | First win of the day | Later wins |
| --- | --- | --- |
| EXP for the kettle, of the bar at the party's average level | 30% | 7.5% |
| Gear for your level and class | 1 in 4 | 1 in 20 |

- **The rooms' monsters** pay 5% of that bar on top, so a first win is 35% against the temple's 65%. In the
  model of `plainsPace.test.ts` that is about 4 minutes of hunting at Lv. 10 and 9 at Lv. 30.
- **Its EXP stops growing at Lv. 30** (`topLevel`). A bar takes longer to hunt the higher you are while a run takes the same
  5 minutes, so without it going again and again would have beaten hunting from about Lv. 60 (Fable on #1104). There is no prize of its own.
- **Each dungeon has its own day.** A win here leaves the temple's full reward, and the other way round.
- **Older apps** ask Convex without naming a dungeon, which means the temple, so they play on as they did. They have no Cellar
  tab and never answer its ready check, which calls the run off after 30 s.
- **Pictures**: the boss and its things are made by `scripts/plains-cellar-art.mjs`, the ground is painted ("The dungeons redrawn"). The music is The Caverns' own.
- **Tests**: `shared/plainsDungeon.test.ts`, `convex/plainsDungeon.test.ts`, and the web check `plains-cellar`, from the party
  invite on The Plains 1 to the first room and back to The Café.

## The Dark Quarry as built (25 Dec 2026, `feat/plains-lantern-dungeon`)

Daniel, 24 Dec: "work on one that is lvl 50 and above ... You talk to the person in the cavern rest area for that one". Every rule of
The Sunken Temple that he had settled holds: 2 to 4 people within 15 levels, the ready check, a private copy, monsters at the average
level, standing by someone to get them up, and one full reward a day, counted apart from the other two dungeons'.

- **Getting in.** Wilfred Teh's Quarry tab in The Lantern Camp. Everyone must be there, Lv. 50 or higher.
- **The rooms.** Glow-worms and pale newts, crystal crabs and boulder bugs, cave wisps and spiderlings, three waves each. Then the 20 s of rest.
- **The Lamplighter.** One body, no arms: a stomp, a run of lit lamps, a wide cone of flame and a star of six rays. At 75% and 45% health
  its shutters close and cave wisps at half health come, as many as a wave; nothing hurts it until they are beaten. At 30% its flame
  turns blue and it attacks faster, with a double stomp and star.
  The flame waits for the shutters to open, so the two never come together (Gemini on #1110).
- **Older phones.** A phone says in its hello that it knows the dungeon prizes (`prizes`). One that doesn't is shown a Runed helmet for
  the Many-Handed Mask and a Dragonscale plate for the Lamplighter's Coat: its player card broke on gear it had no name for.
- **How hard.** Bots in gear for their level, with 100 Mega potions each and no class skills, win 6 of 8 set parties from Lv. 50 to 75 in
  7 to 10 minutes. The same bots lose The Sunken Temple from Lv. 50. Hits grow with the level and a potion stays at 150 HP, so it
  is hardest at Lv. 75: the blue double stomp was cut for that (Fable on #1110). People haven't played it for balance.

| Reward, each player's own roll | First win of the day | Later wins |
| --- | --- | --- |
| EXP for the boss, of the bar at the party's average level | 74% | 11.1% |
| Gear for your level and class | 1 in 2 | 1 in 10 |
| Lamplighter's Coat | 1 in 10 | 1 in 50 |

- **The rooms' monsters** pay 6% of that bar on top, so a first win is 80% against the temple's 65%. In the
  model of `plainsPace.test.ts` a bar takes 33 minutes at Lv. 50 and 57 at Lv. 74, so a first win is worth 26 to 46 minutes of
  hunting, and a later one 6 to 10,
  about what the run itself takes.
- **Lamplighter's Coat** (`lamplighters-coat`): Lv. 50, Defence 19, as Dragonscale plate, in its own colour. No shop sells it.
- **Older apps** have no Quarry tab and never answer its ready check, which calls the run off after 30 s.
- **Pictures**: the boss and its things are made by `scripts/plains-quarry-art.mjs`, the ground is painted ("The dungeons redrawn"). The music is The Caverns' own.
- **Tests**: `shared/plainsDungeon.test.ts`, `convex/plainsDungeon.test.ts`, and the web check `plains-quarry`.

## One red circle, and birds that stay closer (23 Dec 2026, `fix/plains-bird-marks`)

Daniel, 23 Dec 9:38pm: "I just don't like the dotted outlines where the hawk or eagle is not attacking, but it's sort of like a warning area. I don't want that. I just want the red circle. I don't want the hawk to fly so far away before it attacks."

- **The eagle's shock wave is gone**, the dashed ring and the hit both: with only the red circle drawn, nothing hurts outside it. Its dive hits inside the 1.1 ring as before, and it is down and hittable as it lands. The thin second ring closing inside the red one went too.
- **The hawk's strafe keeps its red lane and its arrows.** A lane ending in a red circle, without the arrows, was tried; Daniel, 23 Dec 10:23pm, on seeing both: "before is better for hawk the line with the arrows". The lane is still exactly where it hurts.
- **Closer** (`shared/plains.ts`), wind-ups and damage as they were:

| | Before | Now |
| --- | --- | --- |
| Hawk hangs off you / strafes from up to / lane at most | 3 / 6 / 8 | 2.4 / 4.4 / 5 |
| Eagle circles / dives from up to | 6 / 7 | 3.2 / 4.4 |
| Vulture's passes out past you / drops from up to | 4 / 6.5 | 3 / 5 |
| Bat | 2.4 (up to 2.8) / 4.5 | unchanged: it was already close |

- **Not more often.** The eagle's climb out to 6 units, not its gap, set how often it attacked: once each 9.55 s. The shorter climb and the missing wave would have made that about 7.7 s, so its `gapMs` is 8.05 to 9 s (was 5 to 7.5): 9.55 s at the soonest, about 10.1 s on average. The hawk (4.9 s), bat (5.8 s) and vulture (5.5 s) are as they were.
- **Older apps**: the room decides where birds fly and who is hurt, so every phone gets the closer birds and no wave at once. An app from before this still draws the eagle's dashed ring until it lands, which now hurts nobody. For apps from before #1055, `LASTED_BEFORE` times the eagle to its ring's landing.
- **Tests**: `moveMarks.test.ts` pins what is drawn: the eagle's one red circle, the hawk's lane and arrows; `plainsFlyers.test.ts` pins how far each bird goes and how often it attacks, and that nobody outside the eagle's circle is hurt; the `plains-flyers` web check expects the eagle 2.6 to 4.4 out.

## Fewer monsters with few people there (23 Dec 2026, `feat/plains-fewer-mobs`)

Daniel, 23 Dec: "improve performance and have less mobs on the area at default (unless more people join)".

- **The count** (`monsterCount`, before the map's ground and `crowd`): 5 for one person (8 before), 8 for two (10), 11
  for three (12), then 6 and 2 a person up to 20, as before. The smaller of the two lines counts:
  `min(20, 6 + 2 x people, 2 + 3 x people)`. The Mountains 1 has 8 for one person (13 before).
- **Every kind is always there**: never fewer monsters than the map lists kinds (`monstersFor`), and 2 of each where
  there is room (`LEAST_OF_A_KIND`), taken from the kind with the most. By share alone, one person had 1 pig on The Beach
  1, and so on for the rarest kind of six maps, each asked for by quests. Bosses and The Metro 2's eels are extra.
- **Joining and leaving**: someone joining brings the new places at once; when someone leaves nothing vanishes, and the
  extra ones go by not coming back once beaten. With fewer than four people left, a kind beaten to its last one does
  come back, over the count or not, so nobody waits for a quest's monster (Fable on #1060).
- **The pace.** One player with a script's perfect aim, basic swings, 60 minutes a map, kills a minute before and after:
  The Plains 1 11.2 and 10.0; The Mountains 1 7.3 and 5.8 (Warrior), 4.0 and 3.9 (Archer); The Caverns 2 8.3 and 7.4,
  4.9 and 4.6. It is the longer walk: a map was never empty, even for one hitting six times as hard. `RESPAWN_MS` stays
  4 s: 2 s would add at most 1 kill a minute. Quest counts, EXP, coins and monster strength are unchanged.
- **Older apps** see fewer monsters and play on: only the room counts them, and phones draw what it sends.
- **Tests**: the counts in `shared/plains.test.ts`; every kind on every map, and a join and a leave, in
  `shared/plainsSpawnKinds.test.ts`; the spacing rule in `shared/plainsLayout.test.ts` at two people, who get what one
  did, and within 30% alone, where rounding 4 to 8 monsters moves it more.
- **Quests alone**, on the six maps with a rare kind, in the same model: 8% to 45% longer for a Warrior (Molehills 2.0
  to 2.9 minutes, the most) and up to 18% for an Archer, from the longer walk. The wait between two of the rare kind is
  what it was: 12 s for pigs, 13 s for lobsters, 22 s for boulder bugs.

## More of the monsters near your level, on every map (31 Dec 2026, `feat/plains-spawn-near-level`)

Daniel, 31 Dec: "spawn more of the ones when you enter an area that is closer to your level". Until then only maps with
`alone` picked by level, and only for one person, among the kinds no quest asks for (#1211).

- **The rule** (`levelledFor`, read by `sharesHere`), on every map with monsters, for one person or more. Each kind keeps
  half its share (`KEPT_OF_A_SHARE`), and never less than its least: one place, or two for a kind a quest asks for
  (`LEAST_OF_A_KIND`). The places that frees go to the people there in turn, each to the kind nearest their level among
  the kinds their phone can see; two kinds as near take turns. Far below a map you get what its lowest kind's level
  gets, far above its highest. No kind is named, so a kind added to a map's list takes part as it is.
- **The count** (`monstersFor`): never less than the map's kinds' least added up, and three more (`SPARE_PLACES`), for
  one person or any number. The three are what move, so alone the kind nearest you has its least and three: 4 to 6 of
  the 5 to 11 there, and at least as many as any other kind at both ends of every band (`plainsSpawnKinds.test.ts`).
  Two would leave a kind no quest asks for at 3 against a quest kind's 2, and split to 2 and 2 where two kinds are as
  near; four would put 12 on The Metro 4 alone. A kind added to a list raises the count by its own least, so a map with
  many kinds still has three to move. Most maps hold 1 to 4 more for one person: The Plains 1 6 (5 before), The Plains 2
  9 (7), The Plains 3 8 (5), The Beach 1 and 2 7 (4), The Caverns 3 10 (6), The Metro 4 11 (8). Two people get 9 on The
  Plains 2 (8); every other count for two or more is as it was. `alone` still counts where it is higher: The Desert 1's
  9 and The Metro 1's 7, where the rule gives 8 and 6. The other eight maps' `alone` went, as the rule gives them more.
- **Alone**, then: The Plains 2 has five blue snails at Lv. 3, four ladybugs at Lv. 4, five red snails at Lv. 5 and four
  hedgehogs from Lv. 6, with two of each snail and one ladybug and hedgehog always there. At the ends of a few bands:

  | Map | Lv. | Before | Now |
  | --- | --- | --- | --- |
  | The Beach 1 | 13 / 14 | 2 crabs, 2 pigs | 5 and 2 / 2 and 5 |
  | The Mountains 1 | 35 / 39 | 5 goats, 3 wolves | 6 and 2 / 2 and 6 |
  | The Desert 1 | 47 / 52 | 5 scorpions, 3 sand worms, a tumbleweed | 6, 2, 1 / 2, 6, 1 |
  | The Caverns 3 | 55 / 60 | 2 newts, 2 crystal crabs, a boulder bug, a tortoise | crabs 5 / tortoises 4, the rest 2, 2, 1 |
  | The Metro 1 | 65 / 67 | 6 tunnel rats, a pigeon | 6 and 1 / 3 and 4 |

- **Two people or more** split the places that move, within one: a Lv. 47 and a Lv. 52 on The Desert 1 get 6 scorpions,
  5 sand worms and a tumbleweed (7, 3 and 2 before). Eight at one level get most of a map: 20 of The Desert 1's 24 are
  scorpions at Lv. 47, with 3 sand worms.
- **When you walk in.** A map nobody is on is dealt for whoever walks in (`addFighter`): monsters over their kind's new
  share go, unless hurt, and the missing ones come at once. Nobody is there to see it. On a map with people nothing goes:
  someone joining gets their new places at once, and each kill brings back the kind furthest under its share
  (`kindToSpawn`), so the rest comes round within a few kills. A level up moves the shares the same way.
- **Quests.** A quest's kind keeps two places, even far from your level. One would save a place, but a kill comes back
  4 s later (`RESPAWN_MS`) somewhere else on the map, so with one there you wait out every respawn and walk to it: two
  was #1060's fix for the rarest kinds (Fable), with 12 to 22 s between kills of them. A quest for a kind far from your
  level is still slower than before: at Lv. 39 The Mountains 1 has two goats where it had five.
- **Unchanged**: dungeons, bosses, mini bosses, The Metro 2's eels and the camps, which have no listed monsters; wolf
  packs (a new wolf still spawns beside one, and wolves keep two places); a phone from before a kind gets its places from
  the kinds it can see, the count included.
- **Released apps**: only the room picks kinds and counts them, and phones draw what it sends, so every released app
  works with it.

## Stronger weapons from Lv. 20 (23 Dec 2026, `feat/plains-weapon-scale`)

Daniel, 23 Dec: "the weapons should scale more with level, give me drafts of what it would look like", then of 15%,
25% and 40% a tier, "18% is good"; on the monsters, "let monster stay the same", and "to offset, make the monsters in the
higher level give less exp scale based on how fast they are killed". 24 Dec, once the hours were counted: "make the
weapons scale 16% but let the exp not reduce as much so that it is still 30ish hours".

- **The weapons** (`GEAR`, all four classes alike): Lv. 20 34-41 (was 33-40), Lv. 30 48-57 (44-52), Lv. 40 68-79 (57-66),
  Lv. 50 94-108 (72-82), Lv. 60 128-144 (89-100), Lv. 70 170-190 (108-120). In the same hands each hits 16% harder
  than the tier before (14%, 12%, 11%, 10%, 9% and 8% before). Up to Lv. 10, and every price, as they were. This
  replaces the "one wider, one further" rule of 8 Dec.
- **Monsters' HP and hits** are as they were: `hitGrowth` reads the weapons from before (`WEAPONS_BEFORE`), not `GEAR`.
  Bosses fall sooner too: the Runaway Engine takes 42 average weapon hits at its level (52 before).
- **EXP** (`killExpShare`): each monster's, bosses too, drops by 35% (`EXP_CUT_SHARE`) of what its fight got shorter: 0.5%
  less at Lv. 20, 1% at 30, 3% at 40, 4% at 50, 6% at 60 and 7% at 70. Quest EXP still reads the EXP from before, and Convex's claim
  ceiling keeps it (`LEGACY_EXP_PER_KILL`) for rooms still on the old numbers. The cut goes by the monster's level.
- **The pace**: with the fewer monsters of #1060, a lone player in the real room code (basic attacks, all four classes) takes
  about 30.1 hours from Lv. 20 to 75, 29.8 before both. Lv. 20 to 30 is 7% longer, from #1060's walks; no other ten
  levels are more than about 5% off. The hours come from a simulated player that isn't in the repo, so no test holds
  them, and they rest on #1060's longer walks for one to three people: measure again if its counts change. Where a map
  is full, levelling is quicker than before.
- **Older apps** show the old weapon numbers in the shop and the Bag until they update. The room works out every hit,
  HP bar and EXP, so those are right on every phone.

## Mini bosses (24 Dec 2026, `feat/plains-mini-bosses`)

Daniel: "add more bosses in the other areas, they can be a bit easier to implement like just big versions of the monsters
and spawn a lot more often than the final boss of the area". Every map with monsters and no final boss (20 of the 28) has
one; The Outpost, The Lantern Camp and The Sunken Temple have none.

| Map | Mini boss | HP, in ordinary ones' | EXP, in ordinary ones' | Its big hit |
| --- | --- | --- | --- | --- |
| The Plains 1 / 2 | Big Green Snail / Big Blue Snail | 9 / 10 | 4.2 / 5 | none / a lunge |
| The Forest 1 / 2 | Big Slime / Big Horned Mushroom | 4 / 4 | 3.2 / 3 | a hop / a charge |
| The Beach 1 / 2 | Big Pig / Big Lobster | 3 / 2.5 | 2.6 / 2.2 | a charge / its own |
| The Highlands 1 / 2 | Big Deer / Big Boar | 3 / 2.75 | 2.5 / 2.4 | a hop / its own |
| The Ruins 1 / 2 | Big Skeleton / Big Mummy | 2.25 / 2.25 | 2 / 2 | its own / a breath |
| The Mountains 1 / 2 | Big Mountain Goat / Big Wolf | 2.5 / 3.25 | 2.2 / 2.7 | its own / its own |
| The Desert 1 / 2 | Big Scorpion / Big Vulture | 3 / 2 | 2.5 / 1.9 | a lunge / its own |
| The Caverns 1 / 2 / 3 | Big Glow-worm / Big Pale Newt / Big Boulder Bug | 2.5 / 2.75 / 2 | 2.2 / 2.4 / 1.9 | its own / a hop / a shorter roll |
| The Metro 1 / 2 / 3 | Big Tunnel Rat / Big Lamp Moth / Big Track Cricket | 2 / 2.25 / 2.25 | 1.9 / 2 / 2.1 | its own / its own / its own |

- **One table** (`MINI_BOSSES`): each is its monster's own numbers with those changes (`miniSpec`), so a change to a monster
  reaches its big one. "Its own" move is grown (`grownMove`): a mark 1.3 times as wide, a wind-up 1.35 times as long.
- **A fight** is 20 to 30 seconds for one player of the map's level, and every mark can be walked out of from its middle
  half a second late. Hits push a mini boss back as they push its monster. The first build stood its ground like a final
  boss, and a new player who only swung at the Big Green Snail lost 237 of their 50 HP; pushed back, none.
- **When** (`miniAt`): 20 s after the room opens, then 25 to 35 s after a kill (a map that empties while one is due keeps its
  time, so leaving and coming back is no quicker or slower than waiting), one at a time, 6 units clear of a gate, off
  the Metro's rails, with no banner. Wandering, it stops 3 units short of a gate, on the way as well as at the end. Its time and place come from hashes, not the room's `random`, so the ordinary monsters
  come and go as they did. It is on top of the map's count and a train never hits it.
- **EXP** is about what the same time hunting ordinary ones earns, not what its HP would: Daniel wants levelling alone from
  Lv. 20 to 75 to stay about 30 hours, so at most 5% quicker. With #1060's fewer monsters and the stronger weapons, a lone
  player simulated in the real room code (basic attacks, four classes) takes 28.2 hours, 28.5 without mini bosses: 0.8%
  quicker, and the pace model says 0.9%. Going for every one as it comes is slower (29.0), for the walk.
  Spoils and gear drop as often as from the ordinary ones its HP is worth, and a tenth more; in The Plains 1 and 2, half
  that (`drops`). There it was worth 9 or 10 snails at once, so hunting it gave 65% and 67% more spoils an hour (gear 65%
  and 77%) against 1 to 27% on the other maps (gear 1 to 35%). Halved, it is 12% and 11% (gear 12% and 19%). Daniel, 25 Dec 2026, "yes to
  all". The final boss stays the best hunt in its area.
- **Quests**: a kill counts as one of its monster, in the room (`pendingAfter`, `killTimesAfter`) and on the phone
  (`killsAfterEvents`), so Convex needed no change.
- **Older apps** don't say `minis: true` in their hello, so the room never sends them one, their swings don't reach it and it
  never hurts them. When a party mate beats one, a mate on an older app still gets their share, and is told of an ordinary
  one beaten there (`filterStateFor`), so their EXP bar and quests keep up with the room.
- **Convex's limit**: the most EXP a kill can bring (`maxExpPerKill`) is now the mini boss's on its map. It is claimed as its
  monster, so Convex can't tell how many of a save's kills were one: the limit is looser for them all. Only the room saves.
  Convex must have this before the room does, or a mini boss's EXP is cut to the old limit.
- **On the phone** it is its monster's own picture, drawn halfway between that monster and its area's final boss (Daniel,
  25 Dec 2026: "in between size of large boss and normal mobs"), worked out from the two widths in `plainsArt.ts`: 1.35 for
  the Big Green Snail (0.8 and 1.9), 1.73 for the Big Deer (1.25 and 2.2), 2.0 for the Big Scorpion (1.3 and 2.7). The Beach
  has no final boss, so its two are measured against The Forest's, which it opens off. The Vulture on the wing goes by its
  flying width. Its shadow, name, HP bar and where you tap it follow the width; its marks and moves don't. The HP bar is
  between an ordinary one's and a final boss's.
- Tests: `shared/plainsMinis.test.ts`; checks `plains-minis` on web (`--maps all` photographs all 20) and iOS.

## The Plains' golden afternoon as built (25 Dec 2026, `feat/plains-light-plains`)

Daniel, 23 Dec: "after the light improvements trial and performance fix, apply those to the other areas as well". The
Plains 1 to 3 are the first after The Mountains 3.

- **The look** is `goldenAfternoon` in `scripts/lib/plainsMoods.mjs` (what is baked) and `mapMoods.ts` (what is drawn):
  a low sun on everyone's edge, warm light over the grass, pollen in the air. The Plains 1 is a new player's first map, so
  it is the lightest and nowhere darker than it was; The Plains 3 has the deepest gold, for its autumn trees.
- **It is day, not dusk:** names, levels and a bird's circle are drawn as on an unlit map.
- **Mini bosses** are drawn from their monster's lit pictures (`litMonster`), so they need no bake of their own. On a dusk
  map a name's plate is 212 px wide, which holds the longest, "Big Horned Mushroom Lv. 12".
- **Checks:** `plains-light` (web) holds each lit map at one moment on `/e2e-plains-dark`. `scene=bench-mini-<map>` there
  stands a map's mini boss up, hit and dying.

## A lit monster's pictures are two files (27 Dec 2026, `perf/plains-monster-sheets`)

An Expo update holds at most 1,000 files, and release 2.17.350 failed with 1,013 on iOS. 243 of those were lit monsters',
at five a monster and nine a bird.

- **`<look>-<monster>-body.webp`** has the body with the sun on its left, on its right, and falling, then the two in the air
  for a bird. **`<monster>-edge.webp`** has the white shapes a light falls on. They are the same at any time of day, so
  every look shares them. 345 mood pictures became 193.
- **Drawn** by `litSheets.ts`: the sheet lies in a view the size of one picture that cuts off the rest, and turning round
  moves it. Nothing is swapped, so the web no longer has to wait for the other side to load. The two edges, one of them
  always hidden, are now one that moves.
- **The gap** between two pictures is an eighth of one, with each picture's edge drawn on into it, so a sheet made smaller
  shows no line of the next one. A sheet is at most 2 MB once read: past that, React Native reads it again for every
  monster (`mapMoods.test.ts`).
- One file for both was turned down: the edges are half the body's size, so the whole sheet would have to be drawn twice
  as big again for them.

## The Forest's light as built (27 Dec 2026, `feat/plains-light-forest`)

- **The look** is `forestLight` in `scripts/lib/plainsMoods.mjs` (what is baked) and `areaMoods.ts` (what is drawn): sun
  through leaves, green-gold over the grass, fireflies in the air. The Forest 3 is the sunniest. It is day, as on The Plains.
- **Air** can now be motes of any colour, number and size (`mote`, `many`, `wide`), or mist, for the areas still to come.
- **Warnings** keep 3 to 1 on all three grounds (`moodLight.test.ts`).

## The Beach's light as built (27 Dec 2026, `feat/plains-light-beach`)

- **The looks** are `seaNoon` for The Beach 1, a bright midday with pale light off the sea, and `seaSunset` for The Beach 2,
  peach and rose over the sand. Both are day: names and levels have no plate behind them.
- **Air** is sea spray, small pale motes blowing in off the water.
- **Warnings** keep 3 to 1 on both grounds, and neither map has a bird (`moodLight.test.ts`).

## The Highlands' light as built (27 Dec 2026, `feat/plains-light-highlands`)

- **One look**, `highlandMorning`, graded per map: a clear morning on The Highlands 1, cooler and hazier on The Highlands 2,
  and amber over the dry grass of The Highlands 3. All day: names and levels have no plate behind them.
- **Air** is mist, thin and pale, drifting across the hills. A lit map's far air is now drawn under the attack warnings, not
  over them, and the mist in front of the fight is at most 4.3% white, as just over 5% would take a warning under 3 to 1.
- **Outlined warnings** keep 3 to 1 on all three grounds, through the mist too (`moodLight.test.ts`). The hawk's lane keeps the
  plain red Daniel chose, which does not: 1.6 to 1.8 against the middle of each ground's tones, a little more than on the unlit ground (1.4 to 1.7).

## The Ruins' light as built (27 Dec 2026, `feat/plains-light-ruins`)

- **One look**, `dustyEvening`, stronger on each map: late sun over the ground on The Ruins 1, warmer and hazier on The Ruins 2,
  and a deep orange evening with violet shade on The Ruins 3. All still day: names and levels have no plate behind them.
- **Air** is dust, small warm motes.
- **Outlined warnings** keep 3 to 1 on all three grounds, and no map has a bird (`moodLight.test.ts`).

## The Outpost's light as built (27 Dec 2026, `feat/plains-light-outpost`)

- **One look**, `lanternEvening`: clear blue evening ground with a violet haze, a wide orange pool round the campfire, a small one at the hut
  and a gold one at each gate. It is dusk: names and levels get the dark plate behind them, as on The Mountains 3 and The Terraces 4.
- **The campfire keeps its own colours**: `unlit` on a pool puts the unlit painting back in its middle, so the fire is not tinted blue.
- **Air** is embers, few and slow. There are no monsters here, so there are no monster pictures and no warnings to read.

## The Mountains 1 and 2's light as built (27 Dec 2026, `feat/plains-light-mountains`)

- **One look**, `lateSnow`, graded per map: pale sun on the snow of The Mountains 1, and bluer shade with more haze on The
  Mountains 2. Both day: names and levels have no plate behind them. The Mountains 3 keeps its own dusk, `snowyDusk`.
- **Air** is the snow of The Mountains 3, blowing right and down, in place of the unlit snowfall. Each map's `snowfall` still
  sets how thick it is (`snowShare`): lightest on The Mountains 1, thickest on 3, as Daniel asked on 9 Dec.
- **Outlined warnings** keep 3 to 1 on both grounds (`moodLight.test.ts`). The eagle on The Mountains 2 has the bold circle
  birds get at dusk (`boldBirds`: a thicker, brighter rim on a dark red inside), as its plain red was only 2.1 against the middle of the
  snow's tones. Daniel, 28 Dec 2026: yes to making it stronger. It is still one red circle, and other day maps keep the plain one.

## A look's five glows are one file (27 Dec 2026, `perf/plains-glow-sheets`)

With every area lit an Android update came to 978 files, over the 975 CI allows. 85 of them were spell glows, five a look.

- **`<look>-glows.webp`** has the five side by side, 192 px each, in the order of `GLOW_CELLS` (`litSheets.ts`), and
  `mapMoods.test.ts` reads each picture to see that every colour is in its own place. On the ground they are within 4 of
  255 of the old files'.
- **Drawn** as a monster's sheet is: a view the size of one glow cuts off the rest. The glow's brightness is on the picture
  and not on that view, which would have the phone draw the view on its own first and then fade it.
- **No gap** between them: each has faded to nothing before its edge.

## The Desert's light as built (27 Dec 2026, `feat/plains-light-desert`)

- **Two looks**: `desertHeat`, a hot midday on The Desert 1, graded redder with more haze on The Desert 2; and `desertDusk`, violet
  ground under an orange sun, on The Desert 3, the way down to The Metro. The first two are day. The third is dusk: names and
  levels get the dark plate behind them, as on The Mountains 3, The Terraces 4 and The Outpost.
- **Air** is dust, small warm motes, paler and pinker at dusk.
- **Outlined warnings** keep 3 to 1 on all three grounds (`moodLight.test.ts`). The vulture keeps the plain red Daniel chose on
  The Desert 2, at 2.2 against the middle of the ground's tones, a little clearer than on the unlit ground (2.0). On The Desert 3 it
  gets dusk's brighter, filled circle, whose rim is 3 to 1 against its own inside on all but the lightest spot.

## The Caverns' light as built (28 Dec 2026, `feat/plains-light-caverns`)

- **One look, `cavernSpells`**, for The Caverns 1 to 4 and The Lantern Camp. No sun, no haze and nothing in the air, and the
  ground and the monsters keep their own pictures: only the spells' glows and the monsters' edges are baked (`unpainted` in
  `plainsMoods.mjs`), 12 pictures for five maps.
- **A spell is a light in the dark.** The six brightest join the crystals, the carried lights and the puddles
  (`spellLightsOf`, `caveLight.ts`), so what stands near a Fireball shows, with its name. Only the drawing changes: the room
  decides who hits whom as before.
- **The Crystal Spider's lights out** halves how far spells light the ground, the monsters and the dark, as it does the light you carry
  (`DIMMED_SHARE`, in `mapLights`), or an ultimate would undo it.
- **A gate lights nobody here.** On the other lit maps its glow is painted on the ground, and it lights who stands by it. These grounds
  have no such glow (`mapLights`, `lighting.ts`).
- **The Lantern Camp is not dark** (its lanterns are painted), so there a spell only glows on the ground.
- **Slow phones, the battery saver and reduced motion** go without the spells' light, and the dark is as it was. With nothing in the
  air there is no near layer to give up first.

## The Metro's light as built (28 Dec 2026, `feat/plains-light-metro`)

- **One look, `metroSpells`**, for The Metro 1 to 4, made as The Caverns' is: the maps keep their own ground and monsters, and only
  the spells' glows and the monsters' edges are baked, 12 pictures. No sun, no haze and nothing in the air.
- **The Metro is not a dark map** (`cave` in `shared/plains.ts`), so a spell glows on the ground and on the monsters, and uncovers
  nothing.

## The dungeons' light as built (28 Dec 2026, `feat/plains-light-dungeons`)

- **The Temple, The Cellar and The Quarry use The Caverns' look**, `cavernSpells`, with their own ground and monsters. No sun, no haze
  and nothing in the air: spells glow on the floor in their own colours and catch the monsters' edges, the last bosses and the Idol's
  arms too.
- **They are not dark maps**, so nothing is hidden or uncovered, and the attack warnings and names are drawn as before.
- **Some monsters share an edge**, where their outlines are the same: the angry Idol has the Idol's, the freezing and mending arms the
  burning one's, and the blue lantern the lantern's (`sharesEdge` in `plainsMoods.mjs`).
- **A last boss that is asleep or shut** has no light on its edge until it wakes or opens.
- 7 pictures, 37 KB: every other monster's edge was already in the app.

## The Cloudtop's light as built (28 Dec 2026, `feat/plains-light-cloudtop`)

- **One look**, `cloudAfterglow`: the last peach light from the upper left on white cloud, and violet shade. It is day, not dusk: names, levels
  and warnings are dressed as on an unlit map.
- **No `own` sky.** The Cloudtop has no fence, and its cloud rises past the line where the baker takes a sky to start, so keeping
  the painted sky left a hard line across the cloud.
- **Air** is stardust, few and slow. The stepping stones keep most of their own gold.
- **Outlined warnings** keep 3 to 1 on the ground, and the map has no bird (`moodLight.test.ts`).
- **The two pits** are nearly as light as on the unlit map, so a level over one still reads (about 3.2 to 1, against 3.4).
- 12 pictures, 297 KB.

## Hurt looks, and light without outlines, as built (29 Dec 2026, `feat/plains-hit-looks`)

Daniel, 29 Dec: "when monsters are hit, a hurt look", "a dim red outline of the screen red flash", "fix the lighting on the character looking very 2d/fake, by not having the lighting on them in the first place or making it look better. On monsters as well", and trees "not faded until I go behind it".

- **A hit monster** flushes red and flinches back for 200 ms (`HURT_MS`), and those in `PAINED_WHERE_THEY_STAND` (`hurtLook.ts`) show their beaten face: only the ones whose beaten picture stands as the live one does. The rest lie down or turn over in theirs. One that is winding up or making a move keeps its own face and doesn't flinch, so its warning still reads. In the dungeons, whose monsters have no lit pictures, they only flush and flinch. A monster an arrow kills flushes as the arrow lands.
- **Your own hurt** glows red round the edge of the field, under the HUD (`HurtEdge.tsx`): up in 70 ms, gone in 650. Poison is half as strong, and a hit a shield took whole shows none. A hit during the glow brings it back up from where it is, so quick hits don't strobe.
- **No light on an outline.** The hard line of sun or spell light round fighters, keepers and monsters is gone, with its 94 pictures and its work each tenth of a second. A lit map's monsters keep soft shading from its sun, which leaves their ink outline alone. Spells light the ground as before.
- **Trees** have no haze over them, stronger colour, and fade only with you behind them. A monster behind a tree is hidden by it.

## The Cloudtop 1 to 3 as built (29 Dec 2026, `feat/cloudtop-areas`)

Daniel, 29 Dec: "also fix clouudtop map, it should be 3-4 areas and accessible from metro, not from mountains".
`docs/plains/plans/cloudtop.md`, "Three maps, up from The Metro", has the table.

- **The maps**: `cloudtop` keeps its id, shape (round 1) and soft cloud, and is "The Cloudtop 1", Lv. 70-72: 2 cloud lambs
  to each sky jelly. `cloudtop2`, "The Cloudtop 2", Lv. 71-73 (`CLOUD_RING`, 32 by 20, `crowd` 1.5): a ring round one
  great hole, a bay of sky in each side and small corners cut off, 3 cloud lambs to 2 sky rays. `cloudtop3`, "The
  Cloudtop 3", Lv. 73-75 (`STORM_STEPS`, 30 by 22, `crowd` 1.4): three small holes in a triangle and its corners cut
  off, 2 sky rays to each thunderhead. Each new map has two patches of soft cloud. Ground is 1.35, 1.25 and 1.43 times
  The Plains 1's. No two holes, or a hole and an edge, are under 5 units apart (`plainsCloudtop.test.ts`).
- **The line**: The Metro 3's south stairs (between its rows of carriages, `side: "S"`, drawn by `plains-metro-art.mjs`
  as Metro 1's are) lead to The Cloudtop 1's old gate at the bottom of the cloud, which led to The Mountains 1. Its new
  north gate goes to The Cloudtop 2, and The Cloudtop 2's north gate to The Cloudtop 3, a dead end. The Mountains 1
  has no gate up. Travel between The Mountains 1 and The Cloudtop 1 is still taken (`OLD_WAYS`), for a room whose
  deploy lags Convex's.
- **Mini bosses**: the Big Sky Ray on 2 and the Big Thunderhead on 3. The Big Thunderhead has a star of its own (six
  bolts at 2.6 and 4.4, a mark of 0.9): grown as the others are, its inner bolts had no room between them.
- **Quests**: three a map, chained on their own map. The five old ids keep their names, and each asks for its old count
  of the two kinds on its new map: Counting sheep, Head in the clouds and Silver lining on 2 (lambs and rays), Storm in a
  teacup and Steal their thunder on 3 (rays and thunderheads). New: Jelly legs, Walking on air and Cloud nine on 1, Eye
  of the storm on 3. Each pays 1 coin, 9 in all (the five paid 2 each, 10). A quest that was ready still is, and one
  half done keeps the kills of the two kinds left; only kills on its new map count, and it is claimed there.

  | Quest | Map | Kills | EXP before | EXP now |
  | --- | --- | --- | --- | --- |
  | Jelly legs | 1 | 5 jellies, 10 lambs | | 196,965 |
  | Walking on air | 1 | 10, 20 | | 236,355 |
  | Cloud nine | 1 | 16, 32 | | 283,625 |
  | Counting sheep | 2 | 10 lambs, 6 rays | 214,690 | 214,690 |
  | Head in the clouds | 2 | 18, 12 | 257,630 | 257,630 |
  | Silver lining | 2 | 24, 16 | 309,155 | 309,155 |
  | Storm in a teacup | 3 | 18 rays, 9 thunderheads | 370,985 | 255,075 |
  | Steal their thunder | 3 | 22, 11 | 445,180 | 306,085 |
  | Eye of the storm | 3 | 32, 16 | | 367,305 |

  Storm in a teacup and Steal their thunder pay less: they are now the first two on their map's ladder, and ask for
  half the kills (no lambs).
- **Pace** (`plainsPace.test.ts`, each a branch): against the main road, The Cloudtop 1 is 99.6%, 99.2% and 99.2% at
  Lv. 70 to 72, The Cloudtop 2 97%, 97% and 107% at 71 to 73, The Cloudtop 3 96% and 98% at 73 and 74.
- **World map**: the three clouds float in a row in the sea under The Caverns' panel (`SPOTS`), The Cloudtop 1 in the
  east, joined by puffs of cloud, with "The Cloudtop" under them. A stair of cloud comes down from below The Metro 3's
  name in its panel to The Cloudtop 1 (`cloudStairOf`); the one up from The Mountains 1 is gone, and so are the two
  small clouds that stood where the bank is.
- **Pictures**: `plains-cloudtop-art.mjs` draws all three fields from their layouts; The Cloudtop 3's sky is a little
  darker. The shared bake (`plains-light.mjs`) changed The Cloudtop 1 (its new gate), The Mountains 1 (no gate glow),
  The Metro 3 (the stairs' glow) and the two new fields; the mood bake added the two to `cloudAfterglow`. Four new files
  in an update: 870 on iOS and 873 on Android, of 975.
- **Older apps**: rounds stay as they were, as a new gate has never raised one. On The Metro 3 a released app doesn't
  draw the stairs and stands on them for nothing, as at the Terraces' gates. On The Cloudtop 1 the gate it calls "The
  Mountains 1" takes it down to The Metro 3, which it knows, and the north gate is nowhere for it. On The Mountains 1
  it still draws the old gate, and standing on it goes nowhere (`olderApp.test.ts`). It doesn't say `cloudtops` when it
  joins, so Convex puts it in The Garden if its saved place, a poke or where it still is would be The Cloudtop 2 or 3,
  and a friend there shows as "Elsewhere". It shows the five old quests with their old goals on The Cloudtop 1's signpost, but
  none of them moves on for it until it updates: they count kills and are claimed only on The Cloudtop 2 and 3, which
  it can't reach.
- **Schema**: none. `join` takes an optional `cloudtops`.
- **Checks**: `plains-cloudtop` (web) walks a Lv. 74 Warrior from The Metro 3 up through The Cloudtop 1 to 3, sees each
  map's two kinds and mini boss, strikes a thunderhead, and walks back down. `plains-cloudtop` (iOS) photographs each map
  with its own seeded fighter. `plains-metro-3` sees the stairs, `plains-mountains` that the gate up is gone,
  `plains-light` lights the new fields and mini bosses, `plains-quest-maps` lists them from The Cloudtop 3 down.

## The Garden's light as built (30 Dec 2026, `feat/garden-light`)

- **One sun**, at the front right, as the props were already shaded: shadows fall to the back left. `worldGround.mjs` paints
  them into `garden.jpg` from `gardenLayout.ts`, which the game draws the same hedges, trees and stones from.
- **The distance** (tree line, two hills, sky) is painted by screen row, above `SKYLINE`, as the camera never sees a horizon.
- **The trees** are The Plains' round tree, mirrored to face this sun: one picture each, where there were 13 shapes. The
  pond is painted too. The hedges are the same quads with `leaves.png` over their colour (flat on Android).
- **Everyone's shadow in the World** is `sun-shade.png` turned round (`GroundShade.tsx`). A walk moves it and doesn't draw it
  again.
- **The Backyard** is painted the same way (`OUTDOORS`, 30 Dec, `feat/backyard-light`), with the same trees. The coop's and the
  barn's shadows are drawn, as not everyone has them.

## Shadows as built (30 Dec 2026, `feat/plains-shadows`)

Daniel, 30 Dec: "lighting/design to be more realistic".

- **One sun.** It is in the upper left on every outdoor map, so every shadow falls to the lower right. How long, how dark
  and what colour is `SUNS` in `scripts/lib/shadowArt.mjs`, one line a map: short on The Beach 1, long in the evening.
- **Painted in the ground, so they cost nothing to draw.** A tree's shadow is its trunk's streak from the foot, then its
  crown as far along as the tree is tall (`CROWNS`): clumps of leaves with gaps for the sun, a pine's tiers, a palm's
  fronds. It is sharp by the trunk and softer further out. Walls throw one as tall as `WALLS` says; water throws none. Shadows that meet don't
  get darker. A tree's size is in `treeSize.ts` for both the game and the bake.
- **Indoors** (The Caverns, The Metro, the dungeons) there is no sun: the floor darkens along the walls, and people and
  monsters keep the round shade under them (`foot-shade.png`).
- **People, keepers, signposts and monsters** outdoors have `sun-shade.png` (`FootShade.tsx`): darkest where they touch the
  ground, soft to the lower right. One picture each, as before. A leaping Warrior's stays on the ground.

## Ground, haze and water as built (30 Dec 2026, `feat/plains-ground`)

- **No stripes.** The painted fields have two flat colours in bands. `paintGround` in `scripts/lib/groundArt.mjs` finds the
  two, brings each row to their mean, and lays warm and cool patches, a fine grain, and blades, ripples or drifts over
  it (`GROUNDS`, one entry an area). It goes by colour: paths, walls and water keep theirs, but for a pixel that is nearly
  the ground's own. The Cloudtop has no bands and isn't touched.
- **Haze.** `plains-mood.mjs` thickens the air round the line where the ground ends (`veil`), in the look's own `air`.
- **Water.** Ponds (`PONDS`) are dark under the near bank, lighter where they show the sky, with glints; so is the sea.
- Everything is in the pictures that were there already: no new file, nothing more to draw.

## Weapons 10% apart (31 Dec 2026, `feat/plains-weapon-ten-percent`)

Daniel, 31 Dec: "make weapon damage not 15% increase but 10% increase". The 15% is the 16% of 24 Dec.

- **The weapons** (`GEAR`, all four classes alike): Lv. 20 30-37 (34-41 from 24 Dec), Lv. 30 39-47 (48-57), Lv. 40 51-60
  (68-79), Lv. 50 66-76 (94-108), Lv. 60 84-95 (128-144), Lv. 70 106-118 (170-190). In the same hands each hits 10%
  harder than the tier before; each tier is one wider than the last, as before 24 Dec. Every one is a little under the
  weapon of its level before 24 Dec (33-40 to 108-120), which stepped 14% down to 8%. Up to Lv. 10, and every price, as they were.
- **Monsters' HP and hits** are as they were (`WEAPONS_BEFORE`). Dungeon monsters' HP follows the weapon of the run's level
  (`dungeonHp`), so a dungeon takes as many hits as it did.
- **EXP** (`killExpShare`) moves by 35% of what the weapons changed a fight against those before 24 Dec. These are softer,
  so a monster from Lv. 20 gives 0.3% to 1.8% more than its `monsterExp`, where it gave 0.5% to 7% less. Quests and the
  claim ceiling are as they were; the ceiling reads the higher EXP.
- **Longer fights**, the average class on basic attacks (a hit times the tree's power, as `plainsDamageCurve.test.ts`
  counts), with the best weapon of the level, against the toughest regular monster at or below it:

  | Lv. | Monster | Hits, from 24 Dec | Hits now | Longer |
  | --- | --- | --- | --- | --- |
  | 10 | Pinecone | 4.5 | 4.5 | 0% |
  | 20 | Deer | 6.1 | 6.4 | 6% |
  | 30 | Mummy | 7.0 | 7.7 | 9% |
  | 40 | Tile gecko | 6.4 | 7.2 | 14% |
  | 50 | Tumbleweed | 5.9 | 6.9 | 18% |
  | 60 | Quartz tortoise | 6.7 | 8.2 | 23% |
  | 75 | Fuse sprite | 7.0 | 8.8 | 26% |

  Every level from 11 to 75 stays at 5 to 10 hits on average, but Lv. 26 and 27 at 10.5.
- **Bosses**, alone at the boss's level on basic attacks that all land, seconds (a party of one of each class in brackets):

  | Boss | Lv. | From 24 Dec | Now |
  | --- | --- | --- | --- |
  | Giant Snail | 10 | 26 (6) | 26 (6) |
  | Giant Monkey | 19 | 89 (20) | 89 (20) |
  | Giant Bull | 28 | 75 (17) | 79 (18) |
  | Golem King | 36 | 57 (13) | 61 (14) |
  | Paper Dragon | 43 | 46 (10.5) | 52 (12) |
  | Great Yeti | 48 | 43 (10) | 48 (11) |
  | Sand Wyrm | 63 | 44 (10) | 53 (12) |
  | Crystal Spider | 66 | 44 (10) | 54 (12) |
  | Runaway Engine | 76 | 37 (8) | 46 (10.5) |

  Mini bosses are 5% to 27% longer; The Terraces' take 29 s alone, past the 20 to 30 s they were made for.
- **The pace model** (`plainsPace.test.ts`): Lv. 20 to 75 alone takes 34.6 hours, 32.7 with the weapons of 24 Dec (6% longer).
  A new weapon's level is now 1% to 7% quicker than the one before (Lv. 30 and 60 1%).
- **Older apps** show the old weapon numbers in the shop and the Bag until they update. The room works out every hit,
  HP bar and EXP, so those are right on every phone.

## Guests: a monster for every level a map recommends, as built (31 Dec 2026, `feat/plains-every-level`)

Daniel, 31 Dec 2026: "add more monsters that are every level for the different maps". Each regular map's range (its
`recommended`, on its sign) should have an ordinary monster of each level in it. This first PR fills the gaps that an
existing monster of the same level suits, from a nearby map, with no new pictures. New monsters for the rest follow.

| Map | Range | Guest, level | From |
| --- | --- | --- | --- |
| The Plains 1 | 1-3 | blue snail, 3 | The Plains 2 |
| The Plains 3 | 6-9 | hedgehog, 6; mushroom, 9 | The Plains 2; The Forest 1 |
| The Forest 1 | 9-12 | horned mushroom, 12 | The Forest 2 |
| The Forest 2 | 12-15 | ribboned pig, 15 | The Beach 2 |
| The Forest 3 | 15-18 | ribboned pig, 15 | The Beach 2 |
| The Highlands 1 | 18-21 | snake, 18 | The Forest 3 |
| The Ruins 1 | 23-27 | cairn, 27 | The Highlands 3 |
| The Ruins 2 | 27-31 | cairn, 27 | The Highlands 3 |
| The Ruins 3 | 31-35 | gargoyle, 31 | The Ruins 2 |
| The Mountains 2 | 39-43 | snow penguin, 43 | The Mountains 3 |
| The Desert 1 | 47-52 | mole, 51 | The Caverns 2 |
| The Desert 3 | 57-62 | boulder bug, 58; quartz tortoise, 59 | The Caverns 3 and 4; The Caverns 3 |
| The Caverns 2 | 50-55 | sand worm, 52 | The Desert |
| The Metro 1 | 65-67 | stalagmite, 65 | The Caverns 4 |
| The Metro 2 | 67-70 | pigeon, 67 | The Metro 1 |

- **Left out on purpose**: a hawk on The Ruins 1 (Lv. 23) would need the bold circle The Mountains 2 has, since plain red
  is lost on that ground, and Daniel chose plain red for birds; the suitcase mimic on The Metro 3 (Lv. 73) has a move an
  app before The Metro 4's round can't draw, and The Metro 3's round can't go up without turning away today's apps.
  Neither has another monster of its level. Every other gap has none that suits the place (a crab in The Forest 2, a bat
  on the sunny Highlands, the Terraces' paper creatures in the snow): `plainsNewMonsters.test.ts` lists them, and new
  monsters take them off that list.
- **`guests`** on a map (`MapSpec.guests`) names the kinds it lists that live elsewhere. `firstKinds` leaves them out
  with the monster sets, so `questKillExp`, and so every quest's EXP, is what it was, and no quest asks for a guest. Each
  guest is listed once, beside the map's own kinds at their old weights doubled where the list was short (The Highlands 1
  is 4 deer, 2 boars and a snake).
- **For one person**: #1283's rule (the kinds' least added up and three more) counts each guest's one place, so each guest
  adds one: The Plains 1 7 (main 6), The Plains 3 10 (8), The Forest 1 9 (8), The Forest 2 8 (7), The Forest 3 9 (8), The
  Highlands 1 8 (7), The Ruins 1 8 (7), The Ruins 2 10 (9), The Ruins 3 9 (8), The Mountains 2 8 (7), The Desert 1 9 (9),
  The Desert 3 10 (8), The Caverns 2 11 (10), The Metro 2 9 (8). The Metro 1 keeps an `alone` of 8 (main's 7 and one for
  the stalagmite); every other `alone` this branch had is gone.
- **The places for the kind nearest your level go to the map's own kinds** (`nearestKinds` leaves guests out unless they
  are all a phone can see). A guest keeps its one place. Dealt to guests as well, a guest at your level took three places
  from a quest's monster: one person's quests came out 2 to 3 times as long on The Highlands 1, The Ruins 2 and 3, The
  Desert 3 and The Metro 1 and 2. Dealing the first spare place to a guest and the rest to the map's own still made The
  Metro 2's 52% longer.
- **Shared with a quest's kind** (the coordinator, 31 Dec 2026): when the kind nearest a person is one no quest on the
  map asks for, and a quest's kind is within a level of them, the spare places go to the two by turns, the quest's kind
  first (`turnsFor`); of two quest kinds equally near, the one the map lists most (a quest asks for twice as many of
  it). Otherwise all go to the nearest, as #1283 made it. Alone on The Highlands 3 at Lv. 25 that is 4
  bulls and 2 haggises (it was 2 and 4), on The Ruins 2 at Lv. 29 4 mummies and 2 scarabs (2 and 4), on The Plains 2 at
  Lv. 4 4 blue snails, 2 red snails and 2 ladybugs (2, 2 and 4). Without it, a new monster between two quest monsters'
  levels took all three places: one person's Highlands 1 quests at Lv. 20, beside #1287's bagpipe, ran 2.6 times as long.
- **Quests**: unchanged, as are their EXP and coins. Minutes to finish, one person beating whatever is near (the slowest
  way), against main at every level of each map's band: at most 12% longer on The Forest 3, The Highlands 1 and 3, The
  Ruins 2 and 3, The Caverns 2 and 3 and The Metro 1 and 2; up to 20% on The Forest 1 and 2, The Ruins 1 and The Mountains
  2; 24% on The Plains 1; 29% on The Desert 3 and 31% on The Plains 3 at Lv. 6 (two guests each, whose own kills are the
  extra). The sharing makes some levels quicker than main: The Plains 2, The Highlands 2, The Mountains 3, The Terraces 3
  and 4 and The Metro 1 by up to a third, The Mountains 3 by half at Lv. 45.
- **Prices and drops**: the gargoyle's stone horn is 2 coins (was 1), priced by The Ruins 3 as the mummy's linen wrap
  is. A guest drops the gear of its own level, so The Plains 1 can drop the Lv. 3 and 6 gear a blue snail drops on The
  Plains 2; Convex takes it (`mapGearDrops`).
- **Light**: a lit body for each guest in its new map's look, baked by `scripts/plains-mood.mjs`: 8 new files
  (`golden-mushroom`, `forest-ribboned-pig`, `highlands-snake`, `ruins-cairn`, `alpine-snow-penguin`, `desert-mole`,
  `desert3-boulder-bug`, `desert3-quartz-tortoise`); the existing ones came out the same. The Caverns and The Metro
  aren't painted, so their guests need none.
- **Pace** (`plainsPace.test.ts`, on main's weapons from #1282): with the guests on the lists, Lv. 31, the first on The
  Ruins 3, is 5.1% quicker than Lv. 30 (`NEW_MAP_QUICKER` 6%, was 5%); Lv. 23, the first on The Ruins 1, takes 12.1%
  longer than Lv. 22 (the Ruins test allows 12.5%, was 12%); Lv. 60's weapon is 0.3% quicker than Lv. 59 on The Desert 3
  (the test allows 0.3%, was 0.5%). Hours a band: Lv. 20 to 30 3.7 (3.6), Lv. 40 to 50 5.5 (5.6).
- **Older apps**: every guest is a kind they already draw, of a set they know or one the room already hides from them, so
  nothing changes for them but the monsters they meet. They draw a guest unlit on its new map.
- **Checks**: `plainsNewMonsters.test.ts` (each guest's rules, and the gaps left); the `plains-metro`, `plains-metro-2`
  and `plains-caverns-deep` web checks allow the guests.

## Lv. 20, 28 and 32 as built (31 Dec 2026, `feat/plains-monsters-20-28-32`)

The first of the new monsters for the levels no ordinary monster had anywhere (after the guests of
`feat/plains-every-level`). Lv. 44, 48, 60 and 64 follow.

| Monster | Lv. | Map | HP (listed, in play) | Touch | EXP | Spoil (1 in 40) | Walk | Move |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Bagpipe | 20 | The Highlands 1 | 510, 1,969 | 46-53 | 65 | Pipe reed, 1 coin | `wheeze` | `breath`, 54-61 |
| Canopic jar | 28 | The Ruins 2 | 1,055, 4,400 | 61-70 | 114 | Painted shard, 1 coin | `rattle` | `star`, 28-32 |
| Jackal | 32 | The Ruins 3 | 1,240, 5,273 | 68-78 | 151 | Gold collar, 2 coins | `lope` | `charge`, 78-88 |

EXP is before `killExpShare`, as in `monsterExp`.

- **Numbers**: each between the ordinary monsters a level below and above it on HP (listed and in play), touch and EXP:
  the bagpipe between the deer and the boar, the canopic jar between the cairn and the scarab, the jackal between the
  gargoyle and the asp. Spoils at their neighbours' chance, priced by their map. None chases faster than its faster
  neighbour. Each move hits within the moves of the monsters either side: the bagpipe's drone between the snake's lunge
  and the boar's charge, the jar's sand between the cairn's pebbles and the scarab's charge, the jackal's charge between
  the gargoyle's leap and the asp's lunge.
- **Moves**: existing kinds, none that another ordinary monster on its map has (The Highlands 1: the boar charges and the
  snake lunges; The Ruins 2: throw, breath, charge, leap and barrage; The Ruins 3: breath, slam, lunge and leap). The
  bagpipe puffs up for 0.85 s and blasts a cone 2.8 long in front of it, with a little knockback and no chill. The canopic
  jar winds up for 1 s, then its sand lands in rings at 1.4 and 2.6 along four lines, the first toward you. The jackal
  crouches for 0.9 s and runs at you along a lane, 1 past where you stood, from 2 to 4.5 off. Walking aside as the mark
  shows dodges each (tested).
- **Walks**, each new: the bagpipe waddles without stopping, swaying side to side with its bag puffing a little; the jar
  hops twice, tipping one way then the other, then rattles in place; the jackal lopes in three low bounds, leaning
  forward (`tiltsForward`), then stands. Each averages its own speed.
- **Where**: each listed once beside its map's kinds. For one person #1283's rule counts each one's place: The Highlands 1
  holds 9 (main 7), The Ruins 2 11 (9) and The Ruins 3 10 (8). Each is one of the map's own kinds, so a lone fighter at
  its level gets spare places, shared with a quest's kind a level away (Lv. 20: 4 deer, 2 boars and 2 bagpipes). Quests,
  one person beating whatever is near, against main at every level of the band: The Highlands 1 24% to 27% longer, The
  Ruins 2 20% to 28%, The Ruins 3 23% to 26%.
- **Older apps**: set 8 (`MONSTER_SET` 8). A phone on set 7 or less sees none of the three and keeps a full room of the
  kinds it knows.
- **Art**: Gemini (Neon, through agy, the tools in `~/.local/share/plains-art-tools/`) drew each monster, its beaten
  pose and its spoil in the style of the haggis, scarab and gargoyle, on a flat background keyed out. The lit bodies are
  baked by `scripts/plains-mood.mjs` (`highlandMorning`, `dustyEvening`): 12 new files in all, and the existing lit
  pictures came out the same. Fable critiqued a contact sheet of each on its map at game size: the jackal, tan on tan sand
  and puppy-like, became a lean black Anubis jackal; the canopic jar got cooler shading, wider bands and a few bold glyphs
  so it stands off the sandstone; the bagpipe got a bigger face, and its tartan went red (green was lost on the moor);
  the beaten bagpipe went flat and the beaten jar's lid got bigger; the reed, the collar (now a broad pectoral collar)
  and the shard were drawn again so each reads as itself. The first beaten jackal had floppy brown ears and was drawn
  again on model.
- **Pace** (`plainsPace.test.ts`): with the canopic jar on The Ruins 2, Lv. 30 there takes a little longer, so Lv. 31,
  the first on The Ruins 3, is 3.7% quicker than Lv. 30; `NEW_MAP_QUICKER` allows 4% at Lv. 31, as it does for the first
  level of The Mountains 2, The Desert 1 and 2 and The Metro 4.
- **Checks**: `shared/plainsNewMonsters.test.ts` (the table and set 8); the `plains-monster-crowds` iPhone check opens
  the crowd bench with each map's own kinds (`e2e-plains-dark?scene=bench-spells-<map>`) on The Highlands 1, The Ruins 2
  and The Ruins 3 and takes a screenshot of each, so every new walk runs on an iPhone.

## Packed monster pictures as built (31 Dec 2026, `feat/plains-packed-art`)

An update holds at most 1,000 files (CI stops at 975), and every level of every map wants about thirty more monsters.
A new monster's standing picture, beaten picture and spoil now share one sheet, `<monster>-sheet.png`: standing at
0, beaten at 288 and the spoil at 576, on 736 by 256 (`PACKED` in `litSheets.ts`). A monster costs 1 file and its lit
bodies, not 3 and its lit bodies.

- **Drawing**: `ArtImage` draws a file as before, or a cell as a clipping view round the whole sheet, laid at a
  percentage size and moved by a percentage (`PART_STYLES`), the same move the lit sheets make. Every place a monster's
  or a spoil's picture is drawn takes either: the dropped spoil, the bag and shop tiles, the quest card, the corpse,
  thrown spoils, the archer's hawk and the native silhouette tint; `MonsterArt` keeps its own animated branch, and the
  web's silhouette cuts its mask the same way (`partMask`).
- **Older kinds** keep their own files. Released apps never load a new kind's art: they don't know it, and the room
  hides it from them.
- **Baking**: `scripts/plains-mood.mjs` reads a packed monster's cells from its sheet; the lit pictures came out the same.
- **First packed**: the bagpipe, the canopic jar and the jackal (9 pictures, 3 sheets).
- **Checks**: `mapMoods.test.ts` (sheet sizes, cell styles and masks); the `plains-packed-art` web check (unlit cells
  clipped at the sheet's scale, lit maps on their lit bodies, a dropped spoil's cell); `plains-monster-crowds` on
  iPhone (an unlit map and a dropped spoil); the Outpost buyer's first seeded spoil is a gold collar, so `plains-outpost`
  shows and sells a packed spoil.

## Lv. 44 and 48 as built (31 Dec 2026, `feat/plains-monsters-44-48`)

Two more of the levels no ordinary monster had anywhere, both packed (one sheet each, `PACKED`). Lv. 60 and 64 follow.

| Monster | Lv. | Maps | HP (listed, in play) | Touch | EXP | Spoil (1 in 40) | Walk | Move |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Snow fox | 44 | The Mountains 3 | 3,080, 14,589 | 93-104 | 353 | Frost tuft, 2 coins | `pounce` | `lunge`, 104-116 |
| Antlion | 48 | The Desert 1 (The Caverns 1 as a guest) | 4,250, 20,926 | 101-114 | 468 | Antlion jaw, 2 coins | `dig` | `breath`, 96-108 |

EXP is before `killExpShare`, as in `monsterExp`.

- **Numbers**: between the snow penguin and the snowman for the snow fox, the scorpion and the tumbleweed for the antlion
  (the glow-worm, at Lv. 49, has the scorpion's HP), on HP listed and in play, touch and EXP. Spoils at their neighbours'
  chance; both maps price at 2 coins. Neither chases faster than its faster neighbour. Moves within their neighbours':
  the fox's lunge between the snowman's snowballs and the penguin's slide, the antlion's sand between the glow-worm's
  throw and the tumbleweed's roll.
- **Moves**: existing kinds, none that another ordinary monster on any of its maps has (The Mountains 3: dive, slam, slide
  and snowballs; The Desert 1: burrows and a roll, the scorpion's sting is a poison, not a move; The Caverns 1: the
  glow-worm's throw). The fox crouches for 0.85 s and lunges 3 at you. The antlion flicks a cone of sand 2.8 long in front
  of it after 0.9 s. Walking aside as the mark shows dodges each (tested).
- **Walks**, each new: the fox pounces in two springs, leaning into each (`tiltsForward`), then stands; the antlion digs
  along in three short shuffles, rocking from side to side, with no lift. Each averages its own speed.
- **The antlion is a guest in The Caverns 1** (its own kind only in The Desert 1). As one of the map's own kinds it took
  the spare places at Lv. 48 and made the glow-worm quests up to 50% slower alone; as a guest it keeps one place, and
  the map lists three glow-worms to it so its share is one at every level. Those quests are now 20% slower than before
  at every level, the antlion's one place of six. The rule from here on: a new monster is one of a map's own kinds only
  where its quests stay within about 30%, otherwise a guest there. `plainsNewMonsters.test.ts` keeps its `also` list
  for a new monster that is a map's own kind on two maps.
- **Older apps**: set 9 (`MONSTER_SET` 9).
- **Art**: Gemini (Neon, through agy) drew each and Fable critiqued the contact sheet: the fox's outline was too thin and
  it washed out on unlit snow, so it got a heavier outline and blue-grey shading; the antlion was a tan lump on the sand,
  so it became rust-brown with big dark pincers, standing on a thin crescent of sand instead of a mound; the beaten
  antlion now lies on its back; the frost tuft lost its hair tie and the antlion jaw became a slim hooked pincer. Lit
  bodies: `snow-fox-body` (`snowyDusk`) and `desert-antlion-body`; The Caverns 1 isn't painted.
- **Files**: 4 (2 sheets, 2 lit bodies).

## Lv. 60 and 64 as built (31 Dec 2026, `feat/plains-monsters-60-64`)

The last two levels no ordinary monster had anywhere, both packed. Every level from 9 to 75 now has one on some map.

| Monster | Lv. | Maps | HP (listed, in play) | Touch | EXP | Spoil (1 in 40) | Walk | Move |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Pangolin | 60 | The Caverns 3, The Caverns 4 | 11,300, 55,344 | 125-140 | 1,093 | Pangolin scale, 2 coins | `sniff` | `fan`, 140-157 |
| Cave toad | 64 | The Caverns 4 | 15,000, 74,809 | 130-146 | 1,450 | Toad spawn, 2 coins | `flop` | `breath`, 145-160 |

EXP is before `killExpShare`, as in `monsterExp`.

- **Numbers**: between the quartz tortoise and the cave wisp for the pangolin, the spiderling and the stalagmite for the
  cave toad, on HP listed and in play, touch and EXP. Spoils at their neighbours' chance and price. Neither chases faster
  than its faster neighbour; their moves hit within their neighbours'.
- **Moves**: existing kinds that no other ordinary monster on their maps has (The Caverns 3: the crab's lunge, the boulder
  bug's charge, the tortoise's star; The Caverns 4: charge, throw, the spiderling's lunge and web, the stalagmite's leap).
  The pangolin flicks three scales in a fan 5 long after 0.9 s, as the tile gecko does on The Terraces; the cave toad
  croaks a cone 3 long in front of it after 1 s. Walking aside as the mark shows dodges each (tested).
- **Walks**, each new: the pangolin walks, then stops to dip its snout (`sniff`, leaning forward); the cave toad sits,
  then flops forward in one big slow hop (`flop`, leaning into it). Each averages its own speed.
- **Where they live**: by the rule of thumb from The Caverns 1 (a map's own kind only where its quests stay within about
  30% of main, otherwise a guest), both are own kinds. Quests alone are 11% to 13% slower on The Caverns 3 and 19% to
  21% on The Caverns 4. The pangolin is not on The Desert 3, though Lv. 60 is a gap there: as its own kind the vulture
  quests were up to three times as long, and as a third guest beside the boulder bug and quartz tortoise still 38% to
  45%. The Desert 3's Lv. 60 and 61 stay open.
- **Older apps**: set 10 (`MONSTER_SET` 10).
- **Art**: Gemini (Neon, through agy) drew each and Fable critiqued the contact sheet: the toad was navy on a navy
  outline and sank into the cave floor, so it became a mid violet with the usual slate outline; its beaten pose became
  belly up with light crosses for eyes and its spots showing; the toad spawn's ringed dots read as eyeballs, so they
  became plain dots in clear aqua jelly; the pangolin scale looked like a chestnut, then a seed, and became a smooth
  rounded plate.
- **Light**: The Caverns aren't painted, so no lit bodies.
- **Files**: 2 (2 sheets).

## Lv. 24, 39 and 50 as built (31 Dec 2026, `feat/plains-monsters-24-39-50`)

Three of the six levels missing on two maps each, packed.

| Monster | Lv. | Maps | HP (listed, in play) | Touch | EXP | Spoil (1 in 40) | Walk | Move |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Wildcat | 24 | The Highlands 2, The Highlands 3 | 690, 2,750 | 54-61 | 86 | Wool ball, 1 coin | `stalk` | `lunge`, 62-70 |
| Marmot | 39 | The Mountains 1 (The Mountains 2 as a guest) | 2,150, 10,038 | 83-94 | 248 | Edelweiss, 2 coins | `scamper` | `burrow`, 98-110 |
| Firefly | 50 | The Caverns 2, as a guest only | 4,300, 20,681 | 105-118 | 539 | Wing case, 2 coins | `crawl` | `star`, 100-113 |

EXP is before `killExpShare`, as in `monsterExp`.

- **Numbers**: between the hawk and the haggis, the wolf and the eagle, the glow-worm and the mole, on HP listed and in
  play, touch and EXP. Spoils at their neighbours' chance and price. None chases faster than its faster neighbour; the
  marmot and firefly are slower than the wolf, as every Mountains monster is. The wildcat has the bat's HP (the other
  Lv. 24): at 575 it made Lv. 22 on The Highlands 2 quicker and so Lv. 23 13.6% longer than Lv. 22, over the pace
  test's 13%; at 690 it passes.
- **Moves**: existing kinds no other ordinary monster on their maps has. The wildcat crouches for 0.8 s and lunges 3
  at you; the marmot dives into the ground and comes up under you (a ring where you stand) after 1 s, as the mole does in
  The Caverns; the firefly flashes six sparks out in two rings after 1 s, drawn as wisp embers. Walking aside as the
  mark shows dodges each (tested).
- **Walks**, each new: the wildcat creeps low, then darts (`stalk`, leaning into the dart); the marmot scampers twice,
  then sits up (`scamper`); the firefly crawls in three surges a step, its body rising a little with each (`crawl`).
  It glows (`glows`), so it shows in the dark like the glow-worm.
- **Where they live**, by the 30% rule: the wildcat is an own kind on both Highlands maps (quests alone at most 16%
  longer than main), the marmot on The Mountains 1 (at most 2%). On The Mountains 2 the marmot as an own kind made Lv. 40
  quests 163% longer (it took all the spare places: no quest kind is within a level of 40), so it is a guest there: 29% to
  32%, the snow penguin guest already accounting for 16% to 18%. The firefly was 60% at Lv. 50 as an own kind on The
  Caverns 2 and 75% on The Caverns 1; as a guest it is 16% to 20% on The Caverns 2 and still 40% on The Caverns 1 beside
  the antlion, so it only visits The Caverns 2 and The Caverns 1 keeps its Lv. 50 gap. `plainsNewMonsters.test.ts` takes
  `guestOnly` for a new monster that lives nowhere as an own kind.
- **Older apps**: set 11 (`MONSTER_SET` 11).
- **Art**: Gemini (Neon, through agy) drew each and Fable critiqued the contact sheet: the beaten wildcat lay like a
  resting loaf and now flops on its side, tongue out; the firefly's black head and legs vanished into the cave floor, so
  they became slate blue with a pale rim, and it is drawn 15% larger; the beaten firefly became belly up with light
  crosses for eyes; the edelweiss got the monsters' dark outline; the wing case lost its bean shape for ridges and a
  pointed tip.
- **Light**: lit bodies `highlands-wildcat-body` and `alpine-marmot-body`; The Caverns aren't painted.
- **Files**: 5 (3 sheets, 2 lit bodies).

## Every map in its range, and quests that climb it (31 Dec 2026, `feat/plains-quests-climb`)

Daniel, 31 Dec 2026: "obviously the monsters will stay in the range of the area", then, of the twelve that weren't:
"move them out and put them in the appropriate areas and update the quests so that it includes the new monsters in
increments".

- **In range, no exceptions**: no regular map lists a kind outside its recommended levels (`plainsNewMonsters.test.ts`).
  The twelve that sat a level or more below their map left it; each already lived on the map before, whose range holds
  it: the red snail (The Plains 3, now The Plains 2), the hawk (The Highlands 3, 2), the skeleton (The Ruins 2, 1), the
  mummy (The Ruins 3, 2), the wolf (The Mountains 2, 1), the eagle (The Mountains 3, 2), the sand worm (The Desert 3,
  1 and 2), the glow-worm (The Caverns 2, 1), the pale newt (The Caverns 3, 2), the boulder bug (The Caverns 4, 3 and
  The Desert 3), the tunnel rat (The Metro 2, 1) and the rust centipede (The Metro 4, 3). Each map's list was redone so
  its lowest kinds are the most common, as before.
- **The Big Wolf stays on The Mountains 2** (minis, bosses, drains and dungeons are as they were). A mini boss kill is
  claimed as its monster, so Convex now takes a map's mini's plain kind as one of its kills (`killsByOf`): without that
  a Big Wolf's EXP and drops would have been refused there.
- **No guests**: every chain now asks for every kind its map lists, so `guests`, the turns between a quest's kind and the
  nearest one, and `firstKinds` are gone. The spare places all go to the kind nearest each person's level. Alone, that
  kind has at least 3 places and the most of any at every level of every map (`plainsSpawnKinds.test.ts`). A map lists
  at least as many spare places as it has kinds less one (still 3 on maps of up to four kinds), so the five-kind maps
  keep the quests' kinds in reach: The Desert 1, The Ruins 2 and The Caverns 2 and 4 hold 14 alone.
- **Quests climb**: each chain's first asks for the map's lowest two or three kinds, the last for its highest, two or
  three kinds a quest, every kind at least once. Each quest keeps its total (15, 30, 48, then 54 and 66), its coins and,
  its EXP but on The Highlands 3 and The Ruins 2 and 3, which pay up to 8% more, their monsters being higher:
  `questKillExp` averages the map's own list, and `QUEST_KILL_EXP_BEFORE` keeps the old figure for the seven maps
  whose lists moved it a little (The Forest 1, The Highlands 2, The Ruins 1, The Mountains 1 and 2, The Terraces 3 and
  4). A quest's counts follow the shares a lone player at
  its level meets, so it takes no more than 14% longer than today's at the level it is for (most are quicker). The
  Beach, The Terraces 1 and 2 and The Cloudtop 2 and 3 keep their quests. Titles that no longer fit were renamed, in the
  same voice (Pebble dash, Pot luck, Whistle-stop, Crab walk and so on); every id stays.
- **Taken before the change**: `QUEST_GOALS_BEFORE` keeps each changed quest's old goal. Kills saved toward it count
  toward the new goal in proportion (a quest half done is half done), so one met under the old goal is ready under the
  new and can be claimed. A save writes the new progress to `progress` (additive in the schema) and keeps `kills` and
  `killsBy` as an older app reads them, by the old goal and in step with the new, full only once the new goal is met: an
  older app shows its own goal, fills it as the new one fills, and claims when Convex will pay.
- **Old monsters count only for old cards** (`QuestState.oldGoal`): the app says it shows the saved goal when it accepts
  a quest (`showsSavedGoal`). A quest accepted by an older app, or saved before goals were, still gets credit for the
  monsters its card names, those its new goal still asks for too once their own count is full; any other quest needs the monsters it lists.
- **Each save keeps its goal** (`QuestState.goal`, additive in the schema): Convex writes the goal `progress` is
  measured against whenever it writes `progress`, on accept (`questAccepted`) and on every save that moves it. The app
  shows and counts a taken quest by its saved goal (`questTargetsOf`, `questGoal`, `questProgressText`, `questReady`,
  `questDefeated`), and by its bundled goal when the save has none, so an app from this release stays right when a later
  release changes a goal. When Convex meets a save whose goal is not today's, it carries the progress over in proportion
  by the saved goal, the same way as `QUEST_GOALS_BEFORE`, which now only covers saves and apps from before this
  release; kills of a kind the saved goal asked for and today's doesn't count by the same share. A quest not taken yet
  shows the bundled goal and takes today's on accept. A saved goal can name a monster this app doesn't know: those kinds
  show as one "other monsters" bar with a question mark (`questOthers`), counted from the saved progress, so the quest
  never looks ready before Convex would pay; with only unknown kinds left it reads "Beat 5 other monsters" and fills as
  saves come in.
- **Older apps that can't see a kind**: the room sends with each save the map's kinds that phone can't see
  (`Claim.unseen`, sent even when empty); a quest asking for one counts that save's other kills on the map toward it,
  after the kinds the phone can see. A save from a room older than this one has no `unseen` at all, so any kill on the
  quest's map fills what the new goal still needs: no phone stalls while Convex is new and the room old, or if the
  room's deploy fails.
- **Shares keep every kill**: a converted or mirrored count rounds each kind down and hands the rest out by the largest
  remainders, so the total is never under the share earned (and never full until the goal is met).
- **Who used to live here** (`LIVED_HERE`): for a room older than the move, the twelve stay kinds of their old map in a
  claim: their kills count (for EXP, and toward the quest by the same share as saved progress), and their gear stays
  eligible. It can go in the first release after this one, once no room from before it is running. Claimed quests show what was beaten by the goal they were claimed under (`questDefeated`).
- **Pace**: hours a band within 0.1 of before (3.8 for Lv. 30 to 40, 8.7 for Lv. 60 to 70). Lv. 31 is 11% quicker than
  Lv. 30 (was 6%): The Ruins 3 holds more. Lv. 60's weapon no longer quickens a level on The Desert 3 (0.6% slower than
  Lv. 59): its quick Lv. 52 sand worms left. The Forest 1 and 2 minis drop less (`drops` 0.85 and 0.7), so hunting them
  still adds under a third to an hour's spoils now their maps list more kinds. The mummy's linen wrap sells for 1 coin,
  the price of The Ruins 2's spoils, now that mummies left The Ruins 3.

| Map | Lv. | Kinds (Lv., how often listed) | Quests before | Quests after |
| --- | --- | --- | --- | --- |
| The Plains 1 | 1-3 | Green snail 1 x4, Sprout 2, Blue snail 3 | Snail trouble: 12 green snail; More snail trouble: 24 green snail; Snail season: 40 green snail | Snail trouble: 7 green snail, 3 sprout, 2 blue snail; More snail trouble: 5 green snail, 14 sprout, 5 blue snail; Snail season: 9 green snail, 9 sprout, 22 blue snail |
| The Plains 2 | 3-6 | Blue snail 3 x4, Ladybug 4 x2, Red snail 5 x2, Hedgehog 6 | Feeling blue: 12 blue snail; Still feeling blue: 20 blue snail, 10 red snail; Deep blue: 30 blue snail, 20 red snail | Feeling blue: 7 blue snail, 3 ladybug, 2 red snail; Red alert: 7 ladybug, 17 red snail, 6 hedgehog; Prickly customers: 11 ladybug, 11 red snail, 28 hedgehog |
| The Plains 3 | 6-9 | Hedgehog 6 x3, Stump 7 x3, Leaf pile 8 x2, Mushroom 9 | Stumped: 10 stump; Still stumped: 20 stump, 10 red snail; Stumped for good: 25 stump, 20 red snail | Hedge your bets: 6 hedgehog, 2 stump, 2 leaf pile; Raking it in: 7 stump, 17 leaf pile, 6 mushroom; Mushrooming: 10 stump, 10 leaf pile, 25 mushroom |
| The Forest 1 | 9-12 | Mushroom 9 x4, Pinecone 10 x2, Slime 11 x2, Horned mushroom 12 | Into the woods: 10 mushroom, 5 slime; Deeper into the woods: 20 mushroom, 10 slime; Lost in the woods: 32 mushroom, 16 slime | Into the woods: 9 mushroom, 3 pinecone, 3 slime; Deeper into the woods: 7 pinecone, 17 slime, 6 horned mushroom; Lost in the woods: 11 pinecone, 10 slime, 27 horned mushroom |
| The Forest 2 | 12-15 | Horned mushroom 12 x4, Blue slime 14 x2, Ribboned pig 15 | Horns and goo: 10 horned mushroom, 5 blue slime; More horns and goo: 20 horned mushroom, 10 blue slime; The dark woods: 32 horned mushroom, 16 blue slime | Horns and goo: 9 horned mushroom, 3 blue slime, 3 ribboned pig; More horns and goo: 7 horned mushroom, 17 blue slime, 6 ribboned pig; The dark woods: 11 horned mushroom, 10 blue slime, 27 ribboned pig |
| The Forest 3 | 15-18 | Ribboned pig 15 x3, Monkey 16 x3, Tree frog 17 x2, Snake 18 | Monkey business: 10 monkey, 5 snake; Snakes in the grass: 20 monkey, 10 snake; King of the jungle: 32 monkey, 16 snake | This little piggy: 9 ribboned pig, 3 monkey, 3 tree frog; Snakes in the grass: 7 monkey, 17 tree frog, 6 snake; King of the jungle: 11 monkey, 10 tree frog, 27 snake |
| The Beach 1 | 13-14 | Crab 13 x2, Pig 14 | Pinch and oink: 10 crab, 5 pig; Snip snap: 20 crab, 10 pig; Hog wash: 32 crab, 16 pig | Pinch and oink: 10 crab, 5 pig; Snip snap: 20 crab, 10 pig; Hog wash: 32 crab, 16 pig |
| The Beach 2 | 15-16 | Ribboned pig 15 x2, Lobster 16 | Pretty in pink: 10 ribboned pig, 5 lobster; Lobster pot: 20 ribboned pig, 10 lobster; Shore thing: 32 ribboned pig, 16 lobster | Pretty in pink: 10 ribboned pig, 5 lobster; Lobster pot: 20 ribboned pig, 10 lobster; Shore thing: 32 ribboned pig, 16 lobster |
| The Highlands 1 | 18-21 | Snake 18 x3, Deer 19 x3, Bagpipe 20 x2, Boar 21 x2 | Oh deer: 10 deer, 5 boar; Tusks and antlers: 20 deer, 10 boar; The hills are alive: 32 deer, 16 boar | Snake eyes: 9 snake, 3 deer, 3 bagpipe; Tusks and antlers: 7 deer, 17 bagpipe, 6 boar; The hills are alive: 11 deer, 10 bagpipe, 27 boar |
| The Highlands 2 | 21-24 | Boar 21 x4, Thistle 22 x2, Hawk 23 x2, Wildcat 24 | Boar hunt: 10 boar, 5 hawk; Hawkeye: 20 boar, 10 hawk; Eyes on the skies: 32 boar, 16 hawk | Boar hunt: 9 boar, 3 thistle, 3 hawk; Hawkeye: 7 thistle, 17 hawk, 6 wildcat; Wild at heart: 11 thistle, 10 hawk, 27 wildcat |
| The Highlands 3 | 24-27 | Wildcat 24 x3, Haggis 25 x3, Bull 26 x2, Cairn 27 | Seeing red: 10 hawk, 5 bull; By the horns: 20 hawk, 10 bull; Top of the world: 32 hawk, 16 bull | Seeing red: 9 wildcat, 3 haggis, 3 bull; By the horns: 7 haggis, 17 bull, 6 cairn; Top of the world: 11 haggis, 10 bull, 27 cairn |
| The Ruins 1 | 23-27 | Bat 24 x4, Skeleton 26 x2, Cairn 27 | Bats in the belfry: 10 bat, 5 skeleton; Bone dry: 20 bat, 10 skeleton; Skeleton crew: 32 bat, 16 skeleton; Things that go bump: 36 bat, 18 skeleton | Bats in the belfry: 9 bat, 3 skeleton, 3 cairn; Bone dry: 17 bat, 7 skeleton, 6 cairn; Skeleton crew: 11 bat, 27 skeleton, 10 cairn; Things that go bump: 12 bat, 12 skeleton, 30 cairn |
| The Ruins 2 | 27-31 | Cairn 27 x4, Canopic jar 28 x3, Scarab 29 x2, Mummy 30 x2, Gargoyle 31 | Under wraps: 10 skeleton, 5 mummy; Bare bones: 20 skeleton, 10 mummy; Curse of the tomb: 32 skeleton, 16 mummy; It's a wrap: 36 skeleton, 18 mummy | Pebble dash: 9 cairn, 3 canopic jar, 3 scarab; Pot luck: 18 canopic jar, 6 scarab, 6 mummy; Curse of the tomb: 10 canopic jar, 9 scarab, 29 mummy; Stony stare: 11 scarab, 11 mummy, 32 gargoyle |
| The Ruins 3 | 31-35 | Gargoyle 31 x3, Jackal 32 x3, Asp 33 x2, Stone golem 34 x2 | Set in stone: 10 mummy, 5 stone golem; Rock bottom: 20 mummy, 10 stone golem; Heart of stone: 32 mummy, 16 stone golem; Stone cold: 36 mummy, 18 stone golem | Set in stone: 9 gargoyle, 3 jackal, 3 asp; Rock bottom: 7 gargoyle, 17 jackal, 6 asp; Heart of stone: 11 jackal, 10 asp, 27 stone golem; Stone cold: 12 jackal, 12 asp, 30 stone golem |
| The Mountains 1 | 35-39 | Mountain goat 36 x4, Wolf 38 x2, Marmot 39 | Old goats: 10 mountain goat, 5 wolf; Cry wolf: 20 mountain goat, 10 wolf; Leader of the pack: 32 mountain goat, 16 wolf; Lone wolf: 36 mountain goat, 18 wolf | Old goats: 9 mountain goat, 3 wolf, 3 marmot; Cry wolf: 17 mountain goat, 7 wolf, 6 marmot; Leader of the pack: 11 mountain goat, 27 wolf, 10 marmot; Marmot mayhem: 12 mountain goat, 12 wolf, 30 marmot |
| The Mountains 2 | 39-43 | Marmot 39 x3, Eagle 42 x3, Snow penguin 43 x2 | Howl at the moon: 10 wolf, 5 eagle; Eagle-eyed: 20 wolf, 10 eagle; Birds of prey: 32 wolf, 16 eagle; Talons out: 36 wolf, 18 eagle | Whistle-stop: 9 marmot, 3 eagle, 3 snow penguin; Eagle-eyed: 17 marmot, 7 eagle, 6 snow penguin; Birds of prey: 11 marmot, 27 eagle, 10 snow penguin; Cold feet: 12 marmot, 12 eagle, 30 snow penguin |
| The Mountains 3 | 43-47 | Snow penguin 43 x3, Snow fox 44 x3, Snowman 45 x2, Yeti 46 x2 | Snow blind: 10 eagle, 5 yeti; Big foot: 20 eagle, 10 yeti; Peak season: 32 eagle, 16 yeti; Abominable: 36 eagle, 18 yeti | Snow blind: 9 snow penguin, 3 snow fox, 3 snowman; Fox trot: 7 snow penguin, 17 snow fox, 6 snowman; Peak season: 11 snow fox, 10 snowman, 27 yeti; Abominable: 12 snow fox, 12 snowman, 30 yeti |
| The Desert 1 | 47-52 | Scorpion 47 x4, Antlion 48 x2, Tumbleweed 50 x2, Mole 51, Sand worm 52 | Sting operation: 10 scorpion, 5 sand worm; Shifting sands: 20 scorpion, 10 sand worm; A sting in the tail: 32 scorpion, 16 sand worm; Sand in your boots: 36 scorpion, 18 sand worm; Desert storm: 44 scorpion, 22 sand worm | Sting operation: 9 scorpion, 3 antlion, 3 tumbleweed; Shifting sands: 18 antlion, 6 tumbleweed, 6 mole; Tumble dry: 10 antlion, 29 tumbleweed, 9 mole; Sand in your boots: 11 tumbleweed, 32 mole, 11 sand worm; Desert storm: 13 tumbleweed, 13 mole, 40 sand worm |
| The Desert 2 | 52-57 | Sand worm 52 x4, Prickly pear 55 x2, Vulture 57 x2 | Can of worms: 10 sand worm, 5 vulture; Circling overhead: 20 sand worm, 10 vulture; Dust to dust: 32 sand worm, 16 vulture; The worm turns: 36 sand worm, 18 vulture; Bone yard: 44 sand worm, 22 vulture | Can of worms: 9 sand worm, 3 prickly pear, 3 vulture; Circling overhead: 17 sand worm, 7 prickly pear, 6 vulture; Dust to dust: 11 sand worm, 27 prickly pear, 10 vulture; The worm turns: 12 sand worm, 24 prickly pear, 18 vulture; Bone yard: 15 sand worm, 15 prickly pear, 36 vulture |
| The Desert 3 | 57-62 | Vulture 57 x4, Boulder bug 58 x2, Quartz tortoise 59 x2, Dust devil 62 | Picked clean: 10 vulture, 5 sand worm; High noon: 20 vulture, 10 sand worm; Lord of the dunes: 32 vulture, 16 sand worm; Heat wave: 36 vulture, 18 sand worm; Mirage: 44 vulture, 22 sand worm | Picked clean: 9 vulture, 3 boulder bug, 3 quartz tortoise; High noon: 7 vulture, 17 boulder bug, 6 quartz tortoise; Lord of the dunes: 11 boulder bug, 27 quartz tortoise, 10 dust devil; Heat wave: 12 boulder bug, 12 quartz tortoise, 30 dust devil; Mirage: 14 boulder bug, 14 quartz tortoise, 38 dust devil |
| The Caverns 1 | 48-50 | Antlion 48 x2, Glow-worm 49 x3 | A light in the dark: 15 glow worm; Follow the glow: 30 glow worm; Deeper still: 48 glow worm | Sand traps: 11 antlion, 4 glow worm; Follow the glow: 9 antlion, 21 glow worm; Deeper still: 14 antlion, 34 glow worm |
| The Caverns 2 | 50-55 | Firefly 50 x4, Mole 51 x3, Sand worm 52 x2, Pale newt 53 x2, Glowcap 54 | Molehills: 8 glow worm, 5 mole, 2 pale newt; Under your feet: 15 glow worm, 10 mole, 5 pale newt; The Burrows: 24 glow worm, 16 mole, 8 pale newt; Tunnel vision: 27 glow worm, 18 mole, 9 pale newt; Down the hole: 33 glow worm, 22 mole, 11 pale newt | Light show: 9 firefly, 3 mole, 3 sand worm; Under your feet: 18 mole, 6 sand worm, 6 pale newt; The Burrows: 10 mole, 9 sand worm, 29 pale newt; Tunnel vision: 11 sand worm, 11 pale newt, 32 glowcap; Down the hole: 13 sand worm, 13 pale newt, 40 glowcap |
| The Caverns 3 | 55-60 | Crystal crab 56 x4, Boulder bug 58 x2, Quartz tortoise 59 x2, Pangolin 60 | Pale and blind: 8 pale newt, 5 crystal crab, 2 boulder bug; Hard shells: 15 pale newt, 10 crystal crab, 5 boulder bug; The crystal ring: 24 pale newt, 16 crystal crab, 8 boulder bug; Crystal clear: 27 pale newt, 18 crystal crab, 9 boulder bug; Shell shock: 33 pale newt, 22 crystal crab, 11 boulder bug | Crab walk: 9 crystal crab, 3 boulder bug, 3 quartz tortoise; Hard shells: 17 crystal crab, 7 boulder bug, 6 quartz tortoise; The crystal ring: 27 boulder bug, 11 quartz tortoise, 10 pangolin; Crystal clear: 12 boulder bug, 30 quartz tortoise, 12 pangolin; Shell shock: 15 boulder bug, 15 quartz tortoise, 36 pangolin |
| The Caverns 4 | 60-65 | Pangolin 60 x3, Cave wisp 61 x3, Spiderling 63 x2, Cave toad 64, Stalagmite 65 | Rolling stones: 8 boulder bug, 5 cave wisp, 2 spiderling; Will o' the wisp: 15 boulder bug, 10 cave wisp, 5 spiderling; The spider's hollow: 24 boulder bug, 16 cave wisp, 8 spiderling; Tangled web: 27 boulder bug, 18 cave wisp, 9 spiderling; Into the web: 33 boulder bug, 22 cave wisp, 11 spiderling | Rolling stones: 9 pangolin, 3 cave wisp, 3 spiderling; Will o' the wisp: 18 cave wisp, 6 spiderling, 6 cave toad; The spider's hollow: 10 cave wisp, 29 spiderling, 9 cave toad; Toad in the hole: 11 spiderling, 32 cave toad, 11 stalagmite; Rock steady: 13 spiderling, 13 cave toad, 40 stalagmite |
| The Metro 1 | 65-67 | Stalagmite 65 x2, Tunnel rat 66 x4, Pigeon 67 x2 | Mind the gap: 15 tunnel rat; Rat run: 30 tunnel rat; End of the line: 48 tunnel rat | Mind the gap: 9 stalagmite, 3 tunnel rat, 3 pigeon; Rat run: 7 stalagmite, 17 tunnel rat, 6 pigeon; End of the line: 11 stalagmite, 10 tunnel rat, 27 pigeon |
| The Metro 2 | 67-70 | Pigeon 67 x3, Lamp moth 68 x3, Mop bucket 69 x2 | Moths to the lamp: 9 tunnel rat, 6 lamp moth; Change here: 18 tunnel rat, 12 lamp moth; All change: 29 tunnel rat, 19 lamp moth | Pigeon post: 9 pigeon, 3 lamp moth, 3 mop bucket; Change here: 7 pigeon, 6 lamp moth, 17 mop bucket; All change: 11 pigeon, 10 lamp moth, 27 mop bucket |
| The Metro 3 | 70-73 | Track cricket 71 x2, Rust centipede 72 | Leap of faith: 10 track cricket, 5 rust centipede; Off the rails: 20 track cricket, 10 rust centipede; Shunting yard: 32 track cricket, 16 rust centipede | Leap of faith: 11 track cricket, 4 rust centipede; Off the rails: 8 track cricket, 22 rust centipede; Shunting yard: 12 track cricket, 36 rust centipede |
| The Metro 4 | 73-75 | Suitcase mimic 73 x3, Clockwork porter 74 x3, Fuse sprite 75 x2 | Lost luggage: 8 rust centipede, 6 suitcase mimic, 5 clockwork porter; Blown fuse: 20 rust centipede, 12 clockwork porter, 6 fuse sprite; End of the road: 32 rust centipede, 20 clockwork porter, 10 fuse sprite | Lost luggage: 11 suitcase mimic, 4 clockwork porter, 4 fuse sprite; Blown fuse: 9 suitcase mimic, 21 clockwork porter, 8 fuse sprite; End of the road: 14 suitcase mimic, 14 clockwork porter, 34 fuse sprite |
| The Cloudtop 1 | 70-72 | Sky jelly 70 x2, Cloud lamb 71 x2 | Jelly legs: 5 sky jelly, 10 cloud lamb; Walking on air: 10 sky jelly, 20 cloud lamb; Cloud nine: 16 sky jelly, 32 cloud lamb | Jelly legs: 11 sky jelly, 4 cloud lamb; Walking on air: 8 sky jelly, 22 cloud lamb; Cloud nine: 12 sky jelly, 36 cloud lamb |
| The Terraces 1 | 34-36 | Blossom hare 35 x2, Stray kite 36 | Spring in its step: 10 blossom hare, 5 stray kite; No strings attached: 20 blossom hare, 10 stray kite; Hare today: 32 blossom hare, 16 stray kite | Spring in its step: 10 blossom hare, 5 stray kite; No strings attached: 20 blossom hare, 10 stray kite; Hare today: 32 blossom hare, 16 stray kite |
| The Terraces 2 | 36-38 | Stray kite 36, Lantern keeper 37, Drum panda 38 | Light the way: 5 lantern keeper, 5 stray kite, 5 drum panda; Three of a kind: 10 lantern keeper, 10 stray kite, 10 drum panda; The twin falls: 16 lantern keeper, 16 stray kite, 16 drum panda | Light the way: 5 lantern keeper, 5 stray kite, 5 drum panda; Three of a kind: 10 lantern keeper, 10 stray kite, 10 drum panda; The twin falls: 16 lantern keeper, 16 stray kite, 16 drum panda |
| The Terraces 3 | 38-40 | Drum panda 38 x4, Paper parasol 39, Tile gecko 40 x2 | Drum roll: 10 drum panda, 5 tile gecko; On the tiles: 20 drum panda, 10 tile gecko; Beat the drum: 32 drum panda, 16 tile gecko | Drum roll: 9 drum panda, 3 paper parasol, 3 tile gecko; On the tiles: 7 drum panda, 17 paper parasol, 6 tile gecko; Tile and error: 11 drum panda, 10 paper parasol, 27 tile gecko |
| The Terraces 4 | 40-42 | Tile gecko 40 x2, Dango 41, Petal mantis 42 x4 | Cut flowers: 10 petal mantis, 5 tile gecko; Praying for rain: 20 petal mantis, 10 tile gecko; Festival night: 32 petal mantis, 16 tile gecko | Cut flowers: 9 tile gecko, 3 dango, 3 petal mantis; Praying for rain: 7 tile gecko, 17 dango, 6 petal mantis; Festival night: 11 tile gecko, 10 dango, 27 petal mantis |
| The Cloudtop 2 | 71-73 | Cloud lamb 71 x3, Sky ray 73 x2 | Counting sheep: 10 cloud lamb, 6 sky ray; Head in the clouds: 18 cloud lamb, 12 sky ray; Silver lining: 24 cloud lamb, 16 sky ray | Counting sheep: 10 cloud lamb, 6 sky ray; Head in the clouds: 18 cloud lamb, 12 sky ray; Silver lining: 24 cloud lamb, 16 sky ray |
| The Cloudtop 3 | 73-75 | Sky ray 73 x2, Thunderhead 75 | Storm in a teacup: 18 sky ray, 9 thunderhead; Steal their thunder: 22 sky ray, 11 thunderhead; Eye of the storm: 32 sky ray, 16 thunderhead | Storm in a teacup: 18 sky ray, 9 thunderhead; Steal their thunder: 22 sky ray, 11 thunderhead; Eye of the storm: 32 sky ray, 16 thunderhead |

## Lv. 55, 70 and 72 as built (31 Dec 2026, `feat/plains-monsters-55-70-72-quests`)

The other three of the six levels missing on two maps each, packed.

| Monster | Lv. | Maps | HP (listed, in play) | Touch | EXP | Spoil (1 in 40) | Walk | Move |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Cave slug | 55 | The Caverns 3 | 6,900, 33,983 | 115-130 | 768 | Cave moss, 2 coins | `ooze` | `cross`, 120-135 |
| Raccoon | 70 | The Metro 2, The Metro 3 | 22,000, 107,938 | 143-159 | 2,215 | Bottle cap, 2 coins | `sneak` | `fan`, 155-172 |
| Sky snail | 72 | The Cloudtop 1, The Cloudtop 2 | 26,000, 128,185 | 147-163 | 2,551 | Rain pearl, 2 coins | `ripple` | `barrage`, 58-65 a drop |

EXP is before `killExpShare`, as in `monsterExp`.

- **Numbers**: between the glowcap and the crystal crab, the mop bucket and the track cricket, the cloud lamb and the
  sky ray, on HP listed and in play, touch and EXP. Spoils at their neighbours' chance and price. None chases faster
  than its faster neighbour. The sky snail's drops hit for about what the glowcap's do for its level, since each of
  three can land.
- **Moves**: existing kinds no other ordinary monster on their maps has. The cave slug splats slime in a cross round
  itself after 1 s, as the petal mantis does on The Terraces; the raccoon flicks three bottle caps in a fan 5 long after
  0.9 s; the sky snail rains three drops, one where you stand every 0.7 s. The caps and drops have their lines in
  `shotArt.ts` (the raccoon's own Bottle cap, the paper parasol's raindrop). Walking aside as the mark shows dodges each
  (tested).
- **Walks**, each new: the cave slug oozes on in slow surges, leaning into each (`ooze`); the raccoon tiptoes three
  quick steps, then stops and looks from side to side (`sneak`); the sky snail glides in gentle surges, swaying a
  little (`ripple`).
- **Where they live**: the cave slug on The Caverns 3 only; on The Caverns 2 as well, a sixth kind there made its first quest 33% longer alone, so The Caverns 2's Lv. 55 stays open. The raccoon on The Metro 2 and 3, the sky snail on The Cloudtop 1 and 2, each one of its maps' own kinds with its place in their quests. Solo quests against main at the level each is for: The Metro 2's first 17% longer (its pigeons share a map with one more kind), every other quest on these maps as quick as today or quicker.
- **Quest steps**: each new kind joins its maps' chains by the same rule as #1294's (the lowest kinds first, the highest last, counts by what a lone player meets at the quest's level). The Caverns 3's first quest is now Slug it out, The Metro 3's Bin raiders, and The Terraces 2's Go fly a kite.
- **Older apps**: set 12 (`MONSTER_SET` 12).
- **Art**: Gemini (Neon, through agy) drew each and Fable critiqued the contact sheet: the beaten sky snail had lost its
  eye stalks and its cloud went dark and flat, so it was redrawn on model; the rain pearl read as an egg and became a
  round pearl. Fable also asked for a warmer, simpler raccoon with a bigger bottle cap; the redraw came out brown and
  smiling, off model from the grey beaten one, so the first raccoon stays.
- **Light**: lit body `cloudtop-sky-snail-body`; The Caverns and The Metro aren't painted.
- **Files**: 4 (3 sheets, 1 lit body).

## Chains that climb on every map, and a second change to some (31 Dec 2026, `feat/plains-monsters-55-70-72-quests`)

- **The last same-mix chains climb**: The Beach 1 and 2, The Terraces 1 and 2 and The Cloudtop 2 and 3 asked for the same
  mix three times. Now their first quest asks mostly for the lower kind, the second turns the mix (The Terraces 1's keeps
  its 20 hares and 10 kites, as an even split there made it 20% longer alone), the last mostly the higher: The Beach 1
  10 crabs and 5 pigs, then 15 and 15, then 18 and 30; The Cloudtop 3 18 sky rays and 9 thunderheads, then 16 and 17,
  then 16 and 32. The Terraces 2 and The Cloudtop 2 climb over their three kinds as the rest do.
- **A goal changed twice**: these chains, and The Metro 2 and 3's, The Cloudtop 1's and The Caverns 3's first, change
  again after #1294 changed some of them. No table is needed for that: a save from #1294 on keeps the goal its progress
  was measured against (`goal`), and Convex carries that progress over to the new goal in proportion. The chains #1294
  left alone join `QUEST_GOALS_BEFORE` with the goal released before it, for saves and apps from before #1294.

## Monsters we already have, on the levels they fill next door (31 Dec 2026, `feat/plains-gap-monsters`)

Existing monsters first, as asked, each only where it fits the place and its level is in the map's range.

| Map | Lv. | Gains | Why it suits | Still missing |
| --- | --- | --- | --- | --- |
| The Ruins 1 | 23-27 | Hawk 23, haggis 25 | Its branch gate is The Highlands 2's | none |
| The Mountains 1 | 35-39 | Blossom hare 35 | The Outpost joins it to The Terraces 1 | 37 |
| The Mountains 2 | 39-43 | Dango 41 | The Terraces 4's east gate leads in | 40 |
| The Desert 2 | 52-57 | Pale newt 53, crystal crab 56 | Its sinkhole drops into The Caverns 2 | 54 |
| The Desert 3 | 57-62 | Pangolin 60 | It already shares the boulder bug and quartz tortoise with The Caverns 3 | 61 |
| The Caverns 1 | 48-50 | Firefly 50 | The Caverns 2's | none |
| The Terraces 1 | 34-36 | Stone golem 34 | The terraces are built of stone | none |

- **Left out, and why**:
  - The suitcase mimic (The Metro 3, 73), the tile gecko (The Mountains 2, 40) and the lantern keeper (The Mountains 1,
    37) have moves an app older than their own map's round can't draw, and those maps' rounds can't go up without
    turning away today's apps.
  - The scorpion on The Mountains 3 (47) and the blossom hare on The Ruins 3 (35) would each have led their map's last
    quest, in snow and among tombs.
  - The glowcap on The Desert 2, the cave wisp on The Desert 3 and the cave slug on The Caverns 2 would have taken those
    maps past 1.55 times The Plains 1's monsters alone (`monstersFor`), since each kind a quest asks for keeps two places.
  - Every other gap still has no monster of its level that suits the place; `plainsNewMonsters.test.ts` lists them.
- **The hawk on The Ruins 1** gets the bold mark the eagle has on The Mountains 2 (`boldBirds`): plain red is lost on that
  ground. Both are still red, as Daniel chose for birds.
- **The Mountains 2's spacing** is held to the plan's rule now: its exception was for the wolf packs, which moved to The
  Mountains 1.
- **Quests**: each map's quests are reshared by what a lone player meets at each quest's level, the window of two or
  three kinds sliding up the map's levels as before, so every kind has a step. A quest that came out more than 8% slower
  alone than on `main` is cut back to about main's time; none is more than 12% slower (The Ruins 1's first), and most of
  the later ones are much quicker. Renamed to fit: Bird's-eye view (was Bats in the belfry), Hare-raising (Old goats),
  Bubbling up (Circling overhead), Crystal ball (The worm turns), Stepping stones (Spring in its step). The Terraces 1's
  first two join `QUEST_GOALS_BEFORE`, the rest already had entries, and saves from #1294 on carry over by their saved
  goal. `QUEST_KILL_EXP_BEFORE` keeps The Terraces 1's quest EXP.
- **Pace**: The Ruins 1 lists one hawk, three bats, one haggis, one skeleton and two cairns, which keeps Lv. 26 to 27
  within 12.5%. Hours a band are unchanged.
- **The Big Green Snail** drops 0.45 of what its HP is worth (was 0.5): with a dango on The Mountains 2 its Big Wolf adds
  less, and The Plains 1's mini has to stay below the most any other map's adds.
- **Mood bodies** baked for the new kinds on lit maps: `ruins-hawk`, `ruins-haggis`, `alpine-blossom-hare`,
  `alpine-dango`, `desert-pale-newt`, `desert-crystal-crab`, `desert3-pangolin`, `terraces1-stone-golem` (8 files; the
  update estimate is 909 for iOS).

## Lv. 40, 73 and 74 as built (1 Jan 2027, `feat/plains-new-gap-monsters`)

New monsters for the first gaps no monster we had could fill, packed. The Desert 2 (54) and The Desert 3 (61) stay open:
each is at its crowd cap (14 alone, 1.55 times The Plains 1's), and a sixth kind would take it to 17.

| Monster | Lv. | Maps | HP (listed, in play) | Touch | EXP | Spoil (1 in 40) | Walk | Move |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ice beetle | 40 | The Mountains 2 | 2,290, 10,345 | 85-96 | 266 | Frost shell, 2 coins | `skate` | `star`, 102-115 |
| Spanner crab | 73 | The Metro 3 | 26,800, 132,457 | 148-164 | 2,737 | Rusty bolt, 2 coins | `sidle` | `throw`, 150-166 |
| Sky koi | 74 | The Cloudtop 3 | 28,200, 139,697 | 151-167 | 2,938 | Koi scale, 2 coins | `swim` | `lunge`, 165-183 |

EXP is before `killExpShare`, as in `monsterExp`.

- **Numbers**: between the marmot and the dango, the rust centipede and the clockwork porter, the sky ray and the
  thunderhead. The spanner crab's HP is under the suitcase mimic's, so the Lv. 73 yardstick is still the mimic. None
  chases faster than its faster neighbour, and the ice beetle is slower than the wolf, as every Mountains monster is.
- **Moves**, each one no other ordinary monster on its map has: the ice beetle shoots five icicles in a star after 1.1 s
  (calm, as The Mountains' are); the spanner crab flings a rusty bolt where you stand after 0.9 s (its line in
  `shotArt.ts` is its own spoil); the sky koi darts 3 at you along a lane after 0.9 s. Walking aside as the mark shows
  dodges each (tested).
- **Walks**, each new: the ice beetle skates in pushes, leaning side to side (`skate`); the spanner crab steps twice, then
  stops, rocking with each step (`sidle`); the sky koi swims on, its tail swishing and its body bobbing (`swim`).
- **Where they live**: one map each. The spanner crab would suit The Metro 4 too, but it would take the lead of Lost luggage
  from the suitcase mimic.
- **Quest steps**: by the same rule as before. Renamed to fit: Spanner in the works (was Shunting yard), Something fishy
  (Steal their thunder). Storm in a teacup joins `QUEST_GOALS_BEFORE`. Solo quests at their own level are no slower than
  on `main`, but for The Mountains 2's second (5%).
- **Older apps**: set 13 (`MONSTER_SET` 13).
- **Art**: Gemini (Neon, through agy) drew each and Fable critiqued the contact sheet. The ice beetle's pale shell was
  lost on the snow, so it is a step deeper blue (the beaten one too); the spanner crab was redrawn redder than the rust
  centipede beside it with a bigger, brighter spanner, and its beaten pose flipped on its back with the same spanner;
  the sky koi is drawn 1.9 wide (was 1.6) with blue-grey shading on its whites; the frost shell got the beetle's
  icicles, the rusty bolt more rust, and the koi scale became a fan-shaped scale instead of a gem.
- **Light**: lit bodies `alpine-ice-beetle` and `cloudtop-sky-koi`; The Metro isn't painted.

## Lv. 13, 35, 37 and 47 as built (1 Jan 2027, `feat/plains-last-gap-monsters`)

The last of the gaps a map has room for, packed.

| Monster | Lv. | Map | HP (listed, in play) | Touch | EXP | Spoil | Walk | Move |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Squirrel | 13 | The Forest 2 | 280, 670 | 35-40 | 33 | Acorn, 1 coin (1 in 50) | `flick` | `throw`, 34-39 |
| Ushabti | 35 | The Ruins 3 | 1,580, 6,998 | 75-85 | 187 | Faience bead, 2 coins | `shuffle` | `cross`, 78-88 |
| Ptarmigan | 37 | The Mountains 1 | 1,870, 8,439 | 79-89 | 215 | White feather, 2 coins | `peck` | `fan`, 84-95 |
| Snow yak | 47 | The Mountains 3 | 3,950, 19,381 | 99-111 | 436 | Yak wool, 2 coins | `trudge` | `breath`, 104-117 |

EXP is before `killExpShare`, as in `monsterExp`.

- **Numbers**: between the horned mushroom and the blue slime, the stone golem and the mountain goat, the mountain goat
  and the wolf, the yeti and the antlion. The ptarmigan and the snow yak are slower than the wolf.
- **Moves**, each one no other ordinary monster on its map has: the squirrel throws an acorn where you stand; the ushabti
  strikes in a cross round where you stood after 1 s; the ptarmigan flaps three snow puffs out in a fan after 1.1 s; the snow yak
  snorts a cone of frost after 1.1 s. Walking aside as the mark shows dodges each (tested).
- **Walks**, each new: the squirrel scampers three times and flicks its tail (`flick`); the ushabti rocks from side to
  side (`shuffle`); the ptarmigan walks, then dips to peck (`peck`, tilting forward); the snow yak plods in heavy steps
  (`trudge`).
- **Quest steps**: by the same rule. Abominable is now Yak attack (it ends on the snow yaks). `QUEST_KILL_EXP_BEFORE` keeps
  The Forest 2's, The Ruins 3's and The Mountains 3's quest EXP.
- **Crowds**: The Ruins 3, The Mountains 1 and The Mountains 3 hold 14 alone now, the cap, and The Forest 2 11.
- **What's left**: six levels, each on a map already at its crowd cap: The Desert 1 (49), The Desert 2 (54), The Desert 3
  (61), The Caverns 2 (55), The Caverns 3 (57), The Caverns 4 (62). `plainsNewMonsters.test.ts` checks both.
- **Older apps**: set 14 (`MONSTER_SET` 14).
- **Art**: Gemini (Neon, through agy) drew each and Fable critiqued the contact sheet. The ptarmigan's white was lost on
  the snow, so its whites are shaded a cool blue-grey (the beaten one too); the snow yak was redrawn with blue-grey wool
  underneath, no frost puff in its standing picture (the move draws the frost), and its beaten pose rolled on its side;
  the beaten squirrel lay so low it read as a dropped item, so the squirrel is drawn 1.25 wide (was 1.15); the faience
  bead read as a tyre and became a glazed bead.
- **Light**: lit bodies `forest-squirrel`, `ruins-ushabti`, `alpine-ptarmigan` and `snow-yak` (The Mountains 3's look
  has no prefix). Files: 8 (4 sheets, 4 lit bodies); the update estimate is 922 for iOS.

## Near-level spawning (1 Jan 2027, `feat/plains-near-level-spawns`)

Daniel: "Not every monster needs to be at the map at one time. It can just be the monsters that have the levels that are
closest to, like within one level of the player that is currently in the map, and have most monsters spawn be of that
level of the player. So it doesn't have to be that many monsters."

- **What spawns** (`nearLevelShares`): each person there gets an equal part of the map's places. Of a part, 60% (rounded
  up) is the kind at their level and the rest the kinds a level either side (`kindsNear`). With no kind at their level the
  kinds a level either side share the part; with none within a level (below or above the map's band, or a gap) the
  nearest kind or kinds take it all. A phone that can't see a kind is given the near kinds it can see.
- **A quest's monsters stay in reach**: half of a person's part (rounded) goes to the kinds their unfinished quests on
  the map still need, split by how many of each are left; the rest follows the rule above. Each such kind keeps at least 2
  places, 1 each when there aren't twice as many places as such kinds. Without this, a quest kind a few levels off had
  only its 2 places and solo quests ran up to 68% longer on the pacing model; with it, and 11 quests re-split in the
  next PR, none is more than 15% slower than before. The room already holds each player's quests (from joining, saves
  and claims) and works out what is left itself (`questWantsOn`, `Fighter.questWants`); nothing new is sent or saved.
- **A quest taken at the signpost**: the app takes it straight from Convex, so the room would only hear of it with the
  next save, which needs a kill at least a minute after the last one (`CHECKPOINT_MS`). Instead the room reads the
  player's quests again when they step away from the signpost (`rereadQuests`), so its monsters start coming back at
  once. Released apps need nothing new.
- **How many** (`monstersFor`): by the map's ground and `crowd` and the people there, and never more than 14 alone. The
  raise that fitted two of every kind and its spares is gone, so most maps hold fewer alone (The Plains 1 5, The Desert 1
  8, The Cloudtop 1 8). No map holds more than before at any party size (`plainsSpawnKinds.test.ts` pins both). The Beach 1
  and The Mountains 2 keep 5 and 6 alone (`alone`), so a monster is as near you there as on the first map.
- **Nothing vanishes in front of anyone**: shares only decide what comes back after a kill, so the mix changes as monsters
  are beaten. Someone joining is given their own places (`nearestFirst` puts the kinds near their level nearest them);
  levelling up or leaving changes what comes back next. Only an empty map, when someone walks in, drops its unhurt
  monsters that nobody is chasing and that aren't near the newcomer.
- **Older apps** draw what the room sends; no app works out spawns. Bosses, minis, drain eels and dungeons are unchanged.
## Curved maps as built (1 Jan 2027, `feat/plains-map-shapes`)

Daniel: "go through each map and update the map so it's not just rectangle walls but dynamic and make the maps not just
rectangles as well". This is the groundwork: a map's outline and its blocks can be any closed curve. No map uses it yet;
each area's maps are redrawn in their own PR. How to draw one is in
[`plans/map-layouts.md`](./plans/map-layouts.md#drawing-a-curved-map).

- A curve is a loop of points (`shared/plainsCurve.ts`), smoothed once when the layout is made and close enough together
  to look round. The outline is a block like any other whose solid side is the outside, so walking, sliding, lunges,
  spawns and the way round all treat it as one more wall. A map's `edges` are still the box it fits in.
- You slide along a curve and come to rest where it stops you: a step never carries you back the way you came.
- The way round turns only at the corners that stick out, one for about every 60 degrees of bend.
- Rectangles, ovals and maps without an outline walk exactly as they did.

## The Plains redrawn on curves (1 Jan 2027, `feat/plains-redraw-plains`)

The first area on curved ground. Each map is one `outline` of hedge bank and one solid shape that leans on it.

| Map | Size | Shape | Landmark | Walk between its gates, before and after |
| --- | --- | --- | --- | --- |
| The Plains 1 | 26 by 20 | An hourglass: two meadows and a waist, the road corner to corner | A windmill in the west hedge, a spring pond in the east | 24.3, 26.3 |
| The Plains 2 | 34 by 15 | An S between two banks | A lily pond, and a brook the road fords | 26.9, 30.7 |
| The Plains 3 | 29 by 22 | A snail's curl: the road across the top, a neck that winds down into a round hollow | The giant's old shell, as solid as a boulder | 22.7, 25.7 |

- The Plains 1 is on round 1, so an app from before is turned away from it too. `FIRST_LAYOUT` stays the 22.8 by 17.3
  rectangle it was: it is only the ground every map's monster count is measured against, so no other map's count moved.
- No map holds more monsters than before at any party size, and a monster is as near you as the pace rule wants.
- The Plains 3's shell and the hedge behind it are more than a blink thick. A thinner wall lets a Mage blink from the
  road into the hollow, further ahead of the Giant Snail than a walk round would put them (`plainsBlinkWalls.test.ts`).
- Tests that used The Plains 1 only as open ground put the old rectangle back with `import "../test/openMeadow"`.
- The guide paints the outline first, so a shape that leans on it shows whole. On a curved map the light keeps the
  colours of painted flowers, leaves, brooks and landmarks (`keepPetals` in `scripts/lib/groundArt.mjs`): under the
  meadow's light they turned grey. Painted hedges bring their own shade, so only landmarks can take the bake's.

## The last six levels, and quests that climb every map (1 Jan 2027, `feat/plains-six-levels`)

Daniel decided the six levels still without a monster get one we already have. With near-level spawning (the section
before) a map no longer holds every kind at once, so a sixth kind needs no more places.

| Map | Lv. | Gains | From |
| --- | --- | --- | --- |
| The Desert 1 | 47-52 | Glow-worm 49 | The Caverns 1 and 2 |
| The Desert 2 | 52-57 | Glowcap 54 | The Caverns 2, up the sinkhole |
| The Desert 3 | 57-62 | Cave wisp 61 | The Caverns 4 |
| The Caverns 2 | 50-55 | Cave slug 55 | The Caverns 3 |
| The Caverns 3 | 55-60 | Vulture 57 | The Desert 2 and 3 |
| The Caverns 4 | 60-65 | Dust devil 62 | The Desert 3 |

- **Every level from 9 to 75 now has an ordinary monster on every hunting map whose band holds it**
  (`plainsNewMonsters.test.ts`).
- **The glow-worm and older apps**: it got its move in 2.17.224, and The Desert 1's round is older, so an app from before
  2.17.224 no longer sees glow-worms at all (`KNOWN_SINCE`), instead of raising the round and turning today's apps away.
  Those apps can't reach The Caverns anyway. A map whose kinds an app can see none of still fills for it
  (`foughtHere`).
- **Shared moves**: the glowcap (barrage) now shares The Desert 2 with the vulture, and the dust devil (lunge) The Caverns
  4 with the spiderling; `plainsNewMonsters.test.ts` lists both as moved in.
- **Quests**: each of the six maps' chains is split again by what a lone player with that quest taken meets at its level
  (its kinds keep their places), two or three kinds a quest, climbing. Totals, coins and EXP are unchanged. A save from
  before #1294 converts through `QUEST_GOALS_BEFORE`, later ones through their saved goal. Solo, every quest on these
  maps is now quicker than on `main`.
- **Quests climb on every map**: the first quest asks for the map's lowest-level monster, the last ordinary one for its
  highest, and none steps back down (`plainsMapRules.test.ts`). Every map on `main` already did; the six keep it.
- **Eleven quests re-split** (same totals, same kinds, level order kept) where the spawn rule alone left them more than
  15% slower solo on the pacing model, mostly small maps where each quest kind's two places take most of the room:
  The dark woods 11 squirrels, 10 blue slimes, 27 ribboned pigs to 8, 16, 24; The hills are alive 11 deer, 10 bagpipes,
  27 boars to 8, 16, 24; Fox trot 18 snow foxes, 6 snowmen, 6 yetis to 10, 10, 10; Stepping stones 9 stone golems,
  3 blossom hares, 3 stray kites to 7, 4, 4; No strings attached 7, 17, 6 to 8, 13, 9; Hare today 11, 10, 27 to
  13, 14, 21; Praying for rain 7 tile geckos, 17 dangos, 6 petal mantises to 5, 20, 5; Festival night 11, 10, 27 to
  8, 16, 24; Counting sheep 9 cloud lambs, 4 sky snails, 3 sky rays to 4, 7, 5; Head in the clouds 7, 17, 6 to 7, 14,
  9; Silver lining 9, 9, 22 to 10, 12, 18. Saves from before #1294 convert through `QUEST_GOALS_BEFORE`, where all
  eleven already are, and later ones through their saved goal. Across every hunting map's 123 quests none is now more
  than 15% slower solo than on `main`.
- **Light**: lit bodies `desert-glow-worm`, `desert-glowcap` and `desert3-cave-wisp`. The Caverns aren't painted.

## The Forest redrawn on curves (1 Jan 2027, `feat/plains-redraw-forest`)

| Map | Size | Shape | Landmark | Walk between its gates, before and after |
| --- | --- | --- | --- | --- |
| The Forest 1 | 35 by 20 | Three round clearings that meet at a stream | A giant fallen log the stream runs out from under | West to east 28.8, 32.3; west to the Beach 18.1, 22.2; east to the Beach 18.1, 18.3 |
| The Forest 2 | 35 by 17.5 | An S round two thickets, with a ford between them | A cluster of giant toadstools on the second thicket | 31.2, 33.3 |
| The Forest 3 | 29 by 24 | A ring round the tree, a wide ground north of it, a cove each side of an eastern headland | The Great Tree, nearly three times the ground it stood on before, crown and all | 13.8, 16.3 |

- The Forest 1's gate to the Beach stays on the south side, a little east of the middle.
- Each map holds as many monsters as before at every party size (`crowd` 1.2, 1.04 and 1.02), and a monster is as near
  you as the pace rule wants: 1.06, 1.10 and 1.12 of the target for two people.
- The streams are paint, a few inches deep: they don't slow or push anyone.
- A curved map's painting brings its own walls, so the light draws none over it. The Forest's brings its ground details
  too, so it gets no twigs or ferns on top (`OWN_DETAILS` in `scripts/lib/plainsBake.mjs`); The Beach keeps its shells and
  driftwood. The light keeps the tan of the forest's roads, which its green had taken (`woods` in `keepPetals`).
- Tests that used The Forest 1 only as open ground put the old rectangles back with `import "../test/openForest"`.

## The Beach redrawn on curves (1 Jan 2027, `feat/plains-redraw-beach`)

The sea is the wall: one `outline` of water round each map, and the white line of foam is its edge.

| Map | Size | Shape | Landmark | Walk from its gate, before and after |
| --- | --- | --- | --- | --- |
| The Beach 1 | 37 by 14 | A shore that dips south round one cove and climbs north over another | A sea arch in the north cove, a rock pool at the head of the south one | 32.7, 34.9 to the other gate |
| The Beach 2 | 36 by 14 | A broad head, a sandbar that dips south, and an islet over a ford | An old ship aground in the cove | 27.5, 28.9 to the islet |

- Both are deeper than before (10) with about the same ground to walk on, so the coves have room for a real bend.
- Neither holds more monsters than before with two people or more. Alone, The Beach 2 keeps 5 (`alone`) where its ground
  gives 4, as The Beach 1 does, so a monster is as near you as the pace rule wants.
- The ford is only painted: you walk over it at full speed. It has no foam line, because foam means the sea's edge.
- Only the rock pool is a shape of its own. The arch and the wreck stand in the sea, a little in from its edge.
- On a map whose outline is water the light keeps the sea's own colours, sand and all more than on grass, and puts
  glints only on pixels that are painted as open water (`paintGlints` in `scripts/lib/groundArt.mjs`).
- Plants keep 0.8 from the sea on The Beach (`plantGrows`).

## The Highlands redrawn on curves (1 Jan 2027, `feat/plains-redraw-highlands`)

Crags are the walls: one `outline` of cliff round each map and no shape of its own inside it, so every landmark stands up
on the rock where nobody walks.

| Map | Size | Shape | Landmark | Walk between its gates, before and after |
| --- | --- | --- | --- | --- |
| The Highlands 1 | 31 by 19 | A deep U: down the east glen, along the shore, and a blind glen up the west side | A tarn up in the crag with a waterfall pouring into it | 28.2, 30.1 |
| The Highlands 2 | 30 by 21 | Three lobes that meet at the crossroads | A circle of standing stones on the crag between the two northern ones | 24.7, 26.7 |
| The Highlands 3 | 31 by 20 | An S: up the south glen, round the bull's corner, over a saddle and past the lower moor | A charging bull cut in the chalk of the hillside | 28, 28.4 |

- Each holds as many monsters as before at every party size. Walls down the middle of a map leave more of it far from any
  monster, so the ground is about the same as before rather than bigger, and `crowd` makes up the count.
- The Giant Bull stands at least 5 units from the nearest wall each way, the length of his charge. Two of the map's six
  trees are in his corner, as before.
- The gravel at the foot of the crags and the heather are only painted: you walk over them at full speed.
- Under the area's light the rocks, the tarn, the heather and the tan roads went green. On a map whose outline is a cliff
  the light keeps their painted colours (`heath` in `keepPetals`, `WALLS_KEPT` in `scripts/plains-mood.mjs`), and The
  Highlands 3 stays gold.
- The bake draws no heather, turf or rock terraces of its own over these maps any more (`OWN_DETAILS`).
- Tests that use The Highlands 2 and 3 as open ground put the old shapes back with `import "../test/openHighlands"`.

## The Ruins redrawn on curves (1 Jan 2027, `feat/plains-redraw-ruins`)

The wall is old masonry: one `outline` of kind `wall` round each map, drawn as the rings of round towers and apses.

| Map | Size | Shape | Landmark | Walk between its gates, before and after |
| --- | --- | --- | --- | --- |
| The Ruins 1 | 31 by 18.5 | A horseshoe of round courts about the gatehouse, with an apse to the south-east | The Gatehouse: two towers and an arch shut by a portcullis | 22.3, 27.8 |
| The Ruins 2 | 30 by 22 | Two round courts to the west that share a shrine, and one court each side of the colossus to the east | A fallen colossus: a stone king's head, arm and hand | East to south 18.0, 21.2; east to the Outpost 22.5, 28.1; south to the Outpost 16.9, 19.1 |
| The Ruins 3 | 36 by 17 | A round antechamber, a passage under three columns, and a hall with scalloped walls | A giant's throne in the hall's north wall | One gate; the boss stands 25 from it |

- No map holds more monsters than before at any party size (`crowd` 1.048, 1 and 1.088), and a monster is as near you
  as the pace rule wants for two people: 1.09, 1.14 and 1.03 of the target.
- The Golem King's `keep` is now a box of open ground inside his hall (13.25 by 9.5), not the map's whole east end, and
  he stays 1.5 clear of the door only (`door: "W"` beside `doorGap`). `hall` is the whole
  room: someone in a scallop is still in it, so he fights on and hurts them there, and gives up only past the door.
- The arch in the gatehouse, the throne and the colossus are painted inside the wall. Only The Ruins 2's shrine is a
  shape of its own. Puddles, moss and paving are paint.
- The light draws no walls, mosaics or sky over The Ruins any more and keeps most of the painting's colours (`least` in
  `keepPetals`); the haze towards the back is thinner, so the landmarks read.
- Tests that need the old wall 1.5 thick put it back with `onWalledRuins` (`test/walledRuins.ts`).

## The Outpost redrawn on curves (1 Jan 2027, `feat/plains-redraw-outpost`)

A hunters' camp at dusk, 19.8 by 14.6, inside one winding palisade (`outline` of the new kind `palisade`). Three hollows
open off one yard of trodden earth: the shop's, the mountain gate's under the watchtower, and the bonfire's.

- **What stands is solid.** The shop's tent, the watchtower, the lanterns, the covered wagon and the camp tent are all
  painted behind the palisade's line, where nobody walks. The rugs, flagstones, straw and puddles are flat.
- **The spots that moved:** Daniel Kim to (-3.7, -3.3), in front of his counter; the bonfire to (3.4, 1.1), in the middle
  of its own hollow with at least 4.3 units to the palisade all round; the start between them. Convex only checks that
  you are in The Outpost, and an app with the old drawing is asked to update (`round` 2).
- **No tree.** One that keeps the 3 unit rule would stand in the yard where people gather.
- **Gate walks:** S to N 16 to 17.5 units, S to E 14.4 to 16.3, S to W 5.6 to 6.4, N to E 6.3 to 6.9, N to W 15.8 to
  17.1, W to E 16.4 to 18.3. The longest is 13% longer.
- **Light:** the same lantern evening with less blue over the trodden earth, and a small pool under each painted lantern. The
  palisade keeps its painted wood (`WALLS_KEPT`) and the green of the wood behind it goes to night with the rest.
- **Plants** keep off the yard (`trodden` on a map, read by `plantGrows`).

## The Blossom Terraces redrawn on curves (1 Jan 2027, `feat/plains-redraw-terraces`)

Walls are curved terrace walls of fitted stone with banks of azaleas on top (`outline` of kind `terrace`): where the wall is
north of the ground you see its face, a step up the hill, and where it is south you see its coping stones and the drop.
One landmark a map, all behind a wall: a red shrine gate, a pagoda between two falls, a bell tower, and the oldest tree.

- **Streams bend now.** They were boxes from the fence to the bottom, which would have cut straight through a winding wall.
  A stream is a list of bends (`streams`), 2.2 wide, flat across the hill and curved between them (`streamMiddle`). It
  lies wholly on open ground: it starts under a fall in one wall and ends at the lip of another, and The Terraces 3's comes
  out of a stone arch on the far side of a wall. A gap in the walls for a straight stream would have been less to write, but
  it is the ruler-straight strip the redraw is meant to lose.
- **A stream carries you along its bends** at the same 0.7 units a second downhill, so you keep your place between its banks.
  It slows to nothing over the last 0.4 to each bank and below its source: the phone and the room can disagree by a hair
  about who is in the water there, and then neither runs away from the other. At its end it lets you stand.
- **Older apps** hold the straight streams and walls. They are asked to update before they go in (`round` 5), so nobody is
  ever carried one way on the phone and another in the room.
- **Monsters:** as many as before at every party size (`crowd` 1.4, 1.42, 1.4 and 1.1; The Terraces 2 and 3 one fewer at one size each).
- **Gate walks:** The Terraces 1 28.3 to 29.7 units, 2 27.1 to 27.5, 3 28.2 to 29.0, 4 15.2 to 15.7.
- **The Terraces 4:** the Paper Dragon wakes at (14.5, 10.2) on the drawing, in a clear round 13 across between its four
  solid lanterns, and a ring of old paving marks the spot.
- **Light:** the same four times of day. The pictures are painted at their own hour, so the light lays less colour over them,
  the walls and bushes keep most of theirs (`terrace` in `WALLS_KEPT`), and the leaves on The Terraces 3 and 4 take the evening and the night with the grass.

## The Mountains redrawn on curves (1 Jan 2027, `feat/plains-redraw-mountains`)

The wall is snow-capped rock and glacier ice: one `outline` of kind `ridge` round each map.

| Map | Size | Shape | Landmark | Walk between its gates, before and after |
| --- | --- | --- | --- | --- |
| The Mountains 1 | 28 by 22.2 | A switchback of three ledges, two fingers of ice between them | A woolly mammoth frozen in the lower finger | 48.0, 48.7 |
| The Mountains 2 | 29 by 16.5 | A horseshoe round a spur, with a bay at each foot | A white shrine with prayer flags, up on the spur | North to north 29.3, 29.1; to The Terraces 4 from The Mountains 1 6.2, 6.5, from The Mountains 3 27.6, 28.1 |
| The Mountains 3 | 29 by 18 | The pass, a gap between two ice horns, and a round shelf | The Great Yeti's den, a lit cave high in the peak at the shelf's north-east corner | 14.9, 7.0 and 7.2, as before |

- No map holds more monsters than before at any party size (`crowd` 1.38, 1.22 and 1.21).
- The Great Yeti's `keep` is the part of the shelf that is open from the fence to the bottom, 12.5 wide, so every lane of
  his avalanche inside it still runs the whole way. `hall` adds the round east end: someone there is still on his shelf
  and he fights on, and the lanes beside them still fall. `door: "W"` keeps him 1.6 clear of the pass and no other side.
- Deep snow is drawn as a wind-blown drift inside the ellipse that slows you (`plainsBake.mjs`). The frozen pools, the
  faint drifts, the pawprints and the patches of turf are paint: you walk over them at full speed.
- The light draws no ice walls or peaks of its own over The Mountains any more (`areaArt.mjs` is gone) and keeps most of
  the painting's colours. The Mountains 3 keeps its dusk; the rock outside fades into it (`walls` in `plainsMoods.mjs`) and
  the den glows.

## The Desert redrawn on curves (1 Jan 2027, `feat/plains-redraw-desert`)

The wall is layered sandstone: one `outline` of kind `mesa` round each map.

| Map | Size | Shape | Landmark | Walk between its gates, before and after |
| --- | --- | --- | --- | --- |
| The Desert 1 | 38.5 by 20.5 | A valley bent round a mesa, the gates at its east end | The oasis: a green pool 7.7 by 5.4 with reeds and three palms on its island, open all the way round | 10.0, 11.1 |
| The Desert 2 | 37 by 17.5 | Two basins and a pass 5.8 units wide at its narrowest between two mesas | A natural stone arch in the north mesa | West to east 30.7, 33.7; to The Caverns 2 from The Desert 1 26.8, 29.7, from The Desert 3 8.2, 9.5 |
| The Desert 3 | 27.5 by 23.2 | A wide bowl with two coves in the east | The skull and ribs of a far older wyrm, in the rock between the coves | 11.8, 12.4 |

- No map holds more monsters than before at any party size (`crowd` 1.02, 1.19 and 0.99).
- The pool is a shape of its own, kind `oasis`: solid to walkers, like the old one, and it keeps its painted colours. Sand
  worms, moles and the Sand Wyrm never burrow at someone across it or across rock (`clearWay` in `pickMove`).
- The middle of The Desert 3 is open: 5.6 units or more from where the Sand Wyrm wakes to any rock. The swirl there is paint.
- The ripples, salt pans, cracked clay and the ring of stones round the sinkhole are paint too. Nothing that looks like a
  dune stands on open ground.
- The light draws no mesas, dunes or oasis of its own any more, and keeps most of the painting's colours. The Desert 3
  keeps its violet dusk.

## The Caverns redrawn on curves (2 Jan 2027, `feat/plains-redraw-caverns`)

Five maps, The Caverns 1 to 4 and The Lantern Camp. Walls are flowstone (`outline` of kind `rock`): north of the ground you see
a wet cliff up to the roof, south of it the lit lip of the rock, with black chasms beyond some of them. Each map has a colour
of its own: slate blue, brown earth, periwinkle and violet, ash grey, and a warm rose camp.

- **What a dark map's picture goes through:** the field is drawn at 30% over navy, and every light is a round window onto the
  same picture at full strength. So a wall must read by its own light and dark: a pale lip, an ink line, a dark face.
  `plains-light.mjs` no longer tints a curved cave, which would grey the paint; it still adds the drips, the gates' gleam and a
  little sparkle at each crystal.
- **A landmark with a light of its own** (`glow` in a cave's spec, beside `daylight`): a lamp that never goes out, drawn as a
  crystal's is and costing nothing a frame. The glow-worm grotto (The Caverns 1), the moles' mine (2), The Geode (3) and the
  great web (4). The room counts it as light too, as it does daylight, so auto-lock picks a monster in it and a pale newt that
  wanders to the mine falls asleep there.
- **Crystals:** as many as before (3, 3, 4 and 6), moved onto the trail. With every crystal lit, no spot on a trail is more than
  3.6 units past a light.
- **The Caverns 3:** the pocket in the middle is now The Geode itself, a split stone open at its west end. It is 1.65 thick at
  its thinnest, so a blink over it always lands a full step away from where the phone first drew it.
- **The Crystal Spider** keeps to a box 14 by 12.2 inside her round hollow (`keep`), with `hall` for the whole room and `door` E,
  so nobody in a corner of the hollow is out of the fight. The five crystals ring her at 4.7 to 6.2 units.
- **The Lantern Camp:** Wilfred's stall stands in the back wall at the west, the campfire is at (14.2, 13.6) on the drawing
  with room all round it, and there is a quiet nook by a tent in the east. It is a
  cave, so the meadow plants, butterflies, birds and the field fence the game drew over it are gone.
- **Monsters:** as many as before at every party size or fewer. The nearest is 1.05 to 1.13 times as far as in The Plains 1 (was
  1.08 to 1.18).
- **Gate walks:** The Caverns 1 26.7 to 27.9 units. The Caverns 2 33.9 to 33.6 between the camp and The Caverns 3, 24.6 to 22.6 from the
  camp to The Desert 2, 15.4 to 16.7 from The Caverns 3 to it. The Caverns 3 30.6 to 30.9. The Caverns 4, from its gate to where the spider wakes,
  21.5 to 21.9. The camp 22.7 to 24.7.
- **Older apps** hold the old walls. They are asked to update before they go in (`round` 5, 4, 2, 3 and 2).

## The Metro redrawn on curves (2 Jan 2027, `feat/plains-redraw-metro`)

The walls are glazed station tiles and, where the roof has come down, heaps of masonry: one `outline` of kind `fall` round
each map. Each map has its own tiles: green, blue, striped brick, and burgundy with gold.

| Map | Size | Shape | Landmark | Walk between its gates, before and after |
| --- | --- | --- | --- | --- |
| The Metro 1 | 31 by 17 | An S between two cave-ins, one north of the line and one south of it | Sand from The Desert falling through a hole in the roof, half burying a ticket booth | 22.8, 23.4 |
| The Metro 2 | 35 by 20.5 | Four bays round the crossing | The old station clock | 30.7, 31.7 |
| The Metro 3 | 35 by 20.5 | Two bays behind the north siding, a small bay and a wide platform behind the south one | A crane with a carriage still hanging from it | W to E 35.6, 36.0; W to S 23.6, 22.5; E to S 15.1, 15.7 |
| The Metro 4 | 36 by 20.4 | The loop, and a chequered concourse through a gap in the fallen roof | The booking hall, with its glass dome | 16.8 to where the engine starts, 17.9 |

- **The rails** are as they were: straight, 2.5 wide and open from edge to edge. Each end fades into the dark of its tunnel,
  and The Metro 2's north line comes out of a black tunnel mouth that runs up to the top of the picture, so a train never
  crosses a wall. `plainsMapShapes.test.ts` holds a track clear to 0.6 past the map's edge.
- **The Runaway Engine's loop** is the same size (18 by 13) and a lap takes as long. The west spur runs into a tunnel between
  two tongues of rubble. Both levers have 2.1 units of open floor round them, and a steel plate painted under each. The
  concourse, where no coal lands, starts at the gap (x 29.2 on the drawing).
- **The Metro 3's carriages:** three stick out of the cave-ins and one lies across the south siding on its own, a shape of
  kind `carriage`. Crickets go round them as before.
- **Lamps:** The Metro 2's eight lamps each stand over a mosaic in the floor. `plains-light.mjs` takes its pools from
  `lamps`, so the moths' loops and the light can't disagree, and the other three maps' from one list of spots in the drawing's units.
- **Light:** still cool over the north platforms and amber over the south ones. The bake tints a curved Metro map less
  (`OWN_LIGHT` in `plainsBake.mjs`), as the painting has its own shade.
- **No fence** is drawn over The Metro any more (`hasFence`), and below each map the strip is the colour of its own rubble.
- No map holds more monsters than before at any party size (`crowd` 1.05, 1.01, 1.18 and 1.1).
- Puddles, moss, mosaics, arrows, floor plates, the chequered tiles and the sand below the heap are paint. The archways are
  all bricked up or shuttered, so none looks like a way out.
- **Older apps** hold the old walls. They are asked to update before they go in (`round` 3, 3, 2 and 4).

## The Cloudtop redrawn on curves (2 Jan 2027, `feat/plains-redraw-cloudtop`)

Three islands of cloud. The wall is the drop, an `outline` of kind `sky`, and so is each hole.

- **How an edge reads:** a thick rim of lit cumulus outside the line, a blue line at its foot, the cloud's shaded underside hanging
  below every south edge, and deep blue sea with small islands far down. The floor is flat and pale. Soft cloud you wade through
  (`snow`) is a low white drift on the floor with no dark outline.
- **The outline is scalloped** in billows 3 to 5 units long and half a unit deep, so it looks like cloud and you still slide along it.
- **Landmarks** hang in the sky outside the ground, so none needs a wall of its own: the moored airship (The Cloudtop 1), the whale
  of cloud (2), the shut castle gate (3). Nobody can go through that gate: it is paint behind the rim.
- **Light:** `cloudAfterglow` still grades the floor. The rim, the landmarks and the sky keep 90% of their painted colours
  (`WALLS_KEPT.sky`), in the holes too. There is no fence up here, so the sky starts at the rim's foot and not 0.8 behind it. The
  Cloudtop 3 is painted darker, as the storm.
- **The strip under the map** is the colour of the shaded cloud, one a map (`plainsEdges`).
- **Monsters:** as many as before at every party size or fewer, 8, 7 and 8 for one person. `crowd` is 1.17, 1.35 and 1.18
  (was 1.95, 1.5 and 1.4), as there is more ground. For two people the nearest is 1.02, 1.08 and 0.99 times as far as in The
  Plains 1 (was 0.98, 1.03 and 1.01).
- **Gate walks:** The Cloudtop 1 18.7 to 19.9 units, The Cloudtop 2 23.1 to 21.1. The Cloudtop 3 has one gate.
- **Older apps** hold the old walls. They are asked to update before they go in (`round` 2 for all three).
- `plains-cloudtop-art.mjs`, which drew the old fields, is gone.

## The dungeons redrawn on curves (2 Jan 2027, `feat/plains-redraw-dungeons`)

Three maps, each a sheet of separate rooms. Monsters, waves, health, rewards and levels are as they were.

| Room | Shape | Ground against before |
| --- | --- | --- |
| The Sunken Temple 1 | a flooded porch, a broken arch in its apse | 0.89 |
| The Sunken Temple 2 | three apses, a carved stone face in each, two of them fountains | 0.95 |
| The Sunken Temple 3 | two lobes round a jungle tree's roots | 0.91 |
| The Sunken Temple, the hall | a great round sanctum; a feathered serpent of jade stone is its wall, and rises over a step pyramid | 0.89 |
| The Café Cellar 1 | three brick vaults: sacks, kegs, and an oak door with a cat flap and a cat | 0.96 |
| The Café Cellar 2 | a round-ended keg cellar | 0.92 |
| The Café Cellar, the hall | a round tasting room under a copper coffee roaster, the cat asleep on it | 0.91 |
| The Dark Quarry 1 | cut in three steps, with a crane and a scaffold | 0.92 |
| The Dark Quarry 2 | three drill bores, the drill still in the middle one | 0.95 |
| The Dark Quarry 3 | pointed bays between seams of glowing crystal | 0.92 |
| The Dark Quarry, the hall | the stepped floor of the pit, under a giant ammonite half cut from the rock | 0.87 |

- **How rooms are kept apart.** A layout has one outline, so it runs through all the rooms of a sheet by narrow passages, and a curve (a
  plug) fills each passage from room to room. Where a plug shows in a wall it is painted as a shut door, a boarded mine or a stone face.
  `plainsDungeonRooms.test.ts` samples all the open ground every 0.07 units: each spot is in one room's `box`, in no other's, and no walk, push,
  charge, leap or blink gets out.
- **You see only your own room.** `DungeonGround` says what each room's picture covers (`painted`), and the phone lays the dark between the
  rooms over the others' (`OtherRooms` in `Temple.tsx`), in the picture's own colour, so no edge shows. The minimap still shows the whole sheet.
- **Spawns.** A wave's spots are picked in the room's `box` and kept only if they are 0.6 or more from a wall (`isOpen`), so nothing
  comes out of a rounded corner or bunches along it.
- **The boss, its arms and where you arrive** keep the places they had to each other. The Lamplighter and the kettle too.
- **The ground** is painted by Gemini Neon, a room at a time over a drawing of its shape, and put back on the sheet at its place. Where paint
  ran over a wall's foot it was pulled back, so the painted line is the one you walk along. The bake leaves it alone: it has its own light
  (`DUNGEON_QUALITY` in `plainsBake.mjs`), and ships as WebP, lighter than the JPEGs were.
- **Older apps** are asked to update before they go in, as on every map that changed shape.
