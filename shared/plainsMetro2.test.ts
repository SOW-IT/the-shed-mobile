import { describe, expect, test } from "vitest";
import {
  acceptClaim,
  addFighter,
  advance,
  arrivalSpot,
  buried,
  gaitLift,
  gaitTilt,
  inBounds,
  inLane,
  LAMP_LOOP_STEP,
  TOUCH_RANGE,
  levelToEnter,
  MONSTERS,
  monstersFor,
  newField,
  newFighter,
  PLAINS,
  questsOn,
  recommendedLabel,
  RESPAWN_MS,
  spoilPrice,
  STEP_MS,
  TRACK_WIDTH,
  TRAIN_GAP_MS,
  TRAIN_PASS_MS,
  trainsSeen,
  type Field,
  type FieldEvent,
  type Monster,
} from "./plains";
import { isBlocked } from "./plainsGround";

type Spot = { x: number; z: number };

const START = 50_000;
const LEVEL = 68;
const TRACKS = PLAINS.metro2.tracks ?? [];
const DRAINS = PLAINS.metro2.drains ?? [];
const inAnyLane = (p: Spot) => TRACKS.some((track) => inLane(track, p));

/** The Metro 2 with "me" at `at`, its listed monsters cleared so only the eels are about, and no train for a minute. */
const junction = (at: Spot, level = LEVEL) => {
  const field = newField("metro2", START, 7);
  addFighter(field, newFighter("me", { level, exp: 0 }, at, field.now));
  field.trains = TRACKS.map((_, i) => ({ at: START + 60_000 + i * 12_000 }));
  advance(field, field.now + STEP_MS);
  field.monsters = field.monsters.filter((m) => m.kind === "drain-eel");
  field.respawns = [];
  field.owed = [];
  return field;
};

const eelAt = (field: Field, drain: number): Monster | undefined => field.monsters.find((m) => m.kind === "drain-eel" && m.drain === drain);

/** Steps on with everyone standing still; the listed monsters kept away, so only the eels act. */
const wait = (field: Field, ms: number) => {
  const events: FieldEvent[] = [];
  for (let t = 0; t < ms; t += STEP_MS) {
    for (const f of Object.values(field.fighters)) f.input = { stick: null, walkTo: null, attack: false };
    events.push(...advance(field, field.now + STEP_MS));
    field.monsters = field.monsters.filter((m) => m.kind === "drain-eel");
    field.respawns = [];
    field.owed = [];
  }
  return events;
};

/** A spot `away` units straight west of a drain: open platform, off both lines, for every drain. */
const besideDrain = (drain: number, away: number) => ({ x: DRAINS[drain].x - away, z: DRAINS[drain].z });

describe("The Metro 2, \"The Junction\" (docs/plains/plans/metro.md, build plan, 3)", () => {
  test("in from The Metro 1's east gate on its west, Lv. 67-70, teleport from Lv. 67; you arrive on open ground off both lines", () => {
    expect(PLAINS.metro1.portals.find((p) => p.to === "metro2")).toMatchObject({ side: "E", title: "The Metro 2" });
    expect(PLAINS.metro2.portals).toEqual([expect.objectContaining({ to: "metro1", side: "W", title: "The Metro 1" }), expect.objectContaining({ to: "metro3", side: "E", title: "The Metro 3" })]);
    expect(recommendedLabel("metro2")).toBe("Lv. 67-70");
    expect(levelToEnter("metro2")).toBe(67);
    for (const [map, from] of [["metro2", "metro1"], ["metro1", "metro2"]] as const) {
      const spot = arrivalSpot(map, from);
      expect(isBlocked(PLAINS[map].layout, spot), map).toBe(false);
      expect(inBounds(spot, map)).toEqual(spot);
      expect((PLAINS[map].tracks ?? []).some((track) => inLane(track, spot)), map).toBe(false);
    }
    expect([isBlocked(PLAINS.metro2.layout, PLAINS.metro2.start), inAnyLane(PLAINS.metro2.start)]).toEqual([false, false]);
  });

  test("two lines cross in the middle, one west to east and one north to south, each edge to edge and walkable", () => {
    const { edges, art } = PLAINS.metro2.layout;
    expect(TRACKS.map((track) => track.along)).toEqual(["x", "z"]);
    const [across, down] = TRACKS;
    expect([across.maxZ - across.minZ, down.maxX - down.minX]).toEqual([TRACK_WIDTH, TRACK_WIDTH]);
    expect([across.minX, across.maxX, down.minZ, down.maxZ]).toEqual([art.minX, art.maxX, art.minZ, art.maxZ]);
    const crossing = { x: (down.minX + down.maxX) / 2, z: (across.minZ + across.maxZ) / 2 };
    expect([inLane(across, crossing), inLane(down, crossing)]).toEqual([true, true]);
    for (let x = edges.minX; x <= edges.maxX; x += 0.5) expect(isBlocked(PLAINS.metro2.layout, { x, z: crossing.z }), `x ${x}`).toBe(false);
    for (let z = edges.minZ; z <= edges.maxZ; z += 0.5) expect(isBlocked(PLAINS.metro2.layout, { x: crossing.x, z }), `z ${z}`).toBe(false);
  });

  test("the two lines take turns: never both warned at once, the trains alternate, and each line still has one every 20 to 30 s", () => {
    const field = newField("metro2", START, 11);
    const arrivals: { line: number; at: number }[] = [];
    let both = 0;
    for (let t = 0; t < 10 * 60_000; t += STEP_MS) {
      advance(field, field.now + STEP_MS);
      const seen = trainsSeen(field) ?? {};
      const lines = Object.keys(seen);
      if (lines.length > 1) both++;
      for (const line of lines) {
        const at = seen[line];
        if (!arrivals.some((a) => a.line === Number(line) && a.at === at)) arrivals.push({ line: Number(line), at });
      }
    }
    expect(both).toBe(0);
    expect(arrivals.length).toBeGreaterThan(30);
    for (let i = 1; i < arrivals.length; i++) expect(arrivals[i].line, `train ${i}`).not.toBe(arrivals[i - 1].line);
    for (const line of [0, 1]) {
      const times = arrivals.filter((a) => a.line === line).map((a) => a.at);
      for (let i = 1; i < times.length; i++) {
        expect(times[i] - times[i - 1], `line ${line}, train ${i}`).toBeGreaterThanOrEqual(TRAIN_GAP_MS.min - STEP_MS);
        expect(times[i] - times[i - 1], `line ${line}, train ${i}`).toBeLessThanOrEqual(TRAIN_GAP_MS.max + STEP_MS);
      }
    }
    // And a train has gone well before the other line's warning starts.
    for (let i = 1; i < arrivals.length; i++) expect(arrivals[i].at - arrivals[i - 1].at).toBeGreaterThan(TRAIN_PASS_MS * 5);
  });

  test("three rats to two lamp moths and a mop bucket, by its ground, with an eel in each of three drain grates besides; three quests at its signpost", () => {
    expect(PLAINS.metro2.monsters).toEqual(["pigeon", "pigeon", "pigeon", "pigeon", "lamp-moth", "lamp-moth", "lamp-moth", "mop-bucket", "mop-bucket", "raccoon"]);
    expect(DRAINS).toHaveLength(3);
    for (const drain of DRAINS) expect([isBlocked(PLAINS.metro2.layout, drain), inAnyLane(drain)]).toEqual([false, false]);
    const field = newField("metro2", START, 3);
    addFighter(field, newFighter("me", { level: LEVEL, exp: 0 }, PLAINS.metro2.start, field.now));
    advance(field, field.now + STEP_MS);
    const eels = field.monsters.filter((m) => m.kind === "drain-eel");
    expect(eels.map((m) => [m.drain, m.x, m.z])).toEqual(DRAINS.map((at, i) => [i, at.x, at.z]));
    expect(field.monsters.filter((m) => m.kind !== "drain-eel")).toHaveLength(monstersFor("metro2", 1));
    expect(questsOn("metro2")).toEqual(["moths-to-the-lamp", "change-here", "all-change"]);
  });

  test.each([[0.6, 3000], [1, 1000], [1.4, 0]])("dust at %s units slows for %s ms", (distance, duration) => {
    const to = besideDrain(0, 4);
    const field = junction({ x: to.x + distance, z: to.z });
    const me = field.fighters.me;
    const moth = newField("metro2", START, 9);
    addFighter(moth, newFighter("test", { level: LEVEL, exp: 0 }, to, START));
    const source = moth.monsters.find((m) => m.kind === "lamp-moth");
    if (!source) throw new Error("expected a lamp moth");
    const from = { x: to.x - 2, z: to.z };
    field.monsters = [{ ...source, ...from, bornAt: START - 5000, move: { kind: "throw", from, to, at: field.now } }];
    field.respawns = Array<number>(30).fill(Infinity);
    advance(field, field.now + 1050);
    expect(me.chilledUntil).toBeUndefined();
    advance(field, field.now + STEP_MS);
    expect(me.chilledUntil).toBe(duration ? field.now + duration : undefined);
  });

  test("the lamp moth (Lv. 68) flutters, and its dust is a ring where you stand that slows your walk for 3 s", () => {
    expect(MONSTERS["lamp-moth"]).toMatchObject({ level: 68, gait: "flutter", spoil: { id: "moth-dust" }, move: { kind: "throw", windupMs: 800, chillMs: 3000 } });
    const lifts = Array.from({ length: 520 }, (_, ms) => gaitLift("lamp-moth", 0, ms));
    expect(Math.min(...lifts)).toBeGreaterThan(0.5);
    expect(Math.max(...lifts) - Math.min(...lifts)).toBeGreaterThan(0.4);
    const tilts = Array.from({ length: 1040 }, (_, ms) => gaitTilt("lamp-moth", 0, ms));
    expect([Math.min(...tilts) < -5, Math.max(...tilts) > 5]).toEqual([true, true]);
  });

  test("in its grate a drain eel can't be hit, never wanders off, and leaves someone out of its reach alone", () => {
    const field = junction(besideDrain(0, 4));
    const eel = eelAt(field, 0);
    if (!eel) throw new Error("The Metro 2's first drain has its eel");
    expect(buried(eel, field.now)).toBe(true);
    const events = wait(field, 8000);
    expect(events.filter((e) => e.kind === "hurt" || (e.kind === "landed" && e.monster === eel.id))).toEqual([]);
    expect([eel.x, eel.z]).toEqual([DRAINS[0].x, DRAINS[0].z]);
    expect(buried(eel, field.now)).toBe(true);
  });

  test("it lunges at whoever comes within 3 units, lies on the floor for 2 s where it can be hit, then slides back under to its grate", () => {
    const field = junction(besideDrain(0, 2));
    const eel = eelAt(field, 0);
    if (!eel) throw new Error("The Metro 2's first drain has its eel");
    const events = wait(field, 3000);
    const landed = events.find((e) => e.kind === "landed" && e.monster === eel.id);
    expect(landed).toMatchObject({ kind: "landed", move: "lunge" });
    expect(events.some((e) => e.kind === "hurt" && e.fighter === "me")).toBe(true);
    const out = { x: eel.x, z: eel.z };
    expect(Math.hypot(out.x - DRAINS[0].x, out.z - DRAINS[0].z)).toBeGreaterThan(1);
    expect(buried(eel, field.now)).toBe(false);
    // Moved off out of its reach, so it doesn't lunge again on its way home.
    field.fighters.me.x = DRAINS[0].x - 8;
    wait(field, 2000 + 4000);
    expect([eel.x, eel.z]).toEqual([DRAINS[0].x, DRAINS[0].z]);
    expect(buried(eel, field.now)).toBe(true);
  });

  test("an eel's fin sells like the map's other spoils, and a claim of eel kills keeps their EXP and kills (Fable on #975)", () => {
    expect([spoilPrice("eel-fin"), spoilPrice("moth-dust")]).toEqual([2, 2]);
    const saved = { level: 69, exp: 0, credit: 30, creditAt: START, batch: 0 };
    const eels = 6;
    const after = acceptClaim("metro2", saved, { batch: 1, exp: eels * MONSTERS["drain-eel"].exp, kills: eels, killsBy: { "drain-eel": eels }, spoils: { "eel-fin": 1 }, died: false }, START);
    expect(MONSTERS["drain-eel"].exp).toBeGreaterThan(MONSTERS["lamp-moth"].exp);
    expect([after.gained, after.killsBy, after.spoils]).toEqual([eels * MONSTERS["drain-eel"].exp, { "drain-eel": eels }, { "eel-fin": 1 }]);
    // The Metro 1 has no grates: an eel's kills there are none of its own.
    expect(acceptClaim("metro1", saved, { batch: 1, exp: 0, kills: 1, killsBy: { "drain-eel": 1 }, spoils: {}, died: false }, START).killsBy).toEqual({});
  });

  test("an eel held off its grate past its 2 s (a Pinning Shot) stays a hittable eel on the floor until it is home (Fable on #975)", () => {
    const field = newField("metro2", START, 5);
    addFighter(field, newFighter("me", { level: LEVEL, exp: 0 }, PLAINS.metro2.start, field.now));
    field.trains = PLAINS.metro2.tracks?.map(() => ({ at: START + 600_000 }));
    advance(field, field.now + STEP_MS);
    const eel = field.monsters.find((m) => m.kind === "drain-eel" && m.drain === 0);
    const grate = PLAINS.metro2.drains?.[0];
    if (!eel || !grate) throw new Error("no eel at grate 0");
    expect(buried(eel, field.now)).toBe(true);
    eel.x = grate.x + 2;
    eel.pinnedUntil = field.now + 1500;
    eel.pinnedAt = field.now;
    let underAway = 0;
    let home = false;
    for (let t = 0; t < 6000 && !home; t += STEP_MS) {
      advance(field, field.now + STEP_MS);
      const away = Math.hypot(eel.x - grate.x, eel.z - grate.z) > 0.05;
      if (away && buried(eel, field.now)) underAway += 1;
      if (field.now < START + 1500) expect(eel.x).toBe(grate.x + 2);
      home = !away;
    }
    expect([home, underAway]).toEqual([true, 0]);
    for (let t = 0; t < 1000; t += STEP_MS) advance(field, field.now + STEP_MS);
    expect([eel.x, eel.z, buried(eel, field.now)]).toEqual([grate.x, grate.z, true]);
  });

  test("an eel pushed off its grate as its 2 s run out is hittable at the end of that step (CodeRabbit on #975)", () => {
    const field = newField("metro2", START, 5);
    addFighter(field, newFighter("me", { level: LEVEL, exp: 0 }, PLAINS.metro2.start, field.now));
    field.trains = PLAINS.metro2.tracks?.map(() => ({ at: START + 600_000 }));
    advance(field, field.now + STEP_MS);
    const eel = field.monsters.find((m) => m.kind === "drain-eel" && m.drain === 1);
    const grate = PLAINS.metro2.drains?.[1];
    if (!eel || !grate) throw new Error("no eel at grate 1");
    eel.dazedUntil = field.now + STEP_MS;
    eel.push = { x: 1, z: 0, speed: 6, left: 1.5, wait: 0 };
    advance(field, field.now + STEP_MS);
    expect(Math.hypot(eel.x - grate.x, eel.z - grate.z)).toBeGreaterThan(0.05);
    expect(buried(eel, field.now)).toBe(false);
  });

  test("an eel with no grate of its own (one put on a map without drains) stays where it is and does nothing", () => {
    const field = newField("metro1", START, 7);
    addFighter(field, newFighter("me", { level: LEVEL, exp: 0 }, PLAINS.metro1.start, field.now));
    field.trains = [{ at: START + 60_000 }];
    const stray: Monster = { id: 77, kind: "drain-eel", x: PLAINS.metro1.start.x + 1.5, z: PLAINS.metro1.start.z, heading: 0, moving: true, hp: MONSTERS["drain-eel"].hp, chasing: "me", farSince: null, wanderTo: null, restUntil: 0, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: START - 5000 };
    field.monsters = [stray];
    field.respawns = [];
    const events: FieldEvent[] = [];
    for (let t = 0; t < 4000; t += STEP_MS) {
      field.fighters.me.input = { stick: null, walkTo: null, attack: false };
      events.push(...advance(field, field.now + STEP_MS));
      field.monsters = field.monsters.filter((m) => m.kind === "drain-eel");
      field.respawns = [];
    }
    expect([stray.x, stray.z, stray.moving, stray.chasing]).toEqual([PLAINS.metro1.start.x + 1.5, PLAINS.metro1.start.z, false, null]);
    expect(events.filter((e) => e.kind === "landed" || e.kind === "hurt")).toEqual([]);
  });

  test("a beaten eel comes back to its own grate RESPAWN_MS later, not before, and never counts among the map's listed monsters", () => {
    const field = junction(besideDrain(1, 6));
    const eel = eelAt(field, 1);
    if (!eel) throw new Error("The Metro 2's second drain has its eel");
    // Up on the floor after a lunge, so a hit can land; this one finishes it.
    eel.dazedUntil = field.now + 2000;
    eel.hp = 1;
    eel.damage = { me: MONSTERS["drain-eel"].hp - 1 };
    const f = field.fighters.me;
    f.x = eel.x - 0.8;
    f.z = eel.z;
    f.heading = Math.PI / 2;
    f.input = { stick: null, walkTo: null, attack: true };
    const events: FieldEvent[] = [];
    for (let t = 0; t < 1500 && !events.some((e) => e.kind === "kill"); t += STEP_MS) {
      events.push(...advance(field, field.now + STEP_MS));
      field.monsters = field.monsters.filter((m) => m.kind === "drain-eel");
    }
    const kill = events.find((e) => e.kind === "kill");
    expect(kill).toMatchObject({ kind: "kill", monster: eel.id, monsterKind: "drain-eel" });
    const killedAt = field.now;
    expect([field.respawns, field.owed]).toEqual([[], []]);
    expect(eelAt(field, 1)).toBeUndefined();
    f.x = DRAINS[1].x - 8;
    while (field.now < killedAt + RESPAWN_MS - STEP_MS) wait(field, STEP_MS);
    expect(eelAt(field, 1)).toBeUndefined();
    wait(field, 2 * STEP_MS);
    expect(eelAt(field, 1)).toMatchObject({ x: DRAINS[1].x, z: DRAINS[1].z, hp: MONSTERS["drain-eel"].hp });
    expect(field.monsters.filter((m) => m.kind === "drain-eel")).toHaveLength(3);
  });
});

describe("The lamp moth flutters in loops round The Metro 2's lamps (docs/plains/plans/metro.md, \"Monsters\")", () => {
  const LAMPS = PLAINS.metro2.lamps ?? [];

  test("its lamps have room to loop round: every loop on open platform, in bounds, off both lines and clear of where you arrive (Fable on #989)", () => {
    expect(LAMPS).toHaveLength(8);
    const arrivals = [PLAINS.metro2.start, ...PLAINS.metro2.portals.map((p) => arrivalSpot("metro2", p.to)), ...PLAINS.metro2.portals];
    for (const lamp of LAMPS) {
      // The loop and a little either side of it, as a moth wobbles a little on its way round.
      for (const out of [1.6, 2, 2.4])
        for (let n = 0; n < 36; n++) {
          const angle = (n / 36) * 2 * Math.PI;
          const round = { x: lamp.x + Math.sin(angle) * out, z: lamp.z + Math.cos(angle) * out };
          const at = `lamp ${lamp.x},${lamp.z}, ${out} out at ${n * 10} degrees`;
          expect(isBlocked(PLAINS.metro2.layout, round), at).toBe(false);
          expect(inBounds(round, "metro2"), at).toEqual(round);
          expect(inAnyLane(round), at).toBe(false);
          for (const spot of arrivals) expect(Math.hypot(round.x - spot.x, round.z - spot.z), `${at}, by ${spot.x},${spot.z}`).toBeGreaterThan(TOUCH_RANGE + 1);
        }
    }
  });

  test.each(LAMPS.map((lamp, n) => [n, lamp] as const))("left to wander, it goes round and round lamp %i, one way, never stopping", (_, lamp) => {
    const field = junction(PLAINS.metro2.start);
    field.fighters.me.away = true;
    const moth: Monster = { id: field.nextId++, kind: "lamp-moth", x: lamp.x + 2, z: lamp.z, heading: 0, moving: false, hp: MONSTERS["lamp-moth"].hp, chasing: null, farSince: null, wanderTo: null, restUntil: 0, damage: {}, hitAt: 0, stunUntil: 0, push: null, bornAt: START - 10_000 };
    field.monsters.push(moth);
    const angleOf = () => Math.atan2(moth.x - lamp.x, moth.z - lamp.z);
    let was = angleOf();
    let turned = 0;
    let stood = 0;
    for (let t = 0; t < 20_000; t += STEP_MS) {
      advance(field, field.now + STEP_MS);
      field.monsters = field.monsters.filter((m) => m === moth || m.kind === "drain-eel");
      field.respawns = [];
      field.owed = [];
      if (!moth.moving) stood++;
      expect(Math.hypot(moth.x - lamp.x, moth.z - lamp.z)).toBeLessThan(2.2);
      if (t > 1000) expect(Math.hypot(moth.x - lamp.x, moth.z - lamp.z)).toBeGreaterThan(1.5);
      const now = angleOf();
      const step = Math.atan2(Math.sin(now - was), Math.cos(now - was));
      expect(step).toBeLessThanOrEqual(1e-6);
      turned += step;
      was = now;
    }
    expect(stood).toBe(0);
    // At least once right round, a leg of LAMP_LOOP_STEP at a time.
    expect(turned).toBeLessThan(-2 * Math.PI);
    expect(LAMP_LOOP_STEP).toBeCloseTo((2 * Math.PI) / 7);
  });
});
