# Plan: cheaper red potions, and greater and mega potions

## Decided (Daniel, 6 Dec 2026, grill round 2: Q97 to Q106)

These answers settle this plan's open questions; where they differ from "Open questions" below, this section wins. Q106: "just put them as drafts with implementation guide for other agent to use": this stays a plan for another agent to build.

- **Q99, potions: yes, with one change: "you can choose which one from the bag, it looks different".** Packs for 1 coin each (10 red, 4 greater, 2 mega), no level requirement, 100 of each type at most, the same 0.5 s gap, a "buy 5 packs" button under the 10-coin confirm, old apps see only red. But **no auto-pick**: the player chooses in the Bag which potion the HUD's potion slot drinks (tap a potion in the Bag to put it in the slot; save the choice per account, additively; default red), and each potion looks clearly different (its own bottle shape and colour, in the slot, the Bag and the shop). If the chosen type runs out, the slot shows it empty (don't silently switch).
- The other open questions: as recommended in this plan.

A plan only. Nothing here is built. It is written so an agent who has never seen this conversation can build it
without asking. Where it says "Daniel's answer", that is settled; everything under "Open questions" is a
recommendation waiting for him.

**Prerequisites:** none. Written against `main` at 2.16.3 (`9c8152fd`). #787 (The Forest 2 and 3) is in flight
and touches `shared/plains.ts`, `PlainsView.tsx` and `usePlainsRoom.ts`, but none of the potion code; if it merges
first, re-check the line numbers below and nothing else.

## Daniel's words

6 Dec 2026: "change the price of potion to 10 for 1 coin ... also add a greater potion which heals 75 which is 4
for 1 coin, and mega potion which heals for 150 is 2 for 1 coin".

What this replaces (`docs/plains/DESIGN.md`, "PR 4: Potions and the fountain", Q57 and Q68, 4 Dec 2026): a red
potion heals 30 HP, Wilfred sells them only in packs of 5 for 1 coin, and you carry at most 100.

## What's there today

- **The catalogue** (`shared/plainsPotions.ts`): `POTIONS` has `red-potion` (heals 30 HP, `packPrice` 1, on sale) and
  `blue-potion` (MP, not on sale, its slot hidden since Q72). One pack size for all, `POTION_PACK = 5`;
  `POTION_CARRY_MAX = 100` for each kind; `DRINK_GAP_MS = 500`. `potionsOf` keeps only known ids, whole, 0 to 100;
  `roomFor` and `packsThatFit` work out what still fits; `afterDrinking` takes drunk potions off.
- **Buying** (`convex/plains.ts`, `buyPotions`, line 568): `{ potion, packs }`; needs you at Wilfred (`atWilfred`),
  refuses a potion not `onSale`, a pack count that isn't a whole number from 1, more packs than fit ("You can carry
  100 at most."), or too few coins. Adds `packs × POTION_PACK` potions, takes `packPrice × packs` coins from
  `worldWallets`, writes a `coinLedger` row (`kind: "potion-buy"`, `item: <potion id>`). Returns
  `{ balance, coins, held }`.
- **The shop** (`src/world/plains/WilfredShop.tsx`, the `tab === "potions"` branch; the tab itself is in
  `src/world/shopTabs.ts`): one row per `onSale` potion (`PotionIcon`, name, "Heals 30 HP", "You have N / 100") with
  two buttons from `BUY_PACKS = [1, 10]`: "Buy 5" for 1 coin and "Buy 50" for 10. A button is dimmed while busy,
  when the packs don't fit, or when you can't pay. From 10 coins Wilfred asks first (`needsConfirm`,
  `CONFIRM_FROM_COINS = 10` in `shared/plainsGear.ts`, whose comment mentions "50 potions for 10 coins").
- **Holding them** (Convex): `plainsProfiles.potions`, `v.optional(v.record(v.string(), v.number()))`
  (`convex/schema.ts` line 621). `mine` and `joinFor` return `potionsOf(row.potions)`. A milestone's drunk potions
  come off in `saveMilestone` (`afterDrinking(potionsOf(saved.potions), after.potions)`, line 192). The HTTP save
  (`convex/plainsServer.ts` line 67) takes any `{ id: count }` record.
- **The room** (`shared/plainsRoom.ts`): `{ t: "drink", potion }` → `askDrink` if `isPotionId`; `welcome` carries
  `potions`; drunk potions go in `Pending.potions` and the minute checkpoint save.
- **The drink** (`shared/plains.ts`, `drink`, line 1614): does nothing while dead, inside the gap, with none left,
  for a non-HP potion, or at full HP; otherwise heals `min(amount, max HP − HP)`, takes one, sets the next drink
  0.5 s on and sends `{ kind: "drink", fighter, potion, healed, left }`.
- **The phone** (`src/world/plains/usePlainsRoom.ts`): `drink(potion)` (line 886) checks the same things against its
  own HP (`hpRef`) and held count (`heldRef`, set from `welcome` and from each `drink` event's `left`), shows the
  heal at once (`hpWhileDrinking` in `predict.ts`), and puts it back after 1 s with no answer (`DRINK_WAIT_MS`).
  The frame carries `potions` and `drinkReady`.
- **The slot** (`src/world/plains/PlainsView.tsx`, lines 488 to 501 and 629 to 647): one ring, always the red potion
  (`drink(RED_POTION)` from a `Gesture.Manual` so it works while walking), its count in a pill, dimmed at 0, border
  dulled while the 0.5 s gap runs (`potionWait`). The HUD editor (`HudEditor.tsx`) moves it as the `"potion"` piece
  and draws `PotionIcon potion={RED_POTION}`.
- **The look**: `PotionIcon.tsx` draws a bottle in code (cork, neck, round bulb, shine) in
  `palette.ts` `plains.potions[id]` (red `#E0514F`, blue `#4F8FE0`). There is no PNG. Drinking draws `DrinkAura`
  (`PlainsView.tsx` line 892: a red ring and rising sparks, `colours.drinkGlow`), seen by everyone, from the
  `heal` effect `fieldEffects.ts` makes from the `drink` event (line 76).
- **The Bag** (`FieldsBag.tsx` line 84): lists every potion id you hold, with its icon and count.
- **How to play** (`QuestCard.tsx` line 20): "Tap the red potion to drink one (Wilfred sells 5 for 1 coin) …".

## Decisions

### The potions

| Id | Name | Heals | Pack | Price a pack | HP a coin | On sale |
| --- | --- | --- | --- | --- | --- | --- |
| `red-potion` | Red potion | 30 HP | **10** (was 5) | 1 coin | 300 (was 150) | yes |
| `greater-potion` | Greater potion | **75 HP** | **4** | 1 coin | 300 | yes |
| `mega-potion` | Mega potion | **150 HP** | **2** | 1 coin | 300 | yes |
| `blue-potion` | Blue potion | 30 MP | 5 | 1 coin | - | no (unchanged) |

Every HP potion gives the same 300 HP a coin, so the bigger ones don't save coins. What they buy is speed and room:
with one drink every 0.5 s, red heals at most 60 HP a second, greater 150 and mega 300, and 100 megas carry five
times the HP of 100 reds.

### The price model: packs

"10 for 1 coin" is a **pack**: each potion gets its own pack size (`pack`), and a pack always costs 1 coin. You buy
whole packs, as today. No fractional prices, so coins stay whole numbers everywhere (`worldWallets`, the ledger,
the shop's prices). This is the existing model with the pack size moved from one constant onto each potion.

### Carrying

Still **100 of each kind** (`POTION_CARRY_MAX`), so up to 100 red, 100 greater and 100 mega. A pack that would go
over the limit is refused, as today ("You can carry 100 at most."), and its button is dimmed.

### Which potion the slot drinks: the biggest that doesn't waste

Keep **one** potion slot. A tap drinks **the biggest potion you hold whose heal fits in the HP you're missing; if
none fits, the smallest you hold.** Missing 40 HP with all three: a red (30), no waste. Missing 100: a greater (75).
Missing 200: a mega. Missing 10: a red, the smallest, wasting 20. Holding only megas: a mega.

Why this one: it needs no new control and no saved setting, it never wastes a big potion on a scratch, and when
you're low (the moment that matters) it drinks the big one. "The smallest that doesn't waste" would always pick a
red, which makes the bigger potions pointless. Cycling on a long-press adds a gesture that clashes with the slot
being usable mid-walk (it's a `Gesture.Manual` beside the joystick's), and a type chosen in the HUD editor means a
saved field, an old-app story and a second thing to remember in a fight.

The slot shows **the potion a tap would drink right now**: its icon and its count. At full HP it shows the smallest
you hold (what you'd drink after the next hit). With none of any kind: the red icon, dimmed, count 0, as today.

### Art

Drawn in code like the red potion (`PotionIcon`), not PNGs: the icon is 24 to 44 points and the bottle already
reads at that size. Each kind also changes **shape**, so the slot doesn't rely on colour alone:

| Potion | Colour | Bottle |
| --- | --- | --- |
| Red | `#E0514F` (as now) | as now: round bulb |
| Greater | orange `#F08A2C` | the same bottle with a taller bulb (height 0.66 of the icon, width 0.56) |
| Mega | cream white `#F6F1E4` with a gold cork (`#E8B83A`) | a bigger, wider bulb (0.7 × 0.7) and a gold band round the neck |

This follows MapleStory's red, orange and white potions. agy isn't needed for these; if Daniel wants painted
bottles instead, see open question 7.

The drink aura (`DrinkAura`) takes the colour of what was drunk: red, orange, or white with a gold rim.

### Level requirements, the gap, the existing potion

None, unchanged and unchanged (open questions 1, 2 and 5): any level can buy and drink any HP potion, all share the
0.5 s gap, and the red potion still heals 30.

## Older apps

Everything is additive: no schema change, no new Convex function, no new room message. Phones on a bundle from
before this release keep working; this is what they see:

- **Their potion slot** drinks only red, as now (they send `"red-potion"`). The room and Convex know red.
- **Their Bag** lists only the potion ids in their own bundle (`FieldsBag` filters `POTION_IDS` from their copy), so
  greater and mega potions they hold don't show. `potionsOf` on the phone drops unknown ids; nothing breaks.
- **Their shop** shows only the red potion, with their old labels ("Buy 5" for 1 coin, "Buy 50" for 10 coins), and
  sends `buyPotions({ potion: "red-potion", packs })` as before. Convex now gives **10 a pack**, so "Buy 5" gives
  10 and "Buy 50" gives 100 for 10 coins (and is refused unless they hold none). The toast after buying says the
  real count ("Red potion ×10."), from `held` in the reply. They can't buy greater or mega potions until they update.
- **Someone else drinking a greater or mega potion**: an old phone gets a `drink` event with an id it doesn't know.
  It only uses `healed` and `fighter` for other people (`fieldEffects.ts` line 76: a green "+75" and the red aura),
  and `potion` only for its own drinks (`usePlainsRoom.ts` line 341), which can only be red. No filter is needed in
  `filterStateFor`; check those two lines again in the oldest version still in use (`supports`/`KNOWN_SINCE` in
  `shared/plains.ts` is the pattern if one ever is).
- `welcome.potions` and `mine.potions` include the new ids; the old app reads only red from them.

## Implementation

1. **`shared/plainsPotions.ts`**
   - `POTIONS`: add `pack` to every entry and the two new potions; drop `packPrice` (every pack is 1 coin) or keep it
     at 1 everywhere if that reads clearer. Order matters, smallest heal first, since the shop and the Bag list in
     `POTION_IDS` order:

     ```ts
     export const POTIONS = {
       "red-potion": { name: "Red potion", restores: "hp", amount: 30, pack: 10, onSale: true },
       "greater-potion": { name: "Greater potion", restores: "hp", amount: 75, pack: 4, onSale: true },
       "mega-potion": { name: "Mega potion", restores: "hp", amount: 150, pack: 2, onSale: true },
       "blue-potion": { name: "Blue potion", restores: "mp", amount: 30, pack: 5, onSale: false },
     } as const satisfies Record<string, { name: string; restores: "hp" | "mp"; amount: number; pack: number; onSale: boolean }>;
     export const PACK_PRICE = 1;
     ```

   - Remove `POTION_PACK`; `packsThatFit(held, id)` becomes `Math.floor(roomFor(held, id) / POTIONS[id].pack)`.
   - Add the pick, used by both the slot's look and the tap:

     ```ts
     /** The biggest HP potion held that heals no more than `missing`, else the smallest held; null with none. */
     export const potionToDrink = (held: Potions, missing: number): PotionId | null => {
       const hp = POTION_IDS.filter((id) => POTIONS[id].restores === "hp" && (held[id] ?? 0) > 0).sort((a, b) => POTIONS[a].amount - POTIONS[b].amount);
       if (hp.length === 0) return null;
       return [...hp].reverse().find((id) => POTIONS[id].amount <= missing) ?? hp[0];
     };
     ```

2. **`convex/plains.ts`, `buyPotions`**: `count = packs * POTIONS[potion].pack`, `price = PACK_PRICE * packs`. The
   args and return validators don't change, so released apps call it as before. The error text stays.
3. **`shared/plains.ts`, `drink`**: no change; it reads `POTIONS[potion].amount`. `shared/plainsRoom.ts`: no change;
   `isPotionId` accepts the new ids.
4. **`usePlainsRoom.ts`, `drink`**: take `PotionId | "best"`. For `"best"`, resolve with
   `potionToDrink(heldRef.current, state.top - state.hp)` at the moment of the tap (from `hpRef`, the HP the phone
   shows, which already counts a drink on its way), then carry on exactly as today with that id. The room is told
   the id, never "best", so a room and an app can't pick differently.
5. **`PlainsView.tsx`, the slot**: `potionTap` and `onAccessibilityTap` call `drink("best")`. Work out
   `const next = potionToDrink(potions ?? {}, topHp - hp) ?? RED_POTION` (at full HP `missing` is 0, so it shows the
   smallest held) and draw `<PotionIcon potion={next} />` and `potions?.[next] ?? 0`. Accessibility label:
   `` `${POTIONS[next].name}, ${count} left, heals ${POTIONS[next].amount}` `` and, when the player holds more than
   one kind, `` `, ${total} potions in all` ``. TestIDs: `plains-potion` and `plains-potion-count` on the ring and the
   count, plus `plains-potion-${next}` on the icon so checks can read which one shows. (`plains-potion-red` and
   `plains-potion-red-count` aren't used by any check today.)
6. **`PotionIcon.tsx`**: a shape per potion (table above): read `bulb` width and height and an optional `band` from
   a small `POTION_LOOK` record beside the component. `palette.ts`, `plains.potions`: add `"greater-potion":
   "#F08A2C"` and `"mega-potion": "#F6F1E4"`, and `megaCork: "#E8B83A"` (or reuse the existing gold in
   `palette.ts`). `HudEditor.tsx` keeps drawing the red potion for the slot.
7. **The drink aura**: add an optional `potion?: PotionId` to the `heal` effect type (`usePlainsRoom.ts` line 88),
   set it in `fieldEffects.ts` line 76 from the `drink` event, and colour `DrinkAura`'s ring and sparks from
   `colours.potions[potion]` (red when missing: the Group Heal's `heal` effect has none and keeps its own look).
   Replace `drinkGlow` with a translucent fill made per potion, or add `drinkGlow` entries for orange and white.
8. **`WilfredShop.tsx`, the Potions tab**: one row per `onSale` potion in `POTION_IDS` order. Detail line
   `` `Heals ${amount} HP · ${pack} for 1 coin` ``, then "You have N / 100". Buttons from
   `BUY_PACKS = [1, 5]` (open question 4): red "Buy 10" (1 coin) and "Buy 50" (5 coins); greater "Buy 4" and "Buy
   20"; mega "Buy 2" and "Buy 10". The confirm dialog's name uses the plural name ("50 red potions") as now.
   TestIDs stay `wilfred-item-<id>`, `wilfred-held-<id>`, `wilfred-buy-<id>-<count>`. Check the row still fits at
   667×375 with three rows and two buttons each (the list scrolls; the row mustn't wrap).
9. **Copy**: `QuestCard.tsx` How to play: "Tap the potion slot to drink. It picks the biggest potion that won't
   waste any. Wilfred sells red potions 10 for 1 coin, greater 4 and mega 2, or rest by the Garden fountain."
   `shared/plainsGear.ts`'s `CONFIRM_FROM_COINS` comment: drop "50 potions for 10 coins".

### Tests

- `shared/plainsPotions.test.ts`: the table (amounts, packs, all on sale but blue); `potionsOf` keeps the new ids
  and still drops unknown ones; `packsThatFit` per kind (red: 91 held → 0, 90 → 1; greater: 97 → 0, 96 → 1; mega:
  99 → 0, 98 → 1, 0 → 50); `potionToDrink`: the four examples under "Which potion the slot drinks", missing 0 → the
  smallest held, none held → null, blue never picked.
- `convex/plains.test.ts`, "sells red potions in packs of 5 for 1 coin…" (line 553): rename and redo for 10 a pack
  (1 pack → 10 held, 1 coin; 9 more → 100; one more refused "carry 100"); greater 1 pack → 4 for 1 coin, 25 packs →
  100; mega 1 pack → 2, 50 packs → 100; each kind's limit is separate; ledger rows carry the right `item`; blue still
  "doesn't sell that". "potions drunk in a map" (line 361): a save drinking 2 greater and 1 mega takes each off its
  own count.
- `shared/plains.test.ts` / `shared/plainsRoom.test.ts`: a fighter at 40 / 200 HP drinking a greater heals 75 and
  sends `left`; a mega at 120 / 200 heals 80 (capped); the drink gap applies across kinds (red then mega within
  0.5 s: the mega does nothing); `pendingAfter` counts each kind.
- `src/world/plains/fieldEffects.test.ts`: a `drink` event's heal effect carries its potion; a Group Heal's doesn't.
- Run `npm run typecheck`, `npx eslint . --max-warnings 0`, `npx knip`, `npm run test:coverage`.

### Verify and hand-test

- `node scripts/verify.mjs --dry-run`. Expect the World area's web checks (CI's "Verify web"). Add a web check,
  `scripts/verify/checks/wilfred-potions.web.mjs` (listed for the World area in `scripts/verify/feature-map.json`),
  that opens Wilfred's Potions tab and checks three rows (`wilfred-item-red-potion`, `-greater-potion`,
  `-mega-potion`) and the button labels "Buy 10", "Buy 4", "Buy 2". Screenshot it, before and after.
- Hand-test on web with a private local Convex and a local room (AGENT-LESSONS: wrangler dev,
  `EXPO_PUBLIC_PLAINS_ROOM_URL`): buy one pack of each (coins go down by 3, the Bag shows 10, 4 and 2); in The
  Plains 1 get hit to about 40 missing and tap the slot (a red is drunk, the icon then shows what's next); get to
  100+ missing (a greater); 150+ (a mega, white aura); at full HP the slot shows the red. Screenshot the slot in each
  state, the shop and the Bag. On the iOS Simulator (through `verify-lock.sh`), tap the slot while walking with the
  joystick held: it still drinks. Seeded test names only.
- An older app: sign in with the e2e provider from a Node script as app version 2.16.3 (AGENT-LESSONS), buy red
  potions through `buyPotions` with `packs: 1` (10 arrive) and join a room while holding greater potions (the
  welcome is accepted; nothing else changes).

### Docs when built

- `docs/plains/DESIGN.md`: a "Potions: cheaper reds, greater and mega as built" section with Daniel's words, the
  table, the pack model, the slot's pick and what older apps see; and a pointer from Q57 and Q68 ("packs of 5") to it.
- `docs/context/world.md`, **Potion**: "A red potion heals 30 HP, a greater potion 75 and a mega potion 150; Wilfred
  sells them 10, 4 and 2 for 1 coin, and you carry up to 100 of each. The potion slot drinks the biggest one that
  won't waste any." Add **Pack** if it isn't there: "what Wilfred sells potions in: always 1 coin, 10 red, 4 greater
  or 2 mega".
- `changelog.d/<branch>.md` (### Changed: red potions 10 for 1 coin; ### Added: greater and mega potions, the slot
  picks).

## Open questions (with recommendations)

1. **Level requirements for greater and mega?** *Recommended: none.* They give the same HP a coin as red, and the
   0.5 s gap already limits healing; a Lv. 1 Beginner has only 50 HP to fill, so a mega is mostly wasted on them, and
   the slot won't pick one unless they're missing 150. (If Daniel wants a gate: greater from Lv. 10, mega from Lv.
   20, checked in `buyPotions` and in the shop's button.)
2. **Change the red potion's 30 HP?** *Recommended: no.* Daniel changed only its price.
3. **Let players pin a potion kind instead of the automatic pick?** *Recommended: not now.* Ship the automatic pick;
   if players ask, add a long-press menu on the slot (Auto, Red, Greater, Mega) saved as an optional `potion` on
   `plainsProfiles.hud` (`convex/plainsHudData.ts`, additive), which older apps would drop when they save the HUD.
4. **The second buy button**: 5 packs (red 50 for 5 coins) or 10 (red 100 for 10 coins, the whole carry, so it's
   refused whenever you hold any)? *Recommended: 5 packs.* Its price is under `CONFIRM_FROM_COINS` (10), so it no
   longer asks first; 10 coins is still asked for on gear.
5. **One drink gap for every kind?** *Recommended: yes, 0.5 s.* A longer gap for megas would make the slot feel
   slow at the moment you need it.
6. **100 of each kind, or 100 potions in all?** *Recommended: 100 of each*, as today's per-kind limit already works.
7. **Code-drawn bottles or agy paintings?** *Recommended: code-drawn*, matching the red potion and sharp at every
   size. If Daniel wants paintings, agy (Gemini) draws three bottles in Garden classic at 256×256 with a clear
   background into `docs/plains/art/`, copied to `assets/images/plains/`, and `PotionIcon` draws the image.
8. **The blue potion** stays hidden and off sale until MP exists (Q59, Q72). *No change.*
