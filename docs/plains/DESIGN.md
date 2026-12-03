# The Plains: design (grilled, PR 1 ready to build)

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
4. **Two workers, deployed only by CI**, never from this Mac: `the-shed-plains-dev` (talks to dev Convex, used by staging) and `the-shed-plains` (prod Convex). A new workflow, `plains-deploy.yml`, runs `wrangler deploy` with those secrets: dev after the dev Convex deploy, prod inside the release chain before the over-the-air update is published, so phones never get an app that needs a room that isn't there. The worker lives in its own folder (`plains-server/`, its own `package.json`), so the app's `package.json` and its native fingerprint don't change.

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

Leave asks first and costs EXP, while the portal needs you to stand on it; Q30's second change has both.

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

## Round 8: PR 4 potions (asked 4 Dec 2026)

Daniel was asked these before sleeping. Each is built on its recommendation until he answers.

❓ **Q57** - **Red potion**: Wilfred gets a 4th tab, Potions. A red potion heals 50 HP, costs 1 SOW coin, and you carry at most 99. Drink by tapping its slot, 0.5 s between drinks, and you keep walking. The room reads your potion count at `joinFor` and reports potions drunk inside the normal batched milestone saves; drinking never calls Convex.

_Status:_ ⏳ **Provisional** (round 8, Daniel asleep; recommendation taken).

---

❓ **Q58** - **No more slow healing**: remove Q25's auto-regen. HP is full on a level up, on entering a map and on respawning in the Garden (you come back into a map at full HP). No healing in a map except potions.

_Status:_ ⏳ **Provisional** (round 8, Daniel asleep; recommendation taken). Replaces Q25.

---

❓ **Q59** - **Blue potion**: the blue slot is drawn but locked until PR 8 (skills), which starts selling blue potions (30 MP, 1 coin).

_Status:_ ⏳ **Provisional** (round 8, Daniel asleep; recommendation taken).

### PR 4 as built

- **Rules** live in `shared/plainsPotions.ts` (catalogue, carry limit, drink gap) and `shared/plains.ts` (`askDrink`, the `drink` step in each tick, the `drink` field event). A drink at full HP, while dead, with none left, or inside the gap does nothing, so no potion is wasted. Only HP potions can be drunk until MP exists.
- **The room** takes `{ t: "drink", potion }`, starts each fighter with the count `joinFor` gives (capped at 99), tells the phone that count in `welcome`, and adds potions drunk to `Pending.potions`. Potions alone make a batch worth saving, but only at the minute checkpoint or on leaving; they never force an early save.
- **Convex**: `plainsProfiles.potions` (optional record) and the `coinLedger` kind `potion-buy`, both additive. `buyPotions(potion, count)` needs you in the Garden like Wilfred's other trades. A milestone's `potions` are taken off what you hold, never below none.
- **The phone** shows the count left on the red slot, takes a potion off it and fills the HP bar as soon as you tap, and lets the room's `drink` event settle both (or puts them back after 1 s with no answer). Everyone in the map sees a green heal number over the drinker. Older apps ignore the new event kind and the `welcome` field.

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
- **Merge, but closed in production** (Daniel: "let them merge once they're ready but disable the game in prod for now"). `plainsOpenOn` (shared/plains.ts) is false for the production Convex deployment. The app hides the Garden's Plains portal, its label, the signpost's tap and the World map; `world.travel` refuses The Plains; the room's join gets `null`, so a room says denied. Opening it is removing `giant-bloodhound-191` from `PLAINS_CLOSED_ON`, in a release.

## Staging feedback round 3 (4 Dec 2026, PR 2)

- **Corpse over the player** (Daniel: "when the snail fades after dying it show over the player even if the player is in front"). The fading corpse was drawn in the effects layer over the whole scene; it is now a `CorpseView` in the scene's depth-sorted list, by its z.
- **Lock-on faces the snail, on the client** (Daniel: "lock in should be client-side always facing the mob"). A double tap's lock shows at once (`lockRef`, until the room agrees or 1 s passes), and while locked your drawn heading points at the snail as drawn, whatever the stick says.
- **Minimap fades over you or a snail** (Daniel: "the map should fade and show the mob behind it"). When your feet, middle or head, or any snail's, project inside the minimap's box (plus 6 px, and its title), it drops to 30% opacity.
- **Smaller, slower snails** (Daniel: "a little bit smaller and a tiny bit slower"). Art 0.8 units wide (was 0.95); wander 0.42 and chase 0.58 of walking speed (were 0.5 and 0.65).

## Next agent: start here

1. **PR 1 and PR 2 are fully decided** (rounds 1 to 4, 3 Dec 2026). Build from the statuses above, not the recommendations: where they differ, the status wins.
2. **Grill again before the later PRs.** Still open, and only needed for their own PRs: what Wilfred sells and for how many coins (PR 3); potion prices and strength (PR 4); The Plains 2 and 3 monsters' numbers (PR 5); classes (PR 6). Ask them as a round before starting that PR. Keep `docs/context/world.md` ("The Plains") and `docs/adr/` up to date as terms and decisions settle (Matt Pocock's grilling and domain-modeling skills).
3. **The PR split (Q1, accepted):**
   1. Portal to The Plains 1 (replacing the Beach for updated apps) · landscape · joystick + tap to walk · attack button with empty skill and potion slots · bigger map, camera follows · green snails spawn, chase you, die, respawn · HP and EXP bars · levelling to 10 · death → Garden, losing half the EXP towards the next level · starter sword. Plus the World map and Minimap (Q23). The game rules live in `shared/` as plain TypeScript so the Durable Object room can run the same code.
   2. The Durable Object room: shared maps, the room writes milestones to Convex, the `plains-deploy.yml` workflow. PR 1 stays a staging draft and merges together with this one (Q12).
   3. Wilfred Teh by the notice board, buying weapons and armour for SOW coins, selling spoils for 1 coin each.
   4. Red and blue potions in their slots. This PR removes the slow auto-healing from Q25.
   5. The Plains 2 and 3 (red and blue snails…), with edge portals showing recommended levels and no minimum level (Q18).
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
