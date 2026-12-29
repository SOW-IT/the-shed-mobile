import { describe, expect, test } from "vitest";
import {
  ASK_MS,
  coversPadLabel,
  HOME,
  BACKYARD,
  HOME_ARRIVAL,
  isPingBars,
  PING_MAX_SAMPLE_MS,
  PING_PUBLISH_MS,
  pingBars,
  shouldPublishPing,
  addPingSample,
  pingEstimate,
  pingProbeDue,
  pingProbeWait,
  shownPing,
  PING_PROBE_MS,
  PING_SAMPLES,
  HEIGHT_SCALES,
  withHeight,
  BUCKETS,
  canHear,
  cleanLine,
  clampTarget,
  fullBucket,
  halfWidthAt,
  hash,
  HEAR_RADIUS,
  EMOTE_IDS,
  EMOTE_TRAY,
  isEmote,
  isMutual,
  liveMutual,
  MUTUAL_MS,
  openAsk,
  LOOK_SIZES,
  LOOK_VERSION,
  NUDGES,
  NUDGES_RESET,
  OUTFITS,
  NPC,
  HAIR_STYLES,
  HATS,
  ACCESSORIES,
  GLASSES,
  EYES,
  MOUTHS,
  BLUSH,
  BEARDS,
  FRECKLES,
  MOLES,
  EYESHADOW,
  LIPSTICK,
  PANTS,
  OLD_GLASSES,
  nudge,
  PLACES,
  PLACE_OBSTACLES,
  PLACE_TITLES,
  placeName,
  PORTALS,
  SEATS,
  seatIn,
  arrivalSpot,
  ARRIVE_APART,
  portalReached,
  clearSpot,
  isPlace,
  portalAt,
  portalRadius,
  bodyScale,
  isValidLook,
  lookFor,
  lookPart,
  randomLook,
  MAX_SAY_LENGTH,
  OBSTACLES,
  WILFRED,
  JOSH_QUEK,
  posAt,
  SPAWN,
  spawnFor,
  takeToken,
  WALK_BOUNDS,
  WALK_SPEED,
  askInfo,
  chantAt,
  DUEL_PICK_ORDER,
  DUEL_PICKS,
  DUEL_REVEAL_MS,
  duelWinner,
  inWater,
  isAskKind,
  isDuelPick,
  SEAT_TURN,
  asksDevotional,
  canTravel,
  canTeleport,
  FIELD_PLACES,
  elsewhereTitle,
  listedPlace,
  whereIs,
  STANDS,
  standIn,
  towardCamera,
  dungeonFrom,
  isDungeonPlace,
} from "./world";
import { findPath } from "./worldPath";
import { CLOSED_PLACES } from "./closedPlaces";
import { PLAINS_MAPS } from "./plains";

describe("posAt", () => {
  const walk = { fromX: 0, fromZ: 0, toX: 3, toZ: 4, startedAt: 1000 };
  const duration = (5 / WALK_SPEED) * 1000;

  test("walks a straight line at the walking speed", () => {
    expect(posAt(walk, 1000)).toMatchObject({ x: 0, z: 0, walking: true });
    const half = posAt(walk, 1000 + duration / 2);
    expect(half.x).toBeCloseTo(1.5);
    expect(half.z).toBeCloseTo(2);
    expect(posAt(walk, 1000 + duration)).toMatchObject({ x: 3, z: 4, walking: false, arrivesAt: 1000 + duration });
    expect(posAt(walk, 0)).toMatchObject({ x: 0, z: 0 });
    expect(posAt(walk, 1000).heading).toBeCloseTo(Math.atan2(3, 4));
  });

  test("standing still faces the camera", () => {
    expect(posAt({ fromX: 1, fromZ: 1, toX: 1, toZ: 1, startedAt: 0 }, 5)).toEqual({
      x: 1,
      z: 1,
      walking: false,
      heading: 0,
      arrivesAt: 0,
    });
  });

  test("standing still keeps the heading the server gave it", () => {
    const west = -Math.PI / 2;
    expect(posAt({ fromX: 1, fromZ: 1, toX: 1, toZ: 1, startedAt: 0, heading: west }, 5).heading).toBe(west);
    expect(posAt({ fromX: 1, fromZ: 1, toX: 1, toZ: 1, startedAt: 0, path: [{ x: 1, z: 1 }], heading: west }, 5).heading).toBe(west);
  });
});

test("canHear stops at the hearing radius", () => {
  expect(canHear({ x: 0, z: 0 }, { x: HEAR_RADIUS, z: 0 })).toBe(true);
  expect(canHear({ x: 0, z: 0 }, { x: HEAR_RADIUS + 0.01, z: 0 })).toBe(false);
});

describe("clampTarget", () => {
  test("keeps a spot inside the courtyard", () => {
    expect(clampTarget(1, 1)).toEqual({ x: 1, z: 1 });
    expect(clampTarget(99, -99)).toEqual({ x: WALK_BOUNDS.maxX, z: WALK_BOUNDS.minZ });
    expect(clampTarget(Number.NaN, 0)).toEqual(SPAWN);
  });

  test("nobody walks into Wilfred: his obstacle stands where he does", () => {
    expect(OBSTACLES.find((o) => o.id === "wilfred")).toMatchObject({ x: WILFRED.x, z: WILFRED.z });
  });

  test("Josh Quek stands in the Cafe to Sijin's right, clear of the counter and tables", () => {
    expect(JOSH_QUEK.place).toBe("cafe");
    expect(JOSH_QUEK.x).toBeGreaterThan(NPC.x);
    expect(PLACE_OBSTACLES.cafe.find((o) => o.id === "joshq")).toMatchObject({ x: JOSH_QUEK.x, z: JOSH_QUEK.z });
    const other = PLACE_OBSTACLES.cafe.filter((o) => o.id !== "joshq");
    for (const o of other) {
      expect(Math.hypot((JOSH_QUEK.x - o.x) / o.rx, (JOSH_QUEK.z - o.z) / o.rz), o.id).toBeGreaterThan(1.2);
    }
    expect(findPath("cafe", { x: 0.4, z: 7 }, { x: JOSH_QUEK.x, z: JOSH_QUEK.z + 0.8 })).not.toBeNull();
  });

  test("pushes a spot out of an obstacle", () => {
    const bath = OBSTACLES[0];
    const out = clampTarget(bath.x + 0.2, bath.z);
    expect(out.x).toBeGreaterThan(bath.x + bath.rx);
    expect(out.z).toBeCloseTo(bath.z);
    const centre = clampTarget(bath.x, bath.z);
    expect(centre.x).toBeCloseTo(bath.x);
    expect(centre.z).toBeGreaterThan(bath.z + bath.rz);
  });
});

test("lets you walk into the pond, and narrows toward the front", () => {
  expect(OBSTACLES.some((o) => o.id === ("pond" as string))).toBe(false);
  const out = clampTarget(-3.5, 2.2);
  expect(out).toEqual({ x: -3.5, z: 2.2 });
  expect(out.x).toBeGreaterThanOrEqual(-halfWidthAt(out.z));
  expect(halfWidthAt(0)).toBe(WALK_BOUNDS.maxX);
  expect(clampTarget(99, WALK_BOUNDS.maxZ).x).toBeCloseTo(halfWidthAt(WALK_BOUNDS.maxZ));
  expect(halfWidthAt(WALK_BOUNDS.maxZ)).toBeLessThan(3);
});

test("spawnFor stays near the spawn point and is stable", () => {
  const a = spawnFor("anna@sow.org.au");
  expect(a).toEqual(spawnFor("anna@sow.org.au"));
  expect(Math.abs(a.x - SPAWN.x)).toBeLessThanOrEqual(1);
  expect(SPAWN.z - a.z).toBeLessThanOrEqual(0.8);
});

test("lookFor picks a stable look in range", () => {
  expect(hash("a")).not.toBe(hash("b"));
  for (const seed of ["a", "b", "anna@sow.org.au", ""]) {
    const look = lookFor(seed);
    expect(look).toEqual(lookFor(seed));
    expect(look.skin).toBeLessThan(LOOK_SIZES.skin);
    expect(look.hair).toBeLessThan(LOOK_SIZES.hair);
    expect(look.hairColour).toBeLessThan(LOOK_SIZES.hairColour);
    expect(look.shirt).toBeLessThan(LOOK_SIZES.shirt);
  }
});

test("isValidLook checks every part, and randomLook stays in range", () => {
  expect(isValidLook({ skin: 0, hair: 0, hairColour: 0, shirt: 0 })).toBe(true);
  expect(isValidLook({ skin: 0, hair: 0, hairColour: 0, shirt: 0, hat: 4, accessory: 3 })).toBe(true);
  expect(isValidLook({ skin: 0, hair: 17, hairColour: 0, shirt: 0 })).toBe(true);
  expect(isValidLook({ skin: 0, hair: 18, hairColour: 0, shirt: 0 })).toBe(false);
  expect(isValidLook({ skin: 0, hair: 0, hairColour: 0, shirt: 0, beard: 7 })).toBe(true);
  expect(isValidLook({ skin: 0, hair: 0, hairColour: 0, shirt: 0, beard: 8 })).toBe(false);
  // Version 2's face, body and extras: each bounded, all optional.
  const v2 = { v: 2, skin: 0, hair: 0, hairColour: 0, shirt: 0, face: 4, eyes: 5, eyeColour: 5, brows: 4, nose: 3, mouth: 4, height: 4, build: 4, freckles: 1, blush: 2, beard: 3 };
  expect(isValidLook(v2)).toBe(true);
  expect(isValidLook({ ...v2, height: 5 })).toBe(false);
  expect(isValidLook({ ...v2, freckles: 4 })).toBe(false);
  expect(isValidLook({ ...v2, v: 3 })).toBe(true);
  expect(isValidLook({ ...v2, v: 4 })).toBe(false);
  expect(isValidLook({ ...v2, v: 1.5 })).toBe(false);
  expect(isValidLook({ skin: 0, hair: 0, hairColour: 0, shirt: 0, hat: 0.5 })).toBe(false);
  expect(isValidLook({ skin: 0, hair: 0, hairColour: 0, shirt: 0, outfit: OUTFITS.length - 1 })).toBe(true);
  expect(isValidLook({ skin: 0, hair: 0, hairColour: 0, shirt: 0, outfit: OUTFITS.length })).toBe(false);
  expect(lookPart({ skin: 0, hair: 0, hairColour: 0, shirt: 0 }, "outfit")).toBe(0);
  expect(OUTFITS[10]).toBe("Flannel");
  expect(isValidLook({ skin: 0, hair: 0, hairColour: 0, shirt: 4, outfit: 10 })).toBe(true);
  // @ts-expect-error -- a look saved before shirts were required has none
  expect(isValidLook({ skin: 0, hair: 0, hairColour: 0, shirt: undefined })).toBe(false);
  for (const r of [0, 0.3, 0.55, 0.99]) expect(isValidLook(randomLook(() => r))).toBe(true);
  expect(isValidLook(randomLook())).toBe(true);
});

test("a look from before version 2 draws with the old defaults, and the body stays in range", () => {
  const old = { skin: 1, hair: 2, hairColour: 3, shirt: 4 };
  expect(lookPart(old, "height")).toBe(2);
  expect(lookPart(old, "blush")).toBe(1);
  expect(lookPart(old, "skin")).toBe(1);
  expect(bodyScale(old)).toEqual({ height: 1, width: 1 });
  const tall = bodyScale({ ...old, height: 4, build: 4 });
  const small = bodyScale({ ...old, height: 0, build: 0 });
  expect(tall.height).toBeCloseTo(1.2);
  expect(small.height).toBeCloseTo(0.8);
  expect(tall.width).toBeCloseTo(1.15);
  expect(small.width).toBeCloseTo(0.85);
});

describe("height", () => {
  const plain = { skin: 1, hair: 2, hairColour: 3, shirt: 4 };
  const headAbove = 0.49;

  test("every step is a tenth taller than the one before, from 0.8 to 1.2", () => {
    expect(HEIGHT_SCALES.length).toBe(LOOK_SIZES.height);
    const steps = HEIGHT_SCALES.map((_, height) => bodyScale({ ...plain, height }).height);
    expect(steps).toEqual([0.8, 0.9, 1, 1.1, 1.2]);
  });

  test("the tallest stands about 1.3 times the shortest, head included", () => {
    const top = (height: number) => bodyScale({ ...plain, height }).height + headAbove;
    expect(top(4) / top(0)).toBeGreaterThan(1.28);
    expect(top(4) / top(0)).toBeLessThan(1.35);
    expect(bodyScale({ ...plain, height: 4 }).height / bodyScale({ ...plain, height: 0 }).height).toBeCloseTo(1.5);
  });

  test("someone who never chose a height gets one from their email, the same everywhere", () => {
    const emails = Array.from({ length: 200 }, (_, i) => `person${i}@sow.org.au`);
    const heights = emails.map((email) => withHeight(plain, email).height);
    expect(new Set(heights)).toEqual(new Set([0, 1, 2, 3, 4]));
    expect(heights.filter((h) => h === 2).length).toBeGreaterThan(heights.filter((h) => h === 0).length);
    for (const email of emails.slice(0, 10)) expect(withHeight(plain, email)).toEqual(withHeight(plain, email));
    for (const email of emails.slice(0, 10)) expect(lookFor(email).height).toBe(withHeight(plain, email).height);
  });

  test("a chosen height is kept, even the middle one", () => {
    expect(withHeight({ ...plain, height: 2 }, "person0@sow.org.au").height).toBe(2);
    expect(withHeight({ ...plain, height: 0 }, "person1@sow.org.au").height).toBe(0);
    const look = { ...plain, height: 4 };
    expect(withHeight(look, "x")).toBe(look);
  });
});

test("every choice list has one name per choice", () => {
  const lists = { hair: HAIR_STYLES, hat: HATS, accessory: ACCESSORIES, glasses: GLASSES, eyes: EYES, mouth: MOUTHS, blush: BLUSH, beard: BEARDS, freckles: FRECKLES, mole: MOLES, eyeshadow: EYESHADOW, lipstick: LIPSTICK, pants: PANTS, outfit: OUTFITS } as const;
  for (const [part, names] of Object.entries(lists)) expect([part, names.length]).toEqual([part, LOOK_SIZES[part as keyof typeof lists]]);
});

test("eye shapes grow by appending, so a saved shape keeps its meaning", () => {
  const plain = { skin: 0, hair: 0, hairColour: 0, shirt: 0 };
  expect(EYES.slice(0, 8)).toEqual(["Dots", "Round", "Sleepy", "Sparkly", "Wide", "Narrow", "Lashes", "Almond"]);
  expect(EYES.slice(8)).toEqual(["Cat", "Puppy", "Starry", "Hearts", "Tiny", "Anime", "Wink", "Sharp"]);
  for (let eyes = 0; eyes < EYES.length; eyes++) {
    expect(isValidLook({ ...plain, v: LOOK_VERSION, eyes })).toBe(true);
    expect(lookPart({ ...plain, eyes }, "eyes")).toBe(eyes);
  }
  expect(isValidLook({ ...plain, eyes: EYES.length })).toBe(false);
  expect(lookPart({ ...plain, eyes: EYES.length }, "eyes")).toBe(0);
});

describe("version 3 looks", () => {
  const v2 = { v: 2, skin: 2, hair: 10, hairColour: 4, shirt: 3, face: 3, eyes: 3, eyeColour: 2, brows: 2, nose: 1, mouth: 2, height: 4, build: 0, freckles: 1, blush: 2, beard: 3, accessory: 2 };
  const v3 = {
    ...v2,
    v: LOOK_VERSION,
    hair: 17,
    skin: 11,
    hat: 9,
    accessory: 7,
    browColour: 12,
    eyeY: 0,
    eyeGap: 6,
    eyeSize: 6,
    eyeTilt: 0,
    browY: 6,
    browGap: 0,
    browSize: 0,
    browTilt: 6,
    mouthY: 0,
    mouthSize: 6,
    mouthTilt: 6,
    glasses: 4,
    eyeshadow: 5,
    lipstick: 5,
    mole: 5,
    pants: 3,
    pantsColour: 7,
    favourite: 11,
  };

  test("the new parts are bounded, and the version goes up to 3", () => {
    expect(LOOK_VERSION).toBe(3);
    expect(isValidLook(v3)).toBe(true);
    for (const part of ["browColour", "glasses", "eyeshadow", "lipstick", "mole", "pants", "pantsColour", "favourite", ...NUDGES] as const) {
      expect([part, isValidLook({ ...v3, [part]: LOOK_SIZES[part] })]).toEqual([part, false]);
      expect([part, isValidLook({ ...v3, [part]: -1 })]).toEqual([part, false]);
      expect([part, isValidLook({ ...v3, [part]: 1.5 })]).toEqual([part, false]);
    }
  });

  test("a look from before version 3 keeps how it looked", () => {
    expect(isValidLook(v2)).toBe(true);
    // Every slider in the middle, which is where each part was drawn before.
    for (const part of NUDGES) expect([part, nudge(v2, part)]).toEqual([part, 0]);
    for (const part of ["browColour", "glasses", "eyeshadow", "lipstick", "mole", "pants", "pantsColour", "favourite"] as const) {
      expect([part, lookPart(v2, part)]).toEqual([part, 0]);
    }
    expect(NUDGES_RESET.eyeY).toBe(3);
  });

  test("old glasses (an extra) still count as round glasses until glasses are picked", () => {
    const old = { skin: 0, hair: 0, hairColour: 0, shirt: 0, accessory: OLD_GLASSES };
    expect(lookPart(old, "glasses")).toBe(1);
    expect(lookPart({ ...old, glasses: 0 }, "glasses")).toBe(0);
    expect(lookPart({ ...old, glasses: 3 }, "glasses")).toBe(3);
    expect(lookPart({ ...old, accessory: 2 }, "glasses")).toBe(0);
  });

  test("a choice this app doesn't know (from a newer one) draws as the default", () => {
    const future = { ...v3, hat: 99, eyeY: 40, favourite: 2.5, height: -3 };
    expect(lookPart(future, "hat")).toBe(0);
    expect(nudge(future, "eyeY")).toBe(0);
    expect(lookPart(future, "favourite")).toBe(0);
    expect(lookPart(future, "height")).toBe(2);
    expect(bodyScale(future).height).toBeCloseTo(1);
  });

  test("randomise covers the new parts, keeps sliders near the middle and never picks the old glasses extra", () => {
    for (const r of [0, 0.1, 0.25, 0.5, 0.75, 0.99]) {
      const look = randomLook(() => r);
      expect(isValidLook(look)).toBe(true);
      expect(look.v).toBe(LOOK_VERSION);
      for (const part of NUDGES) expect(Math.abs(nudge(look, part))).toBeLessThanOrEqual(1);
      expect(look.accessory).not.toBe(OLD_GLASSES);
      for (const part of ["glasses", "eyeshadow", "lipstick", "mole", "pants", "pantsColour", "favourite", "browColour"] as const) expect(look[part]).toBeDefined();
    }
    // Extras are rare: a high roll means none.
    const plain = randomLook(() => 0.99);
    expect([plain.glasses, plain.eyeshadow, plain.lipstick, plain.mole, plain.hat]).toEqual([0, 0, 0, 0, 0]);
    // Index 1 (the old glasses) comes out as no extra: the extra is rolled
    // first (0.3 says "have one", 0.15 picks index 1).
    let i = 0;
    const rolls = [0.3, 0.15];
    expect(randomLook(() => rolls[i++] ?? 0.5).accessory).toBe(0);
  });
});

test("cleanLine trims, joins lines and caps the length", () => {
  expect(MAX_SAY_LENGTH).toBe(100);
  expect(cleanLine("  hi\n  there ")).toBe("hi there");
  expect(cleanLine("   ")).toBeNull();
  expect(Array.from(cleanLine("🌸".repeat(200))!)).toHaveLength(MAX_SAY_LENGTH);
});

test("cleanLine drops characters nobody can see", () => {
  expect(cleanLine("\u200B")).toBeNull();
  expect(cleanLine("\u2060\uFEFF \u202E")).toBeNull();
  expect(cleanLine("\u0301\u0301")).toBeNull();
  expect(cleanLine("hi\u202Ethere\u0000")).toBe("hi there");
  expect(cleanLine("👨\u200D👩\u200D👧")).toBe("👨\u200D👩\u200D👧");
  expect(cleanLine("é")).toBe("é");
});


test("isEmote and isMutual know the choices, and nothing inherited", () => {
  expect(EMOTE_IDS).toContain("wave");
  expect(EMOTE_TRAY.every((id) => EMOTE_IDS.includes(id))).toBe(true);
  expect([isEmote("wave"), isEmote("👋"), isEmote("toString")]).toEqual([true, false, false]);
  expect([isMutual("highFive"), isMutual("hug"), isMutual("constructor")]).toEqual([true, false, false]);
});

describe("mutual actions", () => {
  const ask = { kind: "highFive", to: "b", at: 1000 };
  const reply = { kind: "highFive", to: "a", askAt: 1000, at: 3000 };

  test("an ask is open for ASK_MS", () => {
    expect(openAsk(ask, 1000 + ASK_MS - 1)).toBe(ask);
    expect(openAsk(ask, 1000 + ASK_MS)).toBeNull();
    expect(openAsk(undefined, 0)).toBeNull();
  });

  test("plays from the answer for MUTUAL_MS, only when the ask and answer match", () => {
    const live = (r: typeof reply | undefined, now: number, a = ask) => liveMutual({ id: "a", ask: a }, { id: "b", reply: r }, now);
    expect(MUTUAL_MS).toBe(1750);
    expect(live(reply, 3000)).toEqual({ kind: "highFive", progress: 0 });
    expect(live(reply, 3000 + 1749)).not.toBeNull();
    expect(live(reply, 3000 + 1750)).toBeNull();
    expect(live(reply, 3000 + MUTUAL_MS / 2)!.progress).toBeCloseTo(0.5);
    expect(live(reply, 3000 + MUTUAL_MS)).toBeNull();
    expect(live(reply, 2999)).toBeNull();
    expect(live(undefined, 3000)).toBeNull();
    expect(live({ ...reply, to: "c" }, 3000)).toBeNull();
    expect(live(reply, 3000, { ...ask, to: "c" })).toBeNull();
    expect(live({ ...reply, askAt: 999 }, 3000)).toBeNull();
    expect(live({ ...reply, kind: "hug" }, 3000)).toBeNull();
    expect(live({ ...reply, kind: "hug" }, 3000, { ...ask, kind: "hug" })).toBeNull();
  });
});

describe("takeToken", () => {
  test("allows a burst, then one per refill", () => {
    let bucket = fullBucket("move", 0);
    for (let i = 0; i < BUCKETS.move.burst; i++) {
      const r = takeToken("move", bucket, 0);
      if (!r.ok) throw new Error("burst refused");
      bucket = r.bucket;
    }
    expect(takeToken("move", bucket, 0)).toEqual({ ok: false, retryInMs: BUCKETS.move.refillMs });
    const third = BUCKETS.move.refillMs / 3;
    expect(takeToken("move", bucket, third)).toEqual({ ok: false, retryInMs: Math.ceil(BUCKETS.move.refillMs - third) });
    expect(takeToken("move", bucket, BUCKETS.move.refillMs).ok).toBe(true);
  });

  test("never banks more than the burst", () => {
    const r = takeToken("say", { tokens: 0, at: 0 }, 10 * 60_000);
    expect(r).toEqual({ ok: true, bucket: { tokens: BUCKETS.say.burst - 1, at: 10 * 60_000 } });
  });
});

describe("places and the pads between them", () => {
  test("every place has a title, and only the listed ones are places", () => {
    for (const place of PLACES) expect(PLACE_TITLES[place]).toMatch(/^The /);
    expect(PLACES.map(placeName)).toEqual(["Garden", "Chapel", "Campfire", "Café", "Beach", "Library", "Plains 1", "Plains 2", "Plains 3", "Forest 1", "Forest 2", "Forest 3", "Beach 1", "Beach 2", "Highlands 1", "Highlands 2", "Highlands 3", "Ruins 1", "Ruins 2", "Ruins 3", "Mountains 1", "Mountains 2", "Mountains 3", "Desert 1", "Desert 2", "Desert 3", "Outpost", "Caverns 1", "Caverns 2", "Caverns 3", "Caverns 4", "Lantern Camp", "Metro 1", "Metro 2", "Metro 3", "Metro 4", "Cloudtop 1", "Sunken Temple", "Café Cellar", "Dark Quarry", "Terraces 1", "Terraces 2", "Terraces 3", "Terraces 4", "Cloudtop 2", "Cloudtop 3"]);
    expect(placeName("home")).toBe("Home");
    expect(isPlace("chapel")).toBe(true);
    expect(isPlace("moon")).toBe(false);
    expect(isPlace(undefined)).toBe(false);
  });

  test("every pad is somewhere you can stand, and clear of the other pads", () => {
    for (const place of PLACES) {
      const pads = PORTALS[place];
      for (const pad of pads) {
        expect(clampTarget(pad.x, pad.z, place)).toEqual({ x: pad.x, z: pad.z });
        expect(portalAt(place, pad)).toBe(pad);
        for (const other of pads) {
          if (other !== pad) expect(Math.hypot(other.x - pad.x, other.z - pad.z)).toBeGreaterThan((portalRadius(pad) + portalRadius(other)) * 1.5);
        }
      }
    }
    expect(portalAt("garden", { x: 0, z: 0 })).toBeNull();
  });

  test("the way to the Plains takes you from anywhere on its portal, not just the middle", () => {
    expect(portalAt("garden", { x: 1.2, z: -10.5 })?.to).toBe("plains1");
    expect(portalAt("garden", { x: 0, z: -8.4 })).toBeNull();
  });

  test("the map: which places lead to which, and every way has a way back", () => {
    const leadsTo = Object.fromEntries(PLACES.map((place) => [place, PORTALS[place].map((pad) => pad.to).sort()]));
    expect(leadsTo).toEqual({
      garden: ["cafe", "chapel", "library", "plains1"],
      beach: ["garden"],
      campfire: ["cafe", "chapel"],
      chapel: ["campfire", "garden"],
      cafe: ["campfire", "garden"],
      library: ["garden"],
      plains1: ["garden", "plains2"],
      plains2: ["plains1", "plains3"],
      plains3: ["forest1", "plains2"],
      forest1: ["beach1", "forest2", "plains3"],
      forest2: ["forest1", "forest3"],
      forest3: ["forest2", "highlands1"],
      beach1: ["beach2", "forest1"],
      beach2: ["beach1"],
      highlands1: ["forest3", "highlands2"],
      highlands2: ["highlands1", "highlands3", "ruins1"],
      highlands3: ["highlands2", "outpost"],
      ruins1: ["highlands2", "ruins2"],
      ruins2: ["outpost", "ruins1", "ruins3"],
      ruins3: ["ruins2"],
      mountains1: ["mountains2", "outpost"],
      mountains2: ["mountains1", "mountains3", "terraces4"],
      mountains3: ["caverns1", "desert1", "mountains2"],
      desert1: ["desert2", "mountains3"],
      desert2: ["caverns2", "desert1", "desert3"],
      desert3: ["desert2", "metro1"],
      outpost: ["highlands3", "mountains1", "ruins2", "terraces1"],
      caverns1: ["cavecamp", "mountains3"],
      caverns2: ["cavecamp", "caverns3", "desert2"],
      caverns3: ["caverns2", "caverns4"],
      caverns4: ["caverns3"],
      cavecamp: ["caverns1", "caverns2"],
      metro1: ["desert3", "metro2"],
      metro2: ["metro1", "metro3"],
      metro3: ["cloudtop", "metro2", "metro4"],
      metro4: ["metro3"],
      cloudtop: ["cloudtop2", "metro3"],
      temple: ["outpost"],
      cellar: ["cafe"],
      quarry: ["cavecamp"],
      terraces1: ["outpost", "terraces2"],
      terraces2: ["terraces1", "terraces3"],
      terraces3: ["terraces2", "terraces4"],
      terraces4: ["mountains2", "terraces3"],
      cloudtop2: ["cloudtop", "cloudtop3"],
      cloudtop3: ["cloudtop2"],
    });
    for (const place of PLACES.filter((p) => p !== "beach" && !isDungeonPlace(p))) {
      for (const pad of PORTALS[place]) expect(PORTALS[pad.to].some((back) => back.to === place)).toBe(true);
    }
  });

  test("the online list shows a home or a backyard as at home, and other places by their name", () => {
    expect(listedPlace("backyard")).toBe("home");
    expect(listedPlace("home")).toBe("home");
    expect(listedPlace("library")).toBe("library");
    expect(elsewhereTitle("home")).toBe("At home");
    expect(elsewhereTitle("backyard")).toBe("At home");
    expect(elsewhereTitle("cafe")).toBe("The Café");
    expect(whereIs("backyard")).toBe("at home");
    expect(whereIs("library")).toBe("in The Library");
  });

  test("the World map teleports to the Garden or any field map, from anywhere in the World (Daniel, 6 Dec, Q88)", () => {
    expect(canTeleport("plains1", "plains3")).toBe(true);
    expect(canTeleport("garden", "forest2")).toBe(true);
    expect(canTeleport("cafe", "plains2")).toBe(true);
    expect(canTeleport("home", "forest1")).toBe(true);
    expect(canTeleport("forest3", "garden")).toBe(true);
    expect(canTeleport("plains2", "cafe")).toBe(false);
    expect(canTeleport("plains2", HOME)).toBe(false);
    expect(canTeleport("plains1", "plains1")).toBe(false);
    expect([...FIELD_PLACES]).toEqual([...PLAINS_MAPS]);
    // The party dungeons are walked into with a party.
    for (const map of PLAINS_MAPS) expect(canTeleport("garden", map), map).toBe(!isDungeonPlace(map));
  });

  test("no map is closed: The Blossom Terraces are teleported to from anywhere, and joined to The Outpost at one end and The Mountains 2 at the other", () => {
    expect([...CLOSED_PLACES]).toEqual([]);
    for (const to of ["terraces1", "terraces2", "terraces3", "terraces4"] as const) for (const from of [...PLACES, HOME, BACKYARD] as const) expect(canTeleport(from, to), `${from} to ${to}`).toBe(from !== to);
    for (const [from, to] of [["outpost", "terraces1"], ["terraces4", "mountains2"]] as const) {
      expect(canTravel(from, to, "garden")).toBe(true);
      expect(canTravel(to, from, "garden")).toBe(true);
    }
    for (const [from, to] of [["outpost", "terraces4"], ["mountains2", "terraces1"], ["mountains1", "terraces4"], ["outpost", "mountains2"]] as const) expect(canTravel(from, to, "garden"), `${from} to ${to}`).toBe(false);
  });

  test("you can only travel along a pad, or jump to the Garden or home from anywhere, and The Plains 1 goes where the Garden does for older apps", () => {
    const everywhere = [...PLACES, HOME, BACKYARD] as const;
    for (const from of everywhere) {
      for (const to of everywhere) {
        const byPad = PORTALS[from].some((pad) => pad.to === to);
        const fromGarden = from === "garden" || (FIELD_PLACES as readonly string[]).includes(from);
        const gardenPad = PORTALS.garden.some((pad) => pad.to === to);
        const oldGate = (from === "ruins3" && to === "mountains1") || (from === "mountains1" && to === "ruins3") || (from === "highlands3" && to === "desert1") || (from === "desert1" && to === "highlands3") || (from === "caverns1" && to === "caverns2") || (from === "caverns2" && to === "caverns1") || (from === "mountains1" && to === "cloudtop") || (from === "cloudtop" && to === "mountains1");
        const expected = from === to || to === "garden" || to === HOME || byPad || oldGate || (fromGarden && (to === "beach" || gardenPad));
        expect(canTravel(from, to, "garden"), `${from} to ${to}`).toBe(expected);
      }
    }
    expect(canTravel("beach", "campfire", "garden")).toBe(false);
    expect(canTravel("library", "cafe", "garden")).toBe(false);
    expect(canTravel("garden", "backyard", "garden")).toBe(false);
    expect(canTravel("home", "backyard", "garden")).toBe(true);
    expect(canTravel("home", "beach", "beach")).toBe(true);
    expect(canTravel("home", "beach", "garden")).toBe(false);
    expect(canTravel("backyard", "beach", "beach")).toBe(false);
    expect(canTravel("plains1", "beach", "garden")).toBe(true);
    expect(canTravel("plains1", "cafe", "garden")).toBe(true);
    expect(canTravel("plains1", "campfire", "garden")).toBe(false);
    expect(canTravel("plains1", "plains2", "garden")).toBe(true);
    expect(canTravel("plains2", "plains3", "garden")).toBe(true);
    expect(canTravel("plains3", "plains2", "garden")).toBe(true);
    expect(canTravel("garden", "plains3", "garden")).toBe(false);
    expect(canTravel("plains3", "forest1", "garden")).toBe(true);
    expect(canTravel("forest1", "plains3", "garden")).toBe(true);
    expect(canTravel("plains2", "forest1", "garden")).toBe(false);
    expect(canTravel("forest1", "beach1", "garden")).toBe(true);
    expect(canTravel("beach1", "forest1", "garden")).toBe(true);
    expect(canTravel("plains3", "beach1", "garden")).toBe(false);
    expect(canTravel("beach1", "plains3", "garden")).toBe(false);
    expect(canTravel("beach1", "beach2", "garden")).toBe(true);
    expect(canTravel("beach2", "beach1", "garden")).toBe(true);
    expect(canTravel("plains2", "beach1", "garden")).toBe(false);
    expect(canTravel("garden", "beach1", "garden")).toBe(false);
    expect(canTravel("beach1", "beach", "garden")).toBe(true);
    expect(canTravel("beach", "beach1", "garden")).toBe(false);
    expect(canTravel("forest3", "highlands1", "garden")).toBe(true);
    expect(canTravel("highlands1", "forest3", "garden")).toBe(true);
    expect(canTravel("highlands1", "highlands2", "garden")).toBe(true);
    expect(canTravel("highlands2", "highlands3", "garden")).toBe(true);
    expect(canTravel("highlands3", "highlands2", "garden")).toBe(true);
    expect(canTravel("forest2", "highlands1", "garden")).toBe(false);
    expect(canTravel("highlands1", "highlands3", "garden")).toBe(false);
  });

  test("The Outpost leads down to the temple, The Café to its cellar and The Lantern Camp to the quarry; nowhere else leads to a dungeon", () => {
    expect([dungeonFrom("outpost"), dungeonFrom("cafe"), dungeonFrom("cavecamp"), dungeonFrom("garden")]).toEqual(["temple", "cellar", "quarry", null]);
  });

  test("you arrive on the pad that leads back, facing into the room", () => {
    const middle = { x: 0, z: (WALK_BOUNDS.minZ + WALK_BOUNDS.maxZ) / 2 };
    let pairs = 0;
    for (const from of PLACES.filter((p) => p !== "beach" && !isDungeonPlace(p))) {
      for (const pad of PORTALS[from]) {
        const label = `${from} to ${pad.to}`;
        const spot = arrivalSpot(from, pad.to);
        const back = PORTALS[pad.to].find((p) => p.to === from)!;
        expect({ x: spot.x, z: spot.z }, label).toEqual({ x: back.x, z: back.z });
        expect(portalAt(pad.to, spot)?.to, label).toBe(from);
        expect(clampTarget(spot.x, spot.z, pad.to), label).toEqual({ x: spot.x, z: spot.z });
        // Facing away from the edge the pad is on: straight into the room.
        const heading = spot.heading!;
        const ahead = { x: Math.sin(heading), z: Math.cos(heading) };
        expect(ahead.x * (middle.x - back.x) + ahead.z * (middle.z - back.z), label).toBeGreaterThan(0);
        expect(Math.min(Math.abs(ahead.x), Math.abs(ahead.z)), label).toBeCloseTo(0);
        const step = { x: back.x + ahead.x * 1.5, z: back.z + ahead.z * 1.5 };
        expect(Math.abs(step.x), label).toBeLessThanOrEqual(halfWidthAt(step.z));
        expect(step.z, label).toBeGreaterThanOrEqual(WALK_BOUNDS.minZ);
        expect(step.z, label).toBeLessThanOrEqual(WALK_BOUNDS.maxZ);
        pairs++;
      }
    }
    expect(pairs).toBe(90);
  });

  test("from the Campfire you land on the Chapel's Campfire pad on its right, facing west", () => {
    expect(arrivalSpot("campfire", "chapel")).toEqual({ x: 3.2, z: 3.4, heading: -Math.PI / 2 });
    expect(arrivalSpot("chapel", "campfire")).toEqual({ x: -3.2, z: 3, heading: Math.PI / 2 });
    expect(arrivalSpot("garden", "cafe")).toEqual({ x: 0.4, z: 7, heading: Math.PI });
    expect(arrivalSpot("cafe", "garden")).toEqual({ x: 3.2, z: -0.4, heading: -Math.PI / 2 });
    expect(arrivalSpot("library", "garden")).toEqual({ x: -3.2, z: -0.4, heading: Math.PI / 2 });
    expect(arrivalSpot("garden", "library")).toEqual({ x: 0, z: 7, heading: Math.PI });
    expect(arrivalSpot("garden", "beach")).toEqual({ x: 0, z: 7, heading: Math.PI });
    expect(arrivalSpot("garden", "plains1")).toEqual({ x: 0, z: 7, heading: Math.PI });
    expect(arrivalSpot("plains1", "garden")).toEqual({ x: 0, z: -10, heading: 0 });
    expect(portalAt("garden", arrivalSpot("beach", "garden"))).toBeNull();
  });

  test("with no pad back, you arrive at the spawn facing the camera, off every pad", () => {
    const spot = arrivalSpot("chapel", "beach");
    expect(portalAt("beach", spot)).toBeNull();
    expect(spot.heading).toBeUndefined();
    expect(arrivalSpot("home", "garden").heading).toBeUndefined();
    expect(arrivalSpot("garden", HOME)).toEqual(HOME_ARRIVAL);
  });

  test("standing on the pad you arrived on takes you nowhere; walking onto one does", () => {
    const pad = PORTALS.chapel.find((p) => p.to === "campfire")!;
    const arrived = { fromX: pad.x, fromZ: pad.z, toX: pad.x, toZ: pad.z, startedAt: 0, heading: -Math.PI / 2 };
    expect(portalReached("chapel", arrived)).toBeNull();
    expect(portalReached("chapel", { ...arrived, fromX: 0, fromZ: 0 })?.to).toBe("campfire");
    expect(portalReached("chapel", { ...arrived, fromX: pad.x - 0.3 })?.to).toBe("campfire");
    expect(portalReached("chapel", { fromX: 0, fromZ: 0, toX: 0, toZ: 2, startedAt: 0 })).toBeNull();
  });

  test("each place keeps people out of its own furniture only", () => {
    const pew = PLACE_OBSTACLES.chapel[0];
    expect(clampTarget(pew.x, pew.z, "chapel")).not.toEqual({ x: pew.x, z: pew.z });
    expect(clampTarget(pew.x, pew.z, "beach")).toEqual({ x: pew.x, z: pew.z });
    const bath = PLACE_OBSTACLES.garden.find((o) => o.id === "birdbath")!;
    expect(clampTarget(bath.x + 0.2, bath.z, "beach")).toEqual({ x: bath.x + 0.2, z: bath.z });
    expect(clampTarget(bath.x + 0.2, bath.z)).not.toEqual({ x: bath.x + 0.2, z: bath.z });
  });
});

describe("seats", () => {
  test("every seat is inside its place, has its own id, and is clear of the pads", () => {
    for (const place of PLACES) {
      const ids = SEATS[place].map((seat) => seat.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const seat of SEATS[place]) {
        expect(seat.z).toBeGreaterThanOrEqual(WALK_BOUNDS.minZ);
        expect(seat.z).toBeLessThanOrEqual(WALK_BOUNDS.maxZ);
        expect(Math.abs(seat.x)).toBeLessThanOrEqual(halfWidthAt(seat.z));
        expect(portalAt(place, seat)).toBeNull();
        expect(seatIn(place, seat.id)).toBe(seat);
      }
    }
  });

  test("every place has somewhere to sit, and a seat belongs to one place", () => {
    const maps: readonly string[] = FIELD_PLACES;
    for (const place of PLACES.filter((p) => !maps.includes(p))) expect(SEATS[place].length).toBeGreaterThan(0);
    for (const map of maps) expect(SEATS[map as "plains1"]).toEqual([]);
    expect(seatIn("garden", "blanket-0")).not.toBeNull();
    expect(seatIn("beach", "blanket-0")).toBeNull();
    expect(seatIn("garden", undefined)).toBeNull();
  });

  test("people sharing a bench have room, and bench seats sit inside the furniture", () => {
    for (const place of PLACES) {
      const seats = SEATS[place];
      for (const a of seats) {
        for (const b of seats) {
          if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.7);
        }
        if (a.height > 0) expect(clampTarget(a.x, a.z, place)).not.toEqual({ x: a.x, z: a.z });
      }
    }
  });
});

describe("the garden table", () => {
  const table = OBSTACLES.find((o) => o.id === "garden-table")!;
  const chairs = SEATS.garden.filter((seat) => seat.id.startsWith("garden-table-"));

  test("has three chairs, each in a chair of its own, facing the table", () => {
    expect(chairs.map((seat) => seat.id)).toEqual(["garden-table-0", "garden-table-1", "garden-table-2"]);
    for (const seat of chairs) {
      const chair = OBSTACLES.filter((o) => o.id.startsWith("garden-chair-")).find((o) => Math.hypot(o.x - seat.x, o.z - seat.z) < 0.01);
      expect(chair, seat.id).toBeDefined();
      // Turned toward the camera, but still facing the table rather than away from it.
      const toTable = Math.atan2(table.x - seat.x, table.z - seat.z);
      expect(Math.cos(seat.heading - toTable), seat.id).toBeGreaterThan(0.8);
      expect(seat.height).toBeGreaterThan(0);
    }
  });

  test("stands clear of the pads, their names, the pond and the picnic blanket's seats", () => {
    for (const at of [table, ...chairs]) {
      expect(portalAt("garden", at)).toBeNull();
      expect(coversPadLabel("garden", at)).toBe(false);
      expect(inWater("garden", at)).toBe(false);
    }
    for (const blanket of SEATS.garden.filter((seat) => seat.id.startsWith("blanket-"))) {
      for (const chair of chairs) expect(Math.hypot(blanket.x - chair.x, blanket.z - chair.z)).toBeGreaterThan(0.7);
    }
  });

  test("leaves every way through the Garden open: to each pad, the arcade, the pond, the farm shop and the notice boards", () => {
    const length = (from: { x: number; z: number }, to: { x: number; z: number }) => {
      const path = findPath("garden", from, to);
      if (path === null) return null;
      const points = [from, ...path, to];
      return points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.z - points[i].z), 0);
    };
    const josh = OBSTACLES.find((o) => o.id === "josh")!;
    const arcade = OBSTACLES.find((o) => o.id === "arcade")!;
    const places = [
      ...PORTALS.garden.map((pad) => ({ name: `the ${pad.to} pad`, at: { x: pad.x, z: pad.z } })),
      { name: "the arcade", at: clampTarget(arcade.x + 0.9, arcade.z + 0.9, "garden") },
      { name: "the pond", at: { x: -0.8, z: 2.2 } },
      { name: "the farm shop", at: clampTarget(josh.x - 0.6, josh.z + 0.6, "garden") },
      { name: "the notice boards", at: { x: 0, z: -6 } },
      { name: "where you arrive", at: SPAWN },
    ];
    for (const from of places) {
      for (const to of places) {
        if (from === to) continue;
        const walked = length(from.at, to.at);
        expect(walked, `${from.name} to ${to.name}`).not.toBeNull();
        // No longer than going straight there, plus a step round the birdbath or the table.
        expect(walked!, `${from.name} to ${to.name}`).toBeLessThan(Math.hypot(to.at.x - from.at.x, to.at.z - from.at.z) + 1.2);
      }
    }
  });
});

describe("sitting turns toward the camera", () => {
  const seat = (place: (typeof PLACES)[number], id: string) => SEATS[place].find((s) => s.id === id)!;

  test("a seat facing away or sideways turns 30 degrees toward the camera; one already near it stays", () => {
    expect(towardCamera(Math.PI / 2, 0)).toBeCloseTo(Math.PI / 3);
    expect(towardCamera(-Math.PI / 2, 0)).toBeCloseTo(-Math.PI / 3);
    expect(towardCamera(0.4, 0)).toBeCloseTo(0.4);
    expect(towardCamera(-0.5, 0)).toBeCloseTo(-0.5);
    expect(towardCamera(0, 0)).toBe(0);
    expect(towardCamera(3 * Math.PI, 0)).toBeCloseTo((5 * Math.PI) / 6);
  });

  test("a seat facing straight away turns toward the middle of the room", () => {
    expect(towardCamera(Math.PI, -2)).toBeCloseTo((5 * Math.PI) / 6);
    expect(towardCamera(Math.PI, 2)).toBeCloseTo((-5 * Math.PI) / 6);
  });

  test("every seat but a pew shows more of the face: within 150 degrees of the camera", () => {
    for (const place of PLACES) {
      for (const s of SEATS[place]) {
        if (place === "chapel") continue;
        expect(Math.abs(s.heading), `${place} ${s.id}`).toBeLessThanOrEqual(Math.PI - SEAT_TURN + 1e-9);
      }
    }
  });

  test("every pew seat faces the front of the Chapel, the back of your head to the camera", () => {
    const pews = SEATS.chapel.filter((s) => s.id.startsWith("pew"));
    expect(pews).toHaveLength(24);
    expect(SEATS.chapel).toHaveLength(24);
    for (const s of pews) {
      expect(s.heading).toBe(Math.PI);
      expect(Math.cos(s.heading)).toBeLessThan(-0.99);
    }
  });

  test("sitting on a pew asks about Devotionals; any other seat doesn't", () => {
    for (const s of SEATS.chapel) expect(asksDevotional("chapel", s.id)).toBe(true);
    for (const place of PLACES) {
      if (place === "chapel") continue;
      for (const s of SEATS[place]) expect(asksDevotional(place, s.id), `${place} ${s.id}`).toBe(false);
    }
    expect(asksDevotional("garden", "pew-left-1.2-0")).toBe(false);
    expect(asksDevotional("chapel", "lectern")).toBe(false);
  });

  test("library armchairs face across the room and the reading chairs face the camera", () => {
    expect(seat("library", "armchair-a").heading).toBeCloseTo(Math.PI / 3);
    expect(seat("library", "armchair-c").heading).toBeCloseTo(-Math.PI / 3);
    expect(seat("library", "chair-left").heading).toBe(0);
    expect(SEATS.library.map((s) => s.id).sort()).toEqual(["armchair-a", "armchair-b", "armchair-c", "armchair-d", "chair-left", "chair-right"]);
  });

  test("the two stools at a café table still face each other, both turned toward the camera", () => {
    for (const table of ["table-a", "table-b", "table-c"]) {
      const left = seat("cafe", `${table}-left`);
      const right = seat("cafe", `${table}-right`);
      expect(left.heading).toBeCloseTo(Math.PI / 2 - SEAT_TURN);
      expect(right.heading).toBeCloseTo(-Math.PI / 2 + SEAT_TURN);
      expect(Math.sin(left.heading)).toBeGreaterThan(0);
      expect(Math.sin(right.heading)).toBeLessThan(0);
    }
  });

  test("logs at the campfire turn toward the camera and the fire stays in front of them", () => {
    expect(seat("campfire", "log-left-0").heading).toBeCloseTo(Math.PI / 3);
    expect(seat("campfire", "log-right-0").heading).toBeCloseTo(-Math.PI / 3);
    expect(seat("campfire", "log-back-0").heading).toBe(0);
    expect(seat("beach", "towel-0").heading).toBe(0);
  });
});

describe("standing behind the lectern", () => {
  const lectern = PLACE_OBSTACLES.chapel.find((o) => o.id === "lectern")!;
  const stand = standIn("chapel", "lectern")!;

  test("the spot is behind the lectern, clear of it and the piano, facing the pews and the camera", () => {
    expect(stand.heading).toBe(0);
    expect(stand.x).toBe(lectern.x);
    expect(stand.z).toBeLessThan(lectern.z - lectern.rz);
    expect(clampTarget(stand.x, stand.z, "chapel")).toEqual({ x: stand.x, z: stand.z });
    const pews = PLACE_OBSTACLES.chapel.filter((o) => o.id.startsWith("pew"));
    for (const pew of pews) expect(pew.z).toBeGreaterThan(stand.z);
  });

  test("only the Chapel has it", () => {
    expect(standIn("garden", "lectern")).toBeNull();
    expect(standIn("chapel", "pulpit")).toBeNull();
    expect(standIn("chapel", undefined)).toBeNull();
    for (const place of PLACES) if (place !== "chapel") expect(STANDS[place]).toHaveLength(0);
  });

  test("a walk with a heading faces it once it ends, and the way it goes until then", () => {
    const walk = { fromX: 1.3, fromZ: -6, toX: stand.x, toZ: stand.z, startedAt: 0, heading: stand.heading };
    expect(posAt(walk, 1).heading).toBeCloseTo(Math.PI);
    expect(posAt(walk, 60_000)).toMatchObject({ walking: false, heading: 0 });
    const around = { ...walk, fromX: -1, path: [{ x: 0, z: -9.6 }, { x: stand.x, z: stand.z }] };
    expect(posAt(around, 1).walking).toBe(true);
    expect(posAt(around, 60_000)).toMatchObject({ walking: false, heading: 0 });
    const { heading: _, ...plain } = around;
    expect(posAt(plain, 60_000).heading).toBeCloseTo(Math.atan2(stand.x - 0, stand.z + 9.6));
  });
});

describe("water", () => {
  test("the pond and the sea are water; the path and the sand aren't", () => {
    expect(inWater("garden", { x: -2.9, z: 2.2 })).toBe(true);
    expect(inWater("garden", { x: 0.2, z: 6.2 })).toBe(false);
    expect(inWater("beach", { x: 0, z: -9 })).toBe(true);
    expect(inWater("beach", { x: 0, z: -6 })).toBe(false);
    expect(inWater("chapel", { x: -2.9, z: 2.2 })).toBe(false);
    expect(clampTarget(0, -10.5, "beach").z).toBeLessThan(-7.4);
  });
});

describe("rock paper scissors", () => {
  test("rock beats scissors, scissors beats paper, paper beats rock", () => {
    expect(duelWinner("rock", "scissors")).toBe("a");
    expect(duelWinner("scissors", "rock")).toBe("b");
    expect(duelWinner("scissors", "paper")).toBe("a");
    expect(duelWinner("rock", "paper")).toBe("b");
    expect(duelWinner("paper", "paper")).toBe("draw");
    expect(isDuelPick("rock")).toBe(true);
    expect(isDuelPick("lizard")).toBe(false);
    expect(isDuelPick(3)).toBe(false);
  });

  test("the picks are shown scissors, paper, rock, the order of the chant", () => {
    expect(DUEL_PICK_ORDER).toEqual(["scissors", "paper", "rock"]);
    expect(Object.keys(DUEL_PICKS)).toEqual(DUEL_PICK_ORDER);
  });

  test("the chant lands Rock! on the reveal and stops after it", () => {
    const end = 10_000;
    expect(chantAt(end, end - 3000)).toBeNull();
    expect(chantAt(end, end - 2400)).toBe("Scissors…");
    expect(chantAt(end, end - 1000)).toBe("Paper…");
    expect(chantAt(end, end)).toBe("Rock!");
    expect(chantAt(end, end + DUEL_REVEAL_MS - 1)).toBe("Rock!");
    expect(chantAt(end, end + DUEL_REVEAL_MS)).toBeNull();
  });

  test("a duel is something you can ask for, but not a mutual animation", () => {
    expect(isAskKind("rps")).toBe(true);
    expect(isMutual("rps")).toBe(false);
    expect(askInfo("rps")?.ask).toBe("Scissors paper rock?");
    expect(askInfo("rps")?.accept).toBe(askInfo("rps")?.icon);
    expect(askInfo("highFive")?.ask).toBe("High five?");
    expect(askInfo("nope")).toBeNull();
    expect(askInfo(undefined)).toBeNull();
  });
});

describe("ping", () => {
  test("round trips bucket into one to four bars", () => {
    expect(pingBars(0)).toBe(4);
    expect(pingBars(20)).toBe(4);
    expect(pingBars(100)).toBe(4);
    expect(pingBars(101)).toBe(3);
    expect(pingBars(200)).toBe(3);
    expect(pingBars(201)).toBe(2);
    expect(pingBars(400)).toBe(2);
    expect(pingBars(401)).toBe(1);
    expect(pingBars(9000)).toBe(1);
  });

  test("only one to four counts as bars", () => {
    expect([0, 1, 2, 3, 4, 5, 2.5, "3", null].map(isPingBars)).toEqual([false, true, true, true, true, false, false, false, false]);
  });

  test("the ping is the median of the last five probes, so one slow frame doesn't move it", () => {
    expect(pingEstimate([])).toBeNull();
    expect(pingEstimate([30])).toBe(30);
    expect(pingEstimate([30, 50])).toBe(40);
    expect(pingEstimate([28, 31, 140, 29, 33])).toBe(31);
    let samples: number[] = [];
    for (const ms of [500, 30, 32, 29, 31, 35]) samples = addPingSample(samples, ms);
    expect(samples).toEqual([30, 32, 29, 31, 35]);
    expect(samples.length).toBe(PING_SAMPLES);
    expect(pingEstimate(samples)).toBe(31);
  });

  test("a new visit or room shows measuring until its own first probe lands", () => {
    const reading = { visit: "me:garden-1", ms: 42 };
    expect(shownPing(reading, "me:garden-1")).toBe(42);
    expect(shownPing(reading, "me:cafe-1")).toBeNull();
    expect(shownPing(reading, "again:garden-1")).toBeNull();
    expect(shownPing(reading, null)).toBeNull();
    expect(shownPing(null, "me:garden-1")).toBeNull();
    expect(shownPing({ visit: "me:cafe-1", ms: 31 }, "me:cafe-1")).toBe(31);
  });

  test("a probe's time is clamped to a sane range", () => {
    expect(addPingSample([], -5)).toEqual([0]);
    expect(addPingSample([], 60_000)).toEqual([PING_MAX_SAMPLE_MS]);
  });

  test("the first three probes go a second apart, then one every 15 s", () => {
    expect(pingProbeDue({ taken: 0, lastAt: null, now: 0 })).toBe(true);
    expect(pingProbeDue({ taken: 1, lastAt: 1000, now: 1999 })).toBe(false);
    expect(pingProbeDue({ taken: 2, lastAt: 1000, now: 2000 })).toBe(true);
    expect(pingProbeDue({ taken: 3, lastAt: 1000, now: 2000 })).toBe(false);
    expect(pingProbeDue({ taken: 5, lastAt: 1000, now: 1000 + PING_PROBE_MS - 1 })).toBe(false);
    expect(pingProbeDue({ taken: 5, lastAt: 1000, now: 1000 + PING_PROBE_MS })).toBe(true);
    expect(pingProbeWait({ taken: 0, lastAt: null, now: 50 })).toBe(0);
    expect(pingProbeWait({ taken: 1, lastAt: 1000, now: 1400 })).toBe(600);
    expect(pingProbeWait({ taken: 5, lastAt: 1000, now: 1000 })).toBe(PING_PROBE_MS);
    expect(pingProbeWait({ taken: 5, lastAt: 1000, now: 1000 + PING_PROBE_MS + 50 })).toBe(0);
  });

  test("a new bucket is published at once the first time", () => {
    expect(shouldPublishPing({ bars: 3, published: null, publishedAt: null, now: 1000 })).toBe(true);
  });

  test("the same bucket is never published again", () => {
    expect(shouldPublishPing({ bars: 3, published: 3, publishedAt: 0, now: 10 * PING_PUBLISH_MS })).toBe(false);
  });

  test("a changed bucket waits until 30 s after the last publish", () => {
    expect(shouldPublishPing({ bars: 2, published: 3, publishedAt: 1000, now: 1000 + PING_PUBLISH_MS - 1 })).toBe(false);
    expect(shouldPublishPing({ bars: 2, published: 3, publishedAt: 1000, now: 1000 + PING_PUBLISH_MS })).toBe(true);
  });
});
describe("arriving by a pad", () => {
  test("with no pad back, never stands over a pad's name", () => {
    for (const to of [...PLACES, HOME] as const) {
      for (const from of [...PLACES, HOME] as const) {
        if (from === to || PORTALS[to].some((pad) => pad.to === from)) continue;
        expect(coversPadLabel(to, arrivalSpot(from, to)), `${from} to ${to}`).toBe(false);
      }
    }
  });

  test("every place reached from home leaves its labels clear", () => {
    for (const to of PLACES) {
      const spot = arrivalSpot(HOME, to);
      expect(coversPadLabel(to, spot), to).toBe(false);
      expect(clampTarget(spot.x, spot.z, to)).toEqual(spot);
    }
  });

  test("a home puts you just inside the door", () => {
    expect(arrivalSpot("garden", HOME)).toEqual(HOME_ARRIVAL);
  });
});

describe("arriving among people", () => {
  test("lands a body width from everyone already there", () => {
    const taken = [{ ...HOME_ARRIVAL }, { x: HOME_ARRIVAL.x + 0.5, z: HOME_ARRIVAL.z }];
    const spot = clearSpot(HOME, { ...HOME_ARRIVAL }, { taken });
    for (const other of taken) expect(Math.hypot(spot.x - other.x, spot.z - other.z)).toBeGreaterThanOrEqual(ARRIVE_APART);
    expect(Math.hypot(spot.x - HOME_ARRIVAL.x, spot.z - HOME_ARRIVAL.z)).toBeLessThan(3);
  });

  test("a spot on furniture is moved off it even with nobody around", () => {
    const table = { id: "table", x: 0, z: -4, rx: 1, rz: 0.6 };
    const spot = clearSpot(HOME, { x: 0, z: -4 }, { extra: [table] });
    expect(Math.hypot(spot.x / table.rx, (spot.z + 4) / table.rz)).toBeGreaterThanOrEqual(1);
  });

  test("an empty spot is kept", () => {
    expect(clearSpot("garden", { x: 1, z: 1 }, { taken: [{ x: 4, z: 4 }] })).toEqual({ x: 1, z: 1 });
  });

  test("with nowhere clear it stays put", () => {
    const crowd = [];
    for (let x = -12; x <= 12; x += 0.5) for (let z = -16; z <= 12; z += 0.5) crowd.push({ x, z });
    expect(clearSpot("garden", { x: 1, z: 1 }, { taken: crowd })).toEqual({ x: 1, z: 1 });
  });
});

describe("extra obstacles", () => {
  test("a spot inside one is pushed to its rim", () => {
    const at = clampTarget(0, -4, HOME, [{ id: "table", x: 0, z: -4, rx: 1, rz: 0.6 }]);
    expect(Math.hypot(at.x / 1, (at.z + 4) / 0.6)).toBeGreaterThanOrEqual(1);
  });
});

test("Sijin wears the World look saved in production: bald, stubble, a flat mouth, a party hat and a T-shirt", () => {
  expect(isValidLook(NPC.look)).toBe(true);
  expect(HAIR_STYLES[NPC.look.hair]).toBe("Bald");
  expect(BEARDS[NPC.look.beard]).toBe("Stubble");
  expect(MOUTHS[NPC.look.mouth]).toBe("Flat");
  expect(HATS[NPC.look.hat]).toBe("Party hat");
  expect(OUTFITS[NPC.look.outfit]).toBe("T-shirt");
});

test("a background colour is optional, defaults to the first, and must be one of the choices", () => {
  const plain = { skin: 0, hair: 0, hairColour: 0, shirt: 0 };
  expect(lookPart(plain, "backdrop")).toBe(0);
  expect(isValidLook({ ...plain, backdrop: LOOK_SIZES.backdrop - 1 })).toBe(true);
  expect(isValidLook({ ...plain, backdrop: LOOK_SIZES.backdrop })).toBe(false);
  expect(isValidLook({ ...plain, backdrop: 1.5 })).toBe(false);
  expect(isValidLook({ ...plain, v: LOOK_VERSION, backdrop: 4 })).toBe(true);
  const random = randomLook(() => 0.5);
  expect(random.backdrop).toBe(Math.floor(0.5 * LOOK_SIZES.backdrop));
});
