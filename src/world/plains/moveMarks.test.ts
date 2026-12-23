import type { ReactElement, ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { flightOf, type MonsterKind, type Move } from "../../../shared/plains";

// Metro turns a required picture into a number; Node would try to run it.
vi.hoisted(() => {
  require.extensions[".png"] = (module) => {
    module.exports = 0;
  };
});
// The app's own path alias, which vitest does not know.
vi.mock("@shared/plains", () => import("../../../shared/plains"));
vi.mock("react-native", () => ({ Image: "Image", View: "View", StyleSheet: { create: <T,>(styles: T) => styles } }));
vi.mock("./plainsArt", () => ({ MONSTER_ART: { monkey: { width: 1 } }, SPOIL_ART: {} }));
vi.mock("./monsterPose", () => ({ THROW_FOLLOW_MS: 200 }));

const { MoveMark } = await import("./MoveFx");
const { fixedCamera } = await import("./plainsCamera");

type Style = { borderWidth?: number; borderStyle?: string; width?: number; borderRightWidth?: number; };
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

const attack = (kind: MonsterKind) => {
  const spec = flightOf(kind);
  if (!spec) throw new Error(`expected ${kind} to fly`);
  const move: Move = { kind: spec.kind, at: 1000, from: { x: 2.4, z: 0 }, to: { x: -0.6, z: 0 }, flyers: true };
  const cam = fixedCamera(800, 400, 50, { x: 0, z: 0 });
  const at = (now: number) => viewsOf(MoveMark({ cam, map: "highlands2", kind, move, now, owner: 7 }));
  return { spec, at, k: cam.k };
};

const outlinesOf = (views: ReturnType<typeof viewsOf>) =>
  views.filter(({ style }) => Object.entries(style).some(([name, value]) => /^border\w*Width$/.test(name) && Number(value) > 0));

// Daniel, 23 Dec 2026 9:38pm: "I just don't like the dotted outlines ... I just want the red circle."
test.each(["eagle", "vulture"] as const)("the %s's attack is drawn with one outline, a red circle as wide as what it hits, until it lands", (kind) => {
  const { spec, at, k } = attack(kind);
  for (const share of [0, 0.5, 0.99]) {
    const outlined = outlinesOf(at(1000 + spec.windupMs * share));
    expect(outlined).toHaveLength(1);
    expect(outlined[0].style.width).toBeCloseTo(spec.radius * 2 * k);
    expect(outlined[0].style.borderStyle).toBeUndefined();
    expect(outlined[0].testID).toBe("plains-move-mark-7");
  }
  expect(at(1000 + spec.windupMs + spec.flightMs)).toEqual([]);
});

// Daniel, 23 Dec 2026 10:23pm: "before is better for hawk the line with the arrows".
test("the hawk's attack is a red lane as long as what it hits, with four arrows down it and no circle", () => {
  const { spec, at, k } = attack("hawk");
  const views = at(1000 + spec.windupMs / 2);
  const [lane, ...arrows] = outlinesOf(views);
  expect(lane.testID).toBe("plains-move-mark-7");
  expect(lane.style.width).toBeCloseTo((3 + spec.radius * 2) * k);
  expect(views.some(({ testID }) => testID === "plains-strafe-arrows")).toBe(true);
  expect(arrows).toHaveLength(4);
  expect(arrows.every(({ style }) => style.borderRightWidth === 3 && style.borderWidth === undefined)).toBe(true);
  expect(at(1000 + spec.windupMs + spec.flightMs)).toEqual([]);
});
