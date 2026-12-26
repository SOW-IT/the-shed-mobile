import type { ReactElement, ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { plains as colours } from "../palette";
import { flightOf, type MonsterKind, type Move, type Shot } from "../../../shared/plains";

// Metro turns a required picture into a number; Node would try to run it.
vi.hoisted(() => {
  require.extensions[".png"] = (module) => {
    module.exports = 0;
  };
});
// The app's own path alias, which vitest does not know.
vi.mock("@shared/plains", () => import("../../../shared/plains"));
vi.mock("react-native", () => ({ Image: "Image", View: "View", StyleSheet: { create: <T,>(styles: T) => styles } }));
vi.mock("./plainsArt", () => ({ MONSTER_ART: { monkey: { width: 1 } }, SPOIL_ART: {}, SUGAR_CUBE: 0, LIT_LAMP: 0 }));
vi.mock("./monsterPose", () => ({ THROW_FOLLOW_MS: 200 }));

const { MoveMark } = await import("./MoveFx");
const { StompBand } = await import("./StompBand");
const { fixedCamera } = await import("./plainsCamera");

type Style = { borderColor?: string; borderTopColor?: string; backgroundColor?: string; borderWidth?: number; borderStyle?: string; width?: number; borderRightWidth?: number; overflow?: string; };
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
