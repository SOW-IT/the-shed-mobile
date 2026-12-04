import { bodyScale, type Look } from "../../../shared/world";

type Leaning = { foot: { x: number; y: number }; s: number; up: number; bob: number };

type LeanShift = { slope: number; pivot: number; head: number };

export const leanShift = (figure: Leaning, look: Look, lean: number): LeanShift => {
  const rise = bodyScale(look).height * figure.up;
  return { slope: rise === 0 ? 0 : (lean * figure.s) / rise, pivot: figure.foot.y - figure.bob * figure.up, head: lean * figure.s };
};

export const leant = (shift: LeanShift, point: { x: number; y: number }) => ({ x: point.x + shift.slope * (shift.pivot - point.y), y: point.y });

export const bodyLean = (shift: LeanShift) => ({ transformOrigin: "0px 0px", transform: [{ matrix: [1, 0, 0, 0, -shift.slope, 1, 0, 0, 0, 0, 1, 0, shift.slope * shift.pivot, 0, 0, 1] }] });

export const headLean = (shift: LeanShift) => ({ transform: [{ translateX: shift.head }] });
