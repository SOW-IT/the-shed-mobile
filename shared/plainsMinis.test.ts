import { describe, expect, test } from "vitest";
import {
  acceptClaim, addFighter, advance, arrivalSpot, expToNext, HIT_AT_MS, HUNTING_MAPS, inLane, isBossKind, isMiniKind, killTimesAfter, levelToEnter, mapMonsterKinds, markShape, maxHp, MINI_BOSSES, MINI_FIRST_MS, MINI_RESPAWN_MAX_MS,
  MINI_RESPAWN_MIN_MS, miniOn, MONSTERS, monstersFor, newField, newFighter, NOTHING_PENDING, pendingAfter, plainKind, PLAINS, PLAINS_MAPS, questsAfterKills, questsOn, questTargets, saveDue, STEP_MS, SWING_MS,
  TRAIN_MONSTER_SHARE, treePower, touchRoll, unseenBy, type Field, type FieldEvent, type MiniKind, type MonsterKind, type PlainsMap,
} from "./plains";
import { isClosed } from "./closedPlaces";
import { BARE, GEAR, isGearId, swordDamage, type GearId, type GearSpec } from "./plainsGear";
import { WALK_SPEED } from "./world";

const T0 = 1_000_000;
const MINI_MAPS = HUNTING_MAPS.filter((map) => miniOn(map) !== undefined);
const mini = (map: PlainsMap): MiniKind => {
  const kind = miniOn(map);
  if (!kind) throw new Error(`${map} has no mini boss`);
  return kind;
};
const middle = (map: PlainsMap) => Math.round((PLAINS[map].recommended[0] + (PLAINS[map].recommended[1] ?? PLAINS[map].recommended[0])) / 2);
const minisIn = (field: Field) => field.monsters.filter((m) => isMiniKind(m.kind));
const alone = (map: PlainsMap, seed = 7) => {
  const field = newField(map, T0, seed);
  addFighter(field, newFighter("me", { level: middle(map), exp: 0 }, arrivalSpot(map, PLAINS[map].portals[0].to), T0));
  return field;
};

// The pace test's yardstick (shared/plainsPace.test.ts): one roll of the best weapon a swing, with the tree's power.
const secondsToBeat = (level: number, kind: MonsterKind) => {
  const best = Object.keys(GEAR)
    .filter(isGearId)
    .flatMap((id) => {
      const spec: GearSpec = GEAR[id];
      return spec.slot === "sword" && spec.damage && spec.level <= level && spec.job === (level < 10 ? undefined : "warrior") ? [{ id, max: spec.damage.max }] : [];
    })
    .reduce((a, b) => (b.max > a.max ? b : a));
  const { min, max } = swordDamage(level, best.id);
  return (Math.ceil(MONSTERS[kind].hp / (((min + max) / 2) * treePower(level))) * (level < 10 ? SWING_MS : 1000)) / 1000;
};
const WALK_S = 3;
const armourAt = (level: number, slot: "helmet" | "body") =>
  Object.keys(GEAR)
    .filter(isGearId)
    .filter((id) => GEAR[id].slot === slot && GEAR[id].level <= level)
    .reduce<GearId | null>((best, id) => (best === null || GEAR[id].level > GEAR[best].level ? id : best), null);

describe("mini bosses: a big one of a map's own monsters (Daniel, 24 Dec 2026)", () => {
  test("every map with monsters has either a final boss or a mini boss, never both; The Outpost, The Lantern Camp, The Sunken Temple and a map not open yet have neither", () => {
    for (const map of PLAINS_MAPS) {
      // The Terraces' bosses come in the PR after their monsters, which takes the closed maps out of this again.
      const hunting = HUNTING_MAPS.includes(map) && !isClosed(map);
      expect(Number(PLAINS[map].boss !== undefined) + Number(miniOn(map) !== undefined), map).toBe(hunting ? 1 : 0);
    }
    expect(MINI_MAPS).toHaveLength(20);
  });

  test("none comes to The Sunken Temple, and none is among its monsters: its idol and arms are its only bosses", () => {
    expect(miniOn("temple")).toBeUndefined();
    expect(mapMonsterKinds("temple").filter(isMiniKind)).toEqual([]);
    const field = newField("temple", T0, 7, { id: "run", level: 45, size: 2 });
    for (const id of ["a", "b"]) addFighter(field, newFighter(id, { level: 45, exp: 0 }, PLAINS.temple.start, T0));
    const seen = new Set<MonsterKind>();
    while (field.now < T0 + MINI_FIRST_MS + MINI_RESPAWN_MAX_MS) {
      for (const f of Object.values(field.fighters)) if (!f.dead) f.hp = maxHp(f.level, f.job);
      advance(field, field.now + STEP_MS);
      for (const m of field.monsters) seen.add(m.kind);
    }
    expect(field.miniAt).toBeUndefined();
    expect(seen.size).toBeGreaterThan(0);
    expect([...seen].filter(isMiniKind)).toEqual([]);
  });

  test("none comes to a map that isn't open yet, however long a room there stays open", () => {
    for (const map of ["terraces1", "terraces2", "terraces3", "terraces4"] as const) {
      expect(isClosed(map), map).toBe(true);
      expect(miniOn(map), map).toBeUndefined();
      const field = alone(map);
      advance(field, T0 + MINI_FIRST_MS + 2 * MINI_RESPAWN_MAX_MS);
      expect(field.miniAt, map).toBeUndefined();
      expect(minisIn(field), map).toEqual([]);
    }
  });

  test("each is one of its map's own monsters, no two in an area alike, bigger in everything and never a final boss", () => {
    for (const map of MINI_MAPS) {
      const kind = mini(map);
      const [big, plain] = [MONSTERS[kind], MONSTERS[plainKind(kind)]];
      expect(PLAINS[map].monsters, map).toContain(plainKind(kind));
      expect(isBossKind(kind)).toBe(false);
      expect(big).toMatchObject({ level: plain.level, gait: plain.gait, spoil: { id: plain.spoil.id } });
      expect(big.hp / plain.hp, kind).toBeGreaterThanOrEqual(1.9);
      expect(big.exp, kind).toBeGreaterThan(plain.exp);
      expect(big.spoil.chance, kind).toBeGreaterThan(plain.spoil.chance);
      expect(big.chaseSpeed, kind).toBeLessThan(plain.chaseSpeed);
    }
    expect(new Set(Object.values(MINI_BOSSES).map((spec) => spec.map)).size).toBe(20);
  });

  test.each(MINI_MAPS)("%s: about 20 to 30 seconds alone at the map's level: 17 to 27 of them hitting it, the rest getting out of its way", (map) => {
    const seconds = secondsToBeat(middle(map), mini(map));
    expect(seconds).toBeGreaterThanOrEqual(17);
    expect(seconds).toBeLessThanOrEqual(27);
  });

  test.each(MINI_MAPS)("%s: its big hit can be walked out of from the middle of the mark, half a second late, and no two hits kill, in armour of the map's level", (map) => {
    const kind = mini(map);
    const { move, stomp, touch } = MONSTERS[kind];
    expect(stomp).toBeUndefined();
    const level = PLAINS[map].recommended[0];
    const job = level < 10 ? undefined : ("mage" as const);
    const wearer = { level, job, hp: maxHp(level, job), gear: { ...BARE, helmet: armourAt(level, "helmet"), body: armourAt(level, "body") } };
    // The hardest touch as it lands in that armour, and the big hit in the same proportion.
    const worst = Math.max(...Array.from({ length: 80 }, (_, id) => touchRoll({ ...wearer, id: `w${id}` }, { id, kind })));
    expect(2 * worst * Math.max(1, (move?.damage.max ?? 0) / touch.max), kind).toBeLessThan(maxHp(level, job));
    if (!move) return;
    const across = markShape(move.kind) === "cone" ? move.reach * Math.tan(move.cone ?? 0) : move.radius;
    // A barrage's shots each mark where you stand as they are let go: only their flight is left to get clear.
    const ms = move.shots ? move.flightMs : move.windupMs + move.flightMs - 500;
    expect((WALK_SPEED * ms) / 1000, kind).toBeGreaterThan(across);
  });

  test("The Plains 1's has no big hit, never starts a fight, is slower than anyone walks, and takes at least five touches to beat a new player", () => {
    const spec = MONSTERS["big-green-snail"];
    expect(spec.move ?? spec.moves ?? spec.stomp ?? spec.hunts).toBeUndefined();
    expect(spec.chaseSpeed).toBeLessThan(WALK_SPEED / 2);
    for (let id = 1; id <= 40; id++) expect(5 * touchRoll({ id: `n${id}`, level: 1, hp: maxHp(1), gear: BARE }, { id, kind: "big-green-snail" })).toBeLessThanOrEqual(maxHp(1));
    const field = alone("plains1");
    advance(field, T0 + MINI_FIRST_MS + STEP_MS);
    const [big] = minisIn(field);
    Object.assign(field.fighters.me, { x: big.x + 1.5, z: big.z });
    advance(field, field.now + 5000);
    expect(big.chasing).toBeNull();
  });
});

describe("when a mini boss comes", () => {
  test.each(MINI_MAPS)("%s: one, about 20 s after the room opens, off the gates and the rails, beside the map's usual monsters, and no banner", (map) => {
    for (const seed of [1, 7, 42]) {
      const field = alone(map, seed);
      const usual = field.monsters.length;
      advance(field, T0 + MINI_FIRST_MS - 2 * STEP_MS);
      expect(minisIn(field)).toHaveLength(0);
      const events = advance(field, T0 + MINI_FIRST_MS + STEP_MS);
      expect(events.filter((e) => e.kind === "boss")).toEqual([]);
      const [big, ...more] = minisIn(field);
      expect(more).toEqual([]);
      expect(big.kind).toBe(mini(map));
      expect(big.hp).toBe(MONSTERS[big.kind].hp);
      for (const gate of PLAINS[map].portals) expect(Math.hypot(gate.x - big.x, gate.z - big.z), `${map} ${gate.to}`).toBeGreaterThan(5);
      expect(PLAINS[map].tracks?.some((track) => inLane(track, big)) ?? false).toBe(false);
      expect(field.monsters.filter((m) => !isMiniKind(m.kind)).length).toBeGreaterThanOrEqual(Math.min(usual, monstersFor(map, 1)));
      // Still one, however long it is left.
      advance(field, field.now + 2 * MINI_RESPAWN_MAX_MS);
      expect(minisIn(field)).toHaveLength(1);
      for (const gate of PLAINS[map].portals) expect(Math.hypot(gate.x - big.x, gate.z - big.z), `${map} ${gate.to} later`).toBeGreaterThan(2.5);
    }
  });

  test("walking about, it keeps off a gate all the way, not only where it is going (CodeRabbit on #1069)", () => {
    const field = alone("plains1");
    advance(field, T0 + MINI_FIRST_MS + STEP_MS);
    const [big] = minisIn(field);
    const gate = PLAINS.plains1.portals.find((portal) => portal.to === "garden");
    if (!gate) throw new Error("The Plains 1 has a gate to the Garden");
    field.monsters = [big];
    // Out of its way, so it only wanders.
    Object.assign(field.fighters.me, { x: 8, z: 0 });
    // Both ends are over 3 from the gate, and the straight way between them passes about 2 from it.
    const from = { x: gate.x + 3.1, z: gate.z + 0.2 };
    Object.assign(big, from, { wanderTo: { x: gate.x, z: gate.z - 3.1 }, restUntil: 0, chasing: null });
    let [nearest, walked] = [Infinity, 0];
    for (let i = 0; i < 400; i++) {
      advance(field, field.now + STEP_MS);
      nearest = Math.min(nearest, Math.hypot(gate.x - big.x, gate.z - big.z));
      walked = Math.max(walked, Math.hypot(from.x - big.x, from.z - big.z));
    }
    expect(nearest).toBeGreaterThanOrEqual(3);
    expect(walked).toBeGreaterThan(0.1);
  });

  test("beaten, it comes back 25 to 35 s later, and takes no place of the ordinary ones", () => {
    const field = alone("plains2");
    advance(field, T0 + MINI_FIRST_MS + STEP_MS);
    const [big] = minisIn(field);
    const me = field.fighters.me;
    big.hp = 1;
    big.bornAt = -Infinity;
    Object.assign(me, { x: big.x, z: big.z - 1, heading: 0 });
    for (const m of field.monsters) if (m !== big) Object.assign(m, { x: big.x + 8, restUntil: Infinity });
    me.input.attack = true;
    const events: FieldEvent[] = advance(field, field.now + HIT_AT_MS + STEP_MS);
    me.input.attack = false;
    expect(events.find((e) => e.kind === "kill")).toMatchObject({ monsterKind: "big-blue-snail", exp: { me: MONSTERS["big-blue-snail"].exp } });
    expect(field.owed).toEqual([]);
    const at = field.miniAt ?? 0;
    expect(at - field.now).toBeGreaterThanOrEqual(MINI_RESPAWN_MIN_MS - 2 * STEP_MS);
    expect(at - field.now).toBeLessThanOrEqual(MINI_RESPAWN_MAX_MS);
    advance(field, at - 2 * STEP_MS);
    expect(minisIn(field)).toHaveLength(0);
    advance(field, at + STEP_MS);
    expect(minisIn(field)).toHaveLength(1);
  });

  test("a train never hits it: its share of the HP would beat one for nothing", () => {
    expect(TRAIN_MONSTER_SHARE).toBeGreaterThan(0);
    const field = alone("metro1");
    advance(field, T0 + MINI_FIRST_MS + STEP_MS);
    const [big] = minisIn(field);
    const track = PLAINS.metro1.tracks?.[0];
    if (!track) throw new Error("The Metro 1 has a line");
    for (let i = 0; i < 700; i++) {
      Object.assign(big, { x: (track.minX + track.maxX) / 2, z: (track.minZ + track.maxZ) / 2, wanderTo: null, restUntil: Infinity });
      const events = advance(field, field.now + 2 * STEP_MS);
      expect(events.some((e) => e.kind === "run-over" && e.monster === big.id)).toBe(false);
    }
    expect(big.hp).toBe(MONSTERS[big.kind].hp);
  });
});

describe("what a mini boss is worth", () => {
  test("a kill counts as one of its monster, for quests and for Convex, and doesn't ask for a save of its own", () => {
    const events: FieldEvent[] = [{ kind: "kill", monster: 1, monsterKind: "big-pig", x: 0, z: 0, exp: { me: 50 } }];
    const pending = pendingAfter(NOTHING_PENDING, events, "me");
    expect(pending).toMatchObject({ kills: 1, killsBy: { pig: 1 }, exp: 50 });
    expect(killTimesAfter({}, events, "me", T0)).toEqual({ pig: [T0] });
    expect(saveDue(pending, T0, T0 + 1000)).toBe(false);
    const id = questsOn("beach1").find((quest) => questTargets(quest).some(([kind]) => kind === "pig"));
    if (!id) throw new Error("The Beach 1 has a quest for pigs");
    const { quests } = questsAfterKills({ [id]: { kills: 0, acceptedAt: T0 } }, pending.killsBy, { pig: [T0] }, "beach1");
    expect(quests[id]?.killsBy).toMatchObject({ pig: 1 });
  });

  test.each(MINI_MAPS)("%s: Convex takes its EXP, and its drops are its monster's", (map) => {
    const { exp, spoil } = MONSTERS[mini(map)];
    const saved = { level: 1, exp: 0, credit: 60, creditAt: T0, batch: 0 };
    const after = acceptClaim(map, saved, { batch: 1, exp, kills: 1, killsBy: { [plainKind(mini(map))]: 1 }, spoils: { [spoil.id]: 1 }, died: false }, T0);
    expect(after).toMatchObject({ gained: exp, killsBy: { [plainKind(mini(map))]: 1 }, spoils: { [spoil.id]: 1 } });
  });

  test("hunting one adds no more than about a third to a player's spoils and gear an hour, in The Plains 1 and 2 as elsewhere", () => {
    const wait = (MINI_RESPAWN_MIN_MS + MINI_RESPAWN_MAX_MS) / 2000;
    const mostElsewhere = { spoils: 0, gear: 0 };
    const added = MINI_MAPS.map((map) => {
      const level = middle(map);
      const big = MONSTERS[mini(map)];
      const kinds = [...new Set(PLAINS[map].monsters)].filter((kind) => MONSTERS[kind].drain === undefined);
      const seconds = kinds.reduce((sum, kind) => sum + secondsToBeat(level, kind) + WALK_S, 0);
      const more = (ordinary: number, once: number) => (wait + once / (ordinary / seconds)) / (wait + secondsToBeat(level, mini(map)) + WALK_S) - 1;
      return { map, spoils: more(kinds.reduce((sum, kind) => sum + MONSTERS[kind].spoil.chance, 0), big.spoil.chance), gear: more(kinds.length, big.loot ?? 1) };
    });
    const early = added.filter(({ map }) => map === "plains1" || map === "plains2");
    for (const { spoils, gear } of added.filter((each) => !early.includes(each))) {
      mostElsewhere.spoils = Math.max(mostElsewhere.spoils, spoils);
      mostElsewhere.gear = Math.max(mostElsewhere.gear, gear);
    }
    for (const { map, spoils, gear } of early) {
      expect(spoils, map).toBeGreaterThan(0.05);
      expect(spoils, map).toBeLessThan(mostElsewhere.spoils);
      expect(gear, map).toBeGreaterThan(0.05);
      expect(gear, map).toBeLessThan(mostElsewhere.gear);
    }
    for (const { map, spoils, gear } of added) expect(Math.max(spoils, gear), map).toBeLessThan(0.35);
  });

  test("the final boss stays the best hunt in its area: more EXP a kill and a minute, its wait counted, than any mini boss there", () => {
    const area = (map: PlainsMap) => map.replace(/\d+$/, "");
    for (const map of HUNTING_MAPS) {
      const { boss } = PLAINS[map];
      if (!boss) continue;
      const aMinute = (on: PlainsMap, kind: MonsterKind, waitS: number) => (60 * MONSTERS[kind].exp) / (secondsToBeat(middle(on), kind) + waitS);
      for (const near of MINI_MAPS.filter((other) => area(other) === area(map))) {
        expect(MONSTERS[boss.kind].exp, near).toBeGreaterThan(1.5 * MONSTERS[mini(near)].exp);
        expect(aMinute(map, boss.kind, 75), near).toBeGreaterThan(aMinute(near, mini(near), 30));
      }
    }
  });

  test("levelling alone from Lv. 20 to 75, beating each as it comes, is quicker by at most 5% in all (Daniel, 24 Dec 2026: \"still 30ish hours\")", () => {
    const branches: readonly PlainsMap[] = ["beach1", "beach2", "highlands3", "caverns1", "caverns2", "caverns3"];
    const road = HUNTING_MAPS.filter((map) => !branches.includes(map));
    const from = (map: PlainsMap) => (map === "caverns4" ? 62 : levelToEnter(map));
    let [before, after] = [0, 0];
    for (let level = 20; level < 75; level++) {
      const map = road.filter((m) => from(m) <= level).reduce((a, b) => (from(b) >= from(a) ? b : a));
      const kinds = PLAINS[map].monsters;
      const rate = kinds.reduce((sum, kind) => sum + MONSTERS[kind].exp, 0) / kinds.reduce((sum, kind) => sum + secondsToBeat(level, kind) + WALK_S, 0);
      const kind = miniOn(map);
      const wait = (MINI_RESPAWN_MIN_MS + MINI_RESPAWN_MAX_MS) / 2000;
      const fight = kind ? secondsToBeat(level, kind) + WALK_S : 0;
      const withMini = kind ? (rate * wait + MONSTERS[kind].exp) / (wait + fight) : rate;
      before += expToNext(level) / rate;
      after += expToNext(level) / withMini;
    }
    expect(before / after).toBeGreaterThan(1);
    expect(before / after).toBeLessThan(1.05);
  });
});

test("a phone that doesn't say it knows them is never shown one, and can't be hurt by one", () => {
  const minis = MINI_MAPS.map(mini);
  expect(unseenBy("2.17.231", true).filter((kind) => minis.some((m) => m === kind))).toHaveLength(20);
  expect(unseenBy("2.17.231", true, true).filter(isMiniKind)).toEqual([]);
});
