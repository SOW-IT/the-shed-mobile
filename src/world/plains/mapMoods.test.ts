import { readdirSync, readFileSync } from "node:fs";
import { basename, parse } from "node:path";
import { LoadSkiaWeb } from "@shopify/react-native-skia/lib/commonjs/web/LoadSkiaWeb";
import { PNG } from "pngjs";
import { describe, expect, it, test, vi } from "vitest";
import { LOOKS } from "../../../scripts/lib/plainsMoods.mjs";
import { mapMonsterKinds, PLAINS, PLAINS_MAPS, type MonsterKind, type PlainsMap, type TreeKind } from "../../../shared/plains";
import { crowdView } from "./crowdBench";
import { plains } from "../palette";
import { BODY_CELLS, CELL_GAP, cellsFor, EDGE_CELLS, GLOW_CELLS, GLOW_SIZE } from "./litSheets";
import type { MapMood } from "./mapMoods";

// Metro turns a required picture into a number; here it is its own name, and one that isn't there still throws.
vi.hoisted(() => {
  for (const end of [".webp", ".png", ".jpg"])
    require.extensions[end] = (module) => {
      module.exports = module.filename;
    };
});
vi.mock("@shared/plains", () => import("../../../shared/plains"));

const { litMonster, MAP_MOODS } = await import("./mapMoods");
const { birdsStandOut } = await import("./plainRed");
const { lightingOf, mapLights, snowShare } = await import("./lighting");
const { FIELD_ART, MONSTER_ART, TREE_ART } = await import("./plainsArt");

type Baked = Record<string, { prefix: string; fields: object; unpainted?: string[]; sharesEdge?: Record<string, string>; standing: string[]; dying: string[]; trees: string[]; air: string | null }>;

const lit = (Object.keys(MAP_MOODS) as PlainsMap[]).map((map) => {
  const mood = MAP_MOODS[map];
  if (!mood) throw new Error(`${map} has no mood`);
  return { map, mood };
});

/** A picture's name on an unlit map: what its baked ones are named after. */
const plainName = (picture: unknown) => parse(String(picture)).name;
/** A baked picture by its name, and anything else by its whole path, which matches none. */
const shown = (picture: unknown) => {
  const { dir, name, ext } = parse(String(picture));
  return ext === ".webp" && basename(dir) === "mood" ? name : String(picture);
};

const MOOD_FILES = new URL("../../../assets/images/plains/mood/", import.meta.url);
const LARGEST_PICTURE_REACT_NATIVE_CACHES = 2 * 1024 * 1024;
const sizeOf = (picture: unknown) => {
  const path = String(picture);
  const head = readFileSync(path).subarray(0, 30);
  if (head.toString("latin1", 12, 16) !== "VP8X") throw new Error(`${path} has no clear parts`);
  return { width: head.readUIntLE(24, 3) + 1, height: head.readUIntLE(27, 3) + 1 };
};

const treesOn = (map: PlainsMap): TreeKind[] => [...new Set(PLAINS[map].trees.map((tree) => tree.kind))];
const keysOf = <K extends string>(record: Partial<Record<K, unknown>>) => Object.keys(record) as K[];

/** Every slot of a map's entry, and the picture in it: a monster's as the game finds them, for each one that can be there. */
const slotsOf = (map: PlainsMap, mood: MapMood) => {
  const slots: Record<string, string> = mood.field === undefined ? {} : { field: shown(mood.field) };
  slots.glows = shown(mood.glows);
  for (const kind of keysOf(mood.trees)) slots[kind] = shown(mood.trees[kind]);
  if (mood.air) for (const layer of ["near", "far"] as const) slots[`air ${layer}`] = shown(mood.air[layer].picture);
  for (const kind of new Set<MonsterKind>([...mapMonsterKinds(map), ...keysOf(mood.monsters)])) {
    const art = litMonster(mood, kind);
    if (!art) continue;
    if (art.body !== undefined) slots[`${kind} body`] = shown(art.body);
    slots[`${kind} edge`] = shown(art.edge);
    slots[`${kind} flies`] = String(art.flies ?? false);
  }
  return slots;
};

/** What each slot must hold: this map's own ground, and the pictures its own look is baked into. */
const slotsWanted = (map: PlainsMap, mood: MapMood, looks: Baked = LOOKS) => {
  const field = plainName(FIELD_ART[map]);
  const look = Object.values(looks).find(({ fields, unpainted }) => field in fields || unpainted?.includes(field));
  if (!look) throw new Error(`no look in plainsMoods.mjs bakes ${field}`);
  const wanted: Record<string, string> = look.unpainted ? {} : { field };
  wanted.glows = `${look.prefix}glows`;
  for (const kind of new Set([...(look.unpainted ? [] : treesOn(map)), ...keysOf(mood.trees)])) wanted[kind] = look.prefix + plainName(TREE_ART[kind].source);
  if (look.air) for (const layer of ["near", "far"]) wanted[`air ${layer}`] = `${look.prefix}${look.air}-${layer}`;
  for (const kind of new Set<MonsterKind>([...mapMonsterKinds(map), ...keysOf(mood.monsters)])) {
    const { source, flying } = MONSTER_ART[kind];
    if (!look.unpainted) wanted[`${kind} body`] = `${look.prefix}${plainName(source)}-body`;
    const name = plainName(source);
    wanted[`${kind} edge`] = `${look.sharesEdge?.[name] ?? name}-edge`;
    wanted[`${kind} flies`] = String(flying !== undefined);
  }
  return wanted;
};

const monstersOf = ({ standing }: Pick<Baked[string], "standing">) => standing.filter((name) => !name.endsWith("-flying"));
const bakedBy = (looks: Baked) =>
  Object.values(looks).flatMap((look) => [
    ...Object.keys(look.fields),
    ...[...(look.unpainted ? [] : monstersOf(look).map((name) => `${basename(name)}-body`)), ...look.trees, ...(look.air ? [`${look.air}-near`, `${look.air}-far`] : []), "glows"].map((name) => look.prefix + name),
  ]);
const edgesBy = (looks: Baked) => [...new Set(Object.values(looks).flatMap(monstersOf))].map((name) => `${basename(name)}-edge`);
const twice = (names: string[]) => names.filter((name, n) => names.indexOf(name) !== n);

it("keeps the snow Daniel asked for: light on The Mountains 1, thickest on The Mountains 3, and other air whole", () => {
  const [one, two, three] = (["mountains1", "mountains2", "mountains3"] as const).map((map) => snowShare(PLAINS[map].snowfall));
  expect(one).toBeCloseTo(0.58, 2);
  expect(two).toBeCloseTo(0.77, 2);
  expect(three).toBe(1);
  expect(snowShare(PLAINS.beach1.snowfall)).toBe(1);
});

it("lights every map", () => {
  expect(PLAINS_MAPS.filter((map) => MAP_MOODS[map] === undefined)).toEqual([]);
});

it("lights four maps as dusk and the rest as day", () => {
  expect(lit.filter(({ mood }) => mood.dusk).map(({ map }) => map).sort()).toEqual(["desert3", "mountains3", "outpost", "terraces4"]);
});

test.each(lit)("$map holds its own picture in every slot, for each monster, its boss and each kind of tree there", ({ map, mood }) => {
  expect(slotsOf(map, mood)).toEqual(slotsWanted(map, mood));
});

it("draws a mini boss from its monster's lit pictures", () => {
  const snail = MAP_MOODS.mountains3?.monsters.yeti;
  if (!snail) throw new Error("The Mountains 3 has lost its yeti");
  expect(litMonster({ monsters: { "green-snail": snail } }, "big-green-snail")).toBe(snail);
  expect(litMonster({ monsters: { "green-snail": snail } }, "big-blue-snail")).toBeUndefined();
});

it("lets a gate light who stands by it only where its glow is painted on the ground", () => {
  const byGate = (map: PlainsMap) => {
    const mood = MAP_MOODS[map];
    if (!mood) throw new Error(`${map} has lost its light`);
    const fight = crowdView(3700, true, map);
    const { x, z } = PLAINS[map].portals[0];
    const view = { ...fight, effects: [], monsters: [{ ...fight.monsters[0], kind: mapMonsterKinds(map)[0], x: x + 0.5, z }] };
    return [false, true].map((calm) => lightingOf(map, mood, view, calm).monsters.get(view.monsters[0].id));
  };
  for (const map of ["caverns1", "caverns2", "caverns3", "caverns4", "metro1", "metro2", "metro3", "metro4"] as const) expect(byGate(map), map).toEqual([null, null]);
  for (const glow of byGate("desert1")) expect(glow).not.toBeNull();
});

it("halves how far every spell lights while the Crystal Spider's lights out dims you, on the ground, on the monsters and in the dark", () => {
  const mood = MAP_MOODS.caverns4;
  if (!mood) throw new Error("The Caverns 4 has lost its light");
  const fight = crowdView(3700, true, "caverns4", true);
  const dimmed = (dimmedUntil: number | undefined) => ({ ...fight, me: { ...fight.me, dimmedUntil } });
  const reaches = (view: typeof fight) => mapLights("caverns4", mood, view, false).map((light) => light.reach);
  const full = reaches(dimmed(undefined));
  expect(full.length).toBeGreaterThan(0);
  expect(reaches(dimmed(fight.now + 1))).toEqual(full.map((reach) => reach / 2));
  expect(reaches(dimmed(fight.now))).toEqual(full);
  const { lights, pools } = lightingOf("caverns4", mood, dimmed(fight.now + 1), false);
  expect(lights.map((light) => light.reach)).toEqual(full.map((reach) => reach / 2));
  expect(pools.flatMap((pool) => (pool ? [pool.reach] : [])).every((reach) => full.includes(reach * 2))).toBe(true);
});

it("lights a mini boss's edge as it does its monster's", () => {
  const snail = MAP_MOODS.mountains3?.monsters.yeti;
  if (!snail) throw new Error("The Mountains 3 has lost its yeti");
  const fight = crowdView(3700, true, "mountains3", true);
  const at = { ...fight.monsters[0], x: fight.me.x, z: fight.me.z };
  const kinds: MonsterKind[] = ["green-snail", "big-green-snail", "big-blue-snail"];
  const view = { ...fight, monsters: kinds.map((kind, n) => ({ ...at, kind, id: n + 1 })) };
  const { monsters } = lightingOf("mountains3", { monsters: { "green-snail": snail } }, view, false);
  expect(monsters.get(1)).toBeTruthy();
  expect(monsters.get(2)).toEqual(monsters.get(1));
  expect(monsters.has(3)).toBe(false);
});

test.each(lit)("$map's air always blows right and down, which its tiles need to go round", ({ mood }) => {
  for (const layer of mood.air ? [mood.air.near, mood.air.far] : []) expect(Math.min(layer.wind.x, layer.wind.y)).toBeGreaterThan(0);
});

/** A picture's own path under the plains' art, as the bake's table names it. */
const artPath = (picture: unknown) => shown(picture).split("/images/plains/")[1].replace(/\.png$/, "");

it("bakes each monster from the picture the unlit map draws", () => {
  const sources = new Set(Object.values(MONSTER_ART).flatMap(({ source, flying, dying }) => [source, dying, ...(flying ? [flying] : [])]).map(artPath));
  for (const { standing, dying } of Object.values(LOOKS)) for (const name of [...standing, ...dying]) expect(sources, name).toContain(name);
});

it("shares an edge only between monsters of the same outline", () => {
  const outline = (name: string) => {
    const { width, height, data } = PNG.sync.read(readFileSync(new URL(`../../../assets/images/plains/${name}.png`, import.meta.url)));
    return { width, height, solid: Array.from({ length: width * height }, (_, n) => data[4 * n + 3] > 127) };
  };
  const shared = Object.values<Baked[string]>(LOOKS).flatMap(({ sharesEdge = {} }) => Object.entries(sharesEdge));
  expect(shared).not.toEqual([]);
  for (const [name, other] of shared) {
    const [a, b] = [outline(name), outline(other)];
    expect([a.width, a.height], name).toEqual([b.width, b.height]);
    const both = a.solid.filter((solid, n) => solid && b.solid[n]).length;
    const either = a.solid.filter((solid, n) => solid || b.solid[n]).length;
    expect(both / either, name).toBeGreaterThan(0.97);
  }
});

it("draws just what the bake makes, each picture made once", () => {
  const baked = [...bakedBy(LOOKS), ...edgesBy(LOOKS)];
  expect(twice(baked)).toEqual([]);
  const drawn = lit.flatMap(({ map, mood }) => Object.entries(slotsOf(map, mood)).flatMap(([slot, name]) => (slot.endsWith(" flies") ? [] : [name])));
  expect([...new Set(drawn)].sort()).toEqual(baked.sort());
  expect(readdirSync(MOOD_FILES).sort()).toEqual(baked.map((name) => `${name}.webp`).sort());
});

it("has every monster's cells on its sheets, each sheet small enough for an iPhone to keep once it is read", () => {
  for (const { mood } of lit)
    for (const { body, edge, flies = false } of Object.values(mood.monsters))
      for (const [picture, cells] of [...(body === undefined ? [] : [[body, cellsFor(BODY_CELLS, flies)] as const]), [edge, cellsFor(EDGE_CELLS, flies)] as const]) {
        const { width, height } = sizeOf(picture);
        const cell = width / (cells.length * (1 + CELL_GAP) - CELL_GAP);
        expect(Number.isInteger(cell) && Number.isInteger((cell * CELL_GAP) / 2), `${plainName(picture)} is ${width} wide`).toBe(true);
        expect(width * height * 4, plainName(picture)).toBeLessThanOrEqual(LARGEST_PICTURE_REACT_NATIVE_CACHES);
      }
});

it("has a glow in each light's colour on each look's one picture of them", () => {
  expect([...GLOW_CELLS].sort()).toEqual(Object.keys(plains.moodTints).sort());
  for (const { mood } of lit) expect(sizeOf(mood.glows), plainName(mood.glows)).toEqual({ width: GLOW_SIZE * GLOW_CELLS.length, height: GLOW_SIZE });
});

it("has each glow's colour in that glow's own place, on every look's picture of them", async () => {
  await LoadSkiaWeb();
  const kit = globalThis.CanvasKit;
  const tints = GLOW_CELLS.map((name) => [1, 3, 5].map((at) => parseInt(plains.moodTints[name].slice(at, at + 2), 16)));
  const apart = (a: ArrayLike<number>, b: ArrayLike<number>) => [0, 1, 2].reduce((sum, n) => sum + (a[n] - b[n]) ** 2, 0);
  for (const sheet of new Set<unknown>(lit.map(({ mood }) => mood.glows))) {
    const picture = kit.MakeImageFromEncoded(readFileSync(String(sheet)));
    const middles = GLOW_CELLS.map((_, n) => picture?.readPixels((n + 0.5) * GLOW_SIZE, GLOW_SIZE / 2, { width: 1, height: 1, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Unpremul, colorSpace: kit.ColorSpace.SRGB }) ?? []);
    for (const [n, name] of GLOW_CELLS.entries())
      for (const [m, other] of GLOW_CELLS.entries())
        if (n < m) expect(apart(middles[n], tints[n]) + apart(middles[m], tints[m]), `${plainName(sheet)}: ${name} and ${other} are the right way round`).toBeLessThan(apart(middles[n], tints[m]) + apart(middles[m], tints[n]));
  }
});

describe("a picture in the wrong place is caught", () => {
  const mountains = () => {
    const mood = structuredClone(MAP_MOODS.mountains3);
    const { eagle, yeti } = mood?.monsters ?? {};
    if (!mood || !eagle || !yeti) throw new Error("The Mountains 3 has lost its eagle or its yeti");
    return { mood, eagle, yeti };
  };
  const wrong = (mood: MapMood, map: PlainsMap = "mountains3", looks?: Baked) => {
    const [held, wanted] = [slotsOf(map, mood), slotsWanted(map, mood, looks)];
    return [...new Set([...Object.keys(held), ...Object.keys(wanted)])].filter((slot) => held[slot] !== wanted[slot]);
  };

  it("another monster's, one with its wings forgotten, or one that was never baked", () => {
    const { mood, eagle, yeti } = mountains();
    expect(wrong(mood)).toEqual([]);
    yeti.edge = eagle.edge;
    delete eagle.flies;
    yeti.body = MONSTER_ART.yeti.source;
    expect(wrong(mood).sort()).toEqual(["eagle flies", "yeti body", "yeti edge"]);
  });

  it("another map's ground, or a monster of the map left out", () => {
    const { mood } = mountains();
    // As baked as this map's own, and in the same place.
    const own: unknown = mood.field;
    mood.field = String(own).replace("field-mountains-3", "field-mountains-2") as MapMood["field"];
    delete mood.monsters.yeti;
    expect(wrong(mood)).toEqual(expect.arrayContaining(["field", "yeti body", "yeti edge"]));
  });

  it("a dusk monster on a map lit as day", () => {
    const { mood } = mountains();
    const looks: Baked = { ...LOOKS, day: { ...LOOKS.snowyDusk, prefix: "day-", fields: { [plainName(FIELD_ART.mountains2)]: {} } } };
    expect(wrong(mood, "mountains2", looks)).toContain("eagle body");
  });

  it("a dungeon lit with none of its monsters", () => {
    if (!MAP_MOODS.temple) throw new Error("The Temple has lost its light");
    expect(wrong({ ...MAP_MOODS.temple, monsters: {} }, "temple")).toEqual(expect.arrayContaining(["crab edge", "bat flies", "idol-slam edge", "temple-idol-angry edge"]));
  });

  it("two looks with one prefix, which write over each other's", () => {
    expect(twice(bakedBy({ ...LOOKS, day: { ...LOOKS.snowyDusk, fields: { "field-highlands-1": {} } } }))).toContain("eagle-body");
  });
});

it("of the maps lit as day, only The Mountains 2 has a bold circle for its bird", () => {
  const moods = Object.entries(MAP_MOODS).filter(([, mood]) => mood);
  expect(moods.filter(([, mood]) => !mood.dusk && birdsStandOut(mood)).map(([map]) => map)).toEqual(["mountains2"]);
  expect(MAP_MOODS.mountains3).toSatisfy(birdsStandOut);
});
