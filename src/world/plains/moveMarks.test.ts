import type { ReactElement, ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { plains as colours } from "../palette";
import { breathMarkCorners, flightOf, isMiniKind, moveSpecFor, MONSTERS, type MonsterKind, type Move, type Shot } from "../../../shared/plains";

// Metro turns a required picture into a number; Node would try to run it.
vi.hoisted(() => {
  require.extensions[".png"] = (module) => {
    module.exports = 0;
  };
});
// The app's own path alias, which vitest does not know.
vi.mock("@shared/plains", () => import("../../../shared/plains"));
const platform = vi.hoisted(() => ({ OS: "web" }));
vi.mock("react-native", () => ({ Image: "Image", Platform: platform, View: "View", StyleSheet: { create: <T,>(styles: T) => styles } }));
vi.mock("./plainsArt", () => ({ MONSTER_ART: { monkey: { width: 1 } }, SPOIL_ART: {}, SUGAR_CUBE: 0, LIT_LAMP: 0 }));
vi.mock("./monsterPose", () => ({ THROW_FOLLOW_MS: 200 }));

const { MoveMark } = await import("./MoveFx");
const { shotArtOf } = await import("./shotArt");
const { StompBand } = await import("./StompBand");
const { fixedCamera } = await import("./plainsCamera");

type Style = { borderColor?: string; borderTopColor?: string; backgroundColor?: string; borderWidth?: number; borderStyle?: string; width?: number; borderRightWidth?: number; overflow?: string; left?: number; top?: number; height?: number; transform?: { rotate: string }[] };
type Drawn = ReactElement<{ children?: ReactNode; style?: unknown; testID?: string }>;

/** Every View `node` draws, its components run, with its styles as one. */
const viewsOf = (node: ReactNode): { style: Style; testID?: string }[] => {
  if (Array.isArray(node)) return node.flatMap(viewsOf);
  if (node === null || typeof node !== "object") return [];
  const { type, props } = node as Drawn;
  if (typeof type === "function") return viewsOf((type as (props: unknown) => ReactNode)(props));
  const own = type === "View" ? [{ style: Object.assign({}, ...[props.style].flat(3).filter(Boolean)) as Style, testID: props.testID }] : [];
  return [...own, ...viewsOf(props.children)];
};

const attack = (kind: MonsterKind, shots?: (spec: NonNullable<ReturnType<typeof flightOf>>) => Shot[]) => {
  const spec = flightOf(kind);
  if (!spec) throw new Error(`expected ${kind} to fly`);
  const move: Move = { kind: spec.kind, at: 1000, from: { x: 2.4, z: 0 }, to: { x: -0.6, z: 0 }, flyers: true, ...(shots ? { shots: shots(spec) } : {}) };
  const cam = fixedCamera(800, 400, 50, { x: 0, z: 0 });
  const at = (now: number, dusk = false) => viewsOf(MoveMark({ cam, map: "highlands2", kind, move, now, owner: 7, dusk }));
  return { spec, at, k: cam.k };
};

/** The one outline an attack is drawn with: a red circle as wide as what it hits. */
const expectOneCircle = (views: ReturnType<typeof viewsOf>, width: number) => {
  const outlined = outlinesOf(views);
  expect(outlined).toHaveLength(1);
  expect(outlined[0].style.width).toBeCloseTo(width);
  expect(outlined[0].style.borderStyle).toBeUndefined();
  expect(outlined[0].testID).toBe("plains-move-mark-7");
};

const outlinesOf = (views: ReturnType<typeof viewsOf>) =>
  views.filter(({ style }) => Object.entries(style).some(([name, value]) => /^border\w*Width$/.test(name) && Number(value) > 0));

// Daniel, 23 Dec 2026 9:38pm: "I just don't like the dotted outlines ... I just want the red circle."
test.each(["eagle", "vulture"] as const)("the %s's attack is drawn with one outline, a red circle as wide as what it hits, until it lands", (kind) => {
  const { spec, at, k } = attack(kind);
  for (const share of [0, 0.5, 0.99]) expectOneCircle(at(1000 + spec.windupMs * share), spec.radius * 2 * k);
  // The vulture's mark in flight is its bone's, below.
  if (kind === "eagle") for (const share of [0, 0.5, 0.99]) expectOneCircle(at(1000 + spec.windupMs + spec.flightMs * share), spec.radius * 2 * k);
  expect(at(1000 + spec.windupMs + spec.flightMs)).toEqual([]);
});

test("a bone the vulture has let go keeps its one red circle until it lands", () => {
  const { spec, at, k } = attack("vulture", (own) => [{ at: 1000 + own.windupMs, to: { x: -0.6, z: 0 } }]);
  for (const share of [0, 0.5, 0.99]) expectOneCircle(at(1000 + spec.windupMs + spec.flightMs * share), spec.radius * 2 * k);
  expect(at(1000 + spec.windupMs + spec.flightMs)).toEqual([]);
});

// Daniel, 23 Dec 2026 10:23pm: "before is better for hawk the line with the arrows".
test("the hawk's attack is a red lane as long as what it hits, with four arrows down it and no circle", () => {
  const { spec, at, k } = attack("hawk");
  // In the wind-up, and with the hawk on its way.
  for (const now of [1000 + spec.windupMs / 2, 1000 + spec.windupMs + spec.flightMs / 2]) {
    const views = at(now);
    const [lane, ...arrows] = outlinesOf(views);
    expect(lane.testID).toBe("plains-move-mark-7");
    expect(lane.style.width).toBeCloseTo((3 + spec.radius * 2) * k);
    expect(views.some(({ testID }) => testID === "plains-strafe-arrows")).toBe(true);
    expect(arrows).toHaveLength(4);
    expect(arrows.every(({ style }) => style.borderRightWidth === 3 && style.borderWidth === undefined)).toBe(true);
  }
  expect(at(1000 + spec.windupMs + spec.flightMs)).toEqual([]);
});

test("a bird's marks are plain red alone, and any other flier's keep the light line in a dark edge", () => {
  const coloursOf = (kind: MonsterKind) => {
    const { spec, at } = attack(kind);
    const views = at(1000 + spec.windupMs / 2);
    return { lines: outlinesOf(views).map(({ style }) => style.borderColor), fills: views.map(({ style }) => style.backgroundColor).filter(Boolean) };
  };
  for (const kind of ["eagle", "vulture", "hawk"] as const) {
    const { lines, fills } = coloursOf(kind);
    expect(new Set(lines)).toEqual(new Set([colours.stompRing]));
    expect(fills).toEqual([colours.stompFill]);
  }
  expect(coloursOf("bat").lines).toEqual(expect.arrayContaining([colours.warnDeep, colours.warnLight]));
});

// Its thin red line alone was faint on The Terraces 3's evening gold (26 Dec).
test("both edges of the drum panda's second beat are a light line in a dark edge, like every other warning", () => {
  const lines = outlinesOf(viewsOf(StompBand({ k: 50, inner: 2.1, outer: 3.6, stomp: 0.5 }))).map(({ style }) => style.borderColor);
  expect(lines).toEqual([colours.warnFill, colours.warnFill, colours.warnDeep, colours.warnLight, colours.warnDeep, colours.warnLight]);
});

test("a ring whose edge thickens as it winds up clips, so an iPhone doesn't repaint it every frame", () => {
  const cam = fixedCamera(800, 400, 50, { x: 0, z: 0 });
  const coil: Move = { kind: "coil", at: 1000, from: { x: 0, z: 0 }, to: { x: 0, z: 0 } };
  const coilAt = (now: number) => viewsOf(MoveMark({ cam, map: "terraces4", kind: "paper-dragon", move: coil, now, owner: 7 }));
  const bandAt = (stomp: number) => viewsOf(StompBand({ k: 50, inner: 2.1, outer: 3.6, stomp }));
  for (const [early, late] of [[coilAt(1500), coilAt(2500)], [bandAt(0.3), bandAt(0.8)]]) {
    const thickening = late.filter(({ style }, i) => style.borderWidth !== early[i].style.borderWidth);
    expect(thickening).toHaveLength(1);
    expect(thickening[0].style.overflow).toBe("hidden");
  }
  expect(outlinesOf(coilAt(2000)).every(({ style }) => style.overflow === "hidden")).toBe(true);
});

test("at dusk a bird's circle is still the one outline, brighter, thicker and filled from the start, its fill inside its rim", () => {
  for (const kind of ["eagle", "vulture"] as const) {
    const { spec, at, k } = attack(kind);
    for (const share of [0, 0.5, 0.99]) {
      const views = at(1000 + spec.windupMs * share, true);
      expectOneCircle(views, spec.radius * 2 * k);
      const [{ style: ring }, { style: fill }] = views;
      expect(ring).toMatchObject({ borderColor: colours.duskRing, borderWidth: 4, backgroundColor: colours.duskDisc });
      expect(fill.backgroundColor).toBe(colours.duskFill);
      expect(fill.width).toBeLessThanOrEqual(spec.radius * 2 * k - 8);
    }
  }
});

test("at dusk the hawk's strip and arrows change in nothing but their red", () => {
  const { spec, at } = attack("hawk");
  const now = 1000 + spec.windupMs / 2;
  const redder = at(now).map(({ style, testID }) => ({ testID, style: style.borderColor === colours.stompRing ? { ...style, borderColor: colours.duskRing } : style }));
  expect(at(now, true)).toEqual(redder);
});

type Box = { left: number; top: number; width: number; height: number; transform: { rotate: string }[] };
const boxOf = ({ left = 0, top = 0, width = 0, height = 0, transform = [] }: Style): Box => ({ left, top, width, height, transform });
const within = (box: Box, p: { x: number; y: number }) => {
  const turn = -Number.parseFloat(box.transform[0].rotate);
  const [dx, dy] = [p.x - box.left - box.width / 2, p.y - box.top - box.height / 2];
  const own = { x: dx * Math.cos(turn) - dy * Math.sin(turn) + box.width / 2, y: dx * Math.sin(turn) + dy * Math.cos(turn) + box.height / 2 };
  return own.x >= 0 && own.x <= box.width && own.y >= 0 && own.y <= box.height ? own : null;
};
const inTriangle = (corners: readonly { x: number; y: number }[], p: { x: number; y: number }) => {
  const turns = corners.map((a, i) => {
    const b = corners[(i + 1) % 3];
    return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  });
  return turns.every((turn) => turn >= 0) || turns.every((turn) => turn <= 0);
};

test.each([[3, 1], [-2, 2.5], [0.1, -3], [4, -0.2], [-3, -2]])("on an iPhone a breath toward (%s, %s) fills the same triangle with no border for it to repaint", (x, z) => {
  platform.OS = "ios";
  const cam = fixedCamera(800, 400, 50, { x: 0, z: 0 });
  const move: Move = { kind: "breath", at: 1000, from: { x: 0, z: 0 }, to: { x, z } };
  const views = viewsOf(MoveMark({ cam, map: "mountains3", kind: "great-yeti", move, now: 1000, owner: 7 }));
  platform.OS = "web";
  expect(outlinesOf(views)).toEqual([]);
  const clips = views.flatMap(({ style }, i) => (style.overflow === "hidden" ? [[boxOf(style), boxOf(views[i + 1].style)] as const] : []));
  expect(clips).toHaveLength(4);
  const spec = moveSpecFor("great-yeti", move);
  if (!spec) throw new Error("expected the Great Yeti to breathe");
  for (const [share, halves] of [[1, clips.slice(0, 2)], [0.12, clips.slice(2)]] as const) {
    const corners = breathMarkCorners(move, spec, share).map((p) => cam.project([p.x, 0, p.z]));
    const middle = { x: (corners[0].x + corners[1].x + corners[2].x) / 3, y: (corners[0].y + corners[1].y + corners[2].y) / 3 };
    const scaled = (by: number) => corners.map((c) => ({ x: middle.x + (c.x - middle.x) * by, y: middle.y + (c.y - middle.y) * by }));
    const apart = 10.13 * share;
    const spots = Array.from({ length: 80 * 80 }, (_, n) => ({ x: middle.x + ((n % 80) - 40) * apart, y: middle.y + (Math.floor(n / 80) - 40) * apart }));
    const filled = (p: { x: number; y: number }) =>
      halves.filter(([clip, fill]) => {
        const own = within(clip, p);
        return own !== null && within(fill, own) !== null;
      }).length;
    const inside = spots.filter((p) => inTriangle(scaled(0.99), p));
    expect(inside.length).toBeGreaterThan(50);
    expect(inside.filter((p) => filled(p) !== 1)).toEqual([]);
    expect(spots.filter((p) => !inTriangle(scaled(1.01), p) && filled(p) > 0)).toEqual([]);
  }
});

test("the vulture's first mark follows whoever it chases by its transform, so an iPhone doesn't repaint it as it goes", () => {
  const cam = fixedCamera(800, 400, 50, { x: 0, z: 0 });
  const markAt = (x: number) => {
    const move: Move = { kind: "barrage", at: 1000, from: { x: 2.4, z: 0 }, to: { x, z: 1 }, flyers: true };
    return viewsOf(MoveMark({ cam, map: "desert2", kind: "vulture", move, now: 1300, owner: 7 }))[0].style;
  };
  const [{ transform: before, ...still }, { transform: after, ...same }] = [markAt(0), markAt(1)];
  expect(same).toEqual(still);
  const cornerAt = (x: number) => {
    const middle = cam.project([x, 0, 1]);
    return [{ translateX: middle.x - (still.width ?? 0) / 2 }, { translateY: middle.y - (still.height ?? 0) / 2 }];
  };
  expect(before).toEqual(cornerAt(0));
  expect(after).toEqual(cornerAt(1));
});

test("only monkeys throw coconuts", () => {
  const drawnApart = new Set<MonsterKind>(["cave-wisp", "lamp-moth", "vulture"]);
  const throwers = (Object.keys(MONSTERS) as MonsterKind[]).filter((kind) => {
    const { move, moves } = MONSTERS[kind];
    return [move, ...(moves ?? [])].some((spec) => spec && ["throw", "star", "fan", "barrage"].includes(spec.kind)) && !drawnApart.has(kind) && !isMiniKind(kind);
  });
  expect(throwers.filter((kind) => shotArtOf(kind).leaf).sort()).toEqual(["giant-monkey", "monkey"]);
});
