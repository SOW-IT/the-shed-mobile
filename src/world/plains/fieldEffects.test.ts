import { expect, test } from "vitest";
import { PUDDLE_MS, STOMP_WINDUP_MS, type FieldEvent } from "../../../shared/plains";
import { DUNGEON_COPY } from "../../../shared/plainsDungeonCopy";
import { ARROW_FLIGHT_MS, effectsOf, FIREBALL_FLIGHT_MS, flightMs, isGroundZone, keptFor, NOVA_MS, shotOf, STAR_BURST_MS, trailOf, WAR_CRY_MS, zoneLasts } from "./fieldEffects";
import { grandAfterMs } from "./grand";

const shown = (events: FieldEvent[]) => {
  let next = 1;
  return effectsOf(events, "me", () => ({ x: 0, z: 0 }), () => next++, 1000);
};

// Daniel, 4 Dec: "only show the number and health reduction when the server calculates the dmg, but show the knockback on the client first".
test("every damage number shown is the room's own, and a snail is shown dead only on the room's kill", () => {
  const hit = (damage: number, monster = 7): FieldEvent => ({ kind: "hit", monster, by: "me", damage, x: 1, z: 2, at: 900 });
  for (const damage of [1, 4, 13, 27]) expect(shown([hit(damage)])).toEqual([expect.objectContaining({ kind: "damage", text: `${damage}` })]);
  expect(shown([hit(5)]).some((e) => e.kind === "corpse")).toBe(false);
  expect(shown([hit(5), { kind: "kill", monster: 7, monsterKind: "green-snail", x: 1, z: 2, exp: { me: 2 } }]).map((e) => e.kind)).toEqual(["damage", "corpse", "exp"]);
  expect(shown([])).toEqual([]);
});

test("the damage you take is the room's number too", () => {
  expect(shown([{ kind: "hurt", fighter: "me", damage: 6 }])).toEqual([expect.objectContaining({ kind: "damage", text: "6", mine: true })]);
});

test("a scorpion's poison shows as its own number, marked so the field draws it green; a plain hurt isn't", () => {
  expect(shown([{ kind: "hurt", fighter: "me", damage: 15, poison: true }])).toEqual([expect.objectContaining({ kind: "damage", text: "15", mine: true, poison: true })]);
  expect(shown([{ kind: "hurt", fighter: "me", damage: 6 }])[0]).not.toHaveProperty("poison");
  expect(shown([{ kind: "hurt", fighter: "me", damage: 175, train: true }])).toEqual([expect.objectContaining({ kind: "damage", text: "175", mine: true, train: true })]);
  expect(shown([{ kind: "hurt", fighter: "me", damage: 6 }])[0]).not.toHaveProperty("train");
});

test("a kill from a newer room carries its knockback, so the snail is knocked back before it fades", () => {
  const [corpse] = shown([{ kind: "kill", monster: 7, monsterKind: "green-snail", x: 1, z: 2, exp: {}, to: { x: 1.8, z: 2 }, wait: 70 }]);
  expect(corpse).toMatchObject({ kind: "corpse", x: 1, z: 2, to: { x: 1.8, z: 2 }, wait: 70 });
  const [old] = shown([{ kind: "kill", monster: 7, monsterKind: "green-snail", x: 1, z: 2, exp: {} }]);
  expect(old).not.toHaveProperty("to");
});

test("a beaten glow-worm leaves a puddle of glow where its knockback ends, kept for its 8 seconds; other kills leave none", () => {
  const effects = shown([{ kind: "kill", monster: 7, monsterKind: "glow-worm", x: 1, z: 2, exp: {}, to: { x: 1.8, z: 2 }, wait: 70 }]);
  const puddle = effects.find((effect) => effect.kind === "puddle");
  expect(puddle).toMatchObject({ kind: "puddle", x: 1.8, z: 2, at: 1000 });
  expect(puddle && keptFor(puddle, 1600)).toBe(PUDDLE_MS);
  expect(shown([{ kind: "kill", monster: 7, monsterKind: "green-snail", x: 1, z: 2, exp: {} }]).some((effect) => effect.kind === "puddle")).toBe(false);
});

test("boss spawn and stomp events map to banner and stomp effects", () => {
  expect(shown([{ kind: "boss", monsterKind: "giant-snail", message: "Something big stirs in The Plains 3..." }])).toEqual([
    expect.objectContaining({ kind: "banner", text: "Something big stirs in The Plains 3..." }),
  ]);
  expect(shown([{ kind: "stomp", monster: 9, x: 2, z: -1, radius: 2.4 }])).toEqual([
    expect.objectContaining({ kind: "stomp", x: 2, z: -1, radius: 2.4 }),
  ]);
});

test("a stomp's wave lands on the telegraph's own timeline: the event's stamp plus the playout delay", () => {
  const stompAt = 50_000;
  const behind = 420;
  const stamp = stompAt + STOMP_WINDUP_MS;
  const arrival = stamp + 90;
  let next = 1;
  const [wave, hurt] = effectsOf([{ kind: "stomp", monster: 9, x: 2, z: -1, radius: 2.4 }, { kind: "hurt", fighter: "me", damage: 24 }], "me", () => ({ x: 0, z: 0 }), () => next++, arrival, { stamp, behind });
  const telegraphEnds = stompAt + behind + STOMP_WINDUP_MS;
  expect(wave).toMatchObject({ kind: "stomp", at: telegraphEnds });
  expect(hurt).toMatchObject({ kind: "damage", text: "24", at: telegraphEnds });
  const [hit] = effectsOf([{ kind: "hit", monster: 9, by: "me", damage: 3, x: 0, z: 0, at: stamp }], "me", () => null, () => next++, arrival, { stamp, behind });
  expect(hit.at).toBe(arrival);
});

test("a special move's landing shows the stomp's wave where it lands, and its hurt with it, on the shown timeline", () => {
  const behind = 300;
  const stamp = 60_000;
  let next = 1;
  const [wave, hurt] = effectsOf([{ kind: "landed", monster: 4, move: "throw", x: 1, z: 3, radius: 0.85 }, { kind: "hurt", fighter: "me", damage: 22 }], "me", () => ({ x: 0, z: 0 }), () => next++, stamp + 80, { stamp, behind });
  expect(wave).toMatchObject({ kind: "stomp", x: 1, z: 3, radius: 0.85, at: stamp + behind });
  expect(hurt).toMatchObject({ kind: "damage", text: "22", at: stamp + behind });
});

test("class hits from afar draw a claw or an arrow, and a crit is marked", () => {
  let next = 1;
  const where = (id: string) => (id === "mage" ? { x: 0, z: 0, job: "mage" as const } : { x: 0, z: 0, job: "archer" as const });
  const effects = effectsOf(
    [
      { kind: "hit", monster: 1, by: "mage", damage: 9, x: 3, z: 0, at: 900, from: { x: 0, z: 0 } },
      { kind: "hit", monster: 1, by: "archer", damage: 12, x: 3, z: 0, at: 900, from: { x: 0, z: 0 }, skill: "doubleshot", crit: true },
      { kind: "hit", monster: 1, by: "archer", damage: 4, x: 3, z: 0, at: 900 },
    ],
    "me",
    where,
    () => next++,
    1000,
  );
  expect(effects.map((e) => (e.kind === "shot" ? e.shot : e.kind))).toEqual(["claw", "damage", "arrow", "damage", "damage"]);
  expect(effects[3]).toMatchObject({ kind: "damage", crit: true });
  expect(effects[4]).not.toHaveProperty("crit");
});

test("area skills draw their zone for everyone (Arrow Rain and Cleave on the cast's own clock), motion skills a trail for others, and heals a number", () => {
  const effects = shown([
    { kind: "cast", fighter: "me", skill: "groupheal", at: 900, x: 1, z: 1, heading: 0, size: 2.5 },
    { kind: "cast", fighter: "you", skill: "arrowrain", at: 900, x: 0, z: 0, heading: 0, spot: { x: 4, z: 0 }, size: 1.6, lasts: 1500 },
    { kind: "cast", fighter: "you", skill: "dodge", at: 900, x: 0, z: 0, heading: 0, to: { x: 1.8, z: 0 } },
    { kind: "cast", fighter: "me", skill: "blink", at: 900, x: 0, z: 0, heading: 0, to: { x: 4, z: 0 } },
    { kind: "cast", fighter: "you", skill: "ironwall", at: 900, x: 0, z: 0, heading: 0, lasts: 6000 },
    { kind: "cast", fighter: "you", skill: "cleave", at: 900, x: 0, z: 0, heading: 0, size: 2.8 },
    { kind: "heal", fighter: "you", by: "me", healed: 20 },
  ]);
  expect(effects).toEqual([
    expect.objectContaining({ kind: "zone", skill: "groupheal", x: 1, z: 1, size: 2.5, at: 1000 }),
    expect.objectContaining({ kind: "zone", skill: "arrowrain", x: 4, z: 0, lasts: 1500, at: 900 }),
    expect.objectContaining({ kind: "trail", skill: "dodge" }),
    expect.objectContaining({ kind: "call", skill: "ironwall", by: "you", at: 900 }),
    expect.objectContaining({ kind: "zone", skill: "cleave", size: 2.8, at: 900 }),
    expect.objectContaining({ kind: "heal", fighter: "you", amount: 20 }),
  ]);
});

test("a potion's heal carries which potion was drunk, for its aura's colour; a Group Heal's or a potion this app doesn't know carries none", () => {
  const effects = shown([
    { kind: "drink", fighter: "you", potion: "mega-potion", healed: 150, left: 1 },
    { kind: "drink", fighter: "me", potion: "greater-potion", healed: 0, left: 3 },
    { kind: "heal", fighter: "me", by: "you", healed: 20 },
    { kind: "drink", fighter: "you", potion: JSON.parse('"giant-potion"') as "red-potion", healed: 300, left: 1 },
  ]);
  expect(effects).toEqual([
    expect.objectContaining({ kind: "heal", fighter: "you", amount: 150, potion: "mega-potion" }),
    expect.objectContaining({ kind: "heal", fighter: "me", amount: 20 }),
    expect.objectContaining({ kind: "heal", fighter: "you", amount: 300 }),
  ]);
  expect(effects[1]).not.toHaveProperty("potion");
  expect(effects[2]).not.toHaveProperty("potion");
});

test("an Arrow Rain zone stays for its whole volley and fade, while other effects keep the usual time", () => {
  const rain = { id: 1, kind: "zone", skill: "arrowrain", x: 0, z: 0, heading: 0, size: 1.6, lasts: 2300, at: 0 } as const;
  const heal = { ...rain, skill: "groupheal", lasts: 600 } as const;
  // Its feathers come down after it, and a heal's gleams go up.
  expect(keptFor(rain, 1600)).toBe(2300 + grandAfterMs("arrowrain"));
  expect(grandAfterMs("arrowrain")).toBeGreaterThan(zoneLasts("arrowrain", 2300) - 2300);
  expect(keptFor(rain, 1600)).toBeGreaterThan(2300);
  expect(keptFor(heal, 1600)).toBe(600 + grandAfterMs("groupheal"));
  expect(keptFor({ id: 2, kind: "damage", x: 0, z: 0, text: "9", at: 0, mine: true }, 1600)).toBe(1600);
});

test("an arrow loosed with nothing hit still flies to full reach; a plain miss draws nothing", () => {
  const from = { x: 0, z: 0 };
  expect(shown([{ kind: "miss", fighter: "a", from, to: { x: 0, z: 6.5 } }])).toEqual([expect.objectContaining({ kind: "shot", shot: "arrow", from, to: { x: 0, z: 6.5 } })]);
  expect(shown([{ kind: "shot", fighter: "a", skill: "rollshot", from, to: { x: 6.5, z: 0 } }])).toEqual([expect.objectContaining({ kind: "shot", shot: "arrow", to: { x: 6.5, z: 0 } })]);
  expect(shown([{ kind: "miss", fighter: "a" }])).toEqual([]);
});

test("an archer's arrows and the Fireball fly before they land: a claw lands where it's cast, and a hit with no start is a sword's", () => {
  const hit = (skill?: "doubleshot" | "rollshot" | "twinclaw" | "tripleclaw" | "fireball", from: { x: number; z: number } | null = { x: 0, z: 0 }): Extract<FieldEvent, { kind: "hit" }> => ({ kind: "hit", monster: 1, by: "a", damage: 3, x: 3, z: 0, at: 900, ...(skill ? { skill } : {}), ...(from ? { from } : {}) });
  expect(flightMs(hit(), "archer")).toBe(ARROW_FLIGHT_MS);
  expect(flightMs(hit("doubleshot"), undefined)).toBe(ARROW_FLIGHT_MS);
  expect(flightMs(hit("rollshot"), "archer")).toBe(ARROW_FLIGHT_MS);
  expect(flightMs(hit(), "mage")).toBe(0);
  expect(flightMs(hit("twinclaw"), "mage")).toBe(0);
  expect(flightMs(hit("tripleclaw"), "mage")).toBe(0);
  expect(flightMs(hit("fireball"), "mage")).toBe(FIREBALL_FLIGHT_MS);
  expect(flightMs(hit("fireball", null), "mage")).toBe(0);
  expect(flightMs(hit(undefined, null), "archer")).toBe(0);
});

test("a Fireball's hit shows as a ball that bursts as wide as the room says, and Triple Claw's hits as claws", () => {
  const fire = shown([{ kind: "hit", monster: 1, by: "a", damage: 30, x: 3, z: 0, at: 900, skill: "fireball", from: { x: 0, z: 0 }, burst: 1.5 }]);
  expect(fire).toEqual([expect.objectContaining({ kind: "shot", shot: "fireball", burst: 1.5, to: { x: 3, z: 0 } }), expect.objectContaining({ kind: "damage", text: "30" })]);
  // The smaller hits around it carry no start: a number each and no second ball.
  expect(shown([{ kind: "hit", monster: 2, by: "a", damage: 9, x: 4, z: 0, at: 900, skill: "fireball" }]).map((e) => e.kind)).toEqual(["damage"]);
  const claw = shown([{ kind: "hit", monster: 1, by: "a", damage: 12, x: 3, z: 0, at: 900, skill: "tripleclaw", from: { x: 0, z: 0 } }]);
  expect(claw[0]).toEqual(expect.objectContaining({ kind: "shot", shot: "claw" }));
});

test("another player's trail and zone play on the clock their fighter is drawn with, yours on your own", () => {
  let next = 1;
  const behind = 160;
  const effects = effectsOf(
    [
      { kind: "cast", fighter: "you", skill: "dodge", at: 900, x: 0, z: 0, heading: 0, to: { x: 1.8, z: 0 } },
      { kind: "cast", fighter: "you", skill: "cleave", at: 900, x: 0, z: 0, heading: 0, size: 2.8 },
      { kind: "cast", fighter: "you", skill: "fanofknives", at: 900, x: 0, z: 0, heading: 0, size: 2.2 },
      { kind: "cast", fighter: "me", skill: "cleave", at: 900, x: 0, z: 0, heading: 0, size: 2.8 },
      { kind: "cast", fighter: "me", skill: "fanofknives", at: 900, x: 0, z: 0, heading: 0, size: 2.2 },
    ],
    "me",
    () => null,
    () => next++,
    1000,
    { stamp: 950, behind },
  );
  expect(effects.map((e) => e.at)).toEqual([900 + behind, 900 + behind, 900 + behind, 900, 1000]);
});

test("an arrow carries its shooter, waits for its loose, and Twin Claw's second claw is numbered", () => {
  let next = 1;
  const where = () => ({ x: 0, z: 0, job: "mage" as const });
  const first: FieldEvent = { kind: "hit", monster: 1, by: "you", damage: 9, x: 3, z: 0, at: 900, from: { x: 0, z: 0 }, skill: "twinclaw" };
  const second: FieldEvent = { ...first, at: 1120 };
  const miss: FieldEvent = { kind: "miss", fighter: "you", from: { x: 0, z: 0 }, to: { x: 0, z: 6.5 } };
  const timed = new Map<FieldEvent, { wait: number; nth: number }>([
    [first, { wait: 0, nth: 0 }],
    [second, { wait: 40, nth: 1 }],
    [miss, { wait: 90, nth: 0 }],
  ]);
  const effects = effectsOf([first, second, miss], "me", where, () => next++, 1000, undefined, (event) => timed.get(event)).filter((e) => e.kind === "shot");
  expect(effects[0]).toMatchObject({ by: "you", at: 1000 });
  expect(effects[0]).not.toHaveProperty("nth");
  expect(effects[1]).toMatchObject({ by: "you", at: 1040, nth: 1 });
  expect(effects[2]).toMatchObject({ by: "you", at: 1090, shot: "arrow" });
});

test("a Ballista Bolt's first hit leaves a shock ring with its number, the one behind none (CodeRabbit on #1017)", () => {
  let next = 1;
  const where = () => ({ x: 0, z: 0, job: "archer" as const });
  const first: FieldEvent = { kind: "hit", monster: 1, by: "you", damage: 9, x: 3, z: 0, at: 900, from: { x: 0, z: 0 }, skill: "ballistabolt", burst: 0.9 };
  const behind: FieldEvent = { ...first, monster: 2, x: 4, burst: undefined };
  const effects = effectsOf([first, behind], "me", where, () => next++, 1000);
  const rings = effects.filter((e) => e.kind === "stomp");
  const numbers = effects.filter((e) => e.kind === "damage");
  expect(rings).toHaveLength(1);
  expect(rings.map((e) => e.at)).toEqual([numbers[0].at]);
});

test("only Deadeye's sure crit flies gold: a lucky crit on its first two arrows is a plain arrow (Fable on #1017)", () => {
  let next = 1;
  const where = () => ({ x: 0, z: 0, job: "archer" as const });
  const lucky: FieldEvent = { kind: "hit", monster: 1, by: "you", damage: 9, x: 3, z: 0, at: 900, from: { x: 0, z: 0 }, skill: "deadeye", crit: true };
  const sure: FieldEvent = { ...lucky, sure: true };
  const shots = effectsOf([lucky, sure], "me", where, () => next++, 1000).filter((e) => e.kind === "shot");
  expect(shots.map((e) => e.kind === "shot" && e.gold === true)).toEqual([false, true]);
});

test("a Roll Shot arrow says it leaves from the kneel", () => {
  let next = 1;
  const where = () => ({ x: 0, z: 0, job: "archer" as const });
  const rolled: FieldEvent = { kind: "hit", monster: 1, by: "you", damage: 9, x: 3, z: 0, at: 900, from: { x: 0, z: 0 }, skill: "rollshot" };
  const sent: FieldEvent = { kind: "shot", fighter: "you", skill: "rollshot", from: { x: 0, z: 0 }, to: { x: 0, z: 6 } };
  const plain: FieldEvent = { ...rolled, skill: "doubleshot" };
  const shots = effectsOf([rolled, sent, plain], "me", where, () => next++, 1000).filter((e) => e.kind === "shot");
  expect(shots.map((e) => e.kind === "shot" && e.rolled === true)).toEqual([true, true, false]);
});

test("the room's level up bursts over whoever levelled, you or another fighter in the room", () => {
  expect(shown([{ kind: "level", fighter: "me", level: 3 }])).toEqual([expect.objectContaining({ kind: "levelup", fighter: "me", level: 3 })]);
  expect(shown([{ kind: "level", fighter: "mate", level: 7 }])).toEqual([expect.objectContaining({ kind: "levelup", fighter: "mate", level: 7 })]);
});

test("gear that drops for you flies to you and shows a Dropped notice; someone else's only flies", () => {
  expect(shown([{ kind: "gear", item: "steel-helmet", to: "me", x: 1, z: 2 }])).toEqual([
    expect.objectContaining({ kind: "drop", item: "steel-helmet", to: "me" }),
    expect.objectContaining({ kind: "banner", text: "Dropped: Steel helmet" }),
  ]);
  expect(shown([{ kind: "gear", item: "steel-helmet", to: "other", x: 1, z: 2 }]).map((e) => e.kind)).toEqual(["drop"]);
});

// The Mage's second round of upgrades (shared/plainsMageUpgrades.test.ts).
test("Warp leaves its wormhole where the Mage left, on the cast's own clock, with Blink's trail for others", () => {
  const cast = (fighter: string): FieldEvent => ({ kind: "cast", fighter, skill: "warp", at: 900, x: 2, z: 3, heading: 0, to: { x: 2, z: 8 }, spot: { x: 2, z: 3 }, size: 1.6, lasts: 2300 });
  expect(shown([cast("you")])).toEqual([
    expect.objectContaining({ kind: "trail", skill: "blink", from: { x: 2, z: 3 }, to: { x: 2, z: 8 } }),
    expect.objectContaining({ kind: "zone", skill: "warp", x: 2, z: 3, size: 1.6, lasts: 2300, at: 900 }),
  ]);
  // Your own trail was drawn when you pressed it.
  expect(shown([cast("me")])).toEqual([expect.objectContaining({ kind: "zone", skill: "warp", x: 2, z: 3, at: 900 })]);
  const hole = { id: 1, kind: "zone", skill: "warp", x: 0, z: 0, heading: 0, size: 1.6, lasts: 2300, at: 0 } as const;
  expect(keptFor(hole, 1600)).toBe(zoneLasts("warp", 2300));
  expect(zoneLasts("warp", 2300)).toBeGreaterThan(2300);
});

test("Nova Step bursts where the Mage lands, for 450 ms", () => {
  const [trail, burst] = shown([{ kind: "cast", fighter: "you", skill: "novastep", at: 900, x: 0, z: 0, heading: 0, to: { x: 0, z: 5 }, size: 1.5 }]);
  expect(trail).toMatchObject({ kind: "trail", skill: "blink", to: { x: 0, z: 5 } });
  expect(burst).toMatchObject({ kind: "zone", skill: "novastep", x: 0, z: 5, size: 1.5, lasts: NOVA_MS });
  expect(NOVA_MS).toBe(450);
  // Mine plays from when my phone hears it; a cast with no landing spot bursts where it was cast.
  expect(shown([{ kind: "cast", fighter: "me", skill: "novastep", at: 900, x: 1, z: 2, heading: 0, size: 1.5 }])).toEqual([expect.objectContaining({ kind: "zone", skill: "novastep", x: 1, z: 2, at: 1000 })]);
  expect(zoneLasts("novastep", NOVA_MS)).toBe(NOVA_MS);
});

test("Sanctuary's circle is drawn on its spot for as long as the room says, and Guardian Light's flash around the Mage", () => {
  const effects = shown([
    { kind: "cast", fighter: "me", skill: "sanctuary", at: 900, x: 0, z: 0, heading: 0, spot: { x: 3, z: 1 }, size: 3.4, lasts: 6000 },
    { kind: "cast", fighter: "you", skill: "guardianlight", at: 900, x: 4, z: 4, heading: 0, size: 3.4 },
  ]);
  expect(effects).toEqual([
    expect.objectContaining({ kind: "zone", skill: "sanctuary", x: 3, z: 1, size: 3.4, lasts: 6000, at: 900 }),
    expect.objectContaining({ kind: "zone", skill: "guardianlight", x: 4, z: 4, size: 3.4 }),
  ]);
  expect(zoneLasts("sanctuary", 6000)).toBeGreaterThan(6000);
  expect(zoneLasts("guardianlight", 600)).toBe(600);
});

test("the new circles lie on the ground under the fighters; a rain and a heal's glow stay above", () => {
  expect((["warp", "novastep", "sanctuary", "guardianlight", "cleave"] as const).map(isGroundZone)).toEqual([true, true, true, true, true]);
  expect((["arrowrain", "groupheal", "fanofknives"] as const).map(isGroundZone)).toEqual([false, false, false]);
});

test("a hit a shield took whole reads Blocked; one it took part of shows what got through", () => {
  expect(shown([{ kind: "hurt", fighter: "me", damage: 0, blocked: 12 }])).toEqual([expect.objectContaining({ kind: "damage", text: "Blocked", mine: true })]);
  expect(shown([{ kind: "hurt", fighter: "me", damage: 7, blocked: 50 }])).toEqual([expect.objectContaining({ kind: "damage", text: "7" })]);
  expect(shown([{ kind: "hurt", fighter: "me", damage: 0 }])).toEqual([expect.objectContaining({ kind: "damage", text: "0" })]);
});

// The Archer's upgrades (shared/plainsArcherUpgrades.test.ts).
test("a Piercing Arrow is one heavy arrow down its whole line, however many it hits; each hit shows only its number", () => {
  const hit = (monster: number): FieldEvent => ({ kind: "hit", monster, by: "you", damage: 40, x: 0, z: monster, at: 900, from: { x: 0, z: 0 }, skill: "piercingarrow" });
  const effects = shown([{ kind: "shot", fighter: "you", skill: "piercingarrow", from: { x: 0, z: 0 }, to: { x: 0, z: 5.5 } }, hit(2), hit(4)]);
  expect(effects.map((e) => e.kind)).toEqual(["shot", "damage", "damage"]);
  expect(effects[0]).toMatchObject({ shot: "arrow", heavy: true, to: { x: 0, z: 5.5 } });
  // Any other arrow is drawn as it always was.
  const [plain] = shown([{ kind: "shot", fighter: "you", skill: "doubleshot", from: { x: 0, z: 0 }, to: { x: 0, z: 5.5 } }]);
  expect(plain).not.toHaveProperty("heavy");
});

test("the Archer's shots are arrows; Roll Shot's upgrades leave its roll and loose from a kneel", () => {
  for (const skill of ["tripleshot", "piercingarrow", "pinningshot", "scattershot"] as const) expect(shotOf(skill, "archer")).toBe("arrow");
  expect(shotOf("arrowstorm", "archer")).toBeNull();
  expect([trailOf("pinningshot"), trailOf("scattershot"), trailOf("rollshot"), trailOf("tripleshot")]).toEqual(["rollshot", "rollshot", "rollshot", null]);
  const [scatter] = shown([{ kind: "hit", monster: 1, by: "you", damage: 9, x: 0, z: 3, at: 900, from: { x: 0, z: 0 }, skill: "scattershot" }]);
  expect(scatter).toMatchObject({ kind: "shot", rolled: true });
  const [trail] = shown([{ kind: "cast", fighter: "you", skill: "pinningshot", at: 900, x: 0, z: 0, heading: 0, to: { x: 0, z: -2.5 }, target: 1 }]);
  expect(trail).toMatchObject({ kind: "trail", skill: "rollshot", to: { x: 0, z: -2.5 } });
});

test("Arrow Storm's circle rains for as long as the room says; Falling Star's mark shows until it lands, then its strike", () => {
  const effects = shown([
    { kind: "cast", fighter: "me", skill: "arrowstorm", at: 900, x: 0, z: 0, heading: 0, spot: { x: 0, z: 4 }, size: 2.4, lasts: 3100 },
    { kind: "cast", fighter: "you", skill: "fallingstar", at: 900, x: 0, z: 0, heading: 0, spot: { x: 1, z: 4 }, size: 1.6, lasts: 800 },
  ]);
  expect(effects).toEqual([
    expect.objectContaining({ kind: "zone", skill: "arrowstorm", x: 0, z: 4, size: 2.4, lasts: 3100, at: 900 }),
    expect.objectContaining({ kind: "zone", skill: "fallingstar", x: 1, z: 4, size: 1.6, lasts: 800 }),
  ]);
  expect(zoneLasts("arrowstorm", 3100)).toBe(zoneLasts("arrowrain", 3100));
  expect(zoneLasts("fallingstar", 800)).toBe(800 + STAR_BURST_MS);
  expect((["arrowstorm", "fallingstar"] as const).map(isGroundZone)).toEqual([false, true]);
});

test("Blade Storm's spin moves with the Rogue who cast it; Dagger Volley and Smoke Bomb stay where they were cast", () => {
  const [storm, volley, smoke] = shown([
    // (Smoke Bomb's sidestep also draws its trail.)
    { kind: "cast", fighter: "you", skill: "bladestorm", at: 900, x: 1, z: 2, heading: 0, size: 3.1, lasts: 700 },
    { kind: "cast", fighter: "you", skill: "daggervolley", at: 900, x: 1, z: 2, heading: 0, size: 4.5, lasts: 450 },
    { kind: "cast", fighter: "you", skill: "smokebomb", at: 900, x: 1, z: 2, heading: 0, to: { x: 3, z: 2 }, spot: { x: 1, z: 2 }, size: 1.6, lasts: 1500 },
  ]).filter((effect) => effect.kind === "zone");
  expect(storm).toMatchObject({ kind: "zone", skill: "bladestorm", x: 1, z: 2, by: "you" });
  expect(volley).toMatchObject({ kind: "zone", skill: "daggervolley" });
  expect(volley).not.toHaveProperty("by");
  expect(smoke).toMatchObject({ kind: "zone", skill: "smokebomb", x: 1, z: 2 });
  expect(smoke).not.toHaveProperty("by");
});

test("the Warrior's upgrades: Charge's leave its trail, Cleave's are drawn as the room times them, and War Cry's shout is short though its guard is long", () => {
  expect((["rush", "stunningcharge", "trample"] as const).map(trailOf)).toEqual(["rush", "rush", "rush"]);
  const [blow, whirl, cry] = shown([
    { kind: "cast", fighter: "me", skill: "crushingblow", at: 900, x: 1, z: 2, heading: 0, size: 2.8 },
    { kind: "cast", fighter: "me", skill: "whirlwind", at: 900, x: 1, z: 2, heading: 0, size: 3 },
    { kind: "cast", fighter: "me", skill: "warcry", at: 900, x: 1, z: 2, heading: 0, size: 3, lasts: 9000 },
  ]).filter((effect) => effect.kind === "zone");
  expect(blow).toMatchObject({ kind: "zone", skill: "crushingblow", at: 900, size: 2.8 });
  expect(whirl).toMatchObject({ kind: "zone", skill: "whirlwind", at: 900, size: 3 });
  expect(cry).toMatchObject({ kind: "zone", skill: "warcry", size: 3, lasts: WAR_CRY_MS });
  expect((["crushingblow", "whirlwind", "warcry"] as const).map(isGroundZone)).toEqual([false, false, false]);
});

test("a Lifeward save draws its own burst, and a burn's tick its flames, from the room's flags alone", () => {
  const effects = shown([
    { kind: "heal", fighter: "you", by: "me", healed: 141, saved: true },
    { kind: "heal", fighter: "you", by: "me", healed: 62 },
    { kind: "hit", monster: 7, by: "me", damage: 40, x: 1, z: 2, at: 900, skill: "pyroblast", burn: true },
    { kind: "hit", monster: 7, by: "me", damage: 400, x: 1, z: 2, at: 900, skill: "pyroblast" },
  ]);
  expect(effects.filter((e) => e.kind === "heal")).toEqual([expect.objectContaining({ amount: 141, saved: true }), expect.not.objectContaining({ saved: true })]);
  expect(effects.filter((e) => e.kind === "flare")).toHaveLength(1);
});

test("Sky Hunter's dive draws a burst on the ground under its monster; a plain peck doesn't (Fable on #1026)", () => {
  const effects = shown([
    { kind: "hit", monster: 7, by: "me", damage: 90, x: 1, z: 2, at: 900, skill: "skyhunter", dive: true },
    { kind: "hit", monster: 7, by: "me", damage: 50, x: 1, z: 2, at: 900, skill: "skyhunter" },
  ]);
  expect(effects.filter((e) => e.kind === "stomp")).toEqual([expect.objectContaining({ x: 1, z: 2, radius: 0.7 })]);
});

test("each turn of a temple run shows its own banner, and a win or a loss shows none: the result card says it", () => {
  const banner = (event: FieldEvent) => shown([event]).map((e) => (e.kind === "banner" ? e.text : e.kind));
  expect(banner({ kind: "temple", what: "chamber", n: 2 })).toEqual(["Room 2 of 3"]);
  expect(banner({ kind: "temple", what: "wakes" })).toEqual([DUNGEON_COPY.temple.wakes]);
  expect(banner({ kind: "temple", what: "angry" })).toEqual([DUNGEON_COPY.temple.angry]);
  expect(banner({ kind: "temple", what: "chamber", n: 2, dungeon: "cellar" })).toEqual(["Room 2 of 2"]);
  expect(banner({ kind: "temple", what: "angry", dungeon: "quarry" })).toEqual([DUNGEON_COPY.quarry.angry]);
  expect([banner({ kind: "temple", what: "shuts", dungeon: "cellar" }), banner({ kind: "temple", what: "opens", dungeon: "cellar" })]).toEqual([[DUNGEON_COPY.cellar.shuts], [DUNGEON_COPY.cellar.opens]]);
  expect([banner({ kind: "temple", what: "won", rewards: {} }), banner({ kind: "temple", what: "lost" })]).toEqual([[], []]);
});

test("a breath draws no ring where it ends: its cone on the ground is the mark", () => {
  expect(shown([{ kind: "landed", monster: 4, move: "breath", x: 1, z: 3, radius: 12 }])).toEqual([]);
});

test("a fallen temple monster keeps the level it was fought at", () => {
  const kill: FieldEvent = { kind: "kill", monster: 4, monsterKind: "crab", x: 1, z: 2, exp: {}, level: 43 };
  expect(shown([kill])).toContainEqual(expect.objectContaining({ kind: "corpse", level: 43 }));
});

test("a guard put up or a hawk called is shown as a call of whoever cast it, kept until its feathers are down", () => {
  const [mine] = shown([{ kind: "cast", fighter: "me", skill: "ironwall", at: 0, x: 1, z: 2, heading: 0 }]);
  expect(mine).toMatchObject({ kind: "call", skill: "ironwall", by: "me" });
  const [theirs] = shown([{ kind: "cast", fighter: "you", skill: "raptor", at: 0, x: 1, z: 2, heading: 0 }]);
  expect(theirs).toMatchObject({ kind: "call", skill: "raptor", by: "you" });
  expect(keptFor(theirs, 1600)).toBeGreaterThan(1600);
});

test("another Rogue's lunge that a wall stops keeps the way they face", () => {
  const [trail] = shown([{ kind: "cast", fighter: "you", skill: "flurry", at: 900, x: 2, z: 3, heading: -1.2, to: { x: 2, z: 3 }, target: 7 }]);
  expect(trail).toMatchObject({ kind: "trail", skill: "twinstab", from: { x: 2, z: 3 }, to: { x: 2, z: 3 }, heading: -1.2, cast: "flurry", caster: "you" });
});
